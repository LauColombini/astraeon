import { applyMat3, sphericalToUnit, type Vec3 } from '../math/vec.ts';
import type { ObserverFrame } from './frame.ts';

/** Dirección horizontal de un punto J2000 (sin aberración: para rótulos, grillas y Vía Láctea). */
export function equatorialToHorizontalVector(frame: ObserverFrame, raDeg: number, decDeg: number): Vec3 {
  return applyMat3(frame.eqjToHorizontal, sphericalToUnit(raDeg, decDeg));
}
