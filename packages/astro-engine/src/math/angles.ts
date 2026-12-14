export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
export const ARCSEC_PER_RAD = 206_264.806_247_096_36;

/** Reduce un ángulo en grados al intervalo [0, 360). */
export function normalizeDegrees(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
