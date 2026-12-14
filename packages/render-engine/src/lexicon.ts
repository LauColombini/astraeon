/**
 * Idioma de los textos que el póster escribe por su cuenta (fecha, cardinales, nombres de astros,
 * rótulos de las fichas). No toca el cielo ni la composición: con el mismo momento y diseño, cambia
 * solo qué palabras se dibujan. El predeterminado es español, que es lo que usa la web.
 */
import type { ChartProjection } from '@astraeon/astro-engine';

export type Language = 'es' | 'en';
export const LANGUAGES: readonly Language[] = ['es', 'en'];
export const DEFAULT_LANGUAGE: Language = 'es';

type BodyId = 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';
type MoonPhase = 'new' | 'waxing-crescent' | 'first-quarter' | 'waxing-gibbous' | 'full' | 'waning-gibbous' | 'last-quarter' | 'waning-crescent';
type LabelKey = 'place' | 'date' | 'dateTime' | 'time' | 'coordinates' | 'siderealTime' | 'moon' | 'planets' | 'weight' | 'length' | 'chart' | 'projection';

export interface Lexicon {
  readonly language: Language;
  readonly months: readonly string[];
  readonly bodies: Readonly<Record<BodyId, string>>;
  readonly moonPhases: Readonly<Record<MoonPhase, string>>;
  /** Letra del oeste en la rosa del disco. */
  readonly west: string;
  readonly labels: Readonly<Record<LabelKey, string>>;
  readonly projections: Readonly<Record<ChartProjection['kind'], string>>;
  /** Título del documento cuando el póster no lleva título. */
  readonly untitled: string;
}

const ES: Lexicon = {
  language: 'es',
  months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  bodies: { sun: 'Sol', moon: 'Luna', mercury: 'Mercurio', venus: 'Venus', mars: 'Marte', jupiter: 'Júpiter', saturn: 'Saturno', uranus: 'Urano', neptune: 'Neptuno' },
  moonPhases: {
    new: 'Luna nueva',
    'waxing-crescent': 'Luna creciente',
    'first-quarter': 'Cuarto creciente',
    'waxing-gibbous': 'Gibosa creciente',
    full: 'Luna llena',
    'waning-gibbous': 'Gibosa menguante',
    'last-quarter': 'Cuarto menguante',
    'waning-crescent': 'Luna menguante',
  },
  west: 'O',
  labels: {
    place: 'LUGAR',
    date: 'FECHA',
    dateTime: 'FECHA Y HORA LOCAL',
    time: 'HORA',
    coordinates: 'COORDENADAS',
    siderealTime: 'TIEMPO SIDÉREO LOCAL',
    moon: 'LUNA',
    planets: 'PLANETAS',
    weight: 'PESO',
    length: 'MEDIDA',
    chart: 'CARTA CELESTE',
    projection: 'PROYECCIÓN',
  },
  projections: { stereographic: 'ESTEREOGRÁFICA', equidistant: 'EQUIDISTANTE', 'equal-area': 'EQUIVALENTE', orthographic: 'ORTOGRÁFICA' },
  untitled: 'Mapa estelar',
};

const EN: Lexicon = {
  language: 'en',
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  bodies: { sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune' },
  moonPhases: {
    new: 'New Moon',
    'waxing-crescent': 'Waxing crescent',
    'first-quarter': 'First quarter',
    'waxing-gibbous': 'Waxing gibbous',
    full: 'Full Moon',
    'waning-gibbous': 'Waning gibbous',
    'last-quarter': 'Last quarter',
    'waning-crescent': 'Waning crescent',
  },
  west: 'W',
  labels: {
    place: 'PLACE',
    date: 'DATE',
    dateTime: 'LOCAL DATE AND TIME',
    time: 'TIME',
    coordinates: 'COORDINATES',
    siderealTime: 'LOCAL SIDEREAL TIME',
    moon: 'MOON',
    planets: 'PLANETS',
    weight: 'WEIGHT',
    length: 'LENGTH',
    chart: 'CELESTIAL CHART',
    projection: 'PROJECTION',
  },
  projections: { stereographic: 'STEREOGRAPHIC', equidistant: 'EQUIDISTANT', 'equal-area': 'EQUAL-AREA', orthographic: 'ORTHOGRAPHIC' },
  untitled: 'Star map',
};

export function lexiconFor(language: Language = DEFAULT_LANGUAGE): Lexicon {
  return language === 'en' ? EN : ES;
}

/** Línea de la proyección en la carta técnica: el adjetivo va después en español y antes en inglés. */
export function projectionLine(lex: Lexicon, kind: ChartProjection['kind']): string {
  return lex.language === 'en' ? `${lex.projections[kind]} ${lex.labels.projection}` : `${lex.labels.projection} ${lex.projections[kind]}`;
}

/** Nombre de una constelación: en inglés se usa el nombre latino oficial, que es el que traen las cartas. */
export function constellationName(lex: Lexicon, c: { readonly latinName: string; readonly spanishName: string }): string {
  if (lex.language !== 'en') return c.spanishName;
  // Los datos separan las palabras del nombre latino con un espacio fino que las tipografías no
  // tienen, y escriben «Maior» a la manera clásica; la forma oficial de la IAU es «Major».
  return c.latinName.replace(/[\u2000-\u200a\u00a0]/g, ' ').replace(/\bMaior\b/g, 'Major');
}
