/** Utilidades para construir datos de trazado SVG con precisión fija (micras). */

export const n = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

const n2 = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  const text = String(rounded);
  return text.startsWith('0.') ? text.slice(1) : text.startsWith('-0.') ? `-${text.slice(2)}` : text;
};

/**
 * Círculo como subtrazado (dos arcos relativos, precisión de 10 micras). Permite agrupar
 * miles de discos en un único path compacto.
 */
export function circlePath(cx: number, cy: number, r: number): string {
  const radius = n2(r);
  const diameter = Math.round(r * 100) / 50;
  return `M${n2(cx - r)} ${n2(cy)}a${radius} ${radius} 0 1 0 ${n2(diameter)} 0a${radius} ${radius} 0 1 0 ${n2(-diameter)} 0z`;
}

export function polylinePath(points: readonly { readonly x: number; readonly y: number }[]): string {
  let d = '';
  points.forEach((p, i) => {
    d += `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`;
  });
  return d;
}

export function linePath(x1: number, y1: number, x2: number, y2: number): string {
  return `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
}

/** Transformación afín 2D: [a, b, c, d, e, f] con x' = a x + c y + e, y' = b x + d y + f. */
export type Affine = readonly [number, number, number, number, number, number];
