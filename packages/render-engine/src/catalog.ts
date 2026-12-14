/**
 * Catálogo público del render-engine (`@astraeon/render-engine/catalog`): lo único que la tienda
 * web importa del motor. Nombres, familias, colores de muestra, tamaños, límites de texto, formatos
 * de fecha y qué elementos trae cada diseño. Nada del compositor, los templates, las tipografías ni
 * el SVG: el póster se compone en el servidor y el navegador recibe una imagen protegida (ADR 0022).
 */
import { PALETTE_INFO_LIST, STYLE_INFO_LIST } from './catalog-data.ts';
import { STYLE_IDS, type StyleId, type StyleSummary } from './style-meta.ts';
import { layersToElements, type ElementKey, type PosterElements } from './templates/elements.ts';
import type { PaletteId, PaletteOccasion } from './templates/palettes.ts';
import type { PosterLayers } from './templates/types.ts';

export { formatLength, formatWeight } from './format.ts';
export type { PaletteId, PaletteOccasion } from './templates/palettes.ts';
export { POSTER_SIZES, POSTER_SIZE_IDS, type PosterSize, type PosterSizeId } from './sizes.ts';
export { BODY_NAMES_ES, MOON_PHASE_NAMES_ES, SKY_LIGHT_NAMES_ES, formatCoordinates, formatDotDate, formatLongDate, formatTime } from './format.ts';
export { TEXT_LIMITS } from './compose/text.ts';
export { ELEMENT_KEYS, ELEMENT_PRESETS, layersToElements, type ElementKey, type ElementPreset, type PosterElements } from './templates/elements.ts';
export type { LayoutKind, PosterLayers, StyleFamily } from './templates/types.ts';
export type { SkyShape } from './compose/shape.ts';
export { DESIGN_FAMILIES, STYLE_IDS, type FamilySummary, type StyleId, type StyleSummary } from './style-meta.ts';

/** Resumen de un diseño más lo que trae por defecto (lo mismo que `templateElements`/`elementApplicability`). */
export interface StyleInfo extends StyleSummary {
  /** Elementos que el diseño dibuja si el cliente no toca nada. */
  readonly elements: PosterElements;
  /** Qué elementos tienen efecto en el diseño (p. ej. sin marcas de orientación en un corazón). */
  readonly applicable: Readonly<Record<ElementKey, boolean>>;
  /** Paletas por ocasión que acepta (sin la propia); vacío si el diseño no se recolorea (ADR 0024). */
  readonly palettes: readonly PaletteId[];
  /** La paleta que el diseño ya es (elegirla = no elegir ninguna), si la hay. */
  readonly basePalette: PaletteId | null;
}

/** Colores de muestra de una paleta. */
export interface PaletteSwatches {
  readonly paper: string;
  readonly disc: string;
  readonly ink: string;
  readonly accent: string;
}

/** Ficha pública de una paleta: nombre (un color, nunca un club), ocasión y muestras por tono. */
export interface PaletteInfo {
  readonly id: PaletteId;
  readonly name: string;
  readonly occasion: PaletteOccasion;
  readonly occasionName: string;
  readonly swatches: { readonly dark?: PaletteSwatches; readonly light?: PaletteSwatches };
}

const BY_ID = new Map<StyleId, StyleInfo>(STYLE_INFO_LIST.map((s) => [s.id, s]));

/** Ficha pública de cada diseño, por id. */
export const STYLE_INFO: Readonly<Record<StyleId, StyleInfo>> = Object.fromEntries(
  STYLE_IDS.map((id) => {
    const info = BY_ID.get(id);
    if (info === undefined) throw new Error(`catalog-data.ts desactualizado: falta ${id} (npm run build:catalog)`);
    return [id, info];
  }),
) as Record<StyleId, StyleInfo>; // Completo: el `throw` de arriba garantiza una entrada por cada id.

/** Paletas por ocasión, por id. */
export const PALETTE_INFO: Readonly<Partial<Record<PaletteId, PaletteInfo>>> = Object.fromEntries(PALETTE_INFO_LIST.map((p) => [p.id, p]));

/** Muestras de la paleta en el tono del diseño (oscuro o claro). */
export function paletteSwatches(paletteId: PaletteId, styleId: StyleId): PaletteSwatches | undefined {
  const info = PALETTE_INFO[paletteId];
  return STYLE_INFO[styleId].dark ? (info?.swatches.dark ?? info?.swatches.light) : (info?.swatches.light ?? info?.swatches.dark);
}

/** Todos los diseños (uno y dos cielos), en el orden de `STYLE_IDS`. */
export const DESIGN_CATALOG: readonly StyleSummary[] = STYLE_IDS.map((id) => summaryOf(STYLE_INFO[id]));

function summaryOf(info: StyleInfo): StyleSummary {
  const { elements: _elements, applicable: _applicable, palettes: _palettes, basePalette: _base, ...summary } = info;
  return summary;
}

/** Elementos efectivos (misma regla que `resolveElements`): los del diseño, pisados por `layers` y después por `elements`. */
export function styleElements(styleId: StyleId, layers?: Partial<PosterLayers>, elements?: Partial<PosterElements>): PosterElements {
  return { ...STYLE_INFO[styleId].elements, ...(layers === undefined ? {} : layersToElements(layers)), ...elements };
}
