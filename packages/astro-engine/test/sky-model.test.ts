import { describe, expect, it } from 'vitest';
import { clipArcToHorizon, clipPolylineToHorizon, horizontalToVector, vectorToHorizontal } from '../src/horizontal.ts';
import { createObserverFrame } from '../src/positions/frame.ts';
import { projectToDisc } from '../src/projection/projection.ts';
import { declinationCircle, eclipticPath } from '../src/sky/reference-lines.ts';
import { buildSkyModel, moonPhaseName } from '../src/sky/sky-model.ts';
import { resolveCivilTime } from '../src/time/civil-time.ts';
import { skyData } from './data.ts';
import { reference } from './reference.ts';

const BSAS = { latitude: -34.6037, longitude: -58.3816 };

function modelFor(local: string, tz: string, place: { latitude: number; longitude: number }, magnitudeLimit = 6.5) {
  return buildSkyModel({ utcMs: resolveCivilTime(local, tz).utcMs, ...place }, skyData, { magnitudeLimit });
}

describe('recorte en el horizonte', () => {
  const v = (altitude: number, azimuth: number) => horizontalToVector({ altitude, azimuth });

  it('conserva arcos sobre el horizonte y descarta los que están debajo', () => {
    expect(clipArcToHorizon(v(10, 0), v(20, 40))).not.toBeNull();
    expect(clipArcToHorizon(v(-10, 0), v(-20, 40))).toBeNull();
  });

  it('corta en altura 0 exacta cuando un extremo está bajo el horizonte', () => {
    const clipped = clipArcToHorizon(v(30, 100), v(-20, 130));
    expect(clipped).not.toBeNull();
    const end = vectorToHorizontal(clipped?.[1] ?? [0, 0, 1]);
    expect(end.altitude).toBeCloseTo(0, 9);
    expect(end.azimuth).toBeGreaterThan(100);
    expect(end.azimuth).toBeLessThan(130);
    // Mismo cruce recorriendo el arco en sentido inverso (extremo inicial bajo el horizonte).
    const reversed = clipArcToHorizon(v(-20, 130), v(30, 100));
    const start = vectorToHorizontal(reversed?.[0] ?? [0, 0, 1]);
    expect(start.altitude).toBeCloseTo(0, 9);
    expect(start.azimuth).toBeCloseTo(end.azimuth, 9);
  });

  it('parte una polilínea que sale y vuelve a entrar', () => {
    const parts = clipPolylineToHorizon([v(10, 0), v(-10, 10), v(-10, 30), v(10, 40), v(20, 50)]);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toHaveLength(2);
    expect(parts[1]).toHaveLength(3);
  });
});

describe('modelo del cielo: Buenos Aires, 21/06/2020 22:00', () => {
  const model = modelFor('2020-06-21T22:00', 'America/Argentina/Buenos_Aires', BSAS);
  const star = (name: string) => model.stars.find((s) => s.name === name);

  it('resuelve el instante y los datos del observador', () => {
    expect(model.instant.utcIso).toBe('2020-06-22T01:00:00Z');
    expect(model.celestialPole).toEqual({ which: 'south', altitude: 34.6037, azimuth: 180 });
    expect(model.zenith.declination).toBeCloseTo(-34.6, 0);
  });

  it('incluye solo estrellas sobre el horizonte, ordenadas por brillo', () => {
    expect(model.stars.length).toBeGreaterThan(3000);
    expect(model.stars.every((s) => s.altitude >= 0 && s.magnitude <= 6.5)).toBe(true);
    for (let i = 1; i < model.stars.length; i += 1) {
      expect(model.stars[i]?.magnitude ?? 0).toBeGreaterThanOrEqual(model.stars[i - 1]?.magnitude ?? 0);
    }
  });

  it('ubica las estrellas de referencia donde indica Skyfield', () => {
    // Valores de la auditoría del motor histórico (Skyfield): Acrux +52.15°/208.4°, Antares +70.71°/70.6°.
    expect(star('Acrux')?.altitude).toBeCloseTo(52.15, 1);
    expect(star('Acrux')?.azimuth).toBeCloseTo(208.4, 1);
    expect(star('Antares')?.altitude).toBeCloseTo(70.71, 1);
    expect(star('Canopus')?.altitude).toBeCloseTo(7.08, 1);
    expect(star('Vega')?.altitude).toBeCloseTo(2.18, 1);
  });

  it('excluye lo que está bajo el horizonte: Sirius y Polaris no se ven desde Buenos Aires a esa hora', () => {
    expect(star('Sirius')).toBeUndefined();
    expect(star('Polaris')).toBeUndefined();
  });

  it('la Cruz del Sur está completa y alta hacia el sur', () => {
    const crux = model.constellations.find((c) => c.id === 'Cru');
    expect(crux?.spanishName).toBe('Cruz del Sur');
    expect(crux?.visibleFraction).toBeCloseTo(1, 9);
    expect(crux?.label?.altitude).toBeGreaterThan(45);
    // Mirando al sur, en vista del cielo, queda en la mitad inferior de la carta.
    const p = projectToDisc(crux?.label ?? { altitude: 0, azimuth: 0 });
    expect(p.y).toBeGreaterThan(0);
  });

  it('las constelaciones boreales circumpolares no aparecen', () => {
    expect(model.constellations.find((c) => c.id === 'UMi')).toBeUndefined();
    expect(model.constellations.find((c) => c.id === 'Cas')).toBeUndefined();
  });

  it('los tramos de figuras nunca bajan del horizonte', () => {
    for (const c of model.constellations) {
      for (const [a, b] of c.segments) {
        expect(a.altitude).toBeGreaterThanOrEqual(-1e-9);
        expect(b.altitude).toBeGreaterThanOrEqual(-1e-9);
      }
    }
  });

  it('describe el Sol, la Luna y la Vía Láctea', () => {
    expect(model.sun.light).toBe('night');
    expect(model.sun.aboveHorizon).toBe(false);
    expect(model.moon.phaseName).toBe('new'); // eclipse anular del 21/06/2020
    expect(model.moon.illuminatedFraction).toBeLessThan(0.02);
    expect(model.milkyWay.length).toBeGreaterThan(3000);
    expect(model.milkyWay.every((s) => s.altitude >= -8)).toBe(true);
    // El centro galáctico (Sagitario/Escorpio) está alto en el invierno austral.
    const core = model.milkyWay.filter((s) => s.level >= 4);
    expect(core.length).toBeGreaterThan(50);
  });
});

describe('modelo del cielo: otros lugares y momentos', () => {
  it('hemisferio norte: Polaris marca el polo a la altura de la latitud', () => {
    const model = modelFor('2024-06-20T22:00', 'America/New_York', { latitude: 40.7128, longitude: -74.006 });
    const polaris = model.stars.find((s) => s.name === 'Polaris');
    // Polaris está a 0.64° del polo en 2024.
    expect(Math.abs((polaris?.altitude ?? 0) - 40.7128)).toBeLessThan(0.7);
    expect(Math.min(polaris?.azimuth ?? 180, 360 - (polaris?.azimuth ?? 180))).toBeLessThan(1.5);
    expect(model.celestialPole.which).toBe('north');
    expect(model.constellations.find((c) => c.id === 'Cru')).toBeUndefined();
  });

  it('ecuador: ambos polos quedan sobre el horizonte y se ve casi todo el cielo a lo largo del año', () => {
    const model = modelFor('2024-03-20T20:00', 'America/Guayaquil', { latitude: -0.1807, longitude: -78.4678 });
    expect(model.celestialPole.altitude).toBeCloseTo(0.18, 2);
    expect(model.stars.length).toBeGreaterThan(3500);
  });

  it('de día el modelo sigue siendo válido y lo informa', () => {
    const model = modelFor('2024-09-22T12:00', 'America/Argentina/Buenos_Aires', BSAS);
    expect(model.sun.light).toBe('day');
    expect(model.sun.aboveHorizon).toBe(true);
    expect(model.stars.length).toBeGreaterThan(3000);
  });

  it('aproximadamente la mitad del catálogo está sobre el horizonte en cualquier caso', () => {
    const total = skyData.stars.mag.filter((m) => m <= 6.5).length;
    for (const c of reference.cases) {
      const model = buildSkyModel({ utcMs: Date.parse(c.utc), latitude: c.lat, longitude: c.lon }, skyData);
      const ratio = model.stars.length / total;
      expect(ratio, c.id).toBeGreaterThan(0.38);
      expect(ratio, c.id).toBeLessThan(0.62);
    }
  });

  it('es determinista', () => {
    const a = modelFor('1976-07-16T19:00', 'America/Argentina/Buenos_Aires', { latitude: -34.921351, longitude: -57.954372 });
    const b = modelFor('1976-07-16T19:00', 'America/Argentina/Buenos_Aires', { latitude: -34.921351, longitude: -57.954372 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('nombres de fase lunar', () => {
    expect(moonPhaseName(0)).toBe('new');
    expect(moonPhaseName(90)).toBe('first-quarter');
    expect(moonPhaseName(181)).toBe('full');
    expect(moonPhaseName(270)).toBe('last-quarter');
    expect(moonPhaseName(359)).toBe('new');
  });
});

describe('líneas de referencia', () => {
  const frame = createObserverFrame(Date.parse('2020-06-22T01:00:00Z'), BSAS.latitude, BSAS.longitude);

  it('el ecuador celeste corta el horizonte en el este y el oeste exactos', () => {
    const [arc] = declinationCircle(frame, 0);
    const ends = [arc?.[0], arc?.at(-1)].map((p) => p?.azimuth ?? -1).sort((a, b) => a - b);
    // El ecuador J2000 difiere del de la fecha (2020) en ~0.1° por precesión.
    expect(Math.abs((ends[0] ?? 0) - 90)).toBeLessThan(0.2);
    expect(Math.abs((ends[1] ?? 0) - 270)).toBeLessThan(0.2);
    // Desde el hemisferio sur, el ecuador culmina hacia el norte a 90° - |lat|.
    const top = Math.max(...(arc ?? []).map((p) => p.altitude));
    expect(top).toBeCloseTo(90 - 34.6037, 0);
  });

  it('la eclíptica pasa cerca de la Luna', () => {
    const model = buildSkyModel({ utcMs: Date.parse('2024-03-20T23:00:00Z'), ...BSAS }, skyData);
    const f = createObserverFrame(model.instant.utcMs, BSAS.latitude, BSAS.longitude);
    const points = eclipticPath(f, -90, 1).flat();
    const moon = horizontalToVector(model.moon);
    const best = Math.max(...points.map((p) => {
      const v = horizontalToVector(p);
      return v[0] * moon[0] + v[1] * moon[1] + v[2] * moon[2];
    }));
    expect((Math.acos(best) * 180) / Math.PI).toBeLessThan(5.5); // la inclinación lunar es 5.1°
  });
});
