import { AstroInputError } from '../errors.ts';

/**
 * Cómo se resolvió la hora de pared:
 *  - `exact`: existe una única vez.
 *  - `gap`: no existió (salto de horario de verano); se interpreta con el desfase previo al
 *    salto, es decir, se desplaza hacia adelante la duración del salto.
 *  - `ambiguous`: existió dos veces (fin del horario de verano); se toma la primera.
 * Es la misma política que `fold=0` de Python y `disambiguation: 'compatible'` de Temporal.
 */
export type CivilTimeResolution = 'exact' | 'gap' | 'ambiguous';

export interface ResolvedMoment {
  /** Hora de pared recibida, normalizada a `YYYY-MM-DDTHH:mm`. */
  readonly local: string;
  /** Zona IANA. */
  readonly timeZone: string;
  readonly utcMs: number;
  /** Instante UTC en ISO 8601 con precisión de segundos. */
  readonly utcIso: string;
  /** Desfase respecto de UTC aplicado, en segundos (este positivo). */
  readonly offsetSeconds: number;
  readonly resolution: CivilTimeResolution;
}

/** Rango soportado por el producto (limitado por la efeméride de referencia DE421 usada en la validación). */
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2050;

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatters.get(timeZone);
  if (fmt === undefined) {
    try {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      });
    } catch {
      throw new AstroInputError('INVALID_TIME_ZONE', `Zona horaria desconocida: ${timeZone}`);
    }
    formatters.set(timeZone, fmt);
  }
  return fmt;
}

/** Desfase UTC (segundos, este positivo) vigente en `timeZone` en el instante `utcMs`. */
export function utcOffsetSeconds(utcMs: number, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(new Date(utcMs));
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    return part === undefined ? Number.NaN : Number(part.value);
  };
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((wall - Math.floor(utcMs / 1000) * 1000) / 1000);
}

/**
 * Convierte una hora civil de pared en un instante UTC usando la base de datos IANA del
 * runtime (ICU). Determinista para una misma versión de tzdata.
 */
export function resolveCivilTime(local: string, timeZone: string): ResolvedMoment {
  const match = LOCAL_RE.exec(local);
  if (match === null) {
    throw new AstroInputError('INVALID_LOCAL_TIME', `Formato de fecha y hora inválido: "${local}" (se espera YYYY-MM-DDTHH:mm)`);
  }
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number];
  const wallMs = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wallMs);
  const valid =
    hour <= 23 &&
    minute <= 59 &&
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  if (!valid) {
    throw new AstroInputError('INVALID_LOCAL_TIME', `Fecha u hora inexistente: "${local}"`);
  }
  if (year < MIN_YEAR || year > MAX_YEAR) {
    throw new AstroInputError('DATE_OUT_OF_RANGE', `El año debe estar entre ${MIN_YEAR} y ${MAX_YEAR}`);
  }

  // Desfases vigentes un día antes y un día después: cubren cualquier transición cercana.
  const before = utcOffsetSeconds(wallMs - DAY_MS, timeZone);
  const after = utcOffsetSeconds(wallMs + DAY_MS, timeZone);
  const candidates = [...new Set([before, after])]
    .map((offset) => ({ offset, utcMs: wallMs - offset * 1000 }))
    .filter((c) => utcOffsetSeconds(c.utcMs, timeZone) === c.offset)
    .sort((a, b) => a.utcMs - b.utcMs);

  let utcMs: number;
  let offsetSeconds: number;
  let resolution: CivilTimeResolution;
  const first = candidates[0];
  if (first === undefined) {
    resolution = 'gap';
    offsetSeconds = before;
    utcMs = wallMs - before * 1000;
  } else {
    resolution = candidates.length > 1 ? 'ambiguous' : 'exact';
    offsetSeconds = first.offset;
    utcMs = first.utcMs;
  }

  return {
    local,
    timeZone,
    utcMs,
    utcIso: `${new Date(utcMs).toISOString().slice(0, 19)}Z`,
    offsetSeconds,
    resolution,
  };
}
