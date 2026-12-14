import { constellationName, type Lexicon } from '../lexicon.ts';
import {
  horizontalToVector,
  projectToDisc,
  subdivideArc,
  vectorToHorizontal,
  type ChartProjection,
  type HorizontalPoint,
  type SkyModel,
} from '@astraeon/astro-engine';
import { mix } from '../color.ts';
import type { FontKey, FontLibrary } from '../fonts.ts';
import { circlePath, linePath, n, polylinePath } from '../path.ts';
import type { RadialGradient, SceneNode } from '../scene.ts';
import type { PosterStyle } from '../styles.ts';
import { needsAddedMarks, type PosterElements } from '../templates/elements.ts';
import type { RingKind } from '../templates/types.ts';
import { composeBodies, type Box, type Point } from './bodies.ts';
import { milkyWayContours } from './milky-way.ts';
import { heartPath, offsetOutlinePath, pointsAlongOutline, shapeContains, shapeRadiusAt, type SkyShape } from './shape.ts';

/** Radio mínimo imprimible de un punto, mm (diámetro ~0,18 mm). */
const MIN_PRINT_RADIUS = 0.09;
const BRIGHTEST_MAGNITUDE = -1.5;

export interface DiscInput {
  readonly sky: SkyModel;
  readonly style: PosterStyle;
  readonly elements: PosterElements;
  /** Máscara del cielo (la proyección es siempre la del disco). Predeterminado: círculo. */
  readonly shape?: SkyShape;
  readonly fonts: FontLibrary;
  readonly projection: ChartProjection;
  readonly lex: Lexicon;
  /** Centro y radio del disco (horizonte), mm. */
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  /** Magnitud límite efectiva para este formato. */
  readonly magnitudeLimit: number;
  /** Factor de grosor de línea según el formato (1 = póster de 400 mm de ancho). */
  readonly lineScale: number;
  /** En formatos chicos se rotulan menos constelaciones. */
  readonly compact: boolean;
  /** Prefijo de los id de gradientes (para componer más de un disco en la misma escena). */
  readonly idPrefix?: string;
}

export interface DiscResult {
  /** Lo que va detrás del disco (corona del limbo). */
  readonly behind: SceneNode[];
  readonly nodes: SceneNode[];
  readonly gradients: RadialGradient[];
  readonly starCount: number;
  readonly constellationLabels: string[];
  readonly missingGlyphs: string[];
}

/** Hasta dónde llega cada limbo (fracción de R) y a qué radio van los puntos cardinales. */
const RING_GEOMETRY: Readonly<Record<RingKind, { readonly extent: number; readonly cardinals: number }>> = {
  hairline: { extent: 1.004, cardinals: 1.05 },
  single: { extent: 1.004, cardinals: 1.05 },
  double: { extent: 1.024, cardinals: 1.068 },
  graduated: { extent: 1.04, cardinals: 1.082 },
  compass: { extent: 1.052, cardinals: 1.096 },
  beaded: { extent: 1.026, cardinals: 1.07 },
  corona: { extent: 1.004, cardinals: 1.05 },
  none: { extent: 1, cardinals: 1.045 },
};

/** Largo de las marcas que se agregan a un limbo que no las trae (fracción de R). */
const ADDED_TICK = { major: 0.026, minor: 0.014 } as const;

/**
 * Cuánto sobresale del disco el limbo con sus marcas, en fracción del radio. Acepta las capas de
 * la versión anterior (`cardinals`) o los elementos completos.
 */
export function discOuterFactor(style: PosterStyle, layers: { readonly cardinals: boolean; readonly orientationMarks?: boolean }): number {
  const base = RING_GEOMETRY[style.ring.kind].extent;
  const marked = layers.orientationMarks === true && style.ring.kind !== 'graduated' && style.ring.kind !== 'compass';
  const ring = marked ? Math.max(base, 1.004 + ADDED_TICK.major) : base;
  return layers.cardinals ? base + 0.085 : ring;
}

/** Color del fondo del disco a una distancia relativa del centro (0-1), igual al gradiente que se dibuja. */
export function discColorAt(style: PosterStyle, t: number): string {
  if (typeof style.disc === 'string') return style.disc;
  const middle = mix(style.disc.inner, style.disc.outer, 0.6);
  const k = Math.min(1, Math.max(0, t));
  return k < 0.55 ? mix(style.disc.inner, middle, k / 0.55) : mix(middle, style.disc.outer, (k - 0.55) / 0.45);
}

/** Color aproximado de una estrella según su índice B-V (azul-blanca a anaranjada), en 7 clases. */
const TEMPERATURE_CLASSES: readonly (readonly [maxBv: number, color: string])[] = [
  [-0.1, '#a6c3ff'],
  [0.15, '#d3e2ff'],
  [0.45, '#f8f6ff'],
  [0.8, '#fff0d8'],
  [1.15, '#ffdaa6'],
  [1.5, '#ffbf80'],
  [9, '#ff9f5e'],
];

function temperatureClass(bv: number | null): number {
  if (bv === null) return 2;
  const index = TEMPERATURE_CLASSES.findIndex(([max]) => bv <= max);
  return index === -1 ? TEMPERATURE_CLASSES.length - 1 : index;
}

// ------------------------------------------------------------------ disco

export function composeDisc(input: DiscInput): DiscResult {
  const { sky, style, elements, fonts, projection, cx, cy, radius: R, magnitudeLimit, lineScale } = input;
  const shape: SkyShape = input.shape ?? 'circle';
  const heart = shape === 'heart';
  const heartD = heart ? heartPath(cx, cy, R) : '';
  const containsShape = heart ? shapeContains(shape, cx, cy, R) : null;
  const gid = (id: string): string => `${input.idPrefix ?? ''}${id}`;
  const gradients: RadialGradient[] = [];
  const behind: SceneNode[] = [];
  const missing = new Set<string>();
  const inside: SceneNode[] = [];
  const outside: SceneNode[] = [];
  const labelNodes: SceneNode[] = [];
  const boxes: Box[] = [];

  const project = (p: HorizontalPoint): Point => {
    const d = projectToDisc(p, projection);
    return { x: cx + R * d.x, y: cy + R * d.y };
  };

  const magnitudeT = (magnitude: number): number =>
    Math.min(1, Math.max(0, (magnitudeLimit - magnitude) / (magnitudeLimit - BRIGHTEST_MAGNITUDE)));
  const starRadius = (magnitude: number): number => {
    const s = style.stars;
    return Math.max(MIN_PRINT_RADIUS, R * (s.minRadius + (s.maxRadius - s.minRadius) * magnitudeT(magnitude) ** s.gamma));
  };

  const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const corners = (box: Box): readonly (readonly [number, number])[] => [
    [box.x0, box.y0],
    [box.x1, box.y0],
    [box.x0, box.y1],
    [box.x1, box.y1],
  ];
  const insideDisc = (box: Box): boolean =>
    containsShape === null
      ? corners(box).every(([x, y]) => Math.hypot(x - cx, y - cy) <= R * 0.975)
      : corners(box).every(([x, y]) => containsShape(x, y, R * 0.025)) && containsShape((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, R * 0.025);
  const fits = (box: Box): boolean => insideDisc(box) && !boxes.some((b) => overlaps(box, b));

  const text = (
    value: string,
    font: FontKey,
    size: number,
    x: number,
    baseline: number,
    color: string,
    opacity: number,
    tracking = 0,
  ): SceneNode => {
    const run = fonts.layout(value, font, size, x, baseline, { tracking });
    run.missing.forEach((c) => missing.add(c));
    return { type: 'path', d: run.d, fill: color, fillOpacity: opacity };
  };

  // --- fondo del disco
  if (typeof style.disc === 'string') {
    inside.push(heart ? { type: 'path', d: heartD, fill: style.disc } : { type: 'circle', cx, cy, r: R, fill: style.disc });
  } else {
    gradients.push({
      id: gid('disc'),
      cx,
      cy,
      r: R,
      stops: [
        { offset: 0, color: style.disc.inner, opacity: 1 },
        { offset: 0.55, color: mix(style.disc.inner, style.disc.outer, 0.6), opacity: 1 },
        { offset: 1, color: style.disc.outer, opacity: 1 },
      ],
    });
    inside.push(heart ? { type: 'path', d: heartD, fill: { gradient: gid('disc') } } : { type: 'circle', cx, cy, r: R, fill: { gradient: gid('disc') } });
  }

  // --- Vía Láctea: isofotas apiladas (cada nivel se superpone a los anteriores)
  if (elements.milkyWay && sky.milkyWay.length > 0) {
    const { levels } = milkyWayContours(sky.milkyWay, project, projection.kind, cx, cy, R);
    levels.forEach((d, i) => {
      if (d !== '') inside.push({ type: 'path', d, fill: style.milkyWay.color, fillOpacity: style.milkyWay.opacity * (i === 0 ? 0.75 : 1), fillRule: 'evenodd' });
    });
  }

  // --- grilla ecuatorial y eclíptica
  const lines = (set: readonly (readonly HorizontalPoint[])[]): string => set.map((line) => polylinePath(line.map(project))).join('');
  if (elements.grid) {
    const thin = 0.11 * lineScale;
    const parallels = sky.referenceLines.parallels.map((p) => lines(p.lines)).join('');
    const meridians = sky.referenceLines.meridians.map((m) => lines(m.lines)).join('');
    if (parallels + meridians !== '') {
      inside.push({ type: 'path', d: parallels + meridians, stroke: style.grid.color, strokeWidth: thin, strokeOpacity: style.grid.opacity });
    }
    const equator = lines(sky.referenceLines.equator);
    if (equator !== '') {
      inside.push({ type: 'path', d: equator, stroke: style.grid.color, strokeWidth: thin * 1.6, strokeOpacity: Math.min(1, style.grid.opacity * 1.7) });
    }
  }
  if (elements.ecliptic) {
    const ecliptic = lines(sky.referenceLines.ecliptic);
    if (ecliptic !== '') {
      const spec = style.ecliptic;
      inside.push({
        type: 'path',
        d: ecliptic,
        stroke: spec.color,
        strokeWidth: Math.max(0.08, spec.width * lineScale),
        strokeOpacity: spec.opacity,
        ...(spec.dash !== undefined && { dash: spec.dash.map((v) => v * lineScale) }),
      });
    }
  }

  // --- líneas de orientación: meridiano (N–S) y primer vertical (E–O), del horizonte al cenit
  if (elements.orientationLines) {
    let d = '';
    for (const azimuth of [0, 90, 180, 270]) {
      const points: Point[] = [];
      for (let altitude = 0; altitude <= 90; altitude += 3) points.push(project({ altitude, azimuth }));
      d += polylinePath(points);
    }
    inside.push({ type: 'path', d, stroke: style.grid.color, strokeWidth: Math.max(0.08, 0.13 * lineScale), strokeOpacity: Math.min(1, style.grid.opacity * 1.5), dash: [1.6 * lineScale, 1.2 * lineScale] });
  }

  // --- estrellas (posiciones y radios; se dibujan después de las figuras)
  const stars = sky.stars.filter((s) => s.magnitude <= magnitudeLimit);
  const radiusByPosition = new Map<string, number>();
  const positionKey = (p: HorizontalPoint): string => `${Math.round(p.altitude * 500)}:${Math.round(p.azimuth * 500)}`;
  const drawn = stars.map((s) => {
    const r = starRadius(s.magnitude);
    radiusByPosition.set(positionKey(s), r);
    return { star: s, point: project(s), r };
  });

  // --- figuras de constelaciones
  if (elements.constellationLines) {
    const pad = R * 0.0045;
    let d = '';
    for (const c of sky.constellations) {
      for (const [a, b] of c.segments) {
        const pts = subdivideArc(horizontalToVector(a), horizontalToVector(b), 3).map((v) => project(vectorToHorizontal(v)));
        const gapA = a.altitude < 1e-6 ? 0 : (radiusByPosition.get(positionKey(a)) ?? MIN_PRINT_RADIUS) + pad;
        const gapB = b.altitude < 1e-6 ? 0 : (radiusByPosition.get(positionKey(b)) ?? MIN_PRINT_RADIUS) + pad;
        const trimmed = trimPolyline(pts, gapA, gapB);
        if (trimmed !== null) d += polylinePath(trimmed);
      }
    }
    if (d !== '') {
      inside.push({
        type: 'path',
        d,
        stroke: style.constellations.color,
        strokeWidth: Math.max(0.08, style.constellations.width * lineScale),
        strokeOpacity: style.constellations.opacity,
        lineCap: 'round',
        lineJoin: 'round',
        ...(style.constellations.dash !== undefined && { dash: style.constellations.dash.map((v) => v * lineScale) }),
      });
    }
  }

  // --- estrellas: de las más débiles a las más brillantes
  const OPACITY_STEPS = 6;
  const buckets = new Map<string, { color: string; opacity: number; d: string }>();
  const bright: SceneNode[] = [];
  const glows: SceneNode[] = [];
  for (let i = drawn.length - 1; i >= 0; i -= 1) {
    const item = drawn[i];
    if (item === undefined) continue;
    const { star, point, r } = item;
    const t = magnitudeT(star.magnitude);
    const tClass = style.stars.temperatureTint > 0 ? temperatureClass(star.colorIndex) : 2;
    const color =
      style.stars.temperatureTint > 0
        ? mix(style.stars.color, TEMPERATURE_CLASSES[tClass]?.[1] ?? style.stars.color, style.stars.temperatureTint)
        : style.stars.color;
    if (star.magnitude <= 2.2) {
      if (star.magnitude <= style.stars.glowMagnitude && style.stars.glowOpacity > 0) {
        const id = gid(`glow${glows.length}`);
        const gr = r * 4.2;
        gradients.push({
          id,
          cx: point.x,
          cy: point.y,
          r: gr,
          stops: [
            { offset: 0, color, opacity: style.stars.glowOpacity },
            { offset: 0.35, color, opacity: style.stars.glowOpacity * 0.32 },
            { offset: 1, color, opacity: 0 },
          ],
        });
        glows.push({ type: 'circle', cx: point.x, cy: point.y, r: gr, fill: { gradient: id } });
      }
      bright.push({ type: 'circle', cx: point.x, cy: point.y, r, fill: color });
      boxes.push({ x0: point.x - r * 1.3, y0: point.y - r * 1.3, x1: point.x + r * 1.3, y1: point.y + r * 1.3 });
      continue;
    }
    const step = Math.round(Math.sqrt(t) * OPACITY_STEPS);
    const opacity = style.stars.minOpacity + (1 - style.stars.minOpacity) * (step / OPACITY_STEPS);
    const key = `${tClass}:${step}`;
    let bucket = buckets.get(key);
    if (bucket === undefined) {
      bucket = { color, opacity, d: '' };
      buckets.set(key, bucket);
    }
    bucket.d += circlePath(point.x, point.y, r);
  }
  const starNodes: SceneNode[] = [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, bucket]) => ({ type: 'path', d: bucket.d, fill: bucket.color, fillOpacity: bucket.opacity }));
  inside.push({ type: 'group', id: 'stars', children: [...starNodes, ...glows, ...bright] });

  // --- Sol, Luna y planetas (reservan su lugar antes que los rótulos de constelaciones)
  const bodyLabels: SceneNode[] = [];
  if (elements.moon || elements.planets) {
    const bodies = composeBodies({
      names: input.lex.bodies,
      moon: elements.moon,
      planets: elements.planets,
      sky,
      spec: style.bodies,
      fonts,
      R,
      lineScale,
      project,
      groundAt: (p) => discColorAt(style, Math.hypot(p.x - cx, p.y - cy) / R),
      fits,
      reserve: (box) => boxes.push(box),
      missing,
      idPrefix: gid(''),
    });
    gradients.push(...bodies.gradients);
    if (bodies.symbols.length > 0) inside.push({ type: 'group', id: 'solar-system', children: bodies.symbols });
    bodyLabels.push(...bodies.labels);
  }

  // --- rótulos de constelaciones
  const constellationLabels: string[] = [];
  if (elements.constellationNames) {
    const uppercase = style.labels.uppercase;
    const size = R * (uppercase ? 0.0152 : 0.0215);
    const candidates = sky.constellations
      .filter((c) => c.label !== null && c.visibleFraction >= 0.55 && (!input.compact || c.rank <= 2))
      .sort((a, b) => a.rank - b.rank || (b.label?.altitude ?? 0) - (a.label?.altitude ?? 0));
    for (const c of candidates) {
      if (c.label === null) continue;
      const name = constellationName(input.lex, c);
      const value = uppercase ? name.toLocaleUpperCase('es') : name;
      const width = fonts.measure(value, style.labels.font, size, style.labels.tracking);
      const anchor = project(c.label);
      const offsets: readonly (readonly [number, number])[] = [
        [0, 0],
        [0, -1.7],
        [0, 1.7],
        [-0.35, -1],
        [0.35, 1],
        [0, -3.2],
        [0, 3.2],
      ];
      for (const [dx, dy] of offsets) {
        const x0 = anchor.x - width / 2 + dx * width;
        const baseline = anchor.y + size * 0.35 + dy * size;
        const box: Box = { x0: x0 - size * 0.4, y0: baseline - size * 1.05, x1: x0 + width + size * 0.4, y1: baseline + size * 0.35 };
        if (!fits(box)) continue;
        boxes.push(box);
        labelNodes.push(text(value, style.labels.font, size, x0, baseline, style.labels.color, style.labels.opacity, style.labels.tracking));
        constellationLabels.push(c.id);
        break;
      }
    }
  }

  // --- nombres de las estrellas más brillantes
  if (elements.starNames) {
    const font: FontKey = style.labels.starFont;
    const serif = font.startsWith('serif');
    const size = R * (serif ? 0.0185 : 0.0128);
    const tracking = serif ? 0.02 : 0.08;
    // Los discos de las estrellas que llevan nombre también ocupan lugar: un rótulo no puede caer
    // sobre la estrella vecina.
    const named = drawn.filter(({ star }) => star.magnitude <= 1.6);
    for (const { point, r } of named) boxes.push({ x0: point.x - r, y0: point.y - r, x1: point.x + r, y1: point.y + r });
    const labelled: Point[] = [];
    for (const { star, point, r } of named) {
      const value = input.lex.language === 'en' ? star.name : (star.nameEs ?? star.name);
      if (value === undefined) continue;
      // Las dos componentes de una estrella doble caen en el mismo punto: alcanza con un nombre.
      if (labelled.some((q) => Math.hypot(q.x - point.x, q.y - point.y) < size)) continue;
      const width = fonts.measure(value, font, size, tracking);
      const gap = r + size * 0.45;
      const options: readonly (readonly [number, number])[] = [
        [point.x + gap, point.y + size * 0.32],
        [point.x - gap - width, point.y + size * 0.32],
        [point.x - width / 2, point.y - gap - size * 0.1],
        [point.x - width / 2, point.y + gap + size * 0.8],
      ];
      for (const [x0, baseline] of options) {
        const box: Box = { x0: x0 - size * 0.2, y0: baseline - size * 0.9, x1: x0 + width + size * 0.2, y1: baseline + size * 0.3 };
        if (!fits(box)) continue;
        boxes.push(box);
        labelNodes.push(text(value, font, size, x0, baseline, style.labels.color, Math.min(1, style.labels.opacity + 0.12), tracking));
        labelled.push(point);
        break;
      }
    }
  }
  labelNodes.push(...bodyLabels);
  if (labelNodes.length > 0) inside.push({ type: 'group', id: 'labels', children: labelNodes });

  // --- limbo (horizonte) y puntos cardinales
  const ring = style.ring;
  const ringWidth = Math.max(0.08, ring.width * lineScale);
  const geometry = RING_GEOMETRY[ring.kind];
  const cardinalRadius = R * geometry.cardinals;
  const azimuthDir = (az: number): Point => projectToDisc({ altitude: 0, azimuth: az }, projection);
  if (heart) {
    composeHeartOutline(outside, { style, cx, cy, R, ringWidth });
  } else if (ring.kind !== 'none') {
    outside.push({ type: 'circle', cx, cy, r: R, stroke: ring.color, strokeWidth: ring.kind === 'hairline' ? Math.max(0.08, ringWidth * 0.5) : ringWidth });
  }
  if (!heart && ring.kind === 'double') {
    outside.push({ type: 'circle', cx, cy, r: R * 1.022, stroke: ring.color, strokeWidth: Math.max(0.08, ringWidth * 0.5), strokeOpacity: 0.75 });
  }
  if (!heart && needsAddedMarks(style, elements)) {
    let ticks = '';
    for (let az = 0; az < 360; az += 5) {
      const length = az % 90 === 0 ? 0 : az % 15 === 0 ? ADDED_TICK.major : ADDED_TICK.minor;
      if (length === 0) continue;
      const dir = azimuthDir(az);
      ticks += linePath(cx + R * 1.004 * dir.x, cy + R * 1.004 * dir.y, cx + R * (1.004 + length) * dir.x, cy + R * (1.004 + length) * dir.y);
    }
    outside.push({ type: 'path', d: ticks, stroke: ring.kind === 'none' ? style.inkSoft : ring.color, strokeWidth: Math.max(0.08, 0.13 * lineScale), strokeOpacity: 0.8 });
  }
  if (!heart && (ring.kind === 'graduated' || ring.kind === 'compass')) {
    let ticks = '';
    const compass = ring.kind === 'compass';
    for (let az = 0; az < 360; az += compass ? 5 : 1) {
      const length = compass ? (az % 45 === 0 ? 0 : az % 15 === 0 ? 0.03 : 0.018) : az % 10 === 0 ? 0.03 : az % 5 === 0 ? 0.02 : 0.011;
      if (length === 0) continue;
      const dir = azimuthDir(az);
      ticks += linePath(cx + R * dir.x, cy + R * dir.y, cx + R * (1 + length) * dir.x, cy + R * (1 + length) * dir.y);
    }
    outside.push({ type: 'path', d: ticks, stroke: ring.color, strokeWidth: Math.max(0.08, ringWidth * 0.45), strokeOpacity: 0.85 });
    if (compass) {
      outside.push({ type: 'circle', cx, cy, r: R * 1.03, stroke: ring.color, strokeWidth: Math.max(0.08, ringWidth * 0.45), strokeOpacity: 0.85 });
      // Rosa de 8 rumbos: puntas finas hacia afuera (las de los cardinales, más largas).
      let points = '';
      for (let az = 0; az < 360; az += 45) {
        const dir = azimuthDir(az);
        const normal = { x: -dir.y, y: dir.x };
        const tip = az % 90 === 0 ? 1.052 : 1.044;
        const half = R * (az % 90 === 0 ? 0.008 : 0.006);
        const base = R * 1.004;
        points +=
          `M${(cx + base * dir.x + half * normal.x).toFixed(3)} ${(cy + base * dir.y + half * normal.y).toFixed(3)}` +
          `L${(cx + R * tip * dir.x).toFixed(3)} ${(cy + R * tip * dir.y).toFixed(3)}` +
          `L${(cx + base * dir.x - half * normal.x).toFixed(3)} ${(cy + base * dir.y - half * normal.y).toFixed(3)}Z`;
      }
      outside.push({ type: 'path', d: points, fill: ring.color, fillOpacity: 0.9 });
    }
    if (ring.kind === 'graduated' && elements.cardinals) {
      const size = R * 0.017;
      for (let az = 30; az < 360; az += 30) {
        if (az % 90 === 0) continue;
        const dir = azimuthDir(az);
        const value = `${az}°`;
        const width = fonts.measure(value, 'mono-400', size);
        outside.push(text(value, 'mono-400', size, cx + cardinalRadius * dir.x - width / 2, cy + cardinalRadius * dir.y + size * 0.35, style.inkSoft, 1));
      }
    }
  }
  if (!heart && ring.kind === 'beaded') {
    let beads = '';
    for (let az = 0; az < 360; az += 3) {
      const dir = azimuthDir(az);
      beads += circlePath(cx + R * 1.018 * dir.x, cy + R * 1.018 * dir.y, Math.max(MIN_PRINT_RADIUS, R * (az % 15 === 0 ? 0.0036 : 0.0022)));
    }
    outside.push({ type: 'path', d: beads, fill: ring.color, fillOpacity: 0.85 });
  }
  if (!heart && ring.kind === 'corona') {
    const outerR = R * 1.32;
    const edge = R / outerR;
    gradients.push({
      id: gid('corona'),
      cx,
      cy,
      r: outerR,
      stops: [
        { offset: edge - 0.002, color: ring.color, opacity: 0 },
        { offset: edge, color: ring.color, opacity: 0.42 },
        { offset: edge + (1 - edge) * 0.12, color: ring.color, opacity: 0.2 },
        { offset: edge + (1 - edge) * 0.4, color: ring.color, opacity: 0.06 },
        { offset: 1, color: ring.color, opacity: 0 },
      ],
    });
    behind.push({ type: 'circle', cx, cy, r: outerR, fill: { gradient: gid('corona') } });
  }
  if (elements.cardinals) {
    const font: FontKey = style.typography.cardinals;
    const size = R * (font.startsWith('serif') ? 0.04 : 0.03);
    const cap = fonts.capHeight(font) * size;
    const marks: readonly (readonly [number, string])[] = [
      [0, 'N'],
      [90, 'E'],
      [180, 'S'],
      [270, input.lex.west],
    ];
    for (const [az, letter] of marks) {
      const dir = azimuthDir(az);
      const width = fonts.measure(letter, font, size);
      // En el corazón, cada letra va pegada al contorno en su dirección (afuera, con el mismo aire).
      const radius = heart ? R * (shapeRadiusAt(shape, Math.atan2(dir.y, dir.x)) + geometry.cardinals - 1) : cardinalRadius;
      outside.push(text(letter, font, size, cx + radius * dir.x - width / 2, cy + radius * dir.y + cap / 2, style.ink, 1));
    }
  }

  return {
    behind,
    nodes: [
      heart ? { type: 'group', id: 'sky', clipPath: { d: heartD }, children: inside } : { type: 'group', id: 'sky', clipCircle: { cx, cy, r: R }, children: inside },
      { type: 'group', id: 'horizon', children: outside },
    ],
    gradients,
    starCount: drawn.length,
    constellationLabels,
    missingGlyphs: [...missing],
  };
}

/** Recorta `gapStart` y `gapEnd` (mm) de los extremos de una polilínea. Null si no queda nada visible. */
function trimPolyline(points: readonly Point[], gapStart: number, gapEnd: number): Point[] | null {
  const lengths: number[] = [0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a === undefined || b === undefined) return null;
    lengths.push((lengths[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths.at(-1) ?? 0;
  const from = gapStart;
  const to = total - gapEnd;
  if (to - from < 0.35) return null;
  const at = (s: number): Point => {
    for (let i = 1; i < points.length; i += 1) {
      const l0 = lengths[i - 1] ?? 0;
      const l1 = lengths[i] ?? 0;
      if (s <= l1 || i === points.length - 1) {
        const a = points[i - 1];
        const b = points[i];
        if (a === undefined || b === undefined) break;
        const k = l1 === l0 ? 0 : (s - l0) / (l1 - l0);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return points[0] ?? { x: 0, y: 0 };
  };
  const out: Point[] = [at(from)];
  for (let i = 1; i < points.length - 1; i += 1) {
    const l = lengths[i] ?? 0;
    const p = points[i];
    if (p !== undefined && l > from && l < to) out.push(p);
  }
  out.push(at(to));
  return out;
}

/**
 * Borde del corazón según el limbo del diseño: `hairline` y `single`, un contorno; `double`, un
 * segundo contorno desplazado (no escalado: el aire es parejo, también en la punta); `beaded`,
 * cuentas a lo largo del contorno. Los limbos circulares (graduado, rosa, corona) no se aplican.
 */
function composeHeartOutline(
  outside: SceneNode[],
  o: { readonly style: PosterStyle; readonly cx: number; readonly cy: number; readonly R: number; readonly ringWidth: number },
): void {
  const { style, cx, cy, R, ringWidth } = o;
  const ring = style.ring;
  if (ring.kind === 'none' || ring.kind === 'corona') return;
  const outline = heartPath(cx, cy, R);
  if (ring.kind === 'beaded') {
    let beads = '';
    for (const p of pointsAlongOutline('heart', cx, cy, R, R * 0.032)) beads += circlePath(p.x, p.y, Math.max(MIN_PRINT_RADIUS, R * 0.0034));
    outside.push({ type: 'path', d: beads, fill: ring.color, fillOpacity: 0.85 });
    return;
  }
  outside.push({ type: 'path', d: outline, stroke: ring.color, strokeWidth: ring.kind === 'hairline' ? Math.max(0.08, ringWidth * 0.5) : ringWidth, lineJoin: 'round' });
  if (ring.kind === 'double') {
    outside.push({ type: 'path', d: offsetOutlinePath('heart', cx, cy, R, R * 0.022), stroke: ring.color, strokeWidth: Math.max(0.08, ringWidth * 0.5), strokeOpacity: 0.75, lineJoin: 'round' });
  }
}

/** Cuánto sobresale el borde del corazón (fracción de R) más allá del contorno. */
export function heartOutlineExtent(style: PosterStyle, elements: Pick<PosterElements, 'cardinals'>): number {
  const ring = style.ring.kind === 'double' ? 0.026 : style.ring.kind === 'none' || style.ring.kind === 'corona' ? 0 : 0.006;
  return elements.cardinals ? ring + 0.085 : ring;
}

/** Trazado del contorno de un cielo (para recortes de composición, p. ej. un cielo que tapa a otro). */
export function skyOutlinePath(shape: SkyShape, cx: number, cy: number, r: number): string {
  if (shape === 'heart') return heartPath(cx, cy, r);
  return `M${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)}Z`;
}
