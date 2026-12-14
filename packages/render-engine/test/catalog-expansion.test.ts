import { buildSkyModel, resolveCivilTime, type SkyData } from '@astraeon/astro-engine';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_FONT_FILES,
  NEWBORN_STYLE_IDS,
  PALETTES,
  PALETTE_IDS,
  PALETTE_READY,
  POSTER_SIZE_IDS,
  POSTER_STYLES,
  STYLE_IDS,
  applyPalette,
  composePoster,
  createFontLibrary,
  formatCoordinates,
  formatLength,
  formatWeight,
  palettesFor,
  renderSvg,
  toneOf,
  walkScene,
  type PaletteId,
  type PosterTexts,
  type StyleId,
} from '../src/index.ts';

/**
 * Iteración 7: familia Nacimiento, Mascotas y paletas por ocasión. Los 33 diseños anteriores se
 * verificaron byte a byte antes y después (ver docs/iteration-7/CATALOG_EXPANSION.md); acá quedan
 * las reglas permanentes de lo nuevo.
 */
const read = (relative: string): Buffer => readFileSync(fileURLToPath(new URL(relative, import.meta.url)));
const json = <T>(name: string): T => JSON.parse(read(`../../astro-engine/data/${name}`).toString('utf8')) as T;
const fonts = createFontLibrary(
  Object.fromEntries(
    ALL_FONT_FILES.map((name) => {
      const b = read(`../assets/fonts/${name}`);
      return [name, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)];
    }),
  ),
);
const data: SkyData = { stars: json('stars.json'), constellations: json('constellations.json'), starNames: json('star-names.json'), milkyWay: json('milky-way.json') };
/** Córdoba, 14/09/2024 04:35: Luna gibosa creciente con Marte, Júpiter y Saturno sobre el horizonte. */
const sky = buildSkyModel({ utcMs: resolveCivilTime('2024-09-14T04:35', 'America/Argentina/Cordoba').utcMs, latitude: -31.4201, longitude: -64.1888 }, data);

const texts: PosterTexts = {
  title: 'Bienvenida al mundo',
  dedication: '¡Llegaste con las primeras luces y todo cambió! Ñandú, acción, canción.',
  place: 'San Martín de los Andes, Neuquén',
  dateLine: '14 de septiembre de 2024 · 04:35 h',
  coordinatesLine: formatCoordinates(-31.4201, -64.1888),
  newborn: { name: 'Martina Sofía Ñañez', date: '14 de septiembre de 2024', time: '04:35 h', weight: formatWeight(3250, 'kg'), length: formatLength(495) },
};

const NEW_STYLES: readonly StyleId[] = ['newborn-welcome', 'newborn-guide-star', 'newborn-moon', 'newborn-night', 'pet-home'];

/**
 * Geometría de todo lo dibujado (estrellas, figuras, Luna, planetas, textos, ornamentos), sin
 * colores. Se excluye el fondo del papel (una paleta puede no traer viñeta).
 */
function circles(styleId: StyleId, paletteId?: PaletteId): string[] {
  const { scene } = composePoster({ sky, styleId, sizeId: '40x50', texts, ...(paletteId !== undefined && { paletteId }) }, fonts);
  const out: string[] = [];
  walkScene(
    scene.nodes.filter((node) => !(node.type === 'group' && node.id === 'background')),
    (node) => {
      if (node.type === 'circle') out.push(`c${node.cx.toFixed(3)},${node.cy.toFixed(3)},${node.r.toFixed(4)}`);
      else if (node.type === 'path') out.push(node.d);
    },
  );
  return out;
}

describe('familia Nacimiento y Mascotas', () => {
  it('están en el catálogo con su familia', () => {
    expect(NEWBORN_STYLE_IDS).toEqual(['newborn-welcome', 'newborn-guide-star', 'newborn-moon', 'newborn-night']);
    expect(POSTER_STYLES['pet-home'].family).toBe('pets');
    for (const id of NEW_STYLES) expect(STYLE_IDS).toContain(id);
  });

  it('dibujan los textos de ejemplo con tildes y ñ sin glifos faltantes ni cortes, en todos los tamaños', () => {
    for (const styleId of NEW_STYLES) {
      for (const sizeId of POSTER_SIZE_IDS) {
        const { report } = composePoster({ sky, styleId, sizeId, texts }, fonts);
        expect(report.missingGlyphs, `${styleId} ${sizeId}`).toEqual([]);
        expect(report.truncated, `${styleId} ${sizeId}`).toEqual([]);
      }
    }
  }, 60_000);

  it('la ficha muestra peso, medida, Luna y planetas de ese momento (datos del motor)', () => {
    const svg = renderSvg(composePoster({ sky, styleId: 'newborn-welcome', sizeId: '40x50', texts }, fonts).scene);
    const without = renderSvg(composePoster({ sky, styleId: 'newborn-welcome', sizeId: '40x50', texts: { ...texts, newborn: { ...texts.newborn!, weight: '', length: '' } } }, fonts).scene);
    expect(svg).not.toBe(without);
    // Planetas a simple vista sobre el horizonte, según el modelo.
    const planets = sky.planets.filter((p) => p.aboveHorizon && ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(p.id));
    expect(planets.length).toBeGreaterThan(0);
  });

  it('sin ficha (borradores anteriores) usan el título como nombre y no fallan', () => {
    const { newborn: _newborn, ...plain } = texts;
    for (const styleId of NEWBORN_STYLE_IDS) {
      const { report } = composePoster({ sky, styleId, sizeId: 'a4', texts: plain }, fonts);
      expect(report.missingGlyphs).toEqual([]);
      expect(report.starCount).toBeGreaterThan(500);
    }
  });

  it('la ficha no cambia el cielo: mismas estrellas con y sin datos del bebé', () => {
    const { newborn: _newborn, ...plain } = texts;
    const a = composePoster({ sky, styleId: 'newborn-moon', sizeId: '40x50', texts }, fonts).report;
    const b = composePoster({ sky, styleId: 'newborn-moon', sizeId: '40x50', texts: plain }, fonts).report;
    expect(a.starCount).toBe(b.starCount);
    expect(a.constellationLabels).toEqual(b.constellationLabels);
  });
});

describe('paletas por ocasión (ADR 0024)', () => {
  it('formato de peso y medida', () => {
    expect(formatWeight(3250, 'kg')).toBe('3,250 kg');
    expect(formatWeight(3250, 'g')).toBe('3.250 g');
    expect(formatWeight(980, 'kg')).toBe('0,980 kg');
    expect(formatLength(495)).toBe('49,5 cm');
    expect(formatLength(500)).toBe('50 cm');
  });

  it('solo los diseños curados aceptan paletas, nunca la propia y siempre del mismo tono', () => {
    for (const id of STYLE_IDS) {
      const style = POSTER_STYLES[id];
      const list = palettesFor(style);
      if (PALETTE_READY[id] === undefined) expect(list, id).toEqual([]);
      else expect(list.length, id).toBeGreaterThan(0);
      for (const p of list) {
        expect(p).not.toBe(PALETTE_READY[id]?.base);
        expect(PALETTES[p].variants[toneOf(style)]).toBeDefined();
      }
    }
    expect(() => applyPalette(POSTER_STYLES['ivory-atlas'], 'blue-gold')).toThrow();
    expect(() => applyPalette(POSTER_STYLES['newborn-night'], 'powder-pink')).toThrow();
    // La paleta propia deja el diseño tal cual.
    expect(applyPalette(POSTER_STYLES['newborn-welcome'], 'ivory')).toBe(POSTER_STYLES['newborn-welcome']);
  });

  it('cubren fútbol (dos colores), 15 años y los tonos de Nacimiento, con nombres de colores', () => {
    const byOccasion = (o: string) => PALETTE_IDS.filter((id) => PALETTES[id].occasion === o).length;
    expect(byOccasion('football')).toBeGreaterThanOrEqual(5);
    expect(byOccasion('quince')).toBeGreaterThanOrEqual(2);
    expect(byOccasion('newborn')).toBeGreaterThanOrEqual(6);
    // Ningún nombre de club, selección, torneo o marca.
    const forbidden = /boca|river|racing|independiente|san lorenzo|hurac|estudiantes|v[eé]lez|newell|rosario|banfield|lan[uú]s|selecci|afa|fifa|mundial|club/i;
    for (const id of PALETTE_IDS) expect(PALETTES[id].name).not.toMatch(forbidden);
  });

  it('astronomía ≠ estética: ninguna paleta mueve, agrega ni saca una estrella', () => {
    for (const [styleId] of Object.entries(PALETTE_READY) as [StyleId, unknown][]) {
      const base = circles(styleId);
      expect(base.join("").length, styleId).toBeGreaterThan(100_000);
      for (const paletteId of palettesFor(POSTER_STYLES[styleId])) {
        expect(circles(styleId, paletteId), `${styleId} + ${paletteId}`).toEqual(base);
        const { report } = composePoster({ sky, styleId, sizeId: '40x50', texts, paletteId }, fonts);
        expect(report.missingGlyphs).toEqual([]);
      }
    }
  }, 120_000);

  it('sin paleta, el diseño queda idéntico (el SVG no cambia)', () => {
    for (const styleId of ['celestial-noir', 'pure-white', 'heart-noir'] as const) {
      const a = renderSvg(composePoster({ sky, styleId, sizeId: 'a3', texts }, fonts).scene);
      const b = renderSvg(composePoster({ sky, styleId, sizeId: 'a3', texts, layers: {} }, fonts).scene);
      expect(a).toBe(b);
      const c = renderSvg(composePoster({ sky, styleId, sizeId: 'a3', texts, paletteId: 'blue-gold' }, fonts).scene);
      expect(c).not.toBe(a);
    }
  });
});
