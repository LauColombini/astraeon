export type { CircleNode, Fill, GradientStop, GroupNode, PathNode, RadialGradient, RectNode, Scene, SceneNode } from './scene.ts';
export { walkScene } from './scene.ts';
export { renderSvg, type SvgOptions } from './svg.ts';
export { ALL_FONT_FILES, FONT_KEYS, createFontLibrary, fontFiles, MissingFontError, type FontSource, type FontKey, type FontLibrary, type TextOptions, type TextRun } from './fonts.ts';
export { POSTER_SIZES, POSTER_SIZE_IDS, PRINT_BLEED_MM, magnitudeLimitForWidth, type PosterSize, type PosterSizeId } from './sizes.ts';
export {
  DESIGN_CATALOG,
  DESIGN_COUNT,
  DESIGN_FAMILIES,
  NEWBORN_STYLE_IDS,
  POSTER_STYLES,
  paletteStyle,
  STYLE_CATALOG,
  STYLE_FAMILIES,
  TWO_SKY_STYLE_IDS,
  type FamilySummary,
  STYLE_IDS,
  styleTextFonts,
  stylesByFamily,
  type LayoutKind,
  type PosterLayers,
  type PosterStyle,
  type StyleFamily,
  type StyleId,
  type StyleSummary,
} from './styles.ts';
export type { BackgroundLayer, BodiesSpec, CompositionSpec, FrameSpec, RingKind, TypographySpec } from './templates/types.ts';
export { LAYOUT_SKIES } from './templates/types.ts';
export {
  ELEMENT_KEYS,
  ELEMENT_PRESETS,
  effectiveStyle,
  elementApplicability,
  elementsToLayers,
  layersToElements,
  resolveElements,
  templateElements,
  type ElementKey,
  type ElementPreset,
  type PosterElements,
} from './templates/elements.ts';
export {
  NEWBORN_TONES,
  OCCASION_NAMES_ES,
  PALETTES,
  PALETTE_IDS,
  PALETTE_READY,
  applyPalette,
  palettesFor,
  toneOf,
  type PaletteColors,
  type PaletteDefinition,
  type PaletteId,
  type PaletteOccasion,
  type PaletteTone,
} from './templates/palettes.ts';
export { HEART_BOUNDS, heartPath, type SkyShape } from './compose/shape.ts';
export {
  BODY_NAMES_ES,
  MOON_PHASE_NAMES_ES,
  SKY_LIGHT_NAMES_ES,
  formatCoordinates,
  formatDotDate,
  formatLongDate,
  formatLength,
  formatSiderealTime,
  formatTime,
  formatWeight,
} from './format.ts';
export { DEFAULT_LANGUAGE, LANGUAGES, lexiconFor, type Language, type Lexicon } from './lexicon.ts';
export {
  MissingSkyError,
  TEXT_LIMITS,
  composePoster,
  fitText,
  wrapText,
  type PosterComposition,
  type PosterInput,
  type PosterReport,
  type PosterTexts,
  type NewbornTexts,
  type SkyCaption,
  type SkyReport,
  type SkySlot,
} from './compose/poster.ts';
export { discOuterFactor } from './compose/disc.ts';
export { MOON_RADIUS, planetRadius } from './compose/bodies.ts';
export * from './engraving/index.ts';
