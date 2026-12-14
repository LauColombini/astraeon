import { n } from '../path.ts';

/**
 * Geometría de cada cielo. La proyección no cambia nunca: el cielo se dibuja siempre como el disco
 * del horizonte (centro = cenit, radio R) y la geometría es solo una máscara vectorial sobre ese
 * disco (ADR 0017). Por eso toda forma vive DENTRO del círculo del horizonte: lo que muestra es
 * cielo real sobre el horizonte, sin estirar ni mover ninguna estrella.
 */
export type SkyShape = 'circle' | 'heart';

interface Point {
  readonly x: number;
  readonly y: number;
}

type Cubic = readonly [Point, Point, Point, Point];

// ------------------------------------------------------------------ corazón

/**
 * Corazón dibujado con geometría, no a mano alzada: cada lóbulo es un arco de círculo (centro
 * (±0,465; −0,45), radio 0,535) que corta al eje en una hendidura suave; los flancos son cúbicas
 * tangentes al arco que bajan casi rectas y apenas convexas, y la punta se redondea con un radio
 * mínimo (no es un vértice agresivo). Coordenadas de diseño: y hacia abajo, ancho 2.
 */
const LOBE = { a: 0.465, b: -0.45, r: 0.535 } as const;
const DEPARTURE = 0.2; // rad bajo la horizontal donde el flanco deja el lóbulo
const TIP_Y = 0.96;
const TIP_ANGLE = 0.84; // rad: inclinación del flanco al llegar a la punta
const SIDE_PULL = 0.56;
const TIP_PULL = 0.3;
const TIP_ROUND = 0.02;

function arcCubics(cx: number, cy: number, r: number, a0: number, a1: number): Cubic[] {
  const count = Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2));
  const out: Cubic[] = [];
  for (let i = 0; i < count; i += 1) {
    const s = a0 + ((a1 - a0) * i) / count;
    const e = a0 + ((a1 - a0) * (i + 1)) / count;
    const k = (4 / 3) * Math.tan((e - s) / 4);
    const p0 = { x: cx + r * Math.cos(s), y: cy + r * Math.sin(s) };
    const p3 = { x: cx + r * Math.cos(e), y: cy + r * Math.sin(e) };
    out.push([p0, { x: p0.x - k * r * Math.sin(s), y: p0.y + k * r * Math.cos(s) }, { x: p3.x + k * r * Math.sin(e), y: p3.y - k * r * Math.cos(e) }, p3]);
  }
  return out;
}

/** Mitad derecha, de la hendidura a la punta, en coordenadas de diseño. */
function designHalf(tipRound: number): { readonly cubics: Cubic[]; readonly tipControl: Point } {
  const { a, b, r } = LOBE;
  const cleftY = b - Math.sqrt(r * r - a * a);
  let start = Math.atan2(cleftY - b, -a);
  if (start > DEPARTURE) start -= 2 * Math.PI;
  const cubics = arcCubics(a, b, r, start, DEPARTURE);
  const d = { x: a + r * Math.cos(DEPARTURE), y: b + r * Math.sin(DEPARTURE) };
  const tangent = { x: -Math.sin(DEPARTURE), y: Math.cos(DEPARTURE) };
  const tip = { x: tipRound, y: TIP_Y - tipRound * Math.tan(TIP_ANGLE) };
  cubics.push([
    d,
    { x: d.x + tangent.x * SIDE_PULL, y: d.y + tangent.y * SIDE_PULL },
    { x: tip.x + Math.cos(TIP_ANGLE) * TIP_PULL, y: tip.y - Math.sin(TIP_ANGLE) * TIP_PULL },
    tip,
  ]);
  return { cubics, tipControl: { x: 0, y: TIP_Y } };
}

const bezier = (c: Cubic, t: number): Point => {
  const u = 1 - t;
  const [p0, p1, p2, p3] = c;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};

/** Contorno muestreado (sentido horario, en coordenadas de diseño). */
function designPolygon(perCubic: number, tipRound: number): Point[] {
  const { cubics, tipControl } = designHalf(tipRound);
  const right: Point[] = [];
  cubics.forEach((c, i) => {
    for (let k = i === 0 ? 0 : 1; k <= perCubic; k += 1) right.push(bezier(c, k / perCubic));
  });
  const lastRight = right.at(-1) ?? tipControl;
  const tipCurve: Point[] = [];
  for (let k = 1; k < 8; k += 1) {
    const t = k / 8;
    const u = 1 - t;
    tipCurve.push({ x: u * u * lastRight.x + 2 * u * t * tipControl.x + t * t * -lastRight.x, y: u * u * lastRight.y + 2 * u * t * tipControl.y + t * t * lastRight.y });
  }
  const left = [...right].reverse().map((p) => ({ x: -p.x, y: p.y }));
  return [...right, ...tipCurve, ...left.slice(0, -1)];
}

/** Corazón normalizado: contorno, caja y trazado en unidades del radio del horizonte. */
export interface HeartGeometry {
  /** Contorno en unidades de R, centrado en el cenit (sentido horario). */
  readonly unitPolygon: readonly Point[];
  /** Caja en unidades de R respecto del centro del disco. */
  readonly bounds: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  /** Trazado SVG (comandos absolutos, cúbicas) para un disco de centro (cx, cy) y radio R. */
  path(cx: number, cy: number, R: number): string;
}

/**
 * Normalización: el corazón se escala y se traslada para que su círculo mínimo envolvente sea el
 * círculo unitario centrado en el origen (= el horizonte de radio R). Por simetría el centro está
 * sobre el eje; se busca la altura que minimiza la distancia máxima al contorno.
 *
 * `tipRound` redondea la punta (coordenadas de diseño, ancho 2). El póster usa la punta fina; la
 * joyería (pieza física) usa una punta más redondeada, con la misma construcción.
 */
export function heartGeometry(tipRound: number = TIP_ROUND): HeartGeometry {
  const points = designPolygon(64, tipRound);
  const maxDistance = (cy: number): number => Math.max(...points.map((p) => Math.hypot(p.x, p.y - cy)));
  let lo = -1;
  let hi = 1;
  for (let i = 0; i < 80; i += 1) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (maxDistance(m1) < maxDistance(m2)) hi = m2;
    else lo = m1;
  }
  const dy = (lo + hi) / 2;
  const scale = 1 / maxDistance(dy);
  const toUnit = (p: Point): Point => ({ x: p.x * scale, y: (p.y - dy) * scale });
  const unitPolygon = designPolygon(48, tipRound).map(toUnit);
  const xs = unitPolygon.map((p) => p.x);
  const ys = unitPolygon.map((p) => p.y);
  const bounds = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  const half = designHalf(tipRound);
  const path = (cx: number, cy: number, R: number): string => {
    const { cubics, tipControl } = half;
    const P = (p: Point): string => {
      const q = toUnit(p);
      return `${n(cx + q.x * R)} ${n(cy + q.y * R)}`;
    };
    const mirror = (p: Point): Point => ({ x: -p.x, y: p.y });
    const first = cubics[0];
    if (first === undefined) return '';
    let d = `M${P(first[0])}`;
    for (const c of cubics) d += `C${P(c[1])} ${P(c[2])} ${P(c[3])}`;
    const last = cubics.at(-1);
    if (last !== undefined) d += `Q${P(tipControl)} ${P(mirror(last[3]))}`;
    for (const c of [...cubics].reverse()) d += `C${P(mirror(c[2]))} ${P(mirror(c[1]))} ${P(mirror(c[0]))}`;
    return `${d}Z`;
  };
  return { unitPolygon, bounds, path };
}

const POSTER_HEART = heartGeometry();

/** Contorno del corazón en unidades de R, centrado en el cenit (sentido horario). */
const HEART_UNIT_POLYGON: readonly Point[] = POSTER_HEART.unitPolygon;

/** Caja del corazón en unidades de R respecto del centro del disco. */
export const HEART_BOUNDS = POSTER_HEART.bounds;

/** Trazado SVG del corazón (comandos absolutos, cúbicas) para un disco de centro (cx, cy) y radio R. */
export function heartPath(cx: number, cy: number, R: number): string {
  return POSTER_HEART.path(cx, cy, R);
}

// ------------------------------------------------------------------ geometría genérica

/** Contorno de la forma en mm. El círculo se muestrea solo para pruebas de contención y desplazamientos. */
export function shapePolygon(shape: SkyShape, cx: number, cy: number, R: number): Point[] {
  if (shape === 'heart') return HEART_UNIT_POLYGON.map((p) => ({ x: cx + p.x * R, y: cy + p.y * R }));
  const out: Point[] = [];
  for (let i = 0; i < 180; i += 1) {
    const a = (i / 180) * 2 * Math.PI;
    out.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
  }
  return out;
}

function pointInPolygon(points: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    if (a === undefined || b === undefined) continue;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distanceToPolygon(points: readonly Point[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    if (a === undefined || b === undefined) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
  }
  return best;
}

/**
 * Prueba de contención con margen: el punto está dentro de la forma y a más de `inset` mm del
 * borde. Para el círculo es exacta; para el corazón usa el contorno muestreado.
 */
export function shapeContains(shape: SkyShape, cx: number, cy: number, R: number): (x: number, y: number, inset: number) => boolean {
  if (shape === 'circle') return (x, y, inset) => Math.hypot(x - cx, y - cy) <= R - inset;
  const polygon = shapePolygon(shape, cx, cy, R);
  return (x, y, inset) => pointInPolygon(polygon, x, y) && (inset <= 0 || distanceToPolygon(polygon, x, y) >= inset);
}

/** Prueba inversa: el punto está fuera de la forma y a más de `clearance` mm de su borde. */
export function shapeOutside(shape: SkyShape, cx: number, cy: number, R: number): (x: number, y: number, clearance: number) => boolean {
  if (shape === 'circle') return (x, y, clearance) => Math.hypot(x - cx, y - cy) > R + clearance;
  const polygon = shapePolygon(shape, cx, cy, R);
  return (x, y, clearance) => !pointInPolygon(polygon, x, y) && distanceToPolygon(polygon, x, y) > clearance;
}

/** Distancia (en unidades de R) del centro al borde de la forma en la dirección `angle` (rad, en la página). */
export function shapeRadiusAt(shape: SkyShape, angle: number): number {
  if (shape === 'circle') return 1;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = 0;
  const points = HEART_UNIT_POLYGON;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    if (a === undefined || b === undefined) continue;
    // Intersección del rayo (t·d) con el segmento a + s·(b − a).
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const det = dx * -ey - dy * -ex;
    if (Math.abs(det) < 1e-12) continue;
    const t = (a.x * -ey - a.y * -ex) / det;
    const s = (dx * a.y - dy * a.x) / det;
    if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
  }
  return best;
}

/**
 * Contorno desplazado `offset` mm hacia afuera (positivo) o adentro, como polilínea cerrada. Sirve
 * para el doble filete del corazón: escalar la forma no da un espacio parejo (la punta se aleja más).
 */
export function offsetOutlinePath(shape: SkyShape, cx: number, cy: number, R: number, offset: number): string {
  const points = shapePolygon(shape, cx, cy, R);
  const count = points.length;
  const shifted: Point[] = [];
  points.forEach((p, i) => {
    const prev = points[(i - 1 + count) % count] ?? p;
    const next = points[(i + 1) % count] ?? p;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Sentido horario con y hacia abajo: la normal exterior es (ty, −tx) / |t|.
    shifted.push({ x: p.x + (ty / len) * offset, y: p.y + (-tx / len) * offset });
  });
  // En una esquina cóncava (la hendidura del corazón) las normales se cruzan y el desplazamiento
  // forma un bucle: sus puntos quedan más cerca del contorno que el desplazamiento y se descartan.
  // Las dos ramas se cierran en su intersección (la nueva hendidura queda en punta, como la original).
  const valid = shifted.map((p) => distanceToPolygon(points, p.x, p.y) >= Math.abs(offset) * 0.97);
  const out: Point[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = shifted[i];
    if (p === undefined || valid[i] !== true) continue;
    out.push(p);
    const next = (i + 1) % count;
    if (valid[next] === true) continue;
    let j = next;
    while (valid[j] !== true && j !== i) j = (j + 1) % count;
    const a0 = shifted[(i - 1 + count) % count];
    const b0 = shifted[j];
    const b1 = shifted[(j + 1) % count];
    if (a0 === undefined || b0 === undefined || b1 === undefined) continue;
    const hit = intersectLines(a0, p, b0, b1);
    if (hit !== null) out.push(hit);
  }
  return `${out.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('')}Z`;
}

function intersectLines(a0: Point, a1: Point, b0: Point, b1: Point): Point | null {
  const d1x = a1.x - a0.x;
  const d1y = a1.y - a0.y;
  const d2x = b1.x - b0.x;
  const d2y = b1.y - b0.y;
  const det = d1x * d2y - d1y * d2x;
  if (Math.abs(det) < 1e-12) return null;
  const t = ((b0.x - a0.x) * d2y - (b0.y - a0.y) * d2x) / det;
  return { x: a0.x + t * d1x, y: a0.y + t * d1y };
}

/** Puntos equiespaciados por longitud de arco sobre el contorno (para cuentas a lo largo del borde). */
export function pointsAlongOutline(shape: SkyShape, cx: number, cy: number, R: number, spacing: number): Point[] {
  const points = shapePolygon(shape, cx, cy, R);
  const closed = [...points, points[0] ?? { x: cx, y: cy }];
  const out: Point[] = [];
  let carry = 0;
  for (let i = 1; i < closed.length; i += 1) {
    const a = closed[i - 1];
    const b = closed[i];
    if (a === undefined || b === undefined) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let s = carry;
    while (s <= len) {
      out.push({ x: a.x + ((b.x - a.x) * s) / len, y: a.y + ((b.y - a.y) * s) / len });
      s += spacing;
    }
    carry = s - len;
  }
  return out;
}
