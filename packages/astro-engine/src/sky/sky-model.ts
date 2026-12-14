import { DEG } from '../math/angles.ts';
import { add, angularSeparation, applyMat3, dot, normalize, scale, unitToSpherical, type Mat3, type Vec3 } from '../math/vec.ts';
import { clipArcToHorizon, horizontalToVector, vectorToHorizontal, type HorizontalPoint } from '../horizontal.ts';
import { computeBodyPosition, computeMoonPhase, type BodyId } from '../positions/bodies.ts';
import { createObserverFrame } from '../positions/frame.ts';
import { equatorialToHorizontalVector } from '../positions/equatorial.ts';
import { declinationCircle, eclipticPath, rightAscensionArc } from './reference-lines.ts';
import { computeStarPositions } from '../positions/stars.ts';
import type { MoonPhaseName, SkyBody, SkyConstellation, SkyData, SkyLight, SkyModel, SkyStar, MilkyWaySample } from './types.ts';

export interface SkyModelInput {
  /** Instante UTC en milisegundos (ver `resolveCivilTime`). */
  readonly utcMs: number;
  readonly latitude: number;
  readonly longitude: number;
}

export interface SkyModelOptions {
  /** Magnitud límite de las estrellas incluidas. Predeterminado 6.5 (límite a simple vista). */
  readonly magnitudeLimit?: number;
  /** Altura mínima (grados) para considerar un objeto visible. Predeterminado 0: horizonte geométrico. */
  readonly minAltitude?: number;
}

/** Margen bajo el horizonte para las muestras de la Vía Láctea: evita que la banda se afine al llegar al borde. */
const MILKY_WAY_MARGIN = 8;

const PLANETS: readonly BodyId[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];

function transpose(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

function sunLight(altitude: number): SkyLight {
  if (altitude > -0.833) return 'day';
  if (altitude > -6) return 'civil-twilight';
  if (altitude > -12) return 'nautical-twilight';
  if (altitude > -18) return 'astronomical-twilight';
  return 'night';
}

export function moonPhaseName(phaseAngle: number): MoonPhaseName {
  const names: readonly MoonPhaseName[] = [
    'new', 'waxing-crescent', 'first-quarter', 'waxing-gibbous', 'full', 'waning-gibbous', 'last-quarter', 'waning-crescent',
  ];
  return names[Math.floor(((phaseAngle + 22.5) % 360) / 45)] ?? 'new';
}

/**
 * Construye el modelo del cielo para un instante y lugar: datos astronómicos estructurados,
 * independientes de cualquier decisión de proyección o estética.
 */
export function buildSkyModel(input: SkyModelInput, data: SkyData, options: SkyModelOptions = {}): SkyModel {
  const magnitudeLimit = options.magnitudeLimit ?? 6.5;
  const minAltitude = options.minAltitude ?? 0;
  const frame = createObserverFrame(input.utcMs, input.latitude, input.longitude);
  const catalog = data.stars;

  // Todas las estrellas del catálogo: las figuras pueden usar estrellas más débiles que el límite.
  const positions = computeStarPositions(catalog, frame);
  const indexByHip = new Map<number, number>();
  for (let i = 0; i < positions.count; i += 1) indexByHip.set(catalog.hip[i] ?? -1, i);

  const stars: SkyStar[] = [];
  for (let i = 0; i < positions.count; i += 1) {
    const magnitude = catalog.mag[i] ?? 99;
    if (magnitude > magnitudeLimit) break; // catálogo ordenado por magnitud
    const altitude = positions.altitude[i] ?? -90;
    if (altitude < minAltitude) continue;
    const hip = catalog.hip[i] ?? 0;
    const named = data.starNames?.names[String(hip)];
    stars.push({
      hip,
      altitude,
      azimuth: positions.azimuth[i] ?? 0,
      magnitude,
      colorIndex: catalog.bv[i] ?? null,
      ...(named?.n !== undefined && { name: named.n }),
      ...(named?.es !== undefined && { nameEs: named.es }),
      ...(named?.b !== undefined && { bayer: named.b }),
      ...(named?.c !== undefined && { constellation: named.c }),
    });
  }

  const vertexVector = (vertex: number | readonly [number, number]): Vec3 | null => {
    if (typeof vertex === 'number') {
      const i = indexByHip.get(vertex);
      if (i === undefined) return null;
      return horizontalToVector({ altitude: positions.altitude[i] ?? 0, azimuth: positions.azimuth[i] ?? 0 });
    }
    return equatorialToHorizontalVector(frame, vertex[0], vertex[1]);
  };

  const constellations: SkyConstellation[] = [];
  for (const c of data.constellations.constellations) {
    const segments: [HorizontalPoint, HorizontalPoint][] = [];
    let total = 0;
    let visible = 0;
    for (const line of c.lines) {
      for (let k = 0; k + 1 < line.length; k += 1) {
        const va = line[k];
        const vb = line[k + 1];
        if (va === undefined || vb === undefined) continue;
        const a = vertexVector(va);
        const b = vertexVector(vb);
        if (a === null || b === null) continue;
        total += angularSeparation(a, b);
        const clipped = clipArcToHorizon(a, b, minAltitude);
        if (clipped === null) continue;
        visible += angularSeparation(clipped[0], clipped[1]);
        segments.push([vectorToHorizontal(clipped[0]), vectorToHorizontal(clipped[1])]);
      }
    }
    if (segments.length === 0) continue;
    let label: HorizontalPoint | null = null;
    for (const [ra, dec] of c.labels) {
      const p = vectorToHorizontal(equatorialToHorizontalVector(frame, ra, dec));
      if (p.altitude >= minAltitude && (label === null || p.altitude > label.altitude)) label = p;
    }
    constellations.push({
      id: c.id,
      latinName: c.la,
      spanishName: c.es,
      rank: c.rank,
      segments,
      visibleFraction: total === 0 ? 0 : visible / total,
      label,
    });
  }

  const body = (id: BodyId): SkyBody => {
    const p = computeBodyPosition(id, frame);
    return { id, altitude: p.altitude, azimuth: p.azimuth, magnitude: p.magnitude, aboveHorizon: p.altitude >= minAltitude };
  };
  const sun = body('sun');
  const moonBody = body('moon');
  const phase = computeMoonPhase(frame);
  const moonVec = horizontalToVector(moonBody);
  const sunVec = horizontalToVector(sun);
  const tangent = normalize(add(sunVec, scale(moonVec, -dot(sunVec, moonVec))));
  const towardSun = vectorToHorizontal(normalize(add(moonVec, scale(tangent, Math.tan(0.5 * DEG)))));

  const milkyWay: MilkyWaySample[] = [];
  const samples = data.milkyWay?.samples ?? [];
  for (let i = 0; i + 2 < samples.length; i += 3) {
    const p = vectorToHorizontal(equatorialToHorizontalVector(frame, samples[i] ?? 0, samples[i + 1] ?? 0));
    if (p.altitude >= minAltitude - MILKY_WAY_MARGIN) milkyWay.push({ ...p, level: samples[i + 2] ?? 1 });
  }

  const which = input.latitude >= 0 ? 'north' : 'south';
  // Polo celeste de la fecha: su altura es |latitud| y está sobre el meridiano.
  const pole = { which, altitude: Math.abs(input.latitude), azimuth: which === 'north' ? 0 : 180 } as const;
  const zenithEq = unitToSpherical(applyMat3(transpose(frame.eqjToHorizontal), [0, 0, 1]));

  return {
    observer: { latitude: input.latitude, longitude: input.longitude },
    instant: {
      utcMs: input.utcMs,
      utcIso: `${new Date(input.utcMs).toISOString().slice(0, 19)}Z`,
      localSiderealHours: frame.localSiderealHours,
    },
    options: { magnitudeLimit, minAltitude },
    sun: { ...sun, id: 'sun', light: sunLight(sun.altitude) },
    moon: {
      ...moonBody,
      id: 'moon',
      phaseAngle: phase.phaseAngle,
      illuminatedFraction: phase.illuminatedFraction,
      phaseName: moonPhaseName(phase.phaseAngle),
      towardSun,
    },
    planets: PLANETS.map(body),
    stars,
    constellations,
    milkyWay,
    referenceLines: {
      ecliptic: eclipticPath(frame, minAltitude),
      equator: declinationCircle(frame, 0, minAltitude),
      parallels: [-60, -30, 30, 60].map((declination) => ({ declination, lines: declinationCircle(frame, declination, minAltitude) })),
      meridians: Array.from({ length: 12 }, (_, k) => ({ rightAscensionHours: k * 2, lines: rightAscensionArc(frame, k * 30, -80, 80, minAltitude) })),
    },
    celestialPole: pole,
    zenith: { rightAscension: zenithEq.lon, declination: zenithEq.lat },
  };
}
