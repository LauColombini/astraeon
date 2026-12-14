import { boundsOf, circlePolygon, distanceToSegment, flattenPath, insidePolygonWithin, pointInPolygon, polygonArea, polylineLength, segmentDistance } from './geometry.ts';
import { buildPiece, zoneDistance } from './piece.ts';
import { JEWELRY_RENDERER_VERSION } from './profiles.ts';
import type { EngraveElement, JewelryDesign, JewelryIssue, JewelryIssueCode, JewelrySide, JewelryValidation, ManufacturingProfile, PieceFace, Point } from './types.ts';

/**
 * Validación geométrica independiente del compositor: vuelve a medir la geometría que se va a
 * fabricar contra el perfil. Errores = bloqueantes (no se exporta para fabricar); advertencias =
 * se puede fabricar pero alguien tiene que mirarlo.
 */

const EPS = 1e-4;

/** Primitiva para medir separaciones: disco, polilínea con medio ancho, o contornos rellenos. */
interface Shape {
  readonly element: number;
  readonly kind: 'disc' | 'stroke' | 'fill';
  readonly points: readonly Point[];
  readonly closed: boolean;
  /** Radio del disco o medio ancho del trazo. */
  readonly half: number;
  readonly box: { x0: number; y0: number; x1: number; y1: number };
}

function shapesOf(element: EngraveElement, index: number): Shape[] {
  const withBox = (s: Omit<Shape, 'box'>): Shape => {
    const b = boundsOf(s.points);
    return { ...s, box: { x0: b.x0 - s.half, y0: b.y0 - s.half, x1: b.x1 + s.half, y1: b.y1 + s.half } };
  };
  switch (element.kind) {
    case 'dot':
      return [withBox({ element: index, kind: 'disc', points: [{ x: element.cx, y: element.cy }], closed: false, half: element.r })];
    case 'line':
      return [withBox({ element: index, kind: 'stroke', points: element.points, closed: element.closed, half: element.width / 2 })];
    case 'ring':
      return [withBox({ element: index, kind: 'stroke', points: circlePolygon(element.cx, element.cy, element.r, Math.max(48, Math.ceil(element.r * 40))), closed: true, half: element.width / 2 })];
    case 'area':
      return flattenPath(element.d, 0.01).map((c) => withBox({ element: index, kind: 'fill', points: c, closed: true, half: 0 }));
  }
}

function segmentsOf(s: Shape): [Point, Point][] {
  const out: [Point, Point][] = [];
  const n = s.points.length;
  const last = s.closed ? n : n - 1;
  for (let i = 0; i < last; i += 1) {
    const a = s.points[i];
    const b = s.points[(i + 1) % n];
    if (a !== undefined && b !== undefined) out.push([a, b]);
  }
  return out;
}

/** Distancia borde a borde entre dos primitivas (negativa si se superponen). */
function gapBetween(a: Shape, b: Shape): { gap: number; crossing: boolean; at: Point } {
  if (a.kind === 'disc' && b.kind === 'disc') {
    const p = a.points[0] ?? { x: 0, y: 0 };
    const q = b.points[0] ?? { x: 0, y: 0 };
    return { gap: Math.hypot(p.x - q.x, p.y - q.y) - a.half - b.half, crossing: false, at: p };
  }
  if (a.kind === 'disc' || b.kind === 'disc') {
    const disc = a.kind === 'disc' ? a : b;
    const other = a.kind === 'disc' ? b : a;
    const p = disc.points[0] ?? { x: 0, y: 0 };
    let best = Infinity;
    for (const [s0, s1] of segmentsOf(other)) best = Math.min(best, distanceToSegment(p.x, p.y, s0, s1));
    if (other.points.length === 1) {
      const q = other.points[0] ?? p;
      best = Math.hypot(p.x - q.x, p.y - q.y);
    }
    const inside = other.kind === 'fill' && pointInPolygon(other.points, p.x, p.y);
    return { gap: inside ? -disc.half : best - disc.half - other.half, crossing: false, at: p };
  }
  let best = Infinity;
  let crossing = false;
  let at: Point = a.points[0] ?? { x: 0, y: 0 };
  for (const [a0, a1] of segmentsOf(a)) {
    for (const [b0, b1] of segmentsOf(b)) {
      const d = segmentDistance(a0, a1, b0, b1);
      if (d < best) {
        best = d;
        at = a0;
        if (d === 0) crossing = true;
      }
    }
  }
  return { gap: best - a.half - b.half, crossing, at };
}

function boxesNear(a: Shape['box'], b: Shape['box'], margin: number): boolean {
  return a.x0 - margin < b.x1 && a.x1 + margin > b.x0 && a.y0 - margin < b.y1 && a.y1 + margin > b.y0;
}

/** Valida una cara contra el perfil y la geometría física de esa cara. */
export function validateFace(engrave: readonly EngraveElement[], face: PieceFace, profile: ManufacturingProfile, side: JewelrySide, engraveAreaMm2: number): JewelryIssue[] {
  const e = profile.engraving;
  const issues: JewelryIssue[] = [];
  const seen = new Set<string>();
  const add = (code: JewelryIssueCode, severity: 'error' | 'warning', message: string, extra: Partial<JewelryIssue> = {}): void => {
    // Una entrada por código y elemento basta; se cuentan las repeticiones en el mensaje agregado.
    issues.push({ code, severity, side, message, ...extra });
    seen.add(code);
  };

  if (engrave.length === 0) add('EMPTY_FACE', 'warning', 'La cara no tiene nada para grabar.');

  // --- números y geometría degenerada
  const finite = (...values: number[]): boolean => values.every((v) => Number.isFinite(v));
  const shapes: Shape[] = [];
  engrave.forEach((el, index) => {
    let ok = true;
    switch (el.kind) {
      case 'dot':
        ok = finite(el.cx, el.cy, el.r);
        if (ok && el.r <= 0) add('INVALID_GEOMETRY', 'error', 'Punto de radio nulo.', { at: { x: el.cx, y: el.cy } });
        break;
      case 'ring':
        ok = finite(el.cx, el.cy, el.r, el.width);
        if (ok && (el.r <= 0 || el.width <= 0)) add('INVALID_GEOMETRY', 'error', 'Anillo de radio o ancho nulo.');
        break;
      case 'line':
        ok = finite(el.width, ...el.points.flatMap((p) => [p.x, p.y]));
        if (ok && (el.points.length < 2 || polylineLength(el.points, el.closed) <= 0)) add('INVALID_GEOMETRY', 'error', 'Línea sin largo.');
        break;
      case 'area': {
        let contours: Point[][];
        try {
          contours = flattenPath(el.d, 0.01);
        } catch {
          add('INVALID_GEOMETRY', 'error', 'Trazado con comandos no admitidos.');
          return;
        }
        ok = contours.every((c) => c.every((p) => finite(p.x, p.y)));
        if (ok && contours.every((c) => c.length < 3)) add('INVALID_GEOMETRY', 'error', 'Superficie sin contorno.');
        break;
      }
    }
    if (!ok) {
      add('NON_FINITE', 'error', 'La geometría tiene coordenadas no numéricas (NaN o infinito).');
      return;
    }
    shapes.push(...shapesOf(el, index));
  });
  if (seen.has('NON_FINITE')) return issues;

  // --- mínimos del perfil
  let tooSmall = 0;
  let tooThin = 0;
  let tooShort = 0;
  for (const el of engrave) {
    if (el.kind === 'dot' && 2 * el.r < e.minDotDiameter - EPS) tooSmall += 1;
    if ((el.kind === 'line' || el.kind === 'ring') && el.width < e.minLineWidth - EPS) tooThin += 1;
    if (el.kind === 'line' && !el.closed && polylineLength(el.points) < e.minSegmentLength - EPS) tooShort += 1;
    if (el.kind === 'area' && el.text !== undefined) {
      if (el.text.capHeight < e.minTextHeight - EPS) {
        add('TEXT_TOO_SMALL', 'error', `Texto de ${el.text.capHeight.toFixed(2)} mm de altura: el mínimo legible es ${e.minTextHeight} mm.`, { value: el.text.capHeight, limit: e.minTextHeight });
      }
      if (el.text.minStroke > 0 && el.text.minStroke < e.minLineWidth - EPS) {
        add('TEXT_STROKE_THIN', 'warning', `El trazo más fino de la tipografía (${el.text.font}) queda en ~${el.text.minStroke.toFixed(3)} mm, bajo la línea mínima.`, { value: el.text.minStroke, limit: e.minLineWidth });
      }
    }
  }
  if (tooSmall > 0) add('DOT_TOO_SMALL', 'error', `${tooSmall} punto(s) bajo el diámetro mínimo de ${e.minDotDiameter} mm.`, { value: tooSmall, limit: e.minDotDiameter });
  if (tooThin > 0) add('LINE_TOO_THIN', 'error', `${tooThin} línea(s) más finas que ${e.minLineWidth} mm.`, { value: tooThin, limit: e.minLineWidth });
  if (tooShort > 0) add('SEGMENT_TOO_SHORT', 'warning', `${tooShort} tramo(s) más cortos que ${e.minSegmentLength} mm.`, { value: tooShort, limit: e.minSegmentLength });

  // --- área útil y zonas prohibidas (muestreo cada 0,1 mm sobre trazos y contornos)
  let outside = 0;
  let forbidden = 0;
  let firstOutside: Point | undefined;
  for (const s of shapes) {
    const samples: Point[] = [];
    if (s.kind === 'disc') samples.push(...(s.points[0] === undefined ? [] : circlePolygon(s.points[0].x, s.points[0].y, s.half, 16)));
    else {
      for (const [a, b] of segmentsOf(s)) {
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.1));
        for (let k = 0; k < steps; k += 1) samples.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
      }
      const lastPoint = s.points.at(-1);
      if (lastPoint !== undefined) samples.push(lastPoint);
    }
    const reach = s.kind === 'disc' ? 0 : s.half;
    if (!samples.every((p) => insidePolygonWithin(face.engraveArea, p.x, p.y, reach - EPS))) {
      outside += 1;
      firstOutside ??= samples[0];
    }
    if (!samples.every((p) => face.zones.every((z) => zoneDistance(z.shape, p.x, p.y) >= reach - EPS))) forbidden += 1;
  }
  if (outside > 0) add('OUT_OF_AREA', 'error', `${outside} detalle(s) fuera del área grabable (margen de ${e.safetyMargin} mm).`, { value: outside, ...(firstOutside !== undefined && { at: firstOutside }) });
  if (forbidden > 0) add('IN_FORBIDDEN_ZONE', 'error', `${forbidden} detalle(s) dentro de una zona no grabable (argolla, sujeción).`, { value: forbidden });

  // --- separaciones entre elementos distintos
  let close = 0;
  let closeLines = 0;
  let crossings = 0;
  let worst = Infinity;
  let worstAt: Point | undefined;
  const reachMax = e.minSpacing + 1;
  const sorted = [...shapes].sort((a, b) => a.box.x0 - b.box.x0);
  for (let i = 0; i < sorted.length; i += 1) {
    const a = sorted[i];
    if (a === undefined) continue;
    for (let j = i + 1; j < sorted.length; j += 1) {
      const b = sorted[j];
      if (b === undefined) continue;
      if (b.box.x0 > a.box.x1 + reachMax) break;
      if (a.element === b.element || !boxesNear(a.box, b.box, e.minSpacing)) continue;
      const { gap, crossing, at } = gapBetween(a, b);
      if (gap >= e.minSpacing - EPS) continue;
      const strokesOnly = a.kind === 'stroke' && b.kind === 'stroke';
      if (strokesOnly) {
        if (crossing) crossings += 1;
        else closeLines += 1;
        continue;
      }
      close += 1;
      if (gap < worst) {
        worst = gap;
        worstAt = at;
      }
    }
  }
  if (close > 0) {
    add('SPACING_TOO_SMALL', 'error', `${close} par(es) de detalles a menos de ${e.minSpacing} mm (el peor, ${worst.toFixed(3)} mm).`, { value: worst, limit: e.minSpacing, ...(worstAt !== undefined && { at: worstAt }) });
  }
  if (closeLines > 0) add('SPACING_TOO_SMALL', 'warning', `${closeLines} par(es) de líneas a menos de ${e.minSpacing} mm (se marcarían juntas).`, { value: closeLines, limit: e.minSpacing });
  if (crossings > 0) add('LINES_CROSS', 'warning', `${crossings} cruce(s) de líneas: el cruce se marca dos veces.`, { value: crossings });

  // --- densidad: cobertura total, por celda de 2 × 2 mm y detalles por cm²
  let covered = 0;
  const cells = new Map<string, number>();
  const deposit = (x: number, y: number, amount: number): void => {
    const key = `${Math.floor(x / 2)}:${Math.floor(y / 2)}`;
    cells.set(key, (cells.get(key) ?? 0) + amount);
  };
  for (const el of engrave) {
    if (el.kind === 'dot') {
      const a = Math.PI * el.r * el.r;
      covered += a;
      deposit(el.cx, el.cy, a);
    } else if (el.kind === 'line' || el.kind === 'ring') {
      const pts = el.kind === 'ring' ? circlePolygon(el.cx, el.cy, el.r, Math.max(48, Math.ceil(el.r * 40))) : el.points;
      const closed = el.kind === 'ring' || el.closed;
      for (let i = 0; i < (closed ? pts.length : pts.length - 1); i += 1) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        if (p === undefined || q === undefined) continue;
        const len = Math.hypot(q.x - p.x, q.y - p.y);
        covered += len * el.width;
        deposit((p.x + q.x) / 2, (p.y + q.y) / 2, len * el.width);
      }
    } else {
      const contours = flattenPath(el.d, 0.01);
      const b = boundsOf(contours.flat());
      const step = 0.06;
      for (let y = b.y0 + step / 2; y < b.y1; y += step) {
        for (let x = b.x0 + step / 2; x < b.x1; x += step) {
          let inside = false;
          for (const c of contours) if (pointInPolygon(c, x, y)) inside = !inside;
          if (inside) {
            covered += step * step;
            deposit(x, y, step * step);
          }
        }
      }
    }
  }
  const coverage = covered / engraveAreaMm2;
  if (coverage > e.maxCoverage) add('DENSITY_EXCESSIVE', 'error', `Cobertura de ${(coverage * 100).toFixed(1)} %: el máximo es ${(e.maxCoverage * 100).toFixed(0)} %.`, { value: coverage, limit: e.maxCoverage });
  const local = Math.max(0, ...cells.values()) / 4;
  if (local > e.maxLocalCoverage) add('LOCAL_DENSITY_EXCESSIVE', 'error', `Una zona de 2 × 2 mm queda marcada en un ${(local * 100).toFixed(0)} % (máximo ${(e.maxLocalCoverage * 100).toFixed(0)} %).`, { value: local, limit: e.maxLocalCoverage });
  const features = engrave.reduce((s, el) => s + (el.kind === 'area' ? flattenPath(el.d, 0.05).length : 1), 0);
  const perCm2 = features / (engraveAreaMm2 / 100);
  if (perCm2 > e.maxFeaturesPerCm2) add('FEATURE_DENSITY_HIGH', 'warning', `${perCm2.toFixed(0)} detalles por cm² (referencia ${e.maxFeaturesPerCm2}).`, { value: perCm2, limit: e.maxFeaturesPerCm2 });

  return issues;
}

/** Cobertura (área marcada / área útil) de una cara, para informes. */
export function faceCoverage(engrave: readonly EngraveElement[], engraveAreaMm2: number): number {
  let covered = 0;
  for (const el of engrave) {
    if (el.kind === 'dot') covered += Math.PI * el.r * el.r;
    else if (el.kind === 'ring') covered += 2 * Math.PI * el.r * el.width;
    else if (el.kind === 'line') covered += polylineLength(el.points, el.closed) * el.width;
    else covered += Math.abs(flattenPath(el.d, 0.01).reduce((s, c) => s + polygonArea(c), 0));
  }
  return covered / engraveAreaMm2;
}

/** Valida un diseño completo: lo que informó el compositor más la medición geométrica de cada cara. */
export function validateJewelry(design: JewelryDesign): JewelryValidation {
  const issues: JewelryIssue[] = [...design.issues];
  const expected = buildPiece(design.profile);
  const p = design.piece;
  const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
  if (!same(expected.width, p.width) || !same(expected.height, p.height) || !same(expected.skyRadius, p.skyRadius) || !same(design.front.sheet.width, p.width) || !same(design.front.sheet.height, p.height)) {
    issues.push({ code: 'INCONSISTENT_DIMENSIONS', severity: 'error', message: 'Las dimensiones del diseño no coinciden con las del perfil.' });
  }
  if (design.rendererVersion !== JEWELRY_RENDERER_VERSION) {
    issues.push({ code: 'INCONSISTENT_DIMENSIONS', severity: 'warning', message: `El diseño se compuso con el renderer ${design.rendererVersion} (actual ${JEWELRY_RENDERER_VERSION}).` });
  }
  issues.push(...validateFace(design.front.sheet.engrave, expected.front, design.profile, 'front', expected.engraveAreaMm2));
  if (design.back !== null) issues.push(...validateFace(design.back.sheet.engrave, expected.back, design.profile, 'back', expected.engraveAreaMm2));
  const errors = issues.filter((i) => i.severity === 'error');
  const ok = errors.length === 0;
  return {
    ok,
    // Un diseño conceptual o con un perfil provisional se puede revisar y simular, pero no es un
    // archivo certificado para fabricar.
    certified: ok && design.profile.basis === 'physical' && !design.profile.provisional,
    basis: design.profile.basis,
    errors,
    warnings: issues.filter((i) => i.severity === 'warning'),
    rendererVersion: JEWELRY_RENDERER_VERSION,
    profile: { id: design.profile.id, version: design.profile.version },
  };
}
