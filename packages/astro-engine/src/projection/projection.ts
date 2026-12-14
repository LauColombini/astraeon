import { DEG, RAD, clamp, normalizeDegrees } from '../math/angles.ts';
import type { HorizontalPoint } from '../horizontal.ts';

/**
 * Proyecciones azimutales centradas en el cenit. En todas, el horizonte (distancia cenital
 * de 90°) cae en radio 1.
 *  - stereographic: conforme; preserva la forma de las constelaciones. Predeterminada.
 *  - equidistant:   la altura es lineal en el radio.
 *  - equal-area:    Lambert; preserva áreas (densidad estelar uniforme).
 *  - orthographic:  aspecto de esfera vista desde lejos; comprime el horizonte.
 */
export type ProjectionKind = 'stereographic' | 'equidistant' | 'equal-area' | 'orthographic';

/**
 * - `sky`:    como se ve el cielo mirando hacia arriba: con el norte arriba, el este queda a la IZQUIERDA.
 * - `ground`: convención de mapa terrestre (este a la derecha); el cielo queda espejado.
 */
export type ChartView = 'sky' | 'ground';

export interface ChartProjection {
  readonly kind: ProjectionKind;
  readonly view: ChartView;
  /** Acimut (grados) que queda en la parte superior de la carta. 0 = norte arriba. */
  readonly upAzimuth: number;
}

export const DEFAULT_PROJECTION: ChartProjection = { kind: 'stereographic', view: 'sky', upAzimuth: 0 };

/** Punto en el disco unitario, en convención de pantalla: x hacia la derecha, y hacia ABAJO. */
export interface DiscPoint {
  readonly x: number;
  readonly y: number;
}

/** Radio normalizado en función de la distancia cenital (radianes). */
export function radialDistance(kind: ProjectionKind, zenithDistance: number): number {
  switch (kind) {
    case 'stereographic':
      return Math.tan(zenithDistance / 2);
    case 'equidistant':
      return zenithDistance / (Math.PI / 2);
    case 'equal-area':
      return Math.SQRT2 * Math.sin(zenithDistance / 2);
    case 'orthographic':
      return Math.sin(zenithDistance);
  }
}

function inverseRadial(kind: ProjectionKind, r: number): number {
  switch (kind) {
    case 'stereographic':
      return 2 * Math.atan(r);
    case 'equidistant':
      return r * (Math.PI / 2);
    case 'equal-area':
      return 2 * Math.asin(clamp(r / Math.SQRT2, -1, 1));
    case 'orthographic':
      return Math.asin(clamp(r, -1, 1));
  }
}

export function projectToDisc(point: HorizontalPoint, projection: ChartProjection = DEFAULT_PROJECTION): DiscPoint {
  const r = radialDistance(projection.kind, (90 - point.altitude) * DEG);
  const theta = (point.azimuth - projection.upAzimuth) * DEG;
  const side = projection.view === 'sky' ? -1 : 1;
  return { x: side * r * Math.sin(theta), y: -r * Math.cos(theta) };
}

export function unprojectFromDisc(point: DiscPoint, projection: ChartProjection = DEFAULT_PROJECTION): HorizontalPoint {
  const r = Math.hypot(point.x, point.y);
  const side = projection.view === 'sky' ? -1 : 1;
  const theta = Math.atan2(side * point.x, -point.y) * RAD;
  return {
    altitude: 90 - inverseRadial(projection.kind, r) * RAD,
    azimuth: normalizeDegrees(theta + projection.upAzimuth),
  };
}

/** Factor de escala lineal local respecto del cenit, a una altura dada (para dimensionar símbolos). */
export function localScale(kind: ProjectionKind, altitude: number): number {
  const z = (90 - altitude) * DEG;
  const eps = 1e-4;
  const center = (radialDistance(kind, eps) - radialDistance(kind, 0)) / eps;
  const here = (radialDistance(kind, z + eps) - radialDistance(kind, z)) / eps;
  return here / center;
}
