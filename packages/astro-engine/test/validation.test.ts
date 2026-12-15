import { SiderealTime } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { ARCSEC_PER_RAD } from '../src/math/angles.ts';
import { angularSeparation, sphericalToUnit } from '../src/math/vec.ts';
import { BODY_IDS, computeBodyPosition, computeMoonPhase } from '../src/positions/bodies.ts';
import { createObserverFrame } from '../src/positions/frame.ts';
import { computeStarPositions } from '../src/positions/stars.ts';
import { resolveCivilTime } from '../src/time/civil-time.ts';
import { catalog, hasStarReference, percentile, reference } from './reference.ts';
import { TOLERANCE_ARCSEC, TOLERANCE_GAST_SECONDS, TOLERANCE_UTC_SECONDS } from './tolerances.ts';

const hipIndex = new Map(catalog.hip.map((hip, i) => [hip, i]));

/** Separación en segundos de arco entre dos direcciones horizontales (alt, az en grados). */
function separationArcsec(alt1: number, az1: number, alt2: number, az2: number): number {
  return angularSeparation(sphericalToUnit(az1, alt1), sphericalToUnit(az2, alt2)) * ARCSEC_PER_RAD;
}

describe('hora civil -> UTC (referencia: zoneinfo de CPython)', () => {
  for (const c of reference.cases) {
    it(`${c.id}: ${c.local} ${c.tz}`, () => {
      const moment = resolveCivilTime(c.local, c.tz);
      expect(Math.abs(moment.utcMs - Date.parse(c.utc)) / 1000).toBeLessThanOrEqual(TOLERANCE_UTC_SECONDS);
      expect(moment.offsetSeconds).toBe(c.utcOffsetSeconds);
    });
  }

  for (const e of reference.tzEdgeCases) {
    it(`caso borde ${e.id}`, () => {
      const moment = resolveCivilTime(e.local, e.tz);
      expect(moment.utcIso).toBe(e.utc);
      expect(moment.offsetSeconds).toBe(e.utcOffsetSeconds);
      expect(moment.resolution).toBe(e.id.includes('gap') ? 'gap' : 'ambiguous');
    });
  }
});

describe('posiciones aparentes (referencia: Skyfield + DE421 + Hipparcos)', () => {
  // La CI pública genera las filas de estrellas y exige que esta comparación corra de verdad:
  // sin esto, una referencia vacía dejaría la validación estelar salteada en silencio.
  it.runIf(process.env['ASTRAEON_REQUIRE_STAR_REFERENCE'] === '1')('la referencia trae filas de estrellas en todos los casos', () => {
    expect(reference.cases.filter((c) => c.stars.length === 0).map((c) => c.id)).toEqual([]);
  });

  const allStar: number[] = [];
  const perBody: Record<string, number[]> = {};
  let worstStar = { arcsec: 0, hip: 0, caseId: '' };

  for (const c of reference.cases) {
    const frame = createObserverFrame(Date.parse(c.utc), c.lat, c.lon);
    const positions = computeStarPositions(catalog, frame);

    it.skipIf(c.stars.length === 0)(`${c.id}: estrellas dentro de ${TOLERANCE_ARCSEC.starMax}"`, () => {
      let max = 0;
      for (const [hip, alt, az] of c.stars) {
        const i = hipIndex.get(hip);
        expect(i, `HIP ${hip} ausente del catálogo`).toBeDefined();
        if (i === undefined) continue;
        const sep = separationArcsec(positions.altitude[i] ?? 0, positions.azimuth[i] ?? 0, alt, az);
        allStar.push(sep);
        if (sep > max) max = sep;
        if (sep > worstStar.arcsec) worstStar = { arcsec: sep, hip, caseId: c.id };
      }
      expect(max).toBeLessThanOrEqual(TOLERANCE_ARCSEC.starMax);
    });

    it(`${c.id}: tiempo sidéreo de Greenwich`, () => {
      let diff = Math.abs(SiderealTime(frame.time) - c.gastHours) * 3600;
      if (diff > 43_200) diff = 86_400 - diff;
      expect(diff).toBeLessThanOrEqual(TOLERANCE_GAST_SECONDS);
    });

    it(`${c.id}: Sol, Luna y planetas`, () => {
      for (const id of BODY_IDS) {
        const ref = c.bodies[id];
        expect(ref).toBeDefined();
        if (ref === undefined) continue;
        const pos = computeBodyPosition(id, frame);
        const sep = separationArcsec(pos.altitude, pos.azimuth, ref.alt, ref.az);
        (perBody[id] ??= []).push(sep);
        const limit = id === 'moon' ? TOLERANCE_ARCSEC.moonMax : TOLERANCE_ARCSEC.sunAndPlanetsMax;
        expect(sep, `${id} en ${c.id}`).toBeLessThanOrEqual(limit);
      }
      const phase = computeMoonPhase(frame);
      expect(Math.abs(phase.illuminatedFraction - c.moon.illuminatedFraction)).toBeLessThan(0.002);
      let dPhase = Math.abs(phase.phaseAngle - c.moon.phaseDeg);
      if (dPhase > 180) dPhase = 360 - dPhase;
      expect(dPhase).toBeLessThan(0.05);
    });
  }

  it('resumen estadístico', () => {
    const sorted = [...allStar].sort((a, b) => a - b);
    const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
    const fmt = (v: number): string => v.toFixed(3);
    const lines = [
      !hasStarReference
        ? 'ESTRELLAS sin referencia en esta copia: se regenera con tools/reference (necesita el catálogo Hipparcos).'
        : `ESTRELLAS n=${sorted.length} media=${fmt(mean)}" p50=${fmt(percentile(sorted, 50))}" p95=${fmt(percentile(sorted, 95))}" p99=${fmt(percentile(sorted, 99))}" max=${fmt(sorted.at(-1) ?? Number.NaN)}" (HIP ${worstStar.hip}, ${worstStar.caseId})`,
    ];
    for (const id of BODY_IDS) {
      const s = [...(perBody[id] ?? [])].sort((a, b) => a - b);
      const m = s.reduce((acc, v) => acc + v, 0) / s.length;
      lines.push(`${id.toUpperCase().padEnd(8)} n=${s.length} media=${fmt(m)}" p95=${fmt(percentile(s, 95))}" max=${fmt(s.at(-1) ?? Number.NaN)}"`);
    }
    console.log(`\n${lines.join('\n')}\n`);
    if (hasStarReference) expect(mean).toBeLessThanOrEqual(TOLERANCE_ARCSEC.starMean);
  });
});
