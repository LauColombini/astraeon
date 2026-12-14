import { DEG } from '../math/angles.ts';
import type { Vec3 } from '../math/vec.ts';
import { clipPolylineToHorizon, vectorToHorizontal, type HorizontalPoint } from '../horizontal.ts';
import type { ObserverFrame } from '../positions/frame.ts';
import { equatorialToHorizontalVector } from '../positions/equatorial.ts';

/** Oblicuidad media de la eclíptica en J2000.0 (IAU 2006), grados. */
const OBLIQUITY_J2000 = 23.439_279_4;

function visible(points: readonly Vec3[], minAltitude: number): HorizontalPoint[][] {
  return clipPolylineToHorizon(points, minAltitude).map((line) => line.map(vectorToHorizontal));
}

/** Eclíptica media J2000, recortada en el horizonte. */
export function eclipticPath(frame: ObserverFrame, minAltitude = 0, stepDeg = 2): HorizontalPoint[][] {
  const eps = OBLIQUITY_J2000 * DEG;
  const points: Vec3[] = [];
  for (let lon = 0; lon <= 360; lon += stepDeg) {
    const l = lon * DEG;
    const x = Math.cos(l);
    const y = Math.sin(l) * Math.cos(eps);
    const z = Math.sin(l) * Math.sin(eps);
    points.push(equatorialToHorizontalVector(frame, Math.atan2(y, x) / DEG, Math.asin(z) / DEG));
  }
  return visible(points, minAltitude);
}

/** Paralelo de declinación (0 = ecuador celeste), J2000. */
export function declinationCircle(frame: ObserverFrame, declination: number, minAltitude = 0, stepDeg = 2): HorizontalPoint[][] {
  const points: Vec3[] = [];
  for (let ra = 0; ra <= 360; ra += stepDeg) points.push(equatorialToHorizontalVector(frame, ra, declination));
  return visible(points, minAltitude);
}

/** Meridiano de ascensión recta constante, entre dos declinaciones, J2000. */
export function rightAscensionArc(frame: ObserverFrame, rightAscension: number, fromDec = -80, toDec = 80, minAltitude = 0, stepDeg = 2): HorizontalPoint[][] {
  const points: Vec3[] = [];
  for (let dec = fromDec; dec <= toDec; dec += stepDeg) points.push(equatorialToHorizontalVector(frame, rightAscension, dec));
  return visible(points, minAltitude);
}

/** Círculo de altura constante (almucantar). */
export function altitudeCircle(altitude: number, stepDeg = 2): HorizontalPoint[] {
  const points: HorizontalPoint[] = [];
  for (let az = 0; az <= 360; az += stepDeg) points.push({ altitude, azimuth: az % 360 });
  return points;
}
