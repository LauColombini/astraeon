/**
 * Subpath `@astraeon/astro-engine/time`: solo la resolución de la hora civil (zona IANA → UTC, con
 * saltos y horas repetidas). Es lo único del motor que usa el navegador en la web: el cielo lo calcula el
 * servidor y el navegador no recibe catálogos ni posiciones (ADR 0022).
 */
export { AstroInputError, type AstroErrorCode } from './errors.ts';
export { MAX_YEAR, MIN_YEAR, resolveCivilTime, utcOffsetSeconds, type CivilTimeResolution, type ResolvedMoment } from './time/civil-time.ts';
