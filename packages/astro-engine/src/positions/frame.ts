import { BaryState, Body, C_AUDAY, MakeTime, Observer, Rotation_EQJ_HOR, SiderealTime, type AstroTime } from 'astronomy-engine';
import { AstroInputError } from '../errors.ts';
import { normalizeDegrees } from '../math/angles.ts';
import type { Mat3, Vec3 } from '../math/vec.ts';

/**
 * Marco del observador para un instante: todo lo que depende solo de (instante, lugar) y se
 * reutiliza para transformar miles de estrellas.
 *
 * Convención horizontal del motor: vector (norte, este, cenit).
 */
export interface ObserverFrame {
  readonly latitude: number;
  readonly longitude: number;
  readonly utcMs: number;
  readonly time: AstroTime;
  readonly observer: Observer;
  /** Rotación ICRS/J2000 -> horizontal (norte, este, cenit). Incluye precesión, nutación y rotación terrestre. */
  readonly eqjToHorizontal: Mat3;
  /** Velocidad baricéntrica de la Tierra en unidades de c (marco J2000), para la aberración anual. */
  readonly earthVelocityOverC: Vec3;
  /** Años julianos transcurridos desde J2000.0 (TT). */
  readonly yearsSinceJ2000: number;
  /** Tiempo sidéreo local aparente, horas [0, 24). */
  readonly localSiderealHours: number;
}

export function createObserverFrame(utcMs: number, latitude: number, longitude: number): ObserverFrame {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    throw new AstroInputError('INVALID_COORDINATES', `Coordenadas inválidas: lat=${latitude}, lon=${longitude}`);
  }
  // La hora civil se interpreta como UT1 (|UT1-UTC| < 0.9 s desde 1972; antes, la hora civil
  // estaba definida por la rotación terrestre). astronomy-engine deriva TT con su modelo de Delta T.
  const time = MakeTime(new Date(utcMs));
  const observer = new Observer(latitude, longitude, 0);

  // astronomy-engine usa horizontal (norte, oeste, cenit) y RotateVector aplica out_i = sum_j rot[j][i] v_j.
  const r = Rotation_EQJ_HOR(time, observer).rot;
  const m = (col: number, row: number): number => {
    const value = r[col]?.[row];
    if (value === undefined) throw new Error('Matriz de rotación inesperada de astronomy-engine');
    return value;
  };
  const eqjToHorizontal: Mat3 = [
    m(0, 0), m(1, 0), m(2, 0),
    -m(0, 1), -m(1, 1), -m(2, 1),
    m(0, 2), m(1, 2), m(2, 2),
  ];

  const earth = BaryState(Body.Earth, time);
  return {
    latitude,
    longitude,
    utcMs,
    time,
    observer,
    eqjToHorizontal,
    earthVelocityOverC: [earth.vx / C_AUDAY, earth.vy / C_AUDAY, earth.vz / C_AUDAY],
    yearsSinceJ2000: time.tt / 365.25,
    localSiderealHours: normalizeDegrees((SiderealTime(time) + longitude / 15) * 15) / 15,
  };
}
