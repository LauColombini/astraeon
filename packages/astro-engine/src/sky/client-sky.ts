/**
 * Cielo compacto para el cliente: la forma en que un `SkyModel` viaja del servidor al navegador.
 *
 * Es una función pura sobre la salida de `buildSkyModel`: no cambia ningún cálculo, solo redondea
 * y recorta. La usan los dos caminos del póster (el preview del navegador, que la recibe por la API,
 * y el archivo final del servidor), así ambos componen exactamente el mismo cielo.
 *
 * Qué queda afuera a propósito: números de catálogo (HIP), metadatos de los datos de origen y
 * cualquier objeto que no esté sobre el horizonte o por encima de la magnitud límite. Las figuras
 * llegan como tramos ya recortados en coordenadas horizontales, no como listas de estrellas.
 */
import { BODY_IDS, type BodyId } from '../positions/bodies.ts';
import type { HorizontalPoint } from '../horizontal.ts';
import { buildSkyModel, type SkyModelInput, type SkyModelOptions } from './sky-model.ts';
import type { MoonPhaseName, SkyBody, SkyConstellation, SkyData, SkyLight, SkyModel, SkyStar } from './types.ts';

/** Versión del formato. Cambia solo si cambia la forma o la precisión del cielo compacto. */
export const CLIENT_SKY_VERSION = 1;

/**
 * Decimales de cada magnitud. Elegidos midiendo el póster rasterizado con y sin redondeo:
 *  - Ángulos horizontales: 0,001°. En un 50 × 70 el horizonte estereográfico avanza ~3,5 mm por grado,
 *    así que 0,001° son ~0,004 mm: menos que el redondeo del propio SVG (0,01 mm). Con 0,01° la
 *    diferencia ya aparece en el antialiasing (8 veces más píxeles distintos).
 *  - Vía Láctea: 0,01°. Son muestras para trazar isofotas suaves; con 0,01° el raster no cambia
 *    respecto de 0,001°.
 *  - Magnitud: 2 decimales (la del catálogo). Índice de color: 3 (la del catálogo; el tinte por
 *    temperatura usa umbrales y redondear más podría cambiar de clase una estrella).
 */
export const CLIENT_SKY_PRECISION = {
  angle: 3,
  milkyWay: 2,
  magnitude: 2,
  colorIndex: 3,
  fraction: 4,
  siderealHours: 6,
  equatorial: 4,
} as const;

/** Precisión de la clave canónica de un cielo: 1 s y 0,0001° de latitud/longitud (~11 m). */
const KEY_LON_LAT_DECIMALS = 4;

type Pair = readonly [altitude: number, azimuth: number];
/** [altura, acimut, magnitud, sobre el horizonte]. */
type BodyTuple = readonly [altitude: number, azimuth: number, magnitude: number, aboveHorizon: boolean];

export interface ClientSkyStarName {
  /** Posición de la estrella en `stars`. */
  readonly i: number;
  readonly n?: string;
  readonly es?: string;
  readonly b?: string;
  readonly c?: string;
}

export interface ClientSkyConstellation {
  readonly id: string;
  readonly la: string;
  readonly es: string;
  readonly rank: number;
  /** Fracción visible de la figura. */
  readonly vf: number;
  readonly label: Pair | null;
  /** Tramos visibles, planos: [altA, azA, altB, azB, …]. */
  readonly seg: readonly number[];
}

/** Polilínea plana: [alt, az, alt, az, …]. */
type FlatLine = readonly number[];

export interface ClientSky {
  readonly v: typeof CLIENT_SKY_VERSION;
  /** Instante UTC canónico, ms. */
  readonly t: number;
  readonly lat: number;
  readonly lon: number;
  /** Tiempo sidéreo local, horas. */
  readonly lst: number;
  /** Cenit en coordenadas ecuatoriales [ascensión recta, declinación], grados. */
  readonly zen: readonly [number, number];
  readonly lim: number;
  readonly minAlt: number;
  readonly sun: BodyTuple;
  readonly light: SkyLight;
  readonly moon: {
    readonly p: BodyTuple;
    readonly phase: number;
    readonly frac: number;
    readonly name: MoonPhaseName;
    readonly toward: Pair;
  };
  readonly planets: readonly (readonly [id: BodyId, altitude: number, azimuth: number, magnitude: number, aboveHorizon: boolean])[];
  /** Estrellas visibles, de la más brillante a la más débil: [altura, acimut, magnitud, B−V | null]. */
  readonly stars: readonly (readonly [altitude: number, azimuth: number, magnitude: number, colorIndex: number | null])[];
  readonly names: readonly ClientSkyStarName[];
  readonly constellations: readonly ClientSkyConstellation[];
  /** Muestras de la Vía Láctea, planas: [alt, az, nivel, …]. */
  readonly milkyWay: readonly number[];
  readonly ref: {
    readonly ecl: readonly FlatLine[];
    readonly eq: readonly FlatLine[];
    readonly par: readonly { readonly d: number; readonly l: readonly FlatLine[] }[];
    readonly mer: readonly { readonly h: number; readonly l: readonly FlatLine[] }[];
  };
  readonly pole: { readonly which: 'north' | 'south'; readonly alt: number; readonly az: number };
}

export interface ClientSkyPrecision {
  readonly angle: number;
  readonly milkyWay: number;
  readonly magnitude: number;
  readonly colorIndex: number;
  readonly fraction: number;
  readonly siderealHours: number;
  readonly equatorial: number;
}

/** Redondeo estable para JSON: nunca devuelve -0 (JSON lo escribe como 0 y el ida y vuelta cambiaría el valor). */
function rounder(decimals: number): (value: number) => number {
  const f = 10 ** decimals;
  return (value) => Math.round(value * f) / f + 0;
}

/**
 * Entrada canónica de un cielo: instante al segundo y coordenadas a 4 decimales. Es la clave de
 * caché del servidor y del navegador, y el instante con el que se calcula en los dos caminos.
 * No se redondea al minuto: entre 1900 y 1920 la Argentina usaba la hora de Córdoba (−4:16:48) y otras
 * zonas tenían desfases con segundos; mover el instante movería el cielo.
 */
export function canonicalSkyInput(input: SkyModelInput): SkyModelInput {
  const coord = rounder(KEY_LON_LAT_DECIMALS);
  return { utcMs: Math.round(input.utcMs / 1000) * 1000, latitude: coord(input.latitude), longitude: coord(input.longitude) };
}

/** Clave de caché de un cielo (sobre la entrada canónica). */
export function clientSkyKey(input: SkyModelInput): string {
  const c = canonicalSkyInput(input);
  return `${c.utcMs}|${c.latitude}|${c.longitude}`;
}

/** Compacta un `SkyModel` con una precisión dada. Exportada para las mediciones; usá `toClientSky`. */
export function compactSky(sky: SkyModel, precision: ClientSkyPrecision): ClientSky {
  const a = rounder(precision.angle);
  const mag = rounder(precision.magnitude);
  const bv = rounder(precision.colorIndex);
  const frac = rounder(precision.fraction);
  // El acimut vive en [0, 360): 359,9996 redondeado sería 360.
  const az = (value: number): number => {
    const r = a(value);
    return r >= 360 ? 0 : r;
  };
  const pair = (p: HorizontalPoint): Pair => [a(p.altitude), az(p.azimuth)];
  const body = (b: SkyBody): BodyTuple => [a(b.altitude), az(b.azimuth), mag(b.magnitude), b.aboveHorizon];
  const flat = (line: readonly HorizontalPoint[]): number[] => line.flatMap((p) => [a(p.altitude), az(p.azimuth)]);

  const names: ClientSkyStarName[] = [];
  sky.stars.forEach((s, i) => {
    if (s.name === undefined && s.nameEs === undefined && s.bayer === undefined && s.constellation === undefined) return;
    names.push({
      i,
      ...(s.name !== undefined && { n: s.name }),
      ...(s.nameEs !== undefined && { es: s.nameEs }),
      ...(s.bayer !== undefined && { b: s.bayer }),
      ...(s.constellation !== undefined && { c: s.constellation }),
    });
  });

  const mw = rounder(precision.milkyWay);
  const milkyWay: number[] = [];
  for (const sample of sky.milkyWay) {
    const azimuth = mw(sample.azimuth);
    milkyWay.push(mw(sample.altitude), azimuth >= 360 ? 0 : azimuth, sample.level);
  }

  return {
    v: CLIENT_SKY_VERSION,
    t: sky.instant.utcMs,
    lat: sky.observer.latitude,
    lon: sky.observer.longitude,
    lst: rounder(precision.siderealHours)(sky.instant.localSiderealHours),
    zen: [rounder(precision.equatorial)(sky.zenith.rightAscension), rounder(precision.equatorial)(sky.zenith.declination)],
    lim: sky.options.magnitudeLimit,
    minAlt: sky.options.minAltitude,
    sun: body(sky.sun),
    light: sky.sun.light,
    moon: { p: body(sky.moon), phase: a(sky.moon.phaseAngle), frac: frac(sky.moon.illuminatedFraction), name: sky.moon.phaseName, toward: pair(sky.moon.towardSun) },
    planets: sky.planets.map((p) => [p.id, a(p.altitude), az(p.azimuth), mag(p.magnitude), p.aboveHorizon] as const),
    stars: sky.stars.map((s) => [a(s.altitude), az(s.azimuth), mag(s.magnitude), s.colorIndex === null ? null : bv(s.colorIndex)] as const),
    names,
    constellations: sky.constellations.map((c) => ({
      id: c.id,
      la: c.latinName,
      es: c.spanishName,
      rank: c.rank,
      vf: frac(c.visibleFraction),
      label: c.label === null ? null : pair(c.label),
      seg: c.segments.flatMap(([p, q]) => [a(p.altitude), az(p.azimuth), a(q.altitude), az(q.azimuth)]),
    })),
    milkyWay,
    ref: {
      ecl: sky.referenceLines.ecliptic.map(flat),
      eq: sky.referenceLines.equator.map(flat),
      par: sky.referenceLines.parallels.map((p) => ({ d: p.declination, l: p.lines.map(flat) })),
      mer: sky.referenceLines.meridians.map((m) => ({ h: m.rightAscensionHours, l: m.lines.map(flat) })),
    },
    pole: { which: sky.celestialPole.which, alt: a(sky.celestialPole.altitude), az: az(sky.celestialPole.azimuth) },
  };
}

/** Compacta un `SkyModel` para el cliente con la precisión de producción. */
export function toClientSky(sky: SkyModel): ClientSky {
  return compactSky(sky, CLIENT_SKY_PRECISION);
}

/** Calcula el cielo compacto de una entrada (canonizada). Lo que sirve la API y lo que usa el archivo final. */
export function buildClientSky(input: SkyModelInput, data: SkyData, options: SkyModelOptions = {}): ClientSky {
  return toClientSky(buildSkyModel(canonicalSkyInput(input), data, options));
}

function unflatten(line: readonly number[]): HorizontalPoint[] {
  const points: HorizontalPoint[] = [];
  for (let k = 0; k + 1 < line.length; k += 2) points.push({ altitude: line[k] ?? 0, azimuth: line[k + 1] ?? 0 });
  return points;
}

const isBodyId = (id: string): id is BodyId => (BODY_IDS as readonly string[]).includes(id);

/**
 * Reconstruye un `SkyModel` a partir del cielo compacto, para `composePoster`. `hip` pasa a ser un
 * identificador opaco (−1, −2, … según el orden de brillo): no es un número de catálogo.
 */
export function fromClientSky(wire: ClientSky): SkyModel {
  const names = new Map(wire.names.map((n) => [n.i, n]));
  const stars: SkyStar[] = wire.stars.map(([altitude, azimuth, magnitude, colorIndex], i) => {
    const named = names.get(i);
    return {
      hip: -(i + 1),
      altitude,
      azimuth,
      magnitude,
      colorIndex,
      ...(named?.n !== undefined && { name: named.n }),
      ...(named?.es !== undefined && { nameEs: named.es }),
      ...(named?.b !== undefined && { bayer: named.b }),
      ...(named?.c !== undefined && { constellation: named.c }),
    };
  });

  const constellations: SkyConstellation[] = wire.constellations.map((c) => {
    const points = unflatten(c.seg);
    const segments: [HorizontalPoint, HorizontalPoint][] = [];
    for (let k = 0; k + 1 < points.length; k += 2) {
      const p = points[k];
      const q = points[k + 1];
      if (p !== undefined && q !== undefined) segments.push([p, q]);
    }
    return { id: c.id, latinName: c.la, spanishName: c.es, rank: c.rank, segments, visibleFraction: c.vf, label: c.label === null ? null : { altitude: c.label[0], azimuth: c.label[1] } };
  });

  const milkyWay: { altitude: number; azimuth: number; level: number }[] = [];
  for (let k = 0; k + 2 < wire.milkyWay.length; k += 3) {
    milkyWay.push({ altitude: wire.milkyWay[k] ?? 0, azimuth: wire.milkyWay[k + 1] ?? 0, level: wire.milkyWay[k + 2] ?? 1 });
  }

  const body = <I extends BodyId>(id: I, [altitude, azimuth, magnitude, aboveHorizon]: BodyTuple): SkyBody & { readonly id: I } => ({ id, altitude, azimuth, magnitude, aboveHorizon });
  const planets: SkyBody[] = wire.planets.flatMap(([id, altitude, azimuth, magnitude, aboveHorizon]) => (isBodyId(id) ? [{ id, altitude, azimuth, magnitude, aboveHorizon }] : []));

  return {
    observer: { latitude: wire.lat, longitude: wire.lon },
    instant: { utcMs: wire.t, utcIso: `${new Date(wire.t).toISOString().slice(0, 19)}Z`, localSiderealHours: wire.lst },
    options: { magnitudeLimit: wire.lim, minAltitude: wire.minAlt },
    sun: { ...body('sun', wire.sun), light: wire.light },
    moon: {
      ...body('moon', wire.moon.p),
      phaseAngle: wire.moon.phase,
      illuminatedFraction: wire.moon.frac,
      phaseName: wire.moon.name,
      towardSun: { altitude: wire.moon.toward[0], azimuth: wire.moon.toward[1] },
    },
    planets,
    stars,
    constellations,
    milkyWay,
    referenceLines: {
      ecliptic: wire.ref.ecl.map(unflatten),
      equator: wire.ref.eq.map(unflatten),
      parallels: wire.ref.par.map((p) => ({ declination: p.d, lines: p.l.map(unflatten) })),
      meridians: wire.ref.mer.map((m) => ({ rightAscensionHours: m.h, lines: m.l.map(unflatten) })),
    },
    celestialPole: { which: wire.pole.which, altitude: wire.pole.alt, azimuth: wire.pole.az },
    zenith: { rightAscension: wire.zen[0], declination: wire.zen[1] },
  };
}
