import { describe, expect, it } from 'vitest';
import { DEFAULT_PROJECTION, projectToDisc, radialDistance, unprojectFromDisc, localScale, type ChartProjection, type ProjectionKind } from '../src/projection/projection.ts';

const KINDS: readonly ProjectionKind[] = ['stereographic', 'equidistant', 'equal-area', 'orthographic'];

describe('proyecciones azimutales', () => {
  it.each(KINDS)('%s: cenit en el centro y horizonte en radio 1', (kind) => {
    expect(radialDistance(kind, 0)).toBe(0);
    expect(radialDistance(kind, Math.PI / 2)).toBeCloseTo(1, 12);
  });

  it('valores analíticos conocidos a 45° de altura', () => {
    const z = Math.PI / 4;
    expect(radialDistance('stereographic', z)).toBeCloseTo(Math.SQRT2 - 1, 12); // tan(22.5°)
    expect(radialDistance('equidistant', z)).toBeCloseTo(0.5, 12);
    expect(radialDistance('equal-area', z)).toBeCloseTo(Math.SQRT2 * Math.sin(Math.PI / 8), 12);
    expect(radialDistance('orthographic', z)).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('la estereográfica es conforme: la escala en el horizonte es el doble que en el cenit', () => {
    expect(localScale('stereographic', 0)).toBeCloseTo(2, 3);
    expect(localScale('stereographic', 90)).toBeCloseTo(1, 6);
    expect(localScale('equidistant', 0)).toBeCloseTo(1, 6);
  });

  it('vista del cielo: norte arriba, ESTE A LA IZQUIERDA, sur abajo, oeste a la derecha', () => {
    const horizon = (azimuth: number) => projectToDisc({ altitude: 0, azimuth }, DEFAULT_PROJECTION);
    expect(horizon(0)).toMatchObject({ x: expect.closeTo(0, 12), y: expect.closeTo(-1, 12) });
    expect(horizon(90)).toMatchObject({ x: expect.closeTo(-1, 12), y: expect.closeTo(0, 12) });
    expect(horizon(180)).toMatchObject({ x: expect.closeTo(0, 12), y: expect.closeTo(1, 12) });
    expect(horizon(270)).toMatchObject({ x: expect.closeTo(1, 12), y: expect.closeTo(0, 12) });
  });

  it('vista de mapa terrestre: este a la derecha (cielo espejado)', () => {
    const p = projectToDisc({ altitude: 0, azimuth: 90 }, { kind: 'stereographic', view: 'ground', upAzimuth: 0 });
    expect(p.x).toBeCloseTo(1, 12);
  });

  it('upAzimuth rota la carta: con 180, el sur queda arriba y el este a la derecha', () => {
    const projection: ChartProjection = { kind: 'stereographic', view: 'sky', upAzimuth: 180 };
    expect(projectToDisc({ altitude: 0, azimuth: 180 }, projection).y).toBeCloseTo(-1, 12);
    expect(projectToDisc({ altitude: 0, azimuth: 90 }, projection).x).toBeCloseTo(1, 12);
  });

  it.each(KINDS)('%s: proyectar y desproyectar es la identidad', (kind) => {
    for (const view of ['sky', 'ground'] as const) {
      for (const upAzimuth of [0, 37, 180]) {
        const projection: ChartProjection = { kind, view, upAzimuth };
        for (let altitude = 2; altitude < 90; altitude += 11) {
          for (let azimuth = 0; azimuth < 360; azimuth += 23) {
            const back = unprojectFromDisc(projectToDisc({ altitude, azimuth }, projection), projection);
            expect(back.altitude).toBeCloseTo(altitude, 8);
            expect(back.azimuth).toBeCloseTo(azimuth, 8);
          }
        }
      }
    }
  });
});
