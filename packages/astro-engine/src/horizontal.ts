import { clamp, DEG, RAD } from './math/angles.ts';
import { angularSeparation, slerp, type Vec3 } from './math/vec.ts';

/** Dirección en coordenadas horizontales. Acimut: 0 = norte, 90 = este. Altura geométrica (sin refracción). */
export interface HorizontalPoint {
  readonly altitude: number;
  readonly azimuth: number;
}

/** Vector unitario horizontal (norte, este, cenit). */
export function horizontalToVector(p: HorizontalPoint): Vec3 {
  const alt = p.altitude * DEG;
  const az = p.azimuth * DEG;
  const c = Math.cos(alt);
  return [c * Math.cos(az), c * Math.sin(az), Math.sin(alt)];
}

export function vectorToHorizontal(v: Vec3): HorizontalPoint {
  const n = Math.hypot(v[0], v[1], v[2]);
  const az = Math.atan2(v[1], v[0]) * RAD;
  return { altitude: Math.asin(clamp(v[2] / n, -1, 1)) * RAD, azimuth: az < 0 ? az + 360 : az };
}

/**
 * Recorta el arco de círculo máximo a-b (menor de 180°) contra el plano de altura mínima.
 * Devuelve null si queda completamente por debajo. Un hemisferio es convexo para arcos
 * menores, por lo que hay a lo sumo un cruce.
 */
export function clipArcToHorizon(a: Vec3, b: Vec3, minAltitude = 0): readonly [Vec3, Vec3] | null {
  const h = Math.sin(minAltitude * DEG);
  const ua = a[2] - h;
  const ub = b[2] - h;
  if (ua < 0 && ub < 0) return null;
  if (ua >= 0 && ub >= 0) return [a, b];
  if (minAltitude !== 0) {
    // Cruce con un círculo menor: bisección sobre el arco (monótono cerca del cruce).
    let lo = 0;
    let hi = 1;
    const loAbove = ua >= 0;
    for (let i = 0; i < 40; i += 1) {
      const mid = (lo + hi) / 2;
      const above = slerp(a, b, mid)[2] - h >= 0;
      if (above === loAbove) lo = mid;
      else hi = mid;
    }
    const cross = slerp(a, b, (lo + hi) / 2);
    return ua >= 0 ? [a, cross] : [cross, b];
  }
  const omega = angularSeparation(a, b);
  // u(t) = 0  <=>  tan(t*omega) = a_z sin(omega) / (a_z cos(omega) - b_z), con t*omega en (0, pi).
  let angle = Math.atan2(a[2] * Math.sin(omega), a[2] * Math.cos(omega) - b[2]);
  if (angle < 0) angle += Math.PI;
  const cross = slerp(a, b, clamp(angle / omega, 0, 1));
  const onHorizon: Vec3 = [cross[0], cross[1], 0];
  return ua >= 0 ? [a, onHorizon] : [onHorizon, b];
}

/**
 * Recorta una polilínea esférica contra el horizonte. Devuelve los tramos visibles, cada uno
 * con sus cruces interpolados sobre el círculo máximo.
 */
export function clipPolylineToHorizon(points: readonly Vec3[], minAltitude = 0): Vec3[][] {
  const result: Vec3[][] = [];
  let current: Vec3[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (a === undefined || b === undefined) continue;
    const clipped = clipArcToHorizon(a, b, minAltitude);
    if (clipped === null) {
      if (current.length > 1) result.push(current);
      current = [];
      continue;
    }
    const [p, q] = clipped;
    if (current.length === 0 || p !== a) {
      if (current.length > 1) result.push(current);
      current = [p];
    }
    current.push(q);
    if (q !== b) {
      result.push(current);
      current = [];
    }
  }
  if (current.length > 1) result.push(current);
  return result;
}

/** Subdivide un arco de círculo máximo en pasos de a lo sumo `maxStepDeg`. Incluye ambos extremos. */
export function subdivideArc(a: Vec3, b: Vec3, maxStepDeg = 2): Vec3[] {
  const omega = angularSeparation(a, b) * RAD;
  const steps = Math.max(1, Math.ceil(omega / maxStepDeg));
  const out: Vec3[] = [a];
  for (let i = 1; i < steps; i += 1) out.push(slerp(a, b, i / steps));
  out.push(b);
  return out;
}
