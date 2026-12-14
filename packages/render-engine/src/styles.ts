import type {
  BackgroundLayer,
  BodiesSpec,
  CompositionSpec,
  DiscFill,
  FrameSpec,
  LabelSpec,
  LayoutKind,
  LineSpec,
  PosterLayers,
  RingSpec,
  StarSpec,
  StyleFamily,
  TitleSpec,
  TypographySpec,
} from './templates/types.ts';
import type { SkyShape } from './compose/shape.ts';
import { CELESTIAL_TEMPLATES } from './templates/catalog/celestial.ts';
import { CLASSIC_TEMPLATES } from './templates/catalog/classic.ts';
import { EDITORIAL_TEMPLATES } from './templates/catalog/editorial.ts';
import { FINE_ART_TEMPLATES } from './templates/catalog/fine-art.ts';
import { HEART_TEMPLATES } from './templates/catalog/heart.ts';
import { ROMANTIC_TEMPLATES } from './templates/catalog/romantic.ts';
import { NEWBORN_TEMPLATES } from './templates/catalog/newborn.ts';
import { PET_TEMPLATES } from './templates/catalog/pets.ts';
import { TWO_SKIES_TEMPLATES } from './templates/catalog/two-skies.ts';
import { applyPalette, type PaletteId } from './templates/palettes.ts';
import { DESIGN_FAMILIES, STYLE_IDS, type FamilySummary, type StyleId, type StyleSummary } from './style-meta.ts';

export { DESIGN_FAMILIES, type FamilySummary, type StyleSummary } from './style-meta.ts';

export type { LayoutKind, PosterLayers, StyleFamily } from './templates/types.ts';

export { STYLE_IDS, type StyleId } from './style-meta.ts';

/**
 * Dirección visual completa del póster (template). Solo decisiones estéticas: ningún
 * parámetro altera qué estrellas hay ni dónde están. Las longitudes relativas usan `u` = 1 %
 * del ancho o `R` = radio del disco.
 */
export interface PosterStyle {
  readonly id: StyleId;
  /** Nombre del diseño (español). */
  readonly name: string;
  /** Una línea: qué lo distingue. */
  readonly summary: string;
  readonly family: StyleFamily;
  /** Descripción breve y emocional para la interfaz. */
  readonly description: string;
  readonly layout: LayoutKind;
  /** Geometría de cada cielo (la decide el layout): círculo o corazón. */
  readonly geometry: SkyShape;
  /** Cuántos cielos (momentos) necesita el diseño. */
  readonly skyCount: 1 | 2;
  readonly composition: CompositionSpec;
  readonly paper: string;
  readonly disc: DiscFill;
  readonly ink: string;
  readonly inkSoft: string;
  readonly accent: string;
  readonly background: readonly BackgroundLayer[];
  readonly frame: FrameSpec | null;
  readonly ring: RingSpec;
  readonly stars: StarSpec;
  readonly constellations: LineSpec;
  readonly labels: LabelSpec;
  /** Color de las isofotas y opacidad de cada una de las 5 capas apiladas. */
  readonly milkyWay: { readonly color: string; readonly opacity: number };
  readonly grid: { readonly color: string; readonly opacity: number };
  readonly ecliptic: LineSpec;
  readonly bodies: BodiesSpec;
  readonly title: TitleSpec;
  readonly typography: TypographySpec;
  readonly layers: PosterLayers;
}

export const POSTER_STYLES: Readonly<Record<StyleId, PosterStyle>> = {
  ...CLASSIC_TEMPLATES,
  ...CELESTIAL_TEMPLATES,
  ...EDITORIAL_TEMPLATES,
  ...ROMANTIC_TEMPLATES,
  ...FINE_ART_TEMPLATES,
  ...HEART_TEMPLATES,
  ...TWO_SKIES_TEMPLATES,
  ...NEWBORN_TEMPLATES,
  ...PET_TEMPLATES,
};

/** Ids de los diseños de la familia Nacimiento (los que dibujan la ficha del bebé). */
export const NEWBORN_STYLE_IDS: readonly StyleId[] = STYLE_IDS.filter((id) => POSTER_STYLES[id].family === 'newborn');

/** El diseño con la paleta pedida (o tal cual, sin paleta). */
export function paletteStyle(styleId: StyleId, paletteId?: PaletteId): PosterStyle {
  const style = POSTER_STYLES[styleId];
  return paletteId === undefined ? style : applyPalette(style, paletteId);
}

/**
 * Familias de los diseños de un cielo (las que lista `STYLE_CATALOG`). Las de dos cielos están en
 * `DESIGN_FAMILIES`: necesitan un segundo momento que el configurador tiene que pedir.
 */
export const STYLE_FAMILIES: readonly FamilySummary[] = DESIGN_FAMILIES.filter((f) => f.skies === 1);

/** Todos los diseños (uno y dos cielos), en el orden de `STYLE_IDS`. */
export const DESIGN_CATALOG: readonly StyleSummary[] = STYLE_IDS.map((id) => {
  const style = POSTER_STYLES[id];
  const disc = typeof style.disc === 'string' ? style.disc : style.disc.inner;
  const v = Number.parseInt(style.paper.slice(1), 16);
  const lum = (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255;
  return {
    id,
    name: style.name,
    family: style.family,
    summary: style.summary,
    description: style.description,
    swatches: { paper: style.paper, disc, ink: style.ink, accent: style.accent },
    dark: lum < 0.45,
    skies: style.skyCount,
    geometry: style.geometry,
  };
});

/**
 * Diseños de un cielo: los que se eligen con un solo momento. Es lo que lista hoy el configurador;
 * los de dos cielos se agregan cuando el configurador pide el segundo momento (`DESIGN_CATALOG`).
 */
export const STYLE_CATALOG: readonly StyleSummary[] = DESIGN_CATALOG.filter((s) => s.skies === 1);

/** Cantidad total de diseños (para los textos públicos: nunca un número fijo). */
export const DESIGN_COUNT = DESIGN_CATALOG.length;

/** Ids de los diseños que piden dos cielos. */
export const TWO_SKY_STYLE_IDS: readonly StyleId[] = DESIGN_CATALOG.filter((s) => s.skies === 2).map((s) => s.id);

export function stylesByFamily(family: StyleFamily): readonly StyleSummary[] {
  return DESIGN_CATALOG.filter((s) => s.family === family);
}

/**
 * Tipografías con las que el diseño dibuja cada texto del cliente, en mayúsculas o no. Sirve
 * para validar en la frontera que todos los caracteres tengan glifo.
 */
export function styleTextFonts(styleId: StyleId): {
  readonly title: { readonly font: TitleSpec['font']; readonly uppercase: boolean };
  readonly dedication: { readonly font: TitleSpec['font']; readonly uppercase: boolean };
  readonly place: { readonly font: TitleSpec['font']; readonly uppercase: boolean };
} {
  const style = POSTER_STYLES[styleId];
  return {
    title: { font: style.title.font, uppercase: style.title.uppercase },
    dedication: { font: style.typography.dedication.font, uppercase: false },
    place: { font: style.typography.place.font, uppercase: true },
  };
}
