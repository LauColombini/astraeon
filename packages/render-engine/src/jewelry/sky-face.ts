import {
  DEFAULT_PROJECTION,
  horizontalToVector,
  projectToDisc,
  subdivideArc,
  vectorToHorizontal,
  type HorizontalPoint,
  type SkyModel,
} from '@astraeon/astro-engine';
import type { FontLibrary } from '../fonts.ts';
import { fontMinStroke } from './font-metrics.ts';
import { circlePolygon, clipPolyline, distanceToPolyline, distanceToSegment, insidePolygonWithin, polygonArea, polylineLength, trimPolyline } from './geometry.ts';
import { detailLevelSpec } from './levels.ts';
import { zoneDistance } from './piece.ts';
import type { EngraveElement, JewelryIssue, JewelrySide, ManufacturingProfile, PieceGeometry, Point, SkyFaceInput, SkyFaceReport } from './types.ts';

/**
 * Cara con cielo. Las posiciones salen SOLO de la proyección del cielo (la misma de Art:
 * estereográfica, cenit al centro, este a la izquierda) escalada al radio del horizonte de la
 * pieza. La simplificación decide qué se dibuja, nunca dónde: si dos detalles no se pueden
 * reproducir separados, se omite el menos relevante.
 */

const VISIBLE_PLANETS = ['venus', 'jupiter', 'mars', 'saturn', 'mercury'] as const;
/** Estrellas que se conservan antes que cualquier otra (más brillantes que esta magnitud). */
const BRIGHT_KEEP = 2.0;
/** Fracción mínima de tramos de una figura que tienen que poder dibujarse para dibujarla. */
const MIN_FIGURE_FRACTION = 0.4;

export interface SkyFaceResult {
  readonly engrave: EngraveElement[];
  readonly report: SkyFaceReport;
  readonly issues: JewelryIssue[];
}

interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** Grilla espacial para consultar discos cercanos. */
class DiscGrid {
  readonly cell: number;
  readonly cells = new Map<string, Disc[]>();

  constructor(cell: number) {
    this.cell = cell;
  }

  add(d: Disc): void {
    const key = `${Math.floor(d.x / this.cell)}:${Math.floor(d.y / this.cell)}`;
    const list = this.cells.get(key);
    if (list === undefined) this.cells.set(key, [d]);
    else list.push(d);
  }

  /** Discos cuyo borde está a menos de `reach` mm de (x, y). */
  near(x: number, y: number, reach: number): Disc[] {
    const out: Disc[] = [];
    const span = Math.ceil(reach / this.cell) + 1;
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    for (let i = cx - span; i <= cx + span; i += 1) {
      for (let j = cy - span; j <= cy + span; j += 1) {
        for (const d of this.cells.get(`${i}:${j}`) ?? []) if (Math.hypot(d.x - x, d.y - y) - d.r < reach) out.push(d);
      }
    }
    return out;
  }
}

/** Índice de segmentos de línea para medir distancias. */
class SegmentGrid {
  readonly cell: number;
  readonly cells = new Map<string, [Point, Point][]>();

  constructor(cell: number) {
    this.cell = cell;
  }

  add(run: readonly Point[]): void {
    for (let k = 0; k + 1 < run.length; k += 1) {
      const a = run[k];
      const b = run[k + 1];
      if (a === undefined || b === undefined) continue;
      const seg: [Point, Point] = [a, b];
      const x0 = Math.floor(Math.min(a.x, b.x) / this.cell);
      const x1 = Math.floor(Math.max(a.x, b.x) / this.cell);
      const y0 = Math.floor(Math.min(a.y, b.y) / this.cell);
      const y1 = Math.floor(Math.max(a.y, b.y) / this.cell);
      for (let i = x0; i <= x1; i += 1) {
        for (let j = y0; j <= y1; j += 1) {
          const key = `${i}:${j}`;
          const list = this.cells.get(key);
          if (list === undefined) this.cells.set(key, [seg]);
          else list.push(seg);
        }
      }
    }
  }

  /** Distancia a la línea más cercana (o `limit` si no hay ninguna a menos de `limit`). */
  distance(x: number, y: number, limit: number): number {
    let best = limit;
    const span = Math.ceil(limit / this.cell);
    const cx = Math.floor(x / this.cell);
    const cy = Math.floor(y / this.cell);
    for (let i = cx - span; i <= cx + span; i += 1) {
      for (let j = cy - span; j <= cy + span; j += 1) {
        for (const [a, b] of this.cells.get(`${i}:${j}`) ?? []) best = Math.min(best, distanceToSegment(x, y, a, b));
      }
    }
    return best;
  }
}

/** Diámetros discretos de estrella: progresión geométrica entre el mínimo y el máximo del perfil. */
export function dotDiameters(profile: ManufacturingProfile, range = 1): number[] {
  const { minDotDiameter: min, dotSteps } = profile.engraving;
  // Con líneas, los puntos más chicos dejan tramos más largos entre estrellas cercanas.
  const max = min + (profile.engraving.maxDotDiameter - min) * Math.min(1, Math.max(0, range));
  const steps = Math.max(1, Math.round(dotSteps));
  if (steps === 1) return [min];
  return Array.from({ length: steps }, (_, k) => Math.round(min * (max / min) ** (k / (steps - 1)) * 1000) / 1000);
}

/** Escalón de tamaño según la magnitud: umbrales fijos repartidos entre magnitud 1,0 y 3,6. */
export function dotStep(magnitude: number, steps: number): number {
  if (steps <= 1) return 0;
  for (let k = steps - 1; k >= 1; k -= 1) {
    const threshold = 1.0 + ((3.6 - 1.0) * (steps - 1 - k)) / Math.max(1, steps - 2);
    if (magnitude <= threshold) return k;
  }
  return 0;
}

const positionKey = (p: HorizontalPoint): string => `${Math.round(p.altitude * 500)}:${Math.round(p.azimuth * 500)}`;

export function composeSkyFace(
  input: SkyFaceInput,
  piece: PieceGeometry,
  side: JewelrySide,
  profile: ManufacturingProfile,
  levelId: Parameters<typeof detailLevelSpec>[0],
  fonts: FontLibrary,
): SkyFaceResult {
  const level = detailLevelSpec(levelId);
  const sky: SkyModel = input.sky;
  const e = profile.engraving;
  const face = side === 'front' ? piece.front : piece.back;
  const mirror = side === 'back';
  const R = piece.skyRadius;
  const center = mirror ? { x: piece.width - piece.skyCenter.x, y: piece.skyCenter.y } : piece.skyCenter;
  const mask = mirror ? [...piece.skyMask].reverse().map((p) => ({ x: piece.width - p.x, y: p.y })) : piece.skyMask;
  const bw = piece.borderWidth;
  const lw = e.minLineWidth;
  // 5 µm de holgura sobre la separación del perfil: el redondeo a micras del archivo nunca la viola.
  const gap = e.minSpacing + 0.005;
  const engrave: EngraveElement[] = [];
  const issues: JewelryIssue[] = [];

  const project = (p: HorizontalPoint): Point => {
    const d = projectToDisc(p, DEFAULT_PROJECTION);
    return { x: center.x + R * d.x, y: center.y + R * d.y };
  };

  // Composición: adentro del borde del cielo (medio borde + separación). Depende solo del cielo y de
  // la superficie artística, nunca de la máscara física.
  const contentInset = bw / 2 + gap;
  const insideContent = (x: number, y: number, clearance: number): boolean =>
    piece.shape === 'circle'
      ? Math.hypot(x - center.x, y - center.y) <= R - contentInset - clearance
      : insidePolygonWithin(mask, x, y, contentInset + clearance);
  // Máscara física (ADR 0020): lejos de las zonas no grabables y dentro del área grabable. Lo que no
  // pasa se omite o se recorta en su lugar; nada se mueve. Sin máscara (perfil conceptual), todo pasa.
  const outerLimit = piece.width / 2 - e.safetyMargin;
  const insideArea = (x: number, y: number, clearance: number): boolean =>
    piece.shape === 'circle' ? Math.hypot(x - piece.width / 2, y - piece.center.y) <= outerLimit - clearance : insidePolygonWithin(face.engraveArea, x, y, clearance);
  const physical = (x: number, y: number, clearance: number): boolean =>
    !piece.masked || (face.zones.every((z) => zoneDistance(z.shape, x, y) >= clearance + gap) && insideArea(x, y, clearance));

  const placed = new DiscGrid(1);
  const fits = (x: number, y: number, r: number): 'ok' | 'outside' | 'forbidden' | 'collision' => {
    if (!insideContent(x, y, r)) return 'outside';
    if (!physical(x, y, r)) return 'forbidden';
    if (placed.near(x, y, r + gap - 1e-9).length > 0) return 'collision';
    return 'ok';
  };

  // --- borde: horizonte (círculo) o contorno del corazón. Con máscara física se recorta en su
  //     lugar (se cortan solo los tramos sobre la perforación o fuera del área).
  if (input.border !== false) {
    const whole: EngraveElement =
      piece.shape === 'circle'
        ? { kind: 'ring', cx: center.x, cy: center.y, r: R, width: bw, source: { type: 'border' } }
        : { kind: 'line', points: mask, closed: true, width: bw, source: { type: 'border' } };
    const path = piece.shape === 'circle' ? circlePolygon(center.x, center.y, R, 720) : mask;
    const keep = (x: number, y: number): boolean => physical(x, y, bw / 2);
    if (!piece.masked || path.every((p) => keep(p.x, p.y))) engrave.push(whole);
    else {
      // Se arranca en un vértice que se conserva, para que el corte no parta un tramo en dos.
      const startAt = Math.max(0, path.findIndex((p) => !keep(p.x, p.y)));
      const loop = [...path.slice(startAt), ...path.slice(0, startAt + 1)];
      for (const run of clipPolyline(loop, keep, 0.02)) {
        if (polylineLength(run) >= e.minSegmentLength) engrave.push({ kind: 'line', points: run, closed: false, width: bw, source: { type: 'border' } });
      }
    }
  }

  // --- Luna y planetas (Celestial y Atlas): reservan su lugar antes que las estrellas
  const bodies: string[] = [];
  const diameters = dotDiameters(profile, level.dotRange);
  if (level.bodies) {
    const moon = sky.moon;
    if (moon.aboveHorizon) {
      const c = project(moon);
      const rm = Math.max(0.55, 0.075 * R);
      const outer = rm + lw / 2;
      if (fits(c.x, c.y, outer) === 'ok') {
        engrave.push({ kind: 'ring', cx: c.x, cy: c.y, r: rm, width: lw, source: { type: 'moon' } });
        const lit = moonLitPath(c, project(moon.towardSun), rm - lw / 2 - gap, moon.illuminatedFraction, lw);
        if (lit !== null) engrave.push({ kind: 'area', d: lit, source: { type: 'moon' } });
        placed.add({ x: c.x, y: c.y, r: outer });
        bodies.push('moon');
      }
    }
    const planetDot = diameters[Math.min(diameters.length - 1, 1)] ?? e.minDotDiameter;
    for (const id of VISIBLE_PLANETS) {
      const p = sky.planets.find((b) => b.id === id);
      if (p?.aboveHorizon !== true) continue;
      const c = project(p);
      const ringR = planetDot / 2 + gap + lw / 2;
      const outer = ringR + lw / 2;
      if (fits(c.x, c.y, outer) !== 'ok') continue;
      engrave.push({ kind: 'dot', cx: c.x, cy: c.y, r: planetDot / 2, source: { type: 'planet', id } });
      engrave.push({ kind: 'ring', cx: c.x, cy: c.y, r: ringR, width: lw, source: { type: 'planet', id } });
      placed.add({ x: c.x, y: c.y, r: outer });
      bodies.push(id);
    }
  }

  // --- figuras candidatas: por rango y, a igual rango, las de más tramos visibles (las más reconocibles)
  const figures = !level.lines
    ? []
    : input.constellations === undefined || input.constellations === 'auto'
      ? sky.constellations
          .filter((c) => c.rank <= level.maxRank && c.visibleFraction >= level.minVisibleFraction)
          .sort((x, y) => x.rank - y.rank || y.segments.length - x.segments.length || x.id.localeCompare(y.id))
      : sky.constellations.filter((c) => (input.constellations as readonly string[]).includes(c.id));
  const starByKey = new Map<string, number>();
  sky.stars.forEach((s, i) => {
    if (!starByKey.has(positionKey(s))) starByKey.set(positionKey(s), i);
  });

  // Densidad sobre el área real del cielo grabado (en el corazón, la máscara, no el horizonte entero).
  const skyAreaCm2 = (piece.shape === 'circle' ? Math.PI * R * R : Math.abs(polygonArea(mask))) / 100;
  const maxStars = Math.floor(Math.min(level.starsPerCm2, e.maxFeaturesPerCm2) * skyAreaCm2);
  const maxFigures = input.constellations === undefined || input.constellations === 'auto' ? Math.max(1, Math.round(level.figuresPerCm2 * skyAreaCm2)) : figures.length;
  const omitted = { collision: 0, density: 0, outside: 0, forbidden: 0, tooFaint: 0 };
  const keptStars = new Map<number, Disc>();
  const diameterOf = (magnitude: number): number => diameters[dotStep(magnitude, diameters.length)] ?? e.minDotDiameter;

  // Líneas ya comprometidas: las estrellas que se agregan después no pueden tocarlas.
  const lineIndex = new SegmentGrid(1);
  const clearOfLines = (x: number, y: number, r: number): boolean => lineIndex.distance(x, y, r + gap + lw / 2) >= r + gap + lw / 2;
  const tryStar = (i: number): 'ok' | 'outside' | 'forbidden' | 'collision' | 'density' => {
    if (keptStars.has(i)) return 'ok';
    const star = sky.stars[i];
    if (star === undefined) return 'outside';
    if (keptStars.size >= maxStars) return 'density';
    const p = project(star);
    const r = diameterOf(star.magnitude) / 2;
    const verdict = fits(p.x, p.y, r);
    if (verdict !== 'ok') return verdict;
    if (!clearOfLines(p.x, p.y, r)) return 'collision';
    const disc = { x: p.x, y: p.y, r };
    placed.add(disc);
    keptStars.set(i, disc);
    return 'ok';
  };

  // 1) Las más brillantes, siempre primero.
  sky.stars.forEach((s, i) => {
    if (s.magnitude <= BRIGHT_KEEP) {
      const v = tryStar(i);
      if (v !== 'ok') omitted[v] += 1;
    }
  });

  // 2) Figuras completas: sus estrellas y sus líneas se comprometen juntas, solo si se puede dibujar
  //    al menos el 40 % de sus tramos. Si no, la figura se omite entera y sus estrellas compiten
  //    después como cualquier otra.
  let segmentsKept = 0;
  let segmentsDropped = 0;
  const drawnFigures: string[] = [];
  const reach = (x: number, y: number): boolean =>
    insideContent(x, y, lw / 2) && physical(x, y, lw / 2) && placed.near(x, y, gap + lw / 2 - 1e-6).length === 0;
  for (const c of figures) {
    if (drawnFigures.length >= maxFigures) break;
    const ends = new Set<number>();
    for (const [a, b] of c.segments) {
      for (const p of [a, b]) {
        const i = p.altitude < 1e-6 ? undefined : starByKey.get(positionKey(p));
        if (i !== undefined && !keptStars.has(i)) ends.add(i);
      }
    }
    // Prueba en seco: qué estrellas nuevas entrarían (sin chocar entre ellas ni con lo ya puesto).
    const trial = new Map<number, Disc>();
    for (const i of [...ends].sort((x, y) => (sky.stars[x]?.magnitude ?? 99) - (sky.stars[y]?.magnitude ?? 99) || x - y)) {
      const star = sky.stars[i];
      if (star === undefined || star.magnitude > level.magnitudeLimit + 1) continue;
      const p = project(star);
      const r = diameterOf(star.magnitude) / 2;
      if (fits(p.x, p.y, r) !== 'ok' || !clearOfLines(p.x, p.y, r)) continue;
      if ([...trial.values()].some((d) => Math.hypot(d.x - p.x, d.y - p.y) - d.r - r < gap)) continue;
      trial.set(i, { x: p.x, y: p.y, r });
    }
    if (keptStars.size + trial.size > maxStars) continue;
    const discOf = (p: HorizontalPoint): Disc | 'horizon' | undefined => {
      if (p.altitude < 1e-6) return 'horizon';
      const i = starByKey.get(positionKey(p));
      return i === undefined ? undefined : (keptStars.get(i) ?? trial.get(i));
    };
    const trialNear = (x: number, y: number, reachMm: number): boolean => [...trial.values()].some((d) => Math.hypot(d.x - x, d.y - y) - d.r < reachMm);
    const lineReach = (x: number, y: number): boolean => reach(x, y) && !trialNear(x, y, gap + lw / 2 - 1e-6);
    const runs: Point[][] = [];
    let drawable = 0;
    for (const [a, b] of c.segments) {
      const da = discOf(a);
      const db = discOf(b);
      if (da === undefined || db === undefined) continue;
      const gapA = da === 'horizon' ? 0 : da.r + gap + lw / 2;
      const gapB = db === 'horizon' ? 0 : db.r + gap + lw / 2;
      const pts = subdivideArc(horizontalToVector(a), horizontalToVector(b), 3).map((v) => project(vectorToHorizontal(v)));
      const trimmed = trimPolyline(pts, gapA, gapB);
      const pieces = trimmed === null ? [] : clipPolyline(trimmed, lineReach, 0.04).filter((run) => polylineLength(run) >= e.minSegmentLength);
      if (pieces.length === 0) continue;
      // Dos tramos que salen de la misma estrella con poco ángulo no pueden llegar a superponerse.
      const tooClose = pieces.some((run) => run.some((q) => runs.some((other) => distanceToPolyline(other, q.x, q.y, false) < lw + 0.02)));
      if (tooClose) continue;
      drawable += 1;
      runs.push(...pieces);
    }
    if (drawable === 0 || drawable < Math.ceil(c.segments.length * MIN_FIGURE_FRACTION)) {
      segmentsDropped += c.segments.length;
      continue;
    }
    for (const [i, disc] of trial) {
      placed.add(disc);
      keptStars.set(i, disc);
    }
    for (const run of runs) {
      lineIndex.add(run);
      engrave.push({ kind: 'line', points: run, closed: false, width: lw, source: { type: 'constellation', id: c.id } });
    }
    segmentsKept += drawable;
    segmentsDropped += c.segments.length - drawable;
    drawnFigures.push(c.id);
  }

  // 3) El resto, de la más brillante a la más débil, hasta el tope de densidad.
  let candidates = 0;
  sky.stars.forEach((s, i) => {
    if (s.magnitude > level.magnitudeLimit) {
      if (!keptStars.has(i)) omitted.tooFaint += 1;
      return;
    }
    candidates += 1;
    if (s.magnitude <= BRIGHT_KEEP || keptStars.has(i)) return;
    const v = tryStar(i);
    if (v !== 'ok') omitted[v] += 1;
  });

  // Emisión estable: estrellas en el orden del cielo (de la más brillante a la más débil), después las líneas.
  const starElements: EngraveElement[] = [];
  for (const [i, disc] of [...keptStars.entries()].sort((x, y) => x[0] - y[0])) {
    const star = sky.stars[i];
    if (star === undefined) continue;
    starElements.push({ kind: 'dot', cx: disc.x, cy: disc.y, r: disc.r, source: { type: 'star', index: i, magnitude: star.magnitude } });
  }
  const firstLine = engrave.findIndex((el) => el.kind === 'line' && el.source.type === 'constellation');
  engrave.splice(firstLine === -1 ? engrave.length : firstLine, 0, ...starElements);

  // --- Atlas: marcas de acimut y cardinales en la banda exterior (solo círculo)
  let cardinals = false;
  if (level.atlas && piece.shape === 'circle') {
    const inner = R + bw / 2 + gap;
    const band = outerLimit - inner;
    const tick = Math.min(0.7, band - lw);
    if (tick >= e.minSegmentLength) {
      for (let az = 0; az < 360; az += 15) {
        const dir = projectToDisc({ altitude: 0, azimuth: az }, DEFAULT_PROJECTION);
        const len = az % 90 === 0 ? tick : tick * 0.6;
        if (len < e.minSegmentLength) continue;
        const p0 = { x: center.x + dir.x * (inner + lw / 2), y: center.y + dir.y * (inner + lw / 2) };
        const p1 = { x: center.x + dir.x * (inner + lw / 2 + len), y: center.y + dir.y * (inner + lw / 2 + len) };
        if (![p0, p1].every((p) => face.zones.every((z) => zoneDistance(z.shape, p.x, p.y) >= lw / 2 + gap) && insidePolygonWithin(face.engraveArea, p.x, p.y, lw / 2))) continue;
        engrave.push({ kind: 'line', points: [p0, p1], closed: false, width: lw, source: { type: 'tick', azimuth: az } });
      }
    }
    if (input.cardinals === true) {
      const letters = cardinalGlyphs(fonts, profile, center, inner + (tick >= e.minSegmentLength ? tick + gap : 0), outerLimit, face.zones, face.engraveArea, gap);
      if (letters !== null) {
        engrave.push(...letters);
        cardinals = true;
      } else {
        issues.push({ code: 'TEXT_DOES_NOT_FIT', severity: 'warning', side, message: 'Los puntos cardinales no entran sin invadir una zona no grabable o el margen; se omiten.' });
      }
    }
  }

  return {
    engrave,
    issues,
    report: {
      kind: 'sky',
      magnitudeLimit: level.magnitudeLimit,
      candidates,
      kept: keptStars.size,
      omitted,
      constellations: drawnFigures,
      segments: { kept: segmentsKept, dropped: segmentsDropped },
      bodies,
      cardinals,
    },
  };
}

/**
 * Parte iluminada de la Luna como polígono cerrado: limbo semicircular hacia el Sol y terminador
 * semielíptico de semieje r·|1 − 2k| (la misma geometría que el glifo de Art). Devuelve null si
 * la fase es tan fina que la parte iluminada quedaría más angosta que la línea mínima.
 */
function moonLitPath(c: Point, towardSun: Point, r: number, k: number, minWidth: number): string | null {
  if (r <= 0) return null;
  const width = 2 * r * k;
  if (width < minWidth * 1.5) return null;
  const angle = Math.atan2(towardSun.y - c.y, towardSun.x - c.x);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const at = (u: number, v: number): Point => ({ x: c.x + u * cos - v * sin, y: c.y + u * sin + v * cos });
  const points: Point[] = [];
  const N = 24;
  // Limbo: de −90° a +90° alrededor de la dirección al Sol.
  for (let i = 0; i <= N; i += 1) {
    const t = -Math.PI / 2 + (i / N) * Math.PI;
    points.push(at(r * Math.cos(t), r * Math.sin(t)));
  }
  // Terminador: vuelve de +90° a −90°; con k < 0,5 se curva hacia el Sol, con k > 0,5 hacia el otro lado.
  const a = r * (1 - 2 * k);
  for (let i = 1; i < N; i += 1) {
    const t = Math.PI / 2 - (i / N) * Math.PI;
    points.push(at(a * Math.cos(t), r * Math.sin(t)));
  }
  const fmt = (v: number): string => String(Math.round(v * 1000) / 1000);
  return `${points.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`).join('')}Z`;
}

/** Letras N, E, S, O en la banda exterior; null si alguna no entra (se omiten todas). */
function cardinalGlyphs(
  fonts: FontLibrary,
  profile: ManufacturingProfile,
  center: Point,
  inner: number,
  outer: number,
  zones: PieceGeometry['front']['zones'],
  area: readonly Point[],
  gap: number,
): EngraveElement[] | null {
  const font = profile.textFonts.includes('sans-600') ? 'sans-600' : (profile.textFonts[0] ?? 'sans-500');
  const cap = profile.engraving.minTextHeight;
  const size = cap / fonts.capHeight(font);
  const out: EngraveElement[] = [];
  const labels: readonly [string, number][] = [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['O', 270],
  ];
  for (const [letter, az] of labels) {
    const dir = projectToDisc({ altitude: 0, azimuth: az }, DEFAULT_PROJECTION);
    const w = fonts.measure(letter, font, size);
    const half = Math.max(w, cap) / 2;
    const dist = inner + half + gap;
    if (dist + half > outer) return null;
    const cx = center.x + dir.x * dist;
    const cy = center.y + dir.y * dist;
    const corners = [
      [cx - w / 2, cy - cap / 2],
      [cx + w / 2, cy - cap / 2],
      [cx - w / 2, cy + cap / 2],
      [cx + w / 2, cy + cap / 2],
    ] as const;
    if (!corners.every(([x, y]) => zones.every((z) => zoneDistance(z.shape, x, y) >= gap) && insidePolygonWithin(area, x, y, gap))) return null;
    const run = fonts.layout(letter, font, size, cx - w / 2, cy + cap / 2);
    out.push({ kind: 'area', d: run.d, source: { type: 'cardinal', letter }, text: { capHeight: cap, minStroke: fontMinStroke(fonts, font) * size, font, value: letter } });
  }
  return out;
}

/** Distancia de un punto a cualquier línea (para validación y tests). */
export function distanceToLines(lines: readonly { readonly points: readonly Point[]; readonly closed: boolean }[], x: number, y: number): number {
  return Math.min(Infinity, ...lines.map((l) => distanceToPolyline(l.points, x, y, l.closed)));
}
