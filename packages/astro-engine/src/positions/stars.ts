import type { StarCatalog } from '../catalog/types.ts';
import { DEG, RAD, clamp } from '../math/angles.ts';
import type { ObserverFrame } from './frame.ts';

const MAS_TO_RAD = DEG / 3_600_000;

/** Posiciones horizontales aparentes (sin refracción) en columnas paralelas al catálogo. */
export interface StarPositions {
  readonly count: number;
  /** Altura sobre el horizonte geométrico, grados. */
  readonly altitude: Float64Array;
  /** Acimut, grados: 0 = norte, 90 = este. */
  readonly azimuth: Float64Array;
}

/**
 * Lugar aparente topocéntrico de las primeras `count` estrellas del catálogo.
 *
 * Modelo: movimiento propio lineal desde J2000.0 + aberración anual (primer orden) +
 * precesión/nutación/rotación terrestre (matriz del marco). Se omiten paralaje estelar
 * (< 0.8"), deflexión gravitatoria (hasta ~1.8" rasante al Sol, < 0.1" a más de 3°) y aberración diurna (0.3").
 */
export function computeStarPositions(catalog: StarCatalog, frame: ObserverFrame, count: number = catalog.hip.length): StarPositions {
  const n = Math.min(count, catalog.hip.length);
  const altitude = new Float64Array(n);
  const azimuth = new Float64Array(n);
  const m = frame.eqjToHorizontal;
  const [vx, vy, vz] = frame.earthVelocityOverC;
  const years = frame.yearsSinceJ2000;

  for (let i = 0; i < n; i += 1) {
    const ra = (catalog.ra[i] ?? 0) * DEG;
    const dec = (catalog.dec[i] ?? 0) * DEG;
    const sinRa = Math.sin(ra);
    const cosRa = Math.cos(ra);
    const sinDec = Math.sin(dec);
    const cosDec = Math.cos(dec);
    const dRa = (catalog.pmRa[i] ?? 0) * MAS_TO_RAD * years;
    const dDec = (catalog.pmDec[i] ?? 0) * MAS_TO_RAD * years;

    // Dirección en J2000 desplazada por movimiento propio (sobre los versores locales este/norte).
    let x = cosDec * cosRa - dRa * sinRa - dDec * sinDec * cosRa;
    let y = cosDec * sinRa + dRa * cosRa - dDec * sinDec * sinRa;
    let z = sinDec + dDec * cosDec;
    let inv = 1 / Math.hypot(x, y, z);
    // Aberración anual: p' = p + v/c (renormalizado).
    x = x * inv + vx;
    y = y * inv + vy;
    z = z * inv + vz;
    inv = 1 / Math.hypot(x, y, z);
    x *= inv;
    y *= inv;
    z *= inv;

    const north = m[0] * x + m[1] * y + m[2] * z;
    const east = m[3] * x + m[4] * y + m[5] * z;
    const up = m[6] * x + m[7] * y + m[8] * z;
    altitude[i] = Math.asin(clamp(up, -1, 1)) * RAD;
    const az = Math.atan2(east, north) * RAD;
    azimuth[i] = az < 0 ? az + 360 : az;
  }
  return { count: n, altitude, azimuth };
}
