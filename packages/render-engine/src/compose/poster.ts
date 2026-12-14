import { DEFAULT_PROJECTION, type ChartProjection, type SkyModel } from '@astraeon/astro-engine';
import type { FontLibrary } from '../fonts.ts';
import { n } from '../path.ts';
import type { RadialGradient, Scene, SceneNode } from '../scene.ts';
import { POSTER_SIZES, PRINT_BLEED_MM, magnitudeLimitForWidth, type PosterSizeId } from '../sizes.ts';
import { paletteStyle, type StyleId } from '../styles.ts';
import type { PaletteId } from '../templates/palettes.ts';
import { effectiveStyle, resolveElements, type PosterElements } from '../templates/elements.ts';
import type { PosterLayers } from '../templates/types.ts';
import { composeBackground, composeFrame } from './decor.ts';
import { composeDisc, discOuterFactor, heartOutlineExtent } from './disc.ts';
import { LayoutKit, type SkyCaption, type SkyView } from './kit.ts';
import { LAYOUTS } from './layouts.ts';
import { lexiconFor, type Language } from '../lexicon.ts';
import { cleanText, sanitizeTexts, TEXT_LIMITS, type PosterTexts } from './text.ts';

export { TEXT_LIMITS, fitText, wrapText, type NewbornTexts, type PosterTexts } from './text.ts';
export type { SkyCaption } from './kit.ts';

/** Un cielo adicional (composiciones de dos cielos): su modelo y sus textos propios. */
export interface SkySlot {
  readonly sky: SkyModel;
  readonly texts: SkyCaption;
}

export interface PosterInput {
  /** Cielo principal. */
  readonly sky: SkyModel;
  readonly styleId: StyleId;
  readonly sizeId: PosterSizeId;
  /** Textos comunes (título, dedicatoria) y los datos del cielo principal. */
  readonly texts: PosterTexts;
  /** Idioma de los textos que el póster escribe solo (rótulos, astros, cardinales). Predeterminado: español. */
  readonly language?: Language;
  /** Capas de la versión anterior; se traducen a elementos. Lo no indicado toma el valor del diseño. */
  readonly layers?: Partial<PosterLayers>;
  /** Elementos cartográficos; pisan a `layers`. Lo no indicado toma el valor del diseño. */
  readonly elements?: Partial<PosterElements>;
  readonly projection?: Partial<ChartProjection>;
  /**
   * Paleta por ocasión (ADR 0024): solo recolorea el diseño. Sin paleta, el diseño queda idéntico.
   * Tiene que ser una de `palettesFor(diseño)` (o su paleta propia).
   */
  readonly paletteId?: PaletteId;
  /**
   * Cielos adicionales, cada uno calculado de verdad con su momento y su lugar. Los diseños de
   * dos cielos necesitan exactamente uno; los de un cielo los ignoran.
   */
  readonly extraSkies?: readonly SkySlot[];
}

export interface SkyReport {
  readonly starCount: number;
  readonly magnitudeLimit: number;
  readonly constellationLabels: readonly string[];
  /**
   * Disco del horizonte, mm. `extent` es el radio que ocupa con el limbo y los cardinales (para
   * encuadrar el cielo solo, como hace el preview con `crop: 'disc'`).
   */
  readonly disc: { readonly cx: number; readonly cy: number; readonly radius: number; readonly extent: number };
}

export interface PosterReport {
  /** Del cielo principal (los campos de siempre). */
  readonly starCount: number;
  readonly magnitudeLimit: number;
  readonly constellationLabels: readonly string[];
  /** Caracteres de los textos que las tipografías no pueden dibujar (se omiten del póster). */
  readonly missingGlyphs: readonly string[];
  /** Textos que no entraron completos y se cortaron con puntos suspensivos. */
  readonly truncated: readonly ('title' | 'dedication')[];
  /** Geometría del disco del cielo principal, mm: útil para interacciones sobre el preview. */
  readonly disc: { readonly cx: number; readonly cy: number; readonly radius: number; readonly extent: number };
  /** Un reporte por cielo, en orden. */
  readonly skies: readonly SkyReport[];
  /** Elementos con los que se dibujó (los del diseño más los que se indicaron). */
  readonly elements: PosterElements;
}

export interface PosterComposition {
  readonly scene: Scene;
  readonly report: PosterReport;
}

/** El diseño pide más cielos de los que se le dieron. */
export class MissingSkyError extends Error {
  readonly required: number;
  readonly received: number;
  constructor(styleId: StyleId, required: number, received: number) {
    super(`El diseño ${styleId} necesita ${required} cielos y recibió ${received}`);
    this.name = 'MissingSkyError';
    this.required = required;
    this.received = received;
  }
}

/**
 * Compone el póster completo. Función pura: mismos cielos, estilo, tamaño, elementos y textos
 * producen exactamente la misma escena, en el navegador y en el servidor.
 *
 * Orden de dibujo: fondo del papel, ornamentos detrás del disco (corona), cielo(s), marco y
 * ornamentos, textos. Con varios cielos, cada uno es una llamada a `composeDisc` con su propio
 * modelo: no hay un segundo motor.
 */
export function composePoster(input: PosterInput, fonts: FontLibrary): PosterComposition {
  const base = paletteStyle(input.styleId, input.paletteId);
  const elements = resolveElements(base, input.layers, input.elements);
  const style = effectiveStyle(base, elements);
  const size = POSTER_SIZES[input.sizeId];
  const projection: ChartProjection = { ...DEFAULT_PROJECTION, ...input.projection };
  const W = size.width;
  const H = size.height;
  const texts = sanitizeTexts(input.texts);
  const lex = lexiconFor(input.language);
  const extra = input.extraSkies ?? [];
  if (extra.length + 1 < style.skyCount) throw new MissingSkyError(input.styleId, style.skyCount, extra.length + 1);
  const skies: SkyView[] = [
    { sky: input.sky, texts: { caption: texts.caption ?? '', place: texts.place, dateLine: texts.dateLine, coordinatesLine: texts.coordinatesLine } },
    ...extra.slice(0, style.skyCount - 1).map((slot) => ({
      sky: slot.sky,
      texts: {
        caption: cleanText(slot.texts.caption, TEXT_LIMITS.caption),
        place: cleanText(slot.texts.place, TEXT_LIMITS.place),
        dateLine: cleanText(slot.texts.dateLine, TEXT_LIMITS.dateLine),
        coordinatesLine: cleanText(slot.texts.coordinatesLine, TEXT_LIMITS.coordinatesLine),
      },
    })),
  ];
  const outer = style.geometry === 'heart' ? 1 + heartOutlineExtent(style, elements) : discOuterFactor(style, elements);

  const kit = new LayoutKit(W, H, style, elements, texts, skies, fonts, projection, outer, lex);
  const placements = LAYOUTS[style.layout](kit);

  const discNodes: SceneNode[] = [];
  const behind: SceneNode[] = [];
  const gradients: RadialGradient[] = [];
  const reports: SkyReport[] = [];
  placements.forEach((placement, i) => {
    const view = skies[i];
    if (view === undefined) return;
    const shape = placement.shape ?? style.geometry;
    const discOuter = shape === 'heart' ? 1 + heartOutlineExtent(style, elements) : discOuterFactor(style, elements);
    // Con varios cielos, cada disco es más chico que la página: la magnitud límite sigue al disco.
    const widthForLimit = skies.length > 1 ? Math.min(W, 2.5 * placement.radius) : W;
    const magnitudeLimit = Math.min(magnitudeLimitForWidth(widthForLimit), view.sky.options.magnitudeLimit);
    const result = composeDisc({
      sky: view.sky,
      style,
      elements,
      shape,
      fonts,
      projection,
      lex,
      cx: placement.cx,
      cy: placement.cy,
      radius: placement.radius,
      magnitudeLimit,
      lineScale: kit.lineScale,
      compact: W < 250 || placements.length > 1,
      idPrefix: i === 0 ? '' : `d${i}-`,
    });
    result.missingGlyphs.forEach((c) => kit.missing.add(c));
    gradients.push(...result.gradients);
    if (placement.hiddenBy === undefined) {
      behind.push(...result.behind);
      discNodes.push(...result.nodes);
    } else {
      // El cielo de atrás se recorta entero (también su limbo): la página menos la zona del de adelante.
      // Solo comandos del subconjunto de la escena (M, L, C, Q, A, Z).
      const [x0, y0, x1, y1] = [n(-PRINT_BLEED_MM), n(-PRINT_BLEED_MM), n(W + PRINT_BLEED_MM), n(H + PRINT_BLEED_MM)];
      const page = `M${x0} ${y0}L${x1} ${y0}L${x1} ${y1}L${x0} ${y1}Z`;
      const clipPath = { d: page + placement.hiddenBy, rule: 'evenodd' as const };
      if (result.behind.length > 0) behind.push({ type: 'group', clipPath, children: result.behind });
      discNodes.push({ type: 'group', id: `sky-${i + 1}`, clipPath, children: result.nodes });
    }
    reports.push({
      starCount: result.starCount,
      magnitudeLimit,
      constellationLabels: result.constellationLabels,
      disc: { cx: placement.cx, cy: placement.cy, radius: placement.radius, extent: placement.radius * discOuter },
    });
  });

  const background = composeBackground(style, W, H, PRINT_BLEED_MM, placements, outer);
  const frame = style.frame === null ? [] : composeFrame(style.frame, W, H);
  const first = reports[0] ?? { starCount: 0, magnitudeLimit: magnitudeLimitForWidth(W), constellationLabels: [], disc: { cx: W / 2, cy: H / 2, radius: 0, extent: 0 } };

  const title = texts.title !== '' ? texts.title : lex.untitled;
  const en = lex.language === 'en';
  const orientation = en ? 'north is up and east is to the left, as the sky looks when you face upwards.' : 'norte arriba y este a la izquierda, como se ve el cielo mirando hacia arriba.';
  const counted = (report: { readonly starCount: number; readonly magnitudeLimit: number }): string =>
    en ? `${report.starCount} stars down to magnitude ${report.magnitudeLimit.toFixed(1)}` : `${report.starCount} estrellas hasta magnitud ${report.magnitudeLimit.toFixed(1)}`;
  const over = en ? 'over' : 'sobre';
  const describe = (view: SkyView, report: SkyReport): string =>
    `${view.texts.place !== '' ? `${over} ${view.texts.place}` : en ? 'no place' : 'sin lugar'}${view.texts.dateLine !== '' ? `, ${view.texts.dateLine}` : ''} (${counted(report)})`;
  const description =
    skies.length === 1
      ? [`${en ? 'Sky chart' : 'Carta del cielo'}${texts.place !== '' ? ` ${over} ${texts.place}` : ''}${texts.dateLine !== '' ? `, ${texts.dateLine}` : ''}.`, `${counted(first)}; ${orientation}`].join(' ')
      : `${skies.length} ${en ? 'sky charts' : 'cartas del cielo'}: ${skies.map((v, i) => (reports[i] === undefined ? '' : describe(v, reports[i]))).join('; ')}. ${en ? 'In each one' : 'En cada una'}, ${orientation}`;

  const nodes: SceneNode[] = [];
  const under = [...background.nodes, ...kit.under, ...behind];
  if (under.length > 0) nodes.push({ type: 'group', id: 'background', children: under });
  nodes.push(...discNodes);
  const ornaments = [...frame, ...kit.decor];
  if (ornaments.length > 0) nodes.push({ type: 'group', id: 'ornaments', children: ornaments });
  nodes.push({ type: 'group', id: 'texts', children: kit.textNodes });

  return {
    scene: {
      width: W,
      height: H,
      bleed: PRINT_BLEED_MM,
      background: style.paper,
      gradients: [...background.gradients, ...kit.gradients, ...gradients],
      nodes,
      title,
      description,
    },
    report: {
      starCount: first.starCount,
      magnitudeLimit: first.magnitudeLimit,
      constellationLabels: first.constellationLabels,
      missingGlyphs: [...kit.missing],
      truncated: [...kit.truncated],
      disc: first.disc,
      skies: reports,
      elements,
    },
  };
}
