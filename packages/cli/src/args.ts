import { MAX_YEAR, MIN_YEAR, resolveCivilTime, type AstroInputError } from '@astraeon/astro-engine';
import { LANGUAGES, POSTER_SIZES, POSTER_STYLES, type Language, type PosterSizeId, type StyleId } from '@astraeon/render-engine';
import { parseArgs } from 'node:util';

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export const FORMATS = ['pdf', 'png', 'svg'] as const;
export type Format = (typeof FORMATS)[number];

/** When and where: shared by every command that computes a sky. */
export interface Moment {
  readonly local: string;
  readonly timeZone: string;
  readonly latitude: number;
  readonly longitude: number;
  /** False when no time was given: outputs do not print one. */
  readonly showTime: boolean;
}

/** The second sky of a two-sky design. */
export interface SecondSky extends Moment {
  readonly placeName: string;
  readonly caption: string;
}

export interface RenderRequest extends Moment {
  readonly placeName: string;
  /** Line under the first sky (two-sky designs only). */
  readonly caption: string;
  readonly second: SecondSky | undefined;
  /** Language of the words the map prints on its own (date, cardinal points, names). */
  readonly language: Language;
  readonly title: string;
  readonly dedication: string;
  readonly styleId: StyleId;
  readonly sizeId: PosterSizeId;
  readonly format: Format;
  readonly dpi: number;
  readonly bleed: boolean;
  readonly out: string;
  readonly force: boolean;
  readonly catalogFile: string | undefined;
  readonly offline: boolean;
}

const isStyle = (id: string): id is StyleId => Object.hasOwn(POSTER_STYLES, id);
const isSize = (id: string): id is PosterSizeId => Object.hasOwn(POSTER_SIZES, id);
const isFormat = (value: string): value is Format => (FORMATS as readonly string[]).includes(value);

function number(name: string, raw: string | undefined, min: number, max: number): number {
  if (raw === undefined) throw new UsageError(`--${name} is required.`);
  const value = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(value) || value < min || value > max) throw new UsageError(`--${name} must be a number between ${String(min)} and ${String(max)} (got "${raw}").`);
  return value;
}

/**
 * A UTC offset is not a time zone: it does not know the daylight-saving rules of that year, so the
 * same offset gives the wrong hour for half of the dates. Only IANA names are accepted.
 */
export function ianaZone(value: string, label: string): string {
  if (/^(?:UTC|GMT|Etc\/GMT)?\s*[+-]\s*\d/i.test(value.trim()) || /^[+-]?\d/.test(value.trim())) {
    throw new UsageError(`${label} must be an IANA time zone name such as Europe/Madrid or America/Argentina/Buenos_Aires, not a UTC offset ("${value}").`);
  }
  return value;
}

/** `--date`, `--time`, `--tz`, `--lat`, `--lon`, validated. */
export function parseMoment(values: { readonly date?: string | undefined; readonly time?: string | undefined; readonly tz?: string | undefined; readonly lat?: string | undefined; readonly lon?: string | undefined }, suffix = ''): Moment {
  const date = values.date;
  if (date === undefined) throw new UsageError(`--date${suffix} is required, as YYYY-MM-DD.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new UsageError(`--date${suffix} must be written as YYYY-MM-DD.`);
  if (values.time !== undefined && !/^\d{2}:\d{2}$/.test(values.time)) throw new UsageError(`--time${suffix} must be HH:mm (24 h, local time at the place).`);
  if (values.tz === undefined || values.tz === '') throw new UsageError(`--tz${suffix} is required: the IANA time zone of the place, e.g. America/Argentina/Buenos_Aires.`);
  return {
    local: `${date}T${values.time ?? '00:00'}`,
    timeZone: ianaZone(values.tz, `--tz${suffix}`),
    latitude: number(`lat${suffix}`, values.lat, -90, 90),
    longitude: number(`lon${suffix}`, values.lon, -180, 180),
    showTime: values.time !== undefined,
  };
}

/**
 * `--lat -34.6` → `--lat=-34.6`. The standard parser reads a value that starts with a dash as
 * another flag, and half the planet has negative coordinates.
 */
export function joinNegativeNumbers(argv: readonly string[]): string[] {
  const joined: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    const next = argv[i + 1];
    if (/^--(lat|lon)2?$/.test(arg) && next !== undefined && /^-[\d.]/.test(next)) {
      joined.push(`${arg}=${next}`);
      i += 1;
    } else joined.push(arg);
  }
  return joined;
}

/** Arguments of `astraeon render`. Strict: unknown flags are errors, nothing is guessed. */
export function parseRenderArgs(argv: readonly string[]): RenderRequest {
  let values;
  try {
    ({ values } = parseArgs({
      args: joinNegativeNumbers(argv),
      strict: true,
      allowPositionals: false,
      options: {
        date: { type: 'string' },
        time: { type: 'string' },
        tz: { type: 'string' },
        lat: { type: 'string' },
        lon: { type: 'string' },
        place: { type: 'string' },
        caption: { type: 'string' },
        date2: { type: 'string' },
        time2: { type: 'string' },
        tz2: { type: 'string' },
        lat2: { type: 'string' },
        lon2: { type: 'string' },
        place2: { type: 'string' },
        caption2: { type: 'string' },
        title: { type: 'string' },
        dedication: { type: 'string' },
        style: { type: 'string' },
        lang: { type: 'string' },
        size: { type: 'string' },
        format: { type: 'string' },
        dpi: { type: 'string' },
        bleed: { type: 'boolean' },
        out: { type: 'string', short: 'o' },
        force: { type: 'boolean' },
        'catalog-file': { type: 'string' },
        offline: { type: 'boolean' },
      },
    }));
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }

  const moment = parseMoment(values);
  if (values.out === undefined || values.out === '') throw new UsageError('--out is required: the file to write.');

  const style = values.style ?? 'celestial-noir';
  if (!isStyle(style)) throw new UsageError(`Unknown style "${style}". Run "astraeon styles" to list them.`);
  const size = values.size ?? 'a3';
  if (!isSize(size)) throw new UsageError(`Unknown size "${size}". Run "astraeon sizes" to list them.`);
  const extension = /\.([a-z]+)$/i.exec(values.out)?.[1]?.toLowerCase();
  const format = values.format ?? extension ?? '';
  if (!isFormat(format)) throw new UsageError(`Unknown format "${format}". Use --format pdf, png or svg (or an --out ending in one of them).`);
  const language = values.lang ?? 'en';
  if (!isLanguage(language)) throw new UsageError(`Unknown language "${language}". Use --lang ${LANGUAGES.join(' or ')}.`);
  if (extension !== undefined && isFormat(extension) && extension !== format) throw new UsageError(`--format ${format} does not match the extension of --out (.${extension}).`);
  for (const [flag, value, max] of [
    ['--title', values.title, TITLE_MAX],
    ['--place', values.place, PLACE_MAX],
    ['--place2', values.place2, PLACE_MAX],
    ['--dedication', values.dedication, DEDICATION_MAX],
    ['--caption', values.caption, CAPTION_MAX],
    ['--caption2', values.caption2, CAPTION_MAX],
  ] as const) {
    if (Array.from(value ?? '').length > max) throw new UsageError(`${flag} is limited to ${String(max)} characters.`);
  }
  if (values.dpi !== undefined && format !== 'png') throw new UsageError('--dpi only applies to PNG: PDF and SVG are vector files.');
  const secondGiven = [values.date2, values.time2, values.tz2, values.lat2, values.lon2, values.place2, values.caption2].some((v) => v !== undefined);
  const twoSkies = POSTER_STYLES[style].skyCount === 2;
  if (twoSkies && values.date2 === undefined) throw new UsageError(`Style "${style}" draws two skies: add the second moment with --date2, --tz2, --lat2 and --lon2 (and optionally --time2, --place2).`);
  if (!twoSkies && (secondGiven || values.caption !== undefined)) throw new UsageError(`Style "${style}" draws one sky. Choose a two-sky style ("astraeon styles") or remove the second moment and the captions.`);
  const second = twoSkies
    ? { ...parseMoment({ date: values.date2, time: values.time2, tz: values.tz2, lat: values.lat2, lon: values.lon2 }, '2'), placeName: values.place2 ?? '', caption: values.caption2 ?? '' }
    : undefined;

  return {
    ...moment,
    placeName: values.place ?? '',
    caption: values.caption ?? '',
    second,
    language,
    title: values.title ?? '',
    dedication: values.dedication ?? '',
    styleId: style,
    sizeId: size,
    format,
    dpi: values.dpi === undefined ? 300 : number('dpi', values.dpi, 72, 600),
    bleed: values.bleed ?? false,
    out: values.out,
    force: values.force ?? false,
    catalogFile: values['catalog-file'],
    offline: values.offline ?? false,
  };
}

const isLanguage = (value: string): value is Language => LANGUAGES.some((l) => l === value);

/** Longest title the designs lay out without cutting it. */
export const TITLE_MAX = 60;
export const PLACE_MAX = 80;
export const DEDICATION_MAX = 160;
export const CAPTION_MAX = 60;

/** The engine reports bad dates and places in Spanish (its first language); the command line speaks English. */
export function describeAstroError(error: AstroInputError): string {
  if (error.code === 'INVALID_TIME_ZONE') return 'Unknown time zone. Use an IANA name such as Europe/Madrid or America/Argentina/Buenos_Aires.';
  if (error.code === 'INVALID_LOCAL_TIME') return 'That date or time does not exist. Use a real calendar date (YYYY-MM-DD) and a 24 h time (HH:mm).';
  if (error.code === 'DATE_OUT_OF_RANGE') return `The year must be between ${String(MIN_YEAR)} and ${String(MAX_YEAR)}.`;
  return 'The latitude must be between -90 and 90 and the longitude between -180 and 180.';
}

/**
 * A sentence for the person when the clock time given is special at that place: skipped by a
 * daylight-saving change, or lived twice. `null` for an ordinary time.
 */
export function clockNote(moment: { readonly local: string; readonly timeZone: string; readonly showTime: boolean }): string | null {
  if (!moment.showTime) return null;
  const { resolution } = resolveCivilTime(moment.local, moment.timeZone);
  const time = moment.local.slice(11);
  if (resolution === 'gap') return `Note: ${time} did not exist that day in ${moment.timeZone} (the clocks moved forward). The sky is drawn as if they had not, one hour later on the clock, and the map still prints ${time}.`;
  if (resolution === 'ambiguous') return `Note: ${time} happened twice that day in ${moment.timeZone} (the clocks moved back). The first one is used.`;
  return null;
}
