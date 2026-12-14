import type { StarCatalog } from '../catalog/types.ts';
import type { HorizontalPoint } from '../horizontal.ts';
import type { BodyId } from '../positions/bodies.ts';

export type ConstellationVertex = number | readonly [raDeg: number, decDeg: number];

export interface ConstellationData {
  readonly constellations: readonly {
    readonly id: string;
    readonly la: string;
    readonly es: string;
    readonly rank: number;
    readonly labels: readonly (readonly [number, number])[];
    readonly lines: readonly (readonly ConstellationVertex[])[];
  }[];
}

export interface StarNameData {
  readonly names: Readonly<Record<string, { readonly n?: string; readonly es?: string; readonly b?: string; readonly c?: string }>>;
}

export interface MilkyWayData {
  /** Ternas planas [ra, dec, nivel]. */
  readonly samples: readonly number[];
}

/** Datos astronómicos de entrada. El motor no los carga: quien lo usa decide cómo (import, fetch, fs). */
export interface SkyData {
  readonly stars: StarCatalog;
  readonly constellations: ConstellationData;
  readonly starNames?: StarNameData;
  readonly milkyWay?: MilkyWayData;
}

export interface SkyStar extends HorizontalPoint {
  readonly hip: number;
  readonly magnitude: number;
  /** Índice de color B-V; null si el catálogo no lo informa. */
  readonly colorIndex: number | null;
  /** Nombre propio IAU, si tiene. */
  readonly name?: string;
  /** Nombre en español, si difiere del propio. */
  readonly nameEs?: string;
  readonly bayer?: string;
  readonly constellation?: string;
}

export interface SkyConstellation {
  readonly id: string;
  readonly latinName: string;
  readonly spanishName: string;
  /** 1 = más prominente, 3 = menos. */
  readonly rank: number;
  /** Tramos visibles de la figura (recortados en el horizonte). */
  readonly segments: readonly (readonly [HorizontalPoint, HorizontalPoint])[];
  /** Fracción de la longitud angular de la figura que está sobre el horizonte, [0, 1]. */
  readonly visibleFraction: number;
  /** Posición sugerida para el rótulo (la más alta de las definidas), o null si queda bajo el horizonte. */
  readonly label: HorizontalPoint | null;
}

export type SkyLight = 'day' | 'civil-twilight' | 'nautical-twilight' | 'astronomical-twilight' | 'night';

export type MoonPhaseName =
  | 'new'
  | 'waxing-crescent'
  | 'first-quarter'
  | 'waxing-gibbous'
  | 'full'
  | 'waning-gibbous'
  | 'last-quarter'
  | 'waning-crescent';

export interface SkyBody extends HorizontalPoint {
  readonly id: BodyId;
  readonly magnitude: number;
  readonly aboveHorizon: boolean;
}

export interface SkyMoon extends SkyBody {
  readonly id: 'moon';
  readonly phaseAngle: number;
  readonly illuminatedFraction: number;
  readonly phaseName: MoonPhaseName;
  /** Punto a ~0.5° de la Luna en dirección al Sol: define hacia dónde mira el limbo iluminado. */
  readonly towardSun: HorizontalPoint;
}

export interface MilkyWaySample extends HorizontalPoint {
  /** 1 (halo exterior) a 5 (núcleo). */
  readonly level: number;
}

export interface SkyModel {
  readonly observer: { readonly latitude: number; readonly longitude: number };
  readonly instant: {
    readonly utcMs: number;
    readonly utcIso: string;
    /** Tiempo sidéreo local aparente, horas. */
    readonly localSiderealHours: number;
  };
  readonly options: { readonly magnitudeLimit: number; readonly minAltitude: number };
  readonly sun: SkyBody & { readonly id: 'sun'; readonly light: SkyLight };
  readonly moon: SkyMoon;
  readonly planets: readonly SkyBody[];
  /** Estrellas sobre el horizonte, ordenadas por magnitud ascendente (las más brillantes primero). */
  readonly stars: readonly SkyStar[];
  readonly constellations: readonly SkyConstellation[];
  /** Muestras de la Vía Láctea. Incluye un margen de 8° bajo el horizonte para que el render pueda trazar contornos continuos hasta el borde. */
  readonly milkyWay: readonly MilkyWaySample[];
  /** Líneas de referencia J2000, recortadas en el horizonte. Cada línea es una lista de tramos visibles. */
  readonly referenceLines: {
    readonly ecliptic: readonly (readonly HorizontalPoint[])[];
    readonly equator: readonly (readonly HorizontalPoint[])[];
    /** Paralelos de declinación cada 30° (sin el ecuador). */
    readonly parallels: readonly { readonly declination: number; readonly lines: readonly (readonly HorizontalPoint[])[] }[];
    /** Meridianos de ascensión recta cada 2 h. */
    readonly meridians: readonly { readonly rightAscensionHours: number; readonly lines: readonly (readonly HorizontalPoint[])[] }[];
  };
  /** Polo celeste elevado: norte en el hemisferio norte, sur en el sur. */
  readonly celestialPole: HorizontalPoint & { readonly which: 'north' | 'south' };
  /** Coordenadas ecuatoriales J2000 del cenit, grados. */
  readonly zenith: { readonly rightAscension: number; readonly declination: number };
}
