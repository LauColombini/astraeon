import { buildClientSky, fromClientSky, resolveCivilTime, type ClientSky, type ResolvedMoment, type SkyModel } from '@astraeon/astro-engine';
import {
  POSTER_STYLES,
  composePoster,
  formatCoordinates,
  formatLength,
  formatLongDate,
  formatTime,
  formatWeight,
  type Language,
  type PaletteId,
  type PosterComposition,
  type PosterElements,
  type PosterLayers,
  type PosterSizeId,
  type PosterTexts,
  type SkyCaption,
  type StyleId,
} from '@astraeon/render-engine';
import { loadFontLibrary, loadSkyData } from './assets.ts';

/** Un cielo más (composiciones de dos cielos): su momento, su lugar y su frase. */
export interface SkyMomentSpec {
  readonly local: string;
  readonly timeZone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly placeName: string;
  readonly caption?: string;
  readonly showTime?: boolean;
}

/** Ficha del bebé (familia Nacimiento). Todo opcional. */
export interface NewbornSpec {
  readonly name?: string;
  /** Peso al nacer en gramos y cómo mostrarlo. */
  readonly weightGrams?: number;
  readonly weightUnit?: 'g' | 'kg';
  /** Medida al nacer en milímetros (se muestra en centímetros). */
  readonly lengthMm?: number;
}

/** Todo lo que define un mapa: guardándolo se puede regenerar idéntico. */
export interface PosterSpec {
  /** Hora de pared `YYYY-MM-DDTHH:mm` en la zona `timeZone` (primer cielo). */
  readonly local: string;
  readonly timeZone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly placeName: string;
  readonly title: string;
  readonly dedication: string;
  readonly styleId: StyleId;
  readonly sizeId: PosterSizeId;
  readonly layers?: Partial<PosterLayers>;
  /** Elementos cartográficos; pisan a `layers`. */
  readonly elements?: Partial<PosterElements>;
  /** Si el cliente no conoce la hora, el póster no la muestra. */
  readonly showTime?: boolean;
  /** Frase del primer cielo (composiciones de dos cielos). */
  readonly caption?: string;
  /** Idioma de la fecha, las coordenadas y los rótulos que el póster escribe solo. Predeterminado: español. */
  readonly language?: Language;
  /** Cielos adicionales (los diseños de dos cielos piden uno). */
  readonly extraSkies?: readonly SkyMomentSpec[];
  /** Paleta por ocasión (solo recolorea; ADR 0024). */
  readonly paletteId?: PaletteId;
  /** Ficha del bebé: la dibujan solo los diseños de la familia Nacimiento. */
  readonly newborn?: NewbornSpec;
}

export interface BuiltPoster extends PosterComposition {
  /** Momento resuelto del primer cielo. */
  readonly moment: ResolvedMoment;
  /** El cielo tal como lo compuso el póster: el mismo cielo compacto que recibe el preview. */
  readonly sky: SkyModel;
  /** Todos los momentos y cielos, en orden (el primero es `moment`/`sky`). */
  readonly moments: readonly ResolvedMoment[];
  readonly skies: readonly SkyModel[];
}

const dateLineOf = (local: string, showTime: boolean | undefined, language: Language | undefined): string => {
  const date = formatLongDate(local, language);
  return showTime === false ? date : `${date} · ${formatTime(local, language)}`;
};

/** Textos derivados de los datos del evento, con el mismo formato en preview y archivo final. */
export function posterTexts(spec: PosterSpec): PosterTexts {
  return {
    title: spec.title,
    dedication: spec.dedication,
    place: spec.placeName,
    dateLine: dateLineOf(spec.local, spec.showTime, spec.language),
    coordinatesLine: formatCoordinates(spec.latitude, spec.longitude, spec.language),
    ...(spec.caption !== undefined && { caption: spec.caption }),
    ...(POSTER_STYLES[spec.styleId].family === 'newborn' && {
      newborn: {
        name: spec.newborn?.name ?? '',
        date: formatLongDate(spec.local, spec.language),
        time: spec.showTime === false ? '' : formatTime(spec.local, spec.language),
        weight: spec.newborn?.weightGrams === undefined ? '' : formatWeight(spec.newborn.weightGrams, spec.newborn.weightUnit ?? 'kg', spec.language),
        length: spec.newborn?.lengthMm === undefined ? '' : formatLength(spec.newborn.lengthMm, spec.language),
      },
    }),
  };
}

/** Textos propios de un cielo adicional. */
export function skyCaption(moment: SkyMomentSpec, language?: Language): SkyCaption {
  return {
    caption: moment.caption ?? '',
    place: moment.placeName,
    dateLine: dateLineOf(moment.local, moment.showTime, language),
    coordinatesLine: formatCoordinates(moment.latitude, moment.longitude, language),
  };
}

/** Lugar e instante de un cielo, ya resueltos. */
export interface SkyTarget {
  readonly utcMs: number;
  readonly latitude: number;
  readonly longitude: number;
}

/** Fuente del cielo compacto: por defecto se calcula; la API pasa la suya, con caché. */
export type ClientSkySource = (target: SkyTarget) => ClientSky;

const computeSky: ClientSkySource = (target) => buildClientSky(target, loadSkyData());

export interface BuildPosterOptions {
  /** Cielo compacto por momento. Tiene que devolver lo mismo que `buildClientSky` (es una caché, no otro cálculo). */
  readonly skySource?: ClientSkySource;
}

/** Un cielo por momento, por el mismo camino compacto que sirve `POST /api/v1/sky`. */
function skyFor(moment: { readonly local: string; readonly timeZone: string; readonly latitude: number; readonly longitude: number }, source: ClientSkySource): { resolved: ResolvedMoment; sky: SkyModel } {
  const resolved = resolveCivilTime(moment.local, moment.timeZone);
  return { resolved, sky: fromClientSky(source({ utcMs: resolved.utcMs, latitude: moment.latitude, longitude: moment.longitude })) };
}

/**
 * Calcula los cielos y compone la escena del póster en el servidor. Cada cielo pasa por el mismo
 * formato compacto que sirve `POST /api/v1/sky` (`buildClientSky` → `fromClientSky`): así el
 * archivo final y el preview del navegador componen exactamente los mismos cielos. Dos cielos son
 * dos llamadas al mismo cálculo, no otro motor.
 */
export function buildPoster(spec: PosterSpec, options: BuildPosterOptions = {}): BuiltPoster {
  const source = options.skySource ?? computeSky;
  const first = skyFor(spec, source);
  const extra = (spec.extraSkies ?? []).map((m) => ({ ...skyFor(m, source), texts: skyCaption(m, spec.language) }));
  const composition = composePoster(
    {
      sky: first.sky,
      styleId: spec.styleId,
      sizeId: spec.sizeId,
      texts: posterTexts(spec),
      ...(spec.language !== undefined && { language: spec.language }),
      ...(spec.layers !== undefined && { layers: spec.layers }),
      ...(spec.elements !== undefined && { elements: spec.elements }),
      ...(extra.length > 0 && { extraSkies: extra.map((e) => ({ sky: e.sky, texts: e.texts })) }),
      ...(spec.paletteId !== undefined && { paletteId: spec.paletteId }),
    },
    loadFontLibrary(),
  );
  return {
    ...composition,
    moment: first.resolved,
    sky: first.sky,
    moments: [first.resolved, ...extra.map((e) => e.resolved)],
    skies: [first.sky, ...extra.map((e) => e.sky)],
  };
}
