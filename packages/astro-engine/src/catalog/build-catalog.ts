/**
 * Construye el catálogo estelar compacto a partir del archivo `hip_main.dat` del catálogo Hipparcos
 * (ESA 1997, CDS I/239). Función pura: recibe el texto del archivo y devuelve el catálogo; quién
 * consigue el archivo (disco, descarga en el primer uso) es problema de quien la llama.
 *
 * Decisiones:
 *  - Las posiciones se propagan de la época del catálogo (J1991.25) a J2000.0 con el movimiento
 *    propio, para que el motor trabaje con una única época de referencia.
 *  - Se conservan las estrellas con Vmag <= `magLimit`.
 *  - Las entradas sin astrometría (componentes de sistemas múltiples) usan la posición sexagesimal
 *    del catálogo y movimiento propio nulo; quedan listadas en `meta.fallback`.
 *  - El resultado es determinista: el mismo archivo da siempre los mismos bytes al serializarlo.
 */
import type { StarCatalog } from './types.ts';

/** Magnitud límite del catálogo que usa Astraeon. */
export const STAR_CATALOG_MAG_LIMIT = 7.0;
/** SHA-256 del `hip_main.dat` sin comprimir (53.316.318 bytes) con el que se validó el motor. */
export const HIP_MAIN_SHA256 = '58ceabb104d647160d9437ce6e513a02a036bb4ad9f8879a5a22fd52943616e0';

const CATALOG_EPOCH = 1991.25;
const TARGET_EPOCH = 2000.0;
const DEG = Math.PI / 180;
const MAS_TO_DEG = 1 / 3_600_000;

interface Row {
  hip: number;
  ra: number;
  dec: number;
  pmRa: number;
  pmDec: number;
  mag: number;
  bv: number | null;
}

function num(field: string | undefined): number | null {
  const t = (field ?? '').trim();
  if (t === '') return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

function sexagesimal(field: string | undefined, hours: boolean): number | null {
  const parts = (field ?? '').trim().split(/\s+/);
  if (parts.length !== 3) return null;
  const sign = parts[0]?.startsWith('-') === true ? -1 : 1;
  const [a, b, c] = parts.map((p) => Math.abs(Number(p)));
  if (a === undefined || b === undefined || c === undefined) return null;
  if (![a, b, c].every(Number.isFinite)) return null;
  const value = sign * (a + b / 60 + c / 3600);
  return hours ? value * 15 : value;
}

/** Propaga (ra, dec) por movimiento propio lineal sobre el vector unitario. */
function propagate(raDeg: number, decDeg: number, pmRaMas: number, pmDecMas: number, years: number): [number, number] {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const cd = Math.cos(dec);
  const p = [cd * Math.cos(ra), cd * Math.sin(ra), Math.sin(dec)] as const;
  const eRa = [-Math.sin(ra), Math.cos(ra), 0] as const;
  const eDec = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), cd] as const;
  const mRa = pmRaMas * MAS_TO_DEG * DEG * years; // mu_alpha* ya incluye cos(dec)
  const mDec = pmDecMas * MAS_TO_DEG * DEG * years;
  const x = p[0] + mRa * eRa[0] + mDec * eDec[0];
  const y = p[1] + mRa * eRa[1] + mDec * eDec[1];
  const z = p[2] + mRa * eRa[2] + mDec * eDec[2];
  const n = Math.hypot(x, y, z);
  let outRa = Math.atan2(y, x) / DEG;
  if (outRa < 0) outRa += 360;
  return [outRa, Math.asin(z / n) / DEG];
}

export interface BuildStarCatalogOptions {
  readonly magLimit?: number;
  /** Estrellas más débiles que el límite que se devuelven aparte (fixtures de validación). */
  readonly extraHips?: readonly number[];
}

export interface BuiltStarCatalog {
  readonly catalog: StarCatalog;
  /** Las `extraHips` encontradas, con el mismo formato. */
  readonly extra: StarCatalog;
}

/** `text`: contenido de `hip_main.dat` (latin1 o ASCII; el archivo no tiene caracteres fuera de ASCII). */
export function buildStarCatalog(text: string, options: BuildStarCatalogOptions = {}): BuiltStarCatalog {
  const MAG_LIMIT = options.magLimit ?? STAR_CATALOG_MAG_LIMIT;
  const FAINT_REFERENCE_HIPS = new Set(options.extraHips ?? []);
  const lines = text.split('\n');
  const rows: Row[] = [];
  const faintRows: Row[] = [];
  const fallback: number[] = [];
  let total = 0;

  for (const line of lines) {
    if (line.length < 100) continue;
    total += 1;
    const f = line.split('|');
    const hip = num(f[1]);
    const mag = num(f[5]);
    if (hip === null || mag === null) continue;
    const faintReference = mag > MAG_LIMIT && FAINT_REFERENCE_HIPS.has(hip);
    if (mag > MAG_LIMIT && !faintReference) continue;

    let ra = num(f[8]);
    let dec = num(f[9]);
    let pmRa = num(f[12]);
    let pmDec = num(f[13]);
    if (ra === null || dec === null) {
      ra = sexagesimal(f[3], true);
      dec = sexagesimal(f[4], false);
      pmRa = 0;
      pmDec = 0;
      if (ra === null || dec === null) continue;
      fallback.push(hip);
    }
    const [ra2000, dec2000] = propagate(ra, dec, pmRa ?? 0, pmDec ?? 0, TARGET_EPOCH - CATALOG_EPOCH);
    (faintReference ? faintRows : rows).push({ hip, ra: ra2000, dec: dec2000, pmRa: pmRa ?? 0, pmDec: pmDec ?? 0, mag, bv: num(f[37]) });
  }

  rows.sort((a, b) => a.mag - b.mag || a.hip - b.hip);

  const round = (v: number, digits: number): number => Number(v.toFixed(digits));
  const columns = (list: readonly Row[]) => ({
    hip: list.map((r) => r.hip),
    ra: list.map((r) => round(r.ra, 6)),
    dec: list.map((r) => round(r.dec, 6)),
    pmRa: list.map((r) => round(r.pmRa, 1)),
    pmDec: list.map((r) => round(r.pmDec, 1)),
    mag: list.map((r) => round(r.mag, 2)),
    bv: list.map((r) => (r.bv === null ? null : round(r.bv, 2))),
  });
  const doc = {
    meta: {
      source: 'Hipparcos Catalogue (ESA 1997, SP-1200), CDS I/239 hip_main.dat',
      frame: 'ICRS',
      epoch: `J${TARGET_EPOCH.toFixed(1)}`,
      note: 'Posiciones propagadas de J1991.25 a J2000.0 con movimiento propio. Ordenado por magnitud ascendente.',
      magLimit: MAG_LIMIT,
      count: rows.length,
      sourceRows: total,
      fallback,
      columns: {
        hip: 'número Hipparcos',
        ra: 'ascensión recta ICRS, grados',
        dec: 'declinación ICRS, grados',
        pmRa: 'movimiento propio en RA (mu_alpha*cos dec), mas/año',
        pmDec: 'movimiento propio en Dec, mas/año',
        mag: 'magnitud visual Johnson V',
        bv: 'índice de color B-V (null si no disponible)',
      },
    },
    ...columns(rows),
  };

  return {
    catalog: doc,
    extra: { meta: { ...doc.meta, note: 'Estrellas débiles de alto movimiento propio, solo para validación.', count: faintRows.length }, ...columns(faintRows) },
  };
}
