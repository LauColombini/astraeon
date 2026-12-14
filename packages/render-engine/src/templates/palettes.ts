import { isDark, mix } from '../color.ts';
import type { StyleId } from '../style-meta.ts';
import type { PosterStyle } from '../styles.ts';
import type { BackgroundLayer, DiscFill } from './types.ts';

/**
 * Paletas por ocasión (iteración 7, ADR 0024). Una paleta recolorea un diseño existente: papel,
 * disco, tinta, estrellas, figuras, limbo y marco. No toca la composición, la tipografía ni el
 * tamaño de nada, y mucho menos el cielo: las mismas estrellas en el mismo lugar, en otros colores.
 *
 * Cada paleta trae una variante para diseños de disco oscuro y/o una para disco claro: el tratamiento
 * de las estrellas (halo o tinta) depende de eso y es parte del diseño, así que una paleta nunca
 * convierte un cielo oscuro en uno claro. Solo se ofrece en los diseños curados para recibirla
 * (`PALETTE_READY`): el resto sigue con sus colores de siempre.
 *
 * Nombres: colores, nunca clubes, selecciones ni marcas.
 */

export const PALETTE_IDS = [
  // Fútbol: dos colores, sin escudos ni nombres.
  'blue-gold',
  'red-white',
  'sky-white',
  'green-white',
  'red-black',
  // 15 años.
  'champagne',
  'old-rose',
  // Nacimiento: tonos suaves y dos noches.
  'ivory',
  'sage',
  'powder-blue',
  'powder-pink',
  'sand',
  'night',
  'dusk',
] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

export type PaletteTone = 'dark' | 'light';

export type PaletteOccasion = 'football' | 'quince' | 'newborn';

/** Colores de una variante. Todo lo que no se indica se deriva de estos. */
export interface PaletteColors {
  readonly paper: string;
  readonly disc: DiscFill;
  /** Textos sobre el papel. */
  readonly ink: string;
  readonly inkSoft: string;
  /** Acento: separadores, Luna y planetas, eclíptica. */
  readonly accent: string;
  /** Estrellas. */
  readonly star: string;
  /** Figuras, grilla y nombres dentro del disco. */
  readonly line: string;
  /** Limbo (y marco, salvo `frame`). */
  readonly ring: string;
  readonly frame?: string;
  readonly milkyWay: string;
  /** Viñeta del papel, si el diseño la tiene. Si no se indica, el papel queda plano. */
  readonly vignette?: { readonly inner: string; readonly outer: string };
}

export interface PaletteDefinition {
  readonly id: PaletteId;
  /** Nombre en la interfaz: un color, nunca un club. */
  readonly name: string;
  readonly occasion: PaletteOccasion;
  readonly variants: { readonly dark?: PaletteColors; readonly light?: PaletteColors };
}

export const OCCASION_NAMES_ES: Readonly<Record<PaletteOccasion, string>> = {
  football: 'Dos colores',
  quince: '15 años',
  newborn: 'Tonos suaves',
};

// ---------------------------------------------------------------------------- tonos de Nacimiento

/** Tonos de la familia Nacimiento. Los diseños de la familia se definen con estos mismos colores. */
export const NEWBORN_TONES = {
  ivory: { paper: '#f4efe5', disc: '#f8f4ec', ink: '#3d3a34', inkSoft: '#8a8275', accent: '#b39c74', star: '#3a362f', line: '#8f846f', ring: '#b39c74', milkyWay: '#a8977a' },
  sage: { paper: '#e6eadf', disc: '#edf0e7', ink: '#35402f', inkSoft: '#7b8770', accent: '#8a9a79', star: '#323d2c', line: '#6c7d5c', ring: '#8a9a79', milkyWay: '#86977a' },
  'powder-blue': { paper: '#e7edf2', disc: '#eff3f6', ink: '#2d3e51', inkSoft: '#7a8b9e', accent: '#8ea8c1', star: '#2b3b4e', line: '#5e7894', ring: '#8ea8c1', milkyWay: '#8aa1ba' },
  'powder-pink': { paper: '#f3e7e4', disc: '#f7efec', ink: '#4a3537', inkSoft: '#977d7e', accent: '#c29a9a', star: '#45302f', line: '#a5787a', ring: '#c29a9a', milkyWay: '#c4a2a2' },
  sand: { paper: '#eee5d6', disc: '#f3ece1', ink: '#4a3f33', inkSoft: '#928575', accent: '#b89f7b', star: '#463b30', line: '#8c7861', ring: '#b89f7b', milkyWay: '#ad9878' },
  night: {
    paper: '#121a28',
    disc: { inner: '#182235', outer: '#0f1622' },
    ink: '#ece4d4',
    inkSoft: '#979eaa',
    accent: '#c9aa6c',
    star: '#f6f0e2',
    line: '#d9c79d',
    ring: '#c9aa6c',
    milkyWay: '#dfe4ee',
    vignette: { inner: '#172031', outer: '#0e1520' },
  },
  dusk: {
    paper: '#221a22',
    disc: { inner: '#2b2029', outer: '#1a141a' },
    ink: '#f1e3dd',
    inkSoft: '#a8959a',
    accent: '#d3a79d',
    star: '#f9eee8',
    line: '#e0c2ba',
    ring: '#d3a79d',
    milkyWay: '#f1e3dd',
    vignette: { inner: '#2a2029', outer: '#191319' },
  },
} as const satisfies Record<string, PaletteColors>;

// ---------------------------------------------------------------------------- catálogo de paletas

export const PALETTES: Readonly<Record<PaletteId, PaletteDefinition>> = {
  'blue-gold': {
    id: 'blue-gold',
    name: 'Azul y oro',
    occasion: 'football',
    variants: {
      dark: { paper: '#0f1e3b', disc: { inner: '#142749', outer: '#0d1932' }, ink: '#f0e7d0', inkSoft: '#a2abc0', accent: '#d6b264', star: '#f7f0dc', line: '#d6b264', ring: '#d6b264', milkyWay: '#dfe6f5' },
      light: { paper: '#f6f3ea', disc: '#f8f5ee', ink: '#1a2d57', inkSoft: '#6b7592', accent: '#b08b3e', star: '#1a2d57', line: '#1a2d57', ring: '#b08b3e', milkyWay: '#3c4f7a' },
    },
  },
  'red-white': {
    id: 'red-white',
    name: 'Rojo y blanco',
    occasion: 'football',
    variants: {
      dark: { paper: '#6e141c', disc: { inner: '#7a1821', outer: '#5e1017' }, ink: '#fbf4ee', inkSoft: '#e2bcb6', accent: '#fbf4ee', star: '#fff9f4', line: '#fbf4ee', ring: '#fbf4ee', milkyWay: '#fbf4ee' },
      light: { paper: '#faf7f4', disc: '#faf7f4', ink: '#9f1f2a', inkSoft: '#a36f72', accent: '#9f1f2a', star: '#8c1b25', line: '#9f1f2a', ring: '#9f1f2a', milkyWay: '#9f1f2a' },
    },
  },
  'sky-white': {
    id: 'sky-white',
    name: 'Albiceleste',
    occasion: 'football',
    variants: {
      dark: { paper: '#27537e', disc: { inner: '#2d5d8b', outer: '#224a72' }, ink: '#ffffff', inkSoft: '#c9dbec', accent: '#e9f2fa', star: '#ffffff', line: '#e9f2fa', ring: '#ffffff', milkyWay: '#ffffff' },
      light: { paper: '#f7f9fb', disc: '#e6eff7', ink: '#2a5f90', inkSoft: '#7896b3', accent: '#6fa3d6', star: '#21507c', line: '#4a80b3', ring: '#6fa3d6', milkyWay: '#4a80b3' },
    },
  },
  'green-white': {
    id: 'green-white',
    name: 'Verde y blanco',
    occasion: 'football',
    variants: {
      dark: { paper: '#123b2a', disc: { inner: '#164733', outer: '#0e3122' }, ink: '#f4f1e8', inkSoft: '#a9bfb2', accent: '#ece7d7', star: '#fbf8ef', line: '#f4f1e8', ring: '#f4f1e8', milkyWay: '#f4f1e8' },
      light: { paper: '#f7f6f1', disc: '#f7f6f1', ink: '#1d5a3e', inkSoft: '#6e8c7c', accent: '#1d5a3e', star: '#1a4d36', line: '#1d5a3e', ring: '#1d5a3e', milkyWay: '#1d5a3e' },
    },
  },
  'red-black': {
    id: 'red-black',
    name: 'Rojo y negro',
    occasion: 'football',
    variants: {
      dark: { paper: '#0d0b0b', disc: '#110e0e', ink: '#f1ebe6', inkSoft: '#8f8682', accent: '#c4252f', star: '#f6f0ea', line: '#d0434b', ring: '#c4252f', milkyWay: '#f1ebe6' },
      light: { paper: '#f7f4f2', disc: '#f7f4f2', ink: '#141111', inkSoft: '#77706d', accent: '#b3202a', star: '#141111', line: '#141111', ring: '#b3202a', milkyWay: '#141111' },
    },
  },
  champagne: {
    id: 'champagne',
    name: 'Champagne',
    occasion: 'quince',
    variants: {
      dark: { paper: '#1d1916', disc: '#221d19', ink: '#efe2cc', inkSoft: '#a39582', accent: '#d4b88c', star: '#f6ecdb', line: '#d4b88c', ring: '#d4b88c', milkyWay: '#efe2cc' },
      light: { paper: '#f1e8da', disc: '#f5eee3', ink: '#4b3a30', inkSoft: '#978270', accent: '#b6925f', star: '#47372d', line: '#a5855c', ring: '#b6925f', milkyWay: '#a5855c' },
    },
  },
  'old-rose': {
    id: 'old-rose',
    name: 'Rosa viejo',
    occasion: 'quince',
    variants: {
      dark: { paper: '#2a1c20', disc: '#302126', ink: '#f2dfd9', inkSoft: '#ad9195', accent: '#c99192', star: '#f8ebe6', line: '#d7a7a6', ring: '#c99192', milkyWay: '#f2dfd9' },
      light: { paper: '#efe1de', disc: '#f4e9e6', ink: '#4f3337', inkSoft: '#9a787b', accent: '#a5676d', star: '#4a3034', line: '#a5676d', ring: '#a5676d', milkyWay: '#a5676d' },
    },
  },
  ivory: { id: 'ivory', name: 'Marfil', occasion: 'newborn', variants: { light: NEWBORN_TONES.ivory } },
  sage: { id: 'sage', name: 'Salvia', occasion: 'newborn', variants: { light: NEWBORN_TONES.sage } },
  'powder-blue': { id: 'powder-blue', name: 'Celeste empolvado', occasion: 'newborn', variants: { light: NEWBORN_TONES['powder-blue'] } },
  'powder-pink': { id: 'powder-pink', name: 'Rosa empolvado', occasion: 'newborn', variants: { light: NEWBORN_TONES['powder-pink'] } },
  sand: { id: 'sand', name: 'Arena', occasion: 'newborn', variants: { light: NEWBORN_TONES.sand } },
  night: { id: 'night', name: 'Noche', occasion: 'newborn', variants: { dark: NEWBORN_TONES.night } },
  dusk: { id: 'dusk', name: 'Ciruela', occasion: 'newborn', variants: { dark: NEWBORN_TONES.dusk } },
};

/**
 * Diseños que aceptan paletas, con las ocasiones que admiten y la paleta que el diseño ya es (si la
 * hay: elegirla equivale a no elegir ninguna). Los demás diseños no se recolorean.
 */
export const PALETTE_READY: Readonly<Partial<Record<StyleId, { readonly occasions: readonly PaletteOccasion[]; readonly base?: PaletteId }>>> = {
  'celestial-noir': { occasions: ['football', 'quince'] },
  'midnight-blue': { occasions: ['football', 'quince'] },
  'heart-noir': { occasions: ['football', 'quince'] },
  'pure-white': { occasions: ['football', 'quince'] },
  'heart-white': { occasions: ['football', 'quince'] },
  'newborn-welcome': { occasions: ['newborn'], base: 'ivory' },
  'newborn-guide-star': { occasions: ['newborn'], base: 'powder-blue' },
  'newborn-moon': { occasions: ['newborn'], base: 'sage' },
  'newborn-night': { occasions: ['newborn'], base: 'night' },
  'pet-home': { occasions: ['football', 'quince'] },
};

export function toneOf(style: PosterStyle): PaletteTone {
  return isDark(typeof style.disc === 'string' ? style.disc : style.disc.outer) ? 'dark' : 'light';
}

/**
 * Paletas que se pueden aplicar a un diseño (sin la propia), en el orden de `PALETTE_IDS`. Vacío si
 * el diseño no acepta paletas.
 */
export function palettesFor(style: PosterStyle): readonly PaletteId[] {
  const ready = PALETTE_READY[style.id];
  if (ready === undefined) return [];
  const tone = toneOf(style);
  return PALETTE_IDS.filter((id) => id !== ready.base && ready.occasions.includes(PALETTES[id].occasion) && PALETTES[id].variants[tone] !== undefined);
}

function recolorBackground(layers: readonly BackgroundLayer[], c: PaletteColors): BackgroundLayer[] {
  return layers.flatMap((layer): BackgroundLayer[] => {
    switch (layer.kind) {
      case 'vignette':
        return c.vignette === undefined ? [] : [{ ...layer, inner: c.vignette.inner, outer: c.vignette.outer }];
      case 'glow':
      case 'ripples':
      case 'rays':
        return [{ ...layer, color: c.accent }];
      case 'grain':
      case 'hatch':
        return [{ ...layer, color: c.ink }];
      case 'block':
        return [{ ...layer, color: mix(c.paper, c.ink, 0.06) }];
    }
  });
}

/**
 * El diseño con otra paleta. Solo cambian colores: la composición, la tipografía, los tamaños y lo
 * que se dibuja quedan iguales. Una paleta que no corresponde al diseño es un error de programación
 * (la frontera ya la rechaza).
 */
export function applyPalette(style: PosterStyle, paletteId: PaletteId): PosterStyle {
  const ready = PALETTE_READY[style.id];
  if (ready?.base === paletteId) return style;
  const colors = palettesFor(style).includes(paletteId) ? PALETTES[paletteId].variants[toneOf(style)] : undefined;
  if (colors === undefined) throw new Error(`La paleta ${paletteId} no se aplica al diseño ${style.id}`);
  const discBase = typeof colors.disc === 'string' ? colors.disc : colors.disc.outer;
  const dark = toneOf(style) === 'dark';
  return {
    ...style,
    paper: colors.paper,
    disc: colors.disc,
    ink: colors.ink,
    inkSoft: colors.inkSoft,
    accent: colors.accent,
    background: recolorBackground(style.background, colors),
    frame: style.frame === null ? null : { ...style.frame, color: colors.frame ?? colors.ring },
    ring: { ...style.ring, color: colors.ring },
    stars: { ...style.stars, color: colors.star },
    constellations: { ...style.constellations, color: colors.line },
    labels: { ...style.labels, color: colors.line },
    milkyWay: { ...style.milkyWay, color: colors.milkyWay },
    grid: { ...style.grid, color: colors.line },
    ecliptic: { ...style.ecliptic, color: colors.accent },
    bodies: {
      ...style.bodies,
      color: colors.accent,
      moonLight: dark ? colors.star : mix(discBase, '#ffffff', 0.55),
      moonShadow: dark ? mix(discBase, '#000000', 0.25) : mix(colors.star, discBase, 0.5),
    },
    composition: style.composition.panel === undefined ? style.composition : { ...style.composition, panel: mix(colors.paper, colors.ink, 0.04) },
  };
}
