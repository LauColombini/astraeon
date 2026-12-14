import { isDark, mix } from '../color.ts';
import type { PosterStyle, StyleId } from '../styles.ts';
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
} from './types.ts';
import { LAYOUT_SKIES } from './types.ts';

/** Paleta mínima de un diseño: todo lo demás se deriva de acá salvo que el diseño lo pise. */
export interface Palette {
  readonly paper: string;
  readonly disc: DiscFill;
  readonly ink: string;
  readonly inkSoft: string;
  readonly accent: string;
}

type Overrides<T> = { readonly [K in keyof T]?: T[K] };

export interface TemplateInput {
  readonly id: StyleId;
  readonly name: string;
  readonly summary: string;
  readonly family: StyleFamily;
  readonly description: string;
  readonly layout: LayoutKind;
  readonly palette: Palette;
  readonly composition?: CompositionSpec;
  readonly background?: readonly BackgroundLayer[];
  readonly frame?: FrameSpec | null;
  readonly ring?: Overrides<RingSpec>;
  readonly stars?: Overrides<StarSpec>;
  readonly constellations?: Overrides<LineSpec>;
  readonly labels?: Overrides<LabelSpec>;
  readonly milkyWay?: { readonly color?: string; readonly opacity?: number };
  readonly grid?: { readonly color?: string; readonly opacity?: number };
  readonly ecliptic?: Overrides<LineSpec>;
  readonly bodies?: Overrides<BodiesSpec>;
  readonly title?: Overrides<TitleSpec>;
  readonly typography?: Overrides<TypographySpec>;
  readonly layers?: Overrides<PosterLayers>;
}

const BASE_LAYERS: PosterLayers = {
  constellations: true,
  constellationNames: false,
  starNames: false,
  milkyWay: true,
  grid: false,
  ecliptic: false,
  solarSystem: true,
  cardinals: true,
};

/**
 * Arma un diseño completo a partir de su paleta y de lo que lo distingue. Los valores
 * derivados dependen de si el papel del disco es oscuro (estrellas claras con halo) o claro
 * (tinta sin halo).
 */
export function defineTemplate(input: TemplateInput): PosterStyle {
  const { palette } = input;
  const discBase = typeof palette.disc === 'string' ? palette.disc : palette.disc.outer;
  const dark = isDark(discBase);
  const stars: StarSpec = dark
    ? { color: mix(palette.ink, '#ffffff', 0.4), temperatureTint: 0, minRadius: 0.001, maxRadius: 0.0105, gamma: 2.3, minOpacity: 0.55, glowMagnitude: 1.2, glowOpacity: 0.22 }
    : { color: palette.ink, temperatureTint: 0, minRadius: 0.001, maxRadius: 0.0098, gamma: 2.3, minOpacity: 0.62, glowMagnitude: -9, glowOpacity: 0 };
  const starColor = input.stars?.color ?? stars.color;
  const bodies: BodiesSpec = {
    treatment: 'minimal',
    color: palette.accent,
    moonLight: dark ? starColor : mix(discBase, '#ffffff', 0.55),
    moonShadow: dark ? mix(discBase, '#000000', 0.25) : mix(palette.ink, discBase, 0.32),
    label: 'name',
    labelFont: 'sans-500',
    labelUppercase: true,
    labelTracking: 0.2,
    moonScale: 1,
  };
  return {
    id: input.id,
    name: input.name,
    summary: input.summary,
    family: input.family,
    description: input.description,
    layout: input.layout,
    geometry: LAYOUT_SKIES[input.layout].shape,
    skyCount: LAYOUT_SKIES[input.layout].count,
    composition: input.composition ?? {},
    paper: palette.paper,
    disc: palette.disc,
    ink: palette.ink,
    inkSoft: palette.inkSoft,
    accent: palette.accent,
    background: input.background ?? [],
    frame: input.frame ?? null,
    ring: { kind: 'single', color: palette.ink, width: 0.3, ...input.ring },
    stars: { ...stars, ...input.stars },
    constellations: { color: palette.ink, width: 0.16, opacity: dark ? 0.42 : 0.5, ...input.constellations },
    labels: { color: palette.ink, opacity: dark ? 0.6 : 0.72, font: 'sans-400', tracking: 0.22, uppercase: true, starFont: 'sans-400', ...input.labels },
    milkyWay: { color: palette.ink, opacity: dark ? 0.034 : 0.05, ...input.milkyWay },
    grid: { color: palette.ink, opacity: dark ? 0.14 : 0.16, ...input.grid },
    ecliptic: { color: palette.accent, width: 0.16, opacity: 0.7, dash: [1.4, 1.1], ...input.ecliptic },
    bodies: { ...bodies, ...input.bodies },
    title: { font: 'serif-300', tracking: 0.01, uppercase: false, scale: 1, ...input.title },
    typography: {
      dedication: { font: 'serif-400i', scale: 1 },
      place: { font: 'sans-500', tracking: 0.26, uppercase: true },
      date: { font: 'sans-400', tracking: 0.24, uppercase: true },
      data: { font: 'mono-300', tracking: 0.06, uppercase: false },
      cardinals: 'sans-500',
      ...input.typography,
    },
    layers: { ...BASE_LAYERS, ...input.layers },
  };
}
