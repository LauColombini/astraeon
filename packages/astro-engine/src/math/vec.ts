import { DEG, RAD, clamp, normalizeDegrees } from './angles.ts';

export type Vec3 = readonly [x: number, y: number, z: number];

/** Matriz 3x3 en orden de filas: out_i = sum_j m[3*i + j] * v_j. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function normalize(a: Vec3): Vec3 {
  const n = norm(a);
  return [a[0] / n, a[1] / n, a[2] / n];
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scale(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}

export function applyMat3(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/** Vector unitario a partir de longitud/latitud esféricas en grados. */
export function sphericalToUnit(lonDeg: number, latDeg: number): Vec3 {
  const lon = lonDeg * DEG;
  const lat = latDeg * DEG;
  const c = Math.cos(lat);
  return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)];
}

/** Longitud [0,360) y latitud [-90,90] en grados de un vector (no necesariamente unitario). */
export function unitToSpherical(v: Vec3): { lon: number; lat: number } {
  const n = norm(v);
  return {
    lon: normalizeDegrees(Math.atan2(v[1], v[0]) * RAD),
    lat: Math.asin(clamp(v[2] / n, -1, 1)) * RAD,
  };
}

/** Separación angular en radianes entre dos direcciones; estable para ángulos pequeños. */
export function angularSeparation(a: Vec3, b: Vec3): number {
  return Math.atan2(norm(cross(a, b)), dot(a, b));
}

/** Interpolación esférica entre dos vectores unitarios, t en [0, 1]. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const omega = angularSeparation(a, b);
  if (omega < 1e-12) return a;
  const s = Math.sin(omega);
  const ka = Math.sin((1 - t) * omega) / s;
  const kb = Math.sin(t * omega) / s;
  return [ka * a[0] + kb * b[0], ka * a[1] + kb * b[1], ka * a[2] + kb * b[2]];
}
