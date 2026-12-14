/**
 * La fase de la Luna se verifica sobre el dibujo real: se rasteriza solo la porción iluminada
 * y se mide su área (debe ser la fracción iluminada del modelo) y hacia dónde está su centroide
 * (debe apuntar al Sol, proyectado en la misma carta).
 */
import { DEFAULT_PROJECTION, projectToDisc } from '@astraeon/astro-engine';
import { POSTER_STYLES, type SceneNode, type StyleId } from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { describe, expect, it } from 'vitest';
import { buildPoster } from '../src/index.ts';

const CASES = [
  { name: 'creciente, Buenos Aires', local: '2024-12-05T22:00', timeZone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816 },
  { name: 'cuarto creciente, Quito', local: '2025-01-06T21:00', timeZone: 'America/Guayaquil', latitude: -0.1807, longitude: -78.4678 },
  { name: 'gibosa menguante, Buenos Aires', local: '2025-10-10T04:30', timeZone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816 },
  { name: 'gibosa creciente, Madrid', local: '2025-01-09T23:00', timeZone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038 },
] as const;

function findMoon(nodes: readonly SceneNode[]): { lit: string; r: number; cx: number; cy: number } | null {
  for (const node of nodes) {
    if (node.type === 'group') {
      if (node.id === 'solar-system') {
        const lit = node.children.find((c) => c.type === 'path' && c.fill !== undefined && c.d.includes('A'));
        // El disco de sombra es el círculo relleno del mismo centro que el contorno de la Luna.
        // Los anillos de los planetas también son círculos con trazo: el de la Luna es el mayor.
        const outline = node.children
          .filter((c) => c.type === 'circle' && c.stroke !== undefined && c.fill === undefined)
          .sort((a, b) => (b.type === 'circle' ? b.r : 0) - (a.type === 'circle' ? a.r : 0))[0];
        if (lit?.type === 'path' && outline?.type === 'circle') return { lit: lit.d, r: outline.r, cx: outline.cx, cy: outline.cy };
      }
      const inner = findMoon(node.children);
      if (inner !== null) return inner;
    }
  }
  return null;
}

describe('fase de la Luna', () => {
  for (const c of CASES) {
    for (const styleId of ['celestial-noir', 'ivory-atlas', 'contemporary'] as const satisfies readonly StyleId[]) {
      it(`${c.name} · ${styleId}: área = fracción iluminada y limbo hacia el Sol`, () => {
        const { scene, sky, report } = buildPoster({ ...c, placeName: 'x', title: '', dedication: '', styleId, sizeId: '40x50' });
        expect(sky.moon.aboveHorizon).toBe(true);
        const moon = findMoon(scene.nodes);
        expect(moon).not.toBeNull();
        if (moon === null) return;
        const size = 400;
        const scale = size / (4 * moon.r);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${moon.cx - 2 * moon.r} ${moon.cy - 2 * moon.r} ${4 * moon.r} ${4 * moon.r}" width="${size}" height="${size}"><rect x="-1e4" y="-1e4" width="2e4" height="2e4" fill="#000"/><path d="${moon.lit}" fill="#fff"/></svg>`;
        const pixels = new Resvg(svg).render().pixels;
        let area = 0;
        let sx = 0;
        let sy = 0;
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const v = (pixels[(y * size + x) * 4] ?? 0) / 255;
            area += v;
            sx += v * x;
            sy += v * y;
          }
        }
        const discArea = Math.PI * (moon.r * scale) ** 2;
        expect(area / discArea).toBeCloseTo(sky.moon.illuminatedFraction, 1);
        const centroid = { x: sx / area - size / 2, y: sy / area - size / 2 };
        const p = projectToDisc(sky.moon, DEFAULT_PROJECTION);
        const q = projectToDisc(sky.moon.towardSun, DEFAULT_PROJECTION);
        const expected = Math.atan2(q.y - p.y, q.x - p.x);
        const actual = Math.atan2(centroid.y, centroid.x);
        const diff = Math.abs(Math.atan2(Math.sin(actual - expected), Math.cos(actual - expected)));
        expect(diff * (180 / Math.PI)).toBeLessThan(3);
        // La Luna está donde dice el modelo.
        expect(moon.cx).toBeCloseTo(report.disc.cx + report.disc.radius * p.x, 6);
        expect(moon.cy).toBeCloseTo(report.disc.cy + report.disc.radius * p.y, 6);
        // En papel claro la parte iluminada es la más clara (antes se invertía).
        const style = POSTER_STYLES[styleId];
        const luminance = (hex: string): number => {
          const v = Number.parseInt(hex.slice(1), 16);
          return 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
        };
        expect(luminance(style.bodies.moonLight)).toBeGreaterThan(luminance(style.bodies.moonShadow));
      });
    }
  }
});
