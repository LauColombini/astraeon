/**
 * Metadatos de los diseños que no dependen de los templates: ids, familias y la forma del resumen
 * público. Los importa `catalog.ts` (subpath `@astraeon/render-engine/catalog`, el único que usa la
 * tienda web) sin arrastrar las definiciones visuales completas.
 */
import type { SkyShape } from './compose/shape.ts';
import type { StyleFamily } from './templates/types.ts';

/**
 * Ids de los diseños, en el orden en que se presentan. Los cuatro primeros son los históricos
 * (sus ids no cambian); los corazones y los de dos cielos van al final (iteración 3), y después
 * Nacimiento y Mascotas (iteración 7). Quien exponga estos ids en una API tiene que mantener su
 * lista en el mismo orden.
 */
export const STYLE_IDS = [
  'celestial-noir',
  'ivory-atlas',
  'deep-cosmos',
  'observatory',
  'midnight-blue',
  'pure-white',
  'graphite-plate',
  'celestial-gold',
  'lunar-silver',
  'eclipse',
  'aurora',
  'nebula',
  'vintage-chart',
  'contemporary',
  'asymmetric',
  'architectural',
  'delicate',
  'anniversary',
  'birth',
  'museum',
  'high-contrast',
  'cyanotype',
  'abstract',
  'organic',
  'heart-noir',
  'heart-ivory',
  'heart-blush',
  'heart-bordeaux',
  'heart-white',
  'two-skies-side',
  'two-skies-stacked',
  'two-skies-overlap',
  'two-hearts',
  'newborn-welcome',
  'newborn-guide-star',
  'newborn-moon',
  'newborn-night',
  'pet-home',
] as const;

export type StyleId = (typeof STYLE_IDS)[number];

export interface FamilySummary {
  readonly id: StyleFamily;
  readonly name: string;
  readonly description: string;
  /** Cielos (momentos) que piden los diseños de la familia. */
  readonly skies: 1 | 2;
}

/** Todas las familias, en orden de presentación. */
export const DESIGN_FAMILIES: readonly FamilySummary[] = [
  { id: 'classic', name: 'Clásicos', description: 'Atemporales: papel, tinta y mucho aire.', skies: 1 },
  { id: 'celestial', name: 'Celestiales', description: 'Luz, brillo y profundidad: el cielo como protagonista.', skies: 1 },
  { id: 'editorial', name: 'Editoriales', description: 'Cartografía, tipografía y retícula: el mapa como pieza de diseño.', skies: 1 },
  { id: 'romantic', name: 'Románticos', description: 'Para regalar una fecha: delicados, cálidos, personales.', skies: 1 },
  { id: 'fine-art', name: 'Arte', description: 'Texturas, contraste y composición de galería.', skies: 1 },
  { id: 'heart', name: 'Corazones', description: 'El cielo de esa noche dentro de un corazón.', skies: 1 },
  { id: 'two-skies', name: 'Dos cielos', description: 'Dos momentos, una historia: cada cielo con su fecha y su lugar.', skies: 2 },
  { id: 'newborn', name: 'Nacimientos', description: 'El cielo de la hora exacta en que llegó, con su nombre y sus primeros datos.', skies: 1 },
  { id: 'pets', name: 'Mascotas', description: 'La noche en que llegó a casa.', skies: 1 },
];

/** Metadatos livianos para la interfaz (sin tocar la geometría del template). */
export interface StyleSummary {
  readonly id: StyleId;
  readonly name: string;
  readonly family: StyleFamily;
  readonly summary: string;
  readonly description: string;
  /** Colores de muestra: papel, disco, tinta y acento. */
  readonly swatches: { readonly paper: string; readonly disc: string; readonly ink: string; readonly accent: string };
  readonly dark: boolean;
  /** Cielos (momentos) que necesita. */
  readonly skies: 1 | 2;
  /** Geometría de los cielos. */
  readonly geometry: SkyShape;
}
