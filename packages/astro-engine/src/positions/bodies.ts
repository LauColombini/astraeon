import { Body, Equator, Horizon, Illumination, MoonPhase } from 'astronomy-engine';
import type { ObserverFrame } from './frame.ts';

export type BodyId = 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

export const BODY_IDS: readonly BodyId[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

const BODY: Record<BodyId, Body> = {
  sun: Body.Sun,
  moon: Body.Moon,
  mercury: Body.Mercury,
  venus: Body.Venus,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
};

export interface BodyPosition {
  readonly id: BodyId;
  /** Altura geométrica (sin refracción), grados. */
  readonly altitude: number;
  /** Acimut, grados: 0 = norte, 90 = este. */
  readonly azimuth: number;
  /** Magnitud visual aparente. */
  readonly magnitude: number;
}

export interface MoonPhaseInfo {
  /** Diferencia de longitud eclíptica Luna-Sol, grados [0, 360): 0 nueva, 90 cuarto creciente, 180 llena. */
  readonly phaseAngle: number;
  /** Fracción iluminada del disco, [0, 1]. */
  readonly illuminatedFraction: number;
}

/** Lugar aparente topocéntrico (aberración y paralaje diurna incluidas, sin refracción). */
export function computeBodyPosition(id: BodyId, frame: ObserverFrame): BodyPosition {
  const body = BODY[id];
  const eq = Equator(body, frame.time, frame.observer, true, true);
  const hor = Horizon(frame.time, frame.observer, eq.ra, eq.dec);
  return {
    id,
    altitude: hor.altitude,
    azimuth: hor.azimuth,
    magnitude: Illumination(body, frame.time).mag,
  };
}

export function computeMoonPhase(frame: ObserverFrame): MoonPhaseInfo {
  return {
    phaseAngle: MoonPhase(frame.time),
    illuminatedFraction: Illumination(Body.Moon, frame.time).phase_fraction,
  };
}
