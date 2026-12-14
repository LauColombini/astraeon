import type { PosterStyle } from '../styles.ts';
import type { FrameSpec, PosterLayers, RingKind } from './types.ts';

/**
 * Elementos cartográficos que el cliente puede prender o apagar. Todos son de dibujo: ninguno
 * cambia qué estrellas hay ni dónde están. Lo no indicado toma el valor del diseño, que es
 * exactamente lo que el diseño dibujaba antes de que existieran los elementos.
 */
export interface PosterElements {
  /** Figuras de las constelaciones (líneas entre estrellas). */
  readonly constellationLines: boolean;
  readonly constellationNames: boolean;
  /** Nombres de las estrellas más brillantes. */
  readonly starNames: boolean;
  readonly milkyWay: boolean;
  /** Grilla ecuatorial (paralelos y meridianos) y ecuador celeste. */
  readonly grid: boolean;
  readonly ecliptic: boolean;
  readonly moon: boolean;
  /** Planetas visibles a simple vista y el Sol (si es de día). */
  readonly planets: boolean;
  /** Letras N, E, S, O alrededor del horizonte (y las cifras de grados del limbo graduado). */
  readonly cardinals: boolean;
  /** Marcas sobre el limbo: graduación en grados o rosa de rumbos. */
  readonly orientationMarks: boolean;
  /** Líneas norte–sur y este–oeste que cruzan el cielo por el cenit (meridiano y primer vertical). */
  readonly orientationLines: boolean;
  /** Borde del cielo: el limbo (círculo, doble filete, cuentas o corona) o el contorno del corazón. */
  readonly border: boolean;
  /** Marco de la página. */
  readonly frame: boolean;
}

export type ElementKey = keyof PosterElements;

export const ELEMENT_KEYS = [
  'constellationLines',
  'constellationNames',
  'starNames',
  'milkyWay',
  'grid',
  'ecliptic',
  'moon',
  'planets',
  'cardinals',
  'orientationMarks',
  'orientationLines',
  'border',
  'frame',
] as const satisfies readonly ElementKey[];

/** Limbos que traen sus propias marcas de orientación. */
const MARKED_RINGS: ReadonlySet<RingKind> = new Set(['graduated', 'compass']);

/** Lo que el diseño dibuja por defecto, expresado como elementos. */
export function templateElements(style: PosterStyle): PosterElements {
  const l = style.layers;
  return {
    constellationLines: l.constellations,
    constellationNames: l.constellationNames,
    starNames: l.starNames,
    milkyWay: l.milkyWay,
    grid: l.grid,
    ecliptic: l.ecliptic,
    moon: l.solarSystem,
    planets: l.solarSystem,
    cardinals: l.cardinals,
    orientationMarks: MARKED_RINGS.has(style.ring.kind),
    orientationLines: false,
    border: style.ring.kind !== 'none',
    frame: style.frame !== null,
  };
}

/** Las capas de la versión anterior (`layers`), traducidas a elementos. */
export function layersToElements(layers: Partial<PosterLayers>): Partial<PosterElements> {
  return {
    ...(layers.constellations !== undefined && { constellationLines: layers.constellations }),
    ...(layers.constellationNames !== undefined && { constellationNames: layers.constellationNames }),
    ...(layers.starNames !== undefined && { starNames: layers.starNames }),
    ...(layers.milkyWay !== undefined && { milkyWay: layers.milkyWay }),
    ...(layers.grid !== undefined && { grid: layers.grid }),
    ...(layers.ecliptic !== undefined && { ecliptic: layers.ecliptic }),
    ...(layers.solarSystem !== undefined && { moon: layers.solarSystem, planets: layers.solarSystem }),
    ...(layers.cardinals !== undefined && { cardinals: layers.cardinals }),
  };
}

/** Los elementos como capas de la versión anterior (el Sistema Solar queda prendido si hay Luna o planetas). */
export function elementsToLayers(e: PosterElements): PosterLayers {
  return {
    constellations: e.constellationLines,
    constellationNames: e.constellationNames,
    starNames: e.starNames,
    milkyWay: e.milkyWay,
    grid: e.grid,
    ecliptic: e.ecliptic,
    solarSystem: e.moon || e.planets,
    cardinals: e.cardinals,
  };
}

/**
 * Elementos efectivos: los del diseño, pisados por las capas heredadas (`layers`, pedidos y
 * borradores anteriores) y después por `elements`.
 */
export function resolveElements(style: PosterStyle, layers?: Partial<PosterLayers>, elements?: Partial<PosterElements>): PosterElements {
  return { ...templateElements(style), ...(layers === undefined ? {} : layersToElements(layers)), ...elements };
}

/**
 * Ajustes rápidos. "Astronómico" prende todo lo que ayuda a leer el cielo como una carta;
 * "minimalista" deja solo las figuras, la Vía Láctea y la Luna. El borde y el marco quedan como
 * los decide el diseño (son parte de su identidad), salvo que el cliente los toque.
 */
export const ELEMENT_PRESETS = {
  astronomical: {
    constellationLines: true,
    constellationNames: true,
    starNames: true,
    milkyWay: true,
    grid: true,
    ecliptic: true,
    moon: true,
    planets: true,
    cardinals: true,
    orientationMarks: true,
    orientationLines: true,
  },
  minimal: {
    constellationLines: true,
    constellationNames: false,
    starNames: false,
    milkyWay: true,
    grid: false,
    ecliptic: false,
    moon: true,
    planets: false,
    cardinals: false,
    orientationMarks: false,
    orientationLines: false,
  },
} as const satisfies Record<string, Partial<PosterElements>>;

export type ElementPreset = keyof typeof ELEMENT_PRESETS;

/**
 * Qué elementos tienen efecto en un diseño. Todos se pueden prender en cualquiera, salvo las marcas
 * de orientación y los cardinales en los diseños con forma de corazón (no hay limbo circular donde
 * graduar) y el marco en los diseños con passe-partout (el passe-partout ya es el marco).
 */
export function elementApplicability(style: PosterStyle): Readonly<Record<ElementKey, boolean>> {
  const heart = style.geometry === 'heart';
  return {
    constellationLines: true,
    constellationNames: true,
    starNames: true,
    milkyWay: true,
    grid: true,
    ecliptic: true,
    moon: true,
    planets: true,
    cardinals: true,
    orientationMarks: !heart,
    orientationLines: true,
    border: true,
    frame: style.layout !== 'museum',
  };
}

/** Marco que se agrega cuando el cliente lo pide en un diseño que no lo trae. */
const DEFAULT_FRAME = (style: PosterStyle): FrameSpec => ({ kind: 'single', color: style.ink, opacity: 0.5, inset: 3.2 });

/**
 * Diseño efectivo según los elementos: el limbo y el marco son parte de la composición (cambian el
 * aire alrededor del disco), así que se resuelven antes de que el layout mida. Sin cambios respecto
 * del diseño, devuelve el mismo objeto.
 */
export function effectiveStyle(style: PosterStyle, e: PosterElements): PosterStyle {
  let ring = style.ring;
  if (!e.border) ring = { ...ring, kind: 'none' };
  else if (ring.kind === 'none') ring = { ...ring, kind: 'hairline', color: style.inkSoft };
  if (e.border && !e.orientationMarks && MARKED_RINGS.has(ring.kind)) ring = { ...ring, kind: ring.kind === 'compass' ? 'double' : 'single' };
  let frame = style.frame;
  if (!e.frame) frame = null;
  else if (frame === null && style.layout !== 'museum') frame = DEFAULT_FRAME(style);
  if (ring === style.ring && frame === style.frame) return style;
  return { ...style, ring, frame };
}

/** Si el limbo efectivo necesita marcas agregadas (el diseño no las trae y el cliente las pidió). */
export function needsAddedMarks(style: PosterStyle, e: PosterElements): boolean {
  return e.orientationMarks && style.geometry !== 'heart' && !MARKED_RINGS.has(style.ring.kind);
}
