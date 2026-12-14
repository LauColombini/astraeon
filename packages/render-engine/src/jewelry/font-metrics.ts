import type { FontKey, FontLibrary } from '../fonts.ts';
import { flattenPath } from './geometry.ts';

/**
 * Grosor mínimo del trazo de una tipografía, en em, medido sobre sus contornos: corridas
 * horizontales por el medio de astas (l, o, n, H) y verticales por el centro de o, e y la barra de
 * la H (los trazos finos de una serif). Es una estimación geométrica para advertir si el texto queda
 * por debajo de la línea mínima del perfil; no reemplaza la prueba física.
 */
const cache = new WeakMap<FontLibrary, Map<FontKey, number>>();

function runs(contours: readonly (readonly { x: number; y: number }[])[], axis: 'h' | 'v', at: number): number[] {
  const hits: number[] = [];
  for (const c of contours) {
    for (let i = 0; i < c.length; i += 1) {
      const a = c[i];
      const b = c[(i + 1) % c.length];
      if (a === undefined || b === undefined) continue;
      const [a1, a2, b1, b2] = axis === 'h' ? [a.y, a.x, b.y, b.x] : [a.x, a.y, b.x, b.y];
      if (a1 > at !== b1 > at) hits.push(a2 + ((at - a1) * (b2 - a2)) / (b1 - a1));
    }
  }
  hits.sort((p, q) => p - q);
  const out: number[] = [];
  for (let k = 0; k + 1 < hits.length; k += 2) out.push((hits[k + 1] ?? 0) - (hits[k] ?? 0));
  return out;
}

export function fontMinStroke(fonts: FontLibrary, key: FontKey): number {
  let perFont = cache.get(fonts);
  if (perFont === undefined) {
    perFont = new Map();
    cache.set(fonts, perFont);
  }
  const known = perFont.get(key);
  if (known !== undefined) return known;
  const size = 100;
  const cap = fonts.capHeight(key) * size;
  const measures: number[] = [];
  for (const glyph of ['l', 'H', 'n', 'o', 'e']) {
    const run = fonts.layout(glyph, key, size, 0, 0);
    if (run.d === '') continue;
    const contours = flattenPath(run.d, 0.01);
    const ys = contours.flat().map((p) => p.y);
    const xs = contours.flat().map((p) => p.x);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    // Astas: corrida horizontal a media altura.
    measures.push(...runs(contours, 'h', (top + bottom) / 2));
    // Trazos horizontales (barra de la H, arcos de o/e): corrida vertical por el centro.
    if (glyph !== 'l' && glyph !== 'n') measures.push(...runs(contours, 'v', (left + right) / 2));
  }
  const positive = measures.filter((m) => m > 0.2);
  const value = positive.length === 0 ? cap * 0.1 : Math.min(...positive);
  const em = value / size;
  perFont.set(key, em);
  return em;
}
