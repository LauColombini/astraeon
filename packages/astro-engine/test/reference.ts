import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { StarCatalog } from '../src/catalog/types.ts';

export interface ReferenceBody {
  alt: number;
  az: number;
}

export interface ReferenceCase {
  id: string;
  place: string;
  lat: number;
  lon: number;
  tz: string;
  local: string;
  tags: string[];
  utc: string;
  utcOffsetSeconds: number;
  gastHours: number;
  /** [hip, altDeg, azDeg, raOfDateDeg, decOfDateDeg] */
  stars: [number, number, number, number, number][];
  bodies: Record<string, ReferenceBody>;
  moon: { phaseDeg: number; illuminatedFraction: number };
  dut1Effect: { dut1Seconds: number; maxArcsec: number } | null;
}

export interface ReferenceDoc {
  reference: Record<string, string>;
  namedStars: Record<string, string>;
  cases: ReferenceCase[];
  tzEdgeCases: { id: string; tz: string; local: string; utc: string; utcOffsetSeconds: number }[];
}

function readJson(relative: string): unknown {
  return JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8'));
}

export const reference = readJson('../fixtures/skyfield-reference.json') as ReferenceDoc;
export const shippedCatalog = readJson('../data/stars.json') as StarCatalog;

/**
 * La distribución pública no incluye datos derivados de Hipparcos (ADR 0027): su copia de la
 * referencia trae los casos sin las filas de estrellas, y el archivo de estrellas débiles se
 * genera junto con el catálogo. Con eso ausente, la validación estelar se saltea (y lo dice);
 * la de tiempo civil, tiempo sidéreo, Sol, Luna y planetas corre igual.
 */
export const hasStarReference = reference.cases.some((c) => c.stars.length > 0);
const faintUrl = new URL('../fixtures/faint-reference-stars.json', import.meta.url);
const faint: StarCatalog = existsSync(fileURLToPath(faintUrl))
  ? (readJson('../fixtures/faint-reference-stars.json') as StarCatalog)
  : { meta: shippedCatalog.meta, hip: [], ra: [], dec: [], pmRa: [], pmDec: [], mag: [], bv: [] };

/** Catálogo distribuido + estrellas débiles de alto movimiento propio usadas solo en validación. */
export const catalog: StarCatalog = {
  meta: shippedCatalog.meta,
  hip: [...shippedCatalog.hip, ...faint.hip],
  ra: [...shippedCatalog.ra, ...faint.ra],
  dec: [...shippedCatalog.dec, ...faint.dec],
  pmRa: [...shippedCatalog.pmRa, ...faint.pmRa],
  pmDec: [...shippedCatalog.pmDec, ...faint.pmDec],
  mag: [...shippedCatalog.mag, ...faint.mag],
  bv: [...shippedCatalog.bv, ...faint.bv],
};

export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return Number.NaN;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx] ?? Number.NaN;
}
