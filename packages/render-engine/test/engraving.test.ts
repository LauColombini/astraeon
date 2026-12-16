import { DEFAULT_PROJECTION, buildClientSky, fromClientSky, projectToDisc, resolveCivilTime, type SkyData, type SkyModel } from '@astraeon/astro-engine';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_FONT_FILES,
  CALIBRATION_KINDS,
  DEFAULT_MANUFACTURING_PROFILES,
  EXAMPLE_DRILLED_PROFILE,
  ENGRAVING_RENDERER_VERSION,
  SUPERSEDED_MANUFACTURING_PROFILES,
  EngravingValidationError,
  buildPiece,
  calibrationPattern,
  checkManufacturingProfile,
  composeEngraving,
  createFontLibrary,
  engravePathData,
  exportEngravingReferenceSvg,
  exportEngravingSvg,
  exportSheetDxf,
  DXF_LAYERS,
  exportSheetSvg,
  findManufacturingProfile,
  listDetailLevels,
  renderEngravingPreviewSvg,
  validateEngraving,
  type EngraveDot,
  type EngraveElement,
  type EngravingDesign,
  type EngravingInput,
  type ManufacturingProfile,
} from '../src/index.ts';

const read = (relative: string): Buffer => readFileSync(fileURLToPath(new URL(relative, import.meta.url)));
const json = <T>(name: string): T => JSON.parse(read(`../../astro-engine/data/${name}`).toString('utf8')) as T;
const fonts = createFontLibrary(
  Object.fromEntries(
    ALL_FONT_FILES.map((name) => {
      const b = read(`../assets/fonts/${name}`);
      return [name, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)];
    }),
  ),
);
const data: SkyData = { stars: json('stars.json'), constellations: json('constellations.json'), starNames: json('star-names.json'), milkyWay: json('milky-way.json') };
/** El mismo camino que Art: cielo compacto reconstruido. */
const skyAt = (local: string, timeZone: string, latitude: number, longitude: number): SkyModel =>
  fromClientSky(JSON.parse(JSON.stringify(buildClientSky({ utcMs: resolveCivilTime(local, timeZone).utcMs, latitude, longitude }, data))) as ReturnType<typeof buildClientSky>);

const south = skyAt('2024-12-05T22:00', 'America/Argentina/Buenos_Aires', -34.6037, -58.3816);
const north = skyAt('2023-02-14T21:30', 'Europe/Madrid', 40.4168, -3.7038);
const arctic = skyAt('2022-01-10T02:00', 'Atlantic/Reykjavik', 64.1466, -21.9426);

const profile = (id: string): ManufacturingProfile => {
  const p = findManufacturingProfile(id);
  if (p === undefined) throw new Error(id);
  return p;
};
const P20 = profile('pendant-circle-20-steel-polished');
const P25 = profile('pendant-circle-25-steel-polished');
const P30 = profile('pendant-circle-30-steel-gold');
const H25 = profile('pendant-heart-25-steel-black');
const ATLAS30: ManufacturingProfile = { ...profile('pendant-circle-30-steel-polished'), id: 'test-atlas', detailLevels: ['minimal', 'constellation', 'celestial', 'atlas'] };

const compose = (input: Partial<EngravingInput> & { profile: ManufacturingProfile }): EngravingDesign =>
  composeEngraving({ level: 'constellation', front: { kind: 'sky', sky: south }, ...input }, fonts);

const stars = (els: readonly EngraveElement[]): EngraveDot[] => els.filter((e): e is EngraveDot => e.kind === 'dot' && e.source.type === 'star');

describe('perfiles de fabricación', () => {
  it('son 15, con ids únicos, provisionales, versionados y sin problemas estructurales', () => {
    expect(DEFAULT_MANUFACTURING_PROFILES).toHaveLength(15);
    expect(new Set(DEFAULT_MANUFACTURING_PROFILES.map((p) => p.id)).size).toBe(15);
    for (const p of DEFAULT_MANUFACTURING_PROFILES) {
      expect(p.provisional).toBe(true);
      expect(p.version).toBe(2);
      expect(p.basis).toBe('conceptual');
      expect(p.offered).toBe(true);
      expect(p.geometry.bail).toEqual({ kind: 'none' });
      expect(p.geometry.extraZones).toEqual([]);
      expect(p.notes).toMatch(/CONCEPTUAL/);
      expect(checkManufacturingProfile(p)).toEqual([]);
      expect(p.material).toBe('stainless-steel');
    }
  });

  it('se serializan en JSON sin perder nada y se referencian por id + versión', () => {
    const copy = JSON.parse(JSON.stringify(DEFAULT_MANUFACTURING_PROFILES)) as ManufacturingProfile[];
    expect(copy).toEqual(DEFAULT_MANUFACTURING_PROFILES);
    expect(findManufacturingProfile(P25.id, 2)).toEqual(P25);
    expect(findManufacturingProfile(P25.id, 1)?.geometry.bail.kind).toBe('hole');
    expect(findManufacturingProfile(P25.id, 3)).toBeUndefined();
    expect(SUPERSEDED_MANUFACTURING_PROFILES.every((p) => p.version === 1 && !p.offered)).toBe(true);
    expect(DEFAULT_MANUFACTURING_PROFILES.some((p) => p.id === EXAMPLE_DRILLED_PROFILE.id)).toBe(false);
    const fromJson = copy.find((p) => p.id === P25.id);
    if (fromJson === undefined) throw new Error('perfil');
    expect(JSON.stringify(compose({ profile: fromJson }).front.sheet)).toBe(JSON.stringify(compose({ profile: P25 }).front.sheet));
  });

  it('detecta perfiles inválidos', () => {
    const bad: ManufacturingProfile = { ...P25, version: 0, engraving: { ...P25.engraving, minDotDiameter: 0.6, maxDotDiameter: 0.3, maxCoverage: 1.4 } };
    const codes = checkManufacturingProfile(bad).map((i) => i.message);
    expect(codes.length).toBeGreaterThanOrEqual(3);
  });
});

describe('pieza física en mm', () => {
  it('superficie completa: cielo centrado en la pieza, radio = radio de la pieza − margen estético, sin zonas', () => {
    for (const p of DEFAULT_MANUFACTURING_PROFILES) {
      const piece = buildPiece(p);
      expect(piece.skyCenter).toEqual(piece.center);
      expect(piece.hole).toBeNull();
      expect(piece.front.zones).toEqual([]);
      expect(piece.back.zones).toEqual([]);
      expect(piece.masked).toBe(false);
      // El canto exterior del borde del cielo queda en el margen estético (holgura de muestreo de 5 µm).
      const gapToEdge = Math.min(...piece.skyMask.map((q) => Math.min(...piece.front.outline.map((o) => Math.hypot(o.x - q.x, o.y - q.y))))) - piece.borderWidth / 2;
      expect(gapToEdge).toBeGreaterThan(p.composition.margin - 0.01);
      expect(gapToEdge).toBeLessThan(p.composition.margin + 0.02);
      if (p.geometry.shape === 'circle') {
        const size = p.geometry.size;
        expect(piece.center).toEqual({ x: size / 2, y: size / 2 });
        expect(Math.abs(piece.skyRadius - (size / 2 - p.composition.margin - piece.borderWidth / 2))).toBeLessThan(0.01);
        // Sin espacio superior: el aire arriba y abajo del cielo es el mismo.
        expect(piece.skyCenter.y - piece.skyRadius).toBeCloseTo(size - (piece.skyCenter.y + piece.skyRadius), 9);
      }
    }
  });

  it('el corazón es la curva del póster con punta redondeada, ancho nominal y cielo de corazón completo', () => {
    const piece = buildPiece(H25);
    expect(piece.width).toBe(25);
    expect(piece.height).toBeGreaterThan(20);
    expect(piece.height).toBeLessThan(25);
    expect(piece.hole).toBeNull();
    expect(piece.front.zones).toEqual([]);
    // Antes (1.x, con la argolla supuesta) el cielo medía 8,72 mm de radio.
    expect(piece.skyRadius).toBeGreaterThan(9.9);
  });

  it('perfil físico de ejemplo: la perforación es una máscara, no mueve ni achica la composición', () => {
    const drilled = buildPiece(EXAMPLE_DRILLED_PROFILE);
    const plain = buildPiece(P25);
    expect(drilled.skyCenter).toEqual(plain.skyCenter);
    expect(drilled.skyRadius).toBe(plain.skyRadius);
    expect(drilled.masked).toBe(true);
    const hole = drilled.hole;
    if (hole === null || EXAMPLE_DRILLED_PROFILE.geometry.bail.kind !== 'hole') throw new Error('agujero');
    expect(hole.cy - hole.r).toBeCloseTo(EXAMPLE_DRILLED_PROFILE.geometry.bail.edgeDistance, 2);
    const a = compose({ profile: EXAMPLE_DRILLED_PROFILE, level: 'constellation' });
    const b = compose({ profile: P25, level: 'constellation' });
    const zoneR = hole.r + EXAMPLE_DRILLED_PROFILE.engraving.holeClearance;
    // Nada grabado sobre la perforación ni su zona; el borde queda cortado ahí.
    for (const el of a.front.sheet.engrave) {
      const pts = el.kind === 'line' ? el.points : el.kind === 'dot' ? [{ x: el.cx, y: el.cy }] : [];
      for (const q of pts) expect(Math.hypot(q.x - hole.cx, q.y - hole.cy)).toBeGreaterThan(zoneR);
    }
    expect(a.front.sheet.engrave.some((e) => e.kind === 'ring' && e.source.type === 'border')).toBe(false);
    expect(a.front.sheet.engrave.some((e) => e.kind === 'line' && e.source.type === 'border')).toBe(true);
    // Las estrellas conservadas están en el mismo lugar exacto que sin perforación; lejos de la zona, son las mismas.
    const at = new Map(stars(b.front.sheet.engrave).map((d) => [d.source.type === 'star' ? d.source.index : -1, d]));
    const far = (d: EngraveDot): boolean => Math.hypot(d.cx - hole.cx, d.cy - hole.cy) > zoneR + 2;
    for (const d of stars(a.front.sheet.engrave)) {
      const twin = at.get(d.source.type === 'star' ? d.source.index : -1);
      if (twin !== undefined) expect([d.cx, d.cy]).toEqual([twin.cx, twin.cy]);
    }
    // Lejos de la zona no se pierde nada (lo omitido libera cupo de densidad: puede sumar alguna débil).
    const drilledIdx = new Set(stars(a.front.sheet.engrave).map((d) => (d.source.type === 'star' ? d.source.index : -1)));
    for (const d of stars(b.front.sheet.engrave).filter(far)) expect(drilledIdx.has(d.source.type === 'star' ? d.source.index : -1)).toBe(true);
    const report = a.front.report;
    expect(report.kind === 'sky' && report.omitted.forbidden).toBeGreaterThan(0);
    const v = validateEngraving(a);
    expect(v.ok).toBe(true);
    expect(v.certified).toBe(false);
    expect(v.basis).toBe('physical');
  });

  it('la geometría depende solo del perfil, no del cielo ni del nivel', () => {
    const a = compose({ profile: P25, front: { kind: 'sky', sky: north }, level: 'minimal' }).piece;
    const b = compose({ profile: P25, front: { kind: 'sky', sky: south }, level: 'celestial' }).piece;
    expect(a).toEqual(b);
  });
});

describe('simplificación sin mover estrellas', () => {
  const cases: readonly (readonly [string, ManufacturingProfile, SkyModel, EngravingInput['level']])[] = [
    ['sur 25 constellation', P25, south, 'constellation'],
    ['norte 25 celestial', P25, north, 'celestial'],
    ['ártico 30 constellation', P30, arctic, 'constellation'],
    ['sur 20 minimal', P20, south, 'minimal'],
    ['norte corazón 25', H25, north, 'celestial'],
    ['sur atlas 30', ATLAS30, south, 'atlas'],
  ];
  for (const [name, p, sky, level] of cases) {
    it(`${name}: cada estrella conservada está en su proyección exacta`, () => {
      const design = compose({ profile: p, front: { kind: 'sky', sky }, level });
      const { skyCenter: c, skyRadius: R } = design.piece;
      const kept = stars(design.front.sheet.engrave);
      expect(kept.length).toBeGreaterThan(20);
      for (const dot of kept) {
        if (dot.source.type !== 'star') continue;
        const star = sky.stars[dot.source.index];
        if (star === undefined) throw new Error('estrella');
        expect(dot.source.magnitude).toBe(star.magnitude);
        const d = projectToDisc(star, DEFAULT_PROJECTION);
        expect(Math.abs(dot.cx - (c.x + R * d.x))).toBeLessThan(1e-9);
        expect(Math.abs(dot.cy - (c.y + R * d.y))).toBeLessThan(1e-9);
      }
      // Las relaciones relativas se preservan: distancia en la pieza = R × distancia en el disco unitario.
      for (let k = 0; k + 1 < kept.length; k += 7) {
        const a = kept[k];
        const b = kept[k + 1];
        if (a?.source.type !== 'star' || b?.source.type !== 'star') continue;
        const sa = sky.stars[a.source.index];
        const sb = sky.stars[b.source.index];
        if (sa === undefined || sb === undefined) continue;
        const ua = projectToDisc(sa, DEFAULT_PROJECTION);
        const ub = projectToDisc(sb, DEFAULT_PROJECTION);
        expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeCloseTo(R * Math.hypot(ua.x - ub.x, ua.y - ub.y), 9);
      }
      // Ninguna estrella repetida, ningún par por debajo de la separación mínima.
      expect(new Set(kept.map((s) => (s.source.type === 'star' ? s.source.index : -1))).size).toBe(kept.length);
      for (let i = 0; i < kept.length; i += 1) {
        for (let j = i + 1; j < kept.length; j += 1) {
          const a = kept[i];
          const b = kept[j];
          if (a === undefined || b === undefined) continue;
          expect(Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.r - b.r).toBeGreaterThanOrEqual(p.engraving.minSpacing);
        }
      }
      expect(validateEngraving(design).errors).toEqual([]);
    });
  }

  it('la Luna y los planetas quedan en su posición proyectada', () => {
    const design = compose({ profile: P25, level: 'celestial' });
    const { skyCenter: c, skyRadius: R } = design.piece;
    const planets = design.front.sheet.engrave.filter((e): e is EngraveDot => e.kind === 'dot' && e.source.type === 'planet');
    expect(planets.length).toBeGreaterThan(0);
    for (const dot of planets) {
      if (dot.source.type !== 'planet') continue;
      const id = dot.source.id;
      const body = south.planets.find((b) => b.id === id);
      if (body === undefined) throw new Error(id);
      const d = projectToDisc(body, DEFAULT_PROJECTION);
      expect(dot.cx).toBeCloseTo(c.x + R * d.x, 9);
      expect(dot.cy).toBeCloseTo(c.y + R * d.y, 9);
    }
    const moon = design.front.sheet.engrave.find((e) => e.kind === 'ring' && e.source.type === 'moon');
    if (moon?.kind !== 'ring') throw new Error('Luna');
    const m = projectToDisc(south.moon, DEFAULT_PROJECTION);
    expect(moon.cx).toBeCloseTo(c.x + R * m.x, 9);
  });

  it('las más brillantes se conservan y la densidad sigue al nivel y al tamaño', () => {
    const count = (p: ManufacturingProfile, level: EngravingInput['level']): number => stars(compose({ profile: p, level }).front.sheet.engrave).length;
    const minimal20 = count(P20, 'minimal');
    const c25 = count(P25, 'constellation');
    const c30 = count(P30, 'constellation');
    const atlas = count(ATLAS30, 'atlas');
    // Rangos orientativos de la investigación (sección 7.3).
    expect(minimal20).toBeGreaterThanOrEqual(40);
    expect(minimal20).toBeLessThanOrEqual(80);
    expect(c25).toBeGreaterThanOrEqual(80);
    expect(c25).toBeLessThanOrEqual(180);
    expect(c30).toBeGreaterThanOrEqual(150);
    expect(c30).toBeLessThanOrEqual(300);
    expect(atlas).toBeGreaterThan(c30);
    const design = compose({ profile: P25 });
    const kept = new Set(stars(design.front.sheet.engrave).map((s) => (s.source.type === 'star' ? s.source.index : -1)));
    // Las cinco más brillantes del cielo (todas lejos del borde en este cielo) están.
    for (let i = 0; i < 5; i += 1) expect(kept.has(i)).toBe(true);
  });

  it('las líneas de las figuras no tocan estrellas y no hay tramos bajo el mínimo', () => {
    const design = compose({ profile: P30, level: 'constellation' });
    const lines = design.front.sheet.engrave.filter((e) => e.kind === 'line' && e.source.type === 'constellation');
    expect(lines.length).toBeGreaterThan(0);
    const report = design.front.report;
    expect(report.kind === 'sky' && report.constellations.length).toBeGreaterThan(0);
    const v = validateEngraving(design);
    expect(v.errors).toEqual([]);
    expect(v.warnings.map((w) => w.code)).not.toContain('SEGMENT_TOO_SHORT');
  });

  it('es determinística', () => {
    const a = compose({ profile: H25, level: 'celestial', back: { kind: 'text', texts: { initials: 'AB', date: '01.02.2003' } } });
    const b = compose({ profile: H25, level: 'celestial', back: { kind: 'text', texts: { initials: 'AB', date: '01.02.2003' } } });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(exportEngravingSvg(a, 'front')).toBe(exportEngravingSvg(b, 'front'));
    expect(exportEngravingSvg(a, 'back')).toBe(exportEngravingSvg(b, 'back'));
  });
});

describe('niveles de detalle', () => {
  it('lista los niveles válidos para cada perfil y tamaño', () => {
    const l20 = listDetailLevels(P20);
    expect(l20.filter((l) => l.enabled).map((l) => l.level)).toEqual(['minimal', 'constellation']);
    expect(l20.find((l) => l.level === 'atlas')?.reason).toBe('not-in-profile');
    expect(listDetailLevels(ATLAS30).every((l) => l.enabled)).toBe(true);
    const tiny: ManufacturingProfile = { ...ATLAS30, geometry: { ...ATLAS30.geometry, size: 16 } };
    expect(listDetailLevels(tiny).find((l) => l.level === 'atlas')?.reason).toBe('piece-too-small');
  });

  it('un nivel no habilitado es un error bloqueante', () => {
    const design = compose({ profile: P20, level: 'atlas' });
    expect(validateEngraving(design).errors.map((e) => e.code)).toContain('LEVEL_NOT_ALLOWED');
    expect(() => exportEngravingSvg(design, 'front')).toThrow(EngravingValidationError);
  });

  it('Minimal no dibuja líneas; Celestial agrega Luna o planetas', () => {
    const minimal = compose({ profile: P25, level: 'minimal' }).front.sheet.engrave;
    expect(minimal.some((e) => e.kind === 'line')).toBe(false);
    const celestial = compose({ profile: P25, level: 'celestial' }).front.sheet.engrave;
    expect(celestial.some((e) => e.source.type === 'moon' || e.source.type === 'planet')).toBe(true);
  });
});

describe('reverso', () => {
  it('compone el texto a curvas, sin achicar bajo el mínimo y sin espejar', () => {
    const design = compose({ profile: P25, back: { kind: 'text', texts: { initials: 'L & M', date: '5 de diciembre de 2024', place: 'Buenos Aires' } } });
    const back = design.back;
    if (back?.report.kind !== 'text') throw new Error('reverso');
    expect(back.report.lines.map((l) => l.role)).toEqual(['initials', 'date', 'place']);
    for (const el of back.sheet.engrave) {
      if (el.kind !== 'area' || el.text === undefined) throw new Error('texto');
      expect(el.text.capHeight).toBeGreaterThanOrEqual(P25.engraving.minTextHeight);
      expect(el.d).not.toMatch(/[a-z]/);
      // Sin espejar: el primer contorno (primera letra) está a la izquierda del último.
      const xs = [...el.d.matchAll(/M(-?[\d.]+) /g)].map((m) => Number(m[1]));
      expect(xs[0]).toBeLessThan(xs.at(-1) ?? 0);
    }
    expect(validateEngraving(design).errors).toEqual([]);
    const svg = exportEngravingSvg(design, 'back');
    expect(svg).toContain('face="back"');
    expect(svg).toContain('mirrored="false"');
    expect(svg).not.toContain('Buenos Aires');
  });

  it('textos chicos por diseño (fecha y lugar en 20 mm) se componen a la altura mínima, no fallan', () => {
    const design = compose({ profile: P20, back: { kind: 'text', texts: { date: '25 · 11 · 2026', place: 'Rosario' } } });
    expect(validateEngraving(design).errors).toEqual([]);
    const back = design.back;
    if (back?.report.kind !== 'text') throw new Error('reverso');
    expect(back.report.lines.map((l) => l.role)).toEqual(['date', 'place']);
    for (const line of back.report.lines) expect(line.capHeight).toBeGreaterThanOrEqual(P20.engraving.minTextHeight);
  });

  it('si no entra, error con largo máximo sugerido (nunca ilegible)', () => {
    const design = compose({ profile: P20, back: { kind: 'text', texts: { place: 'Villa General Belgrano, Calamuchita, Córdoba' } } });
    const issue = validateEngraving(design).errors.find((e) => e.code === 'TEXT_DOES_NOT_FIT' || e.code === 'TEXT_TOO_LONG');
    expect(issue).toBeDefined();
    const fit = validateEngraving(design).errors.find((e) => e.code === 'TEXT_DOES_NOT_FIT');
    expect(fit?.maxLength).toBeGreaterThan(5);
    expect(fit?.maxLength).toBeLessThan(40);
  });

  it('glifos sin soporte, tipografías no permitidas y segundo cielo no admitido', () => {
    const glyphs = compose({ profile: P25, back: { kind: 'text', texts: { name: 'Lucero ❤' } } });
    expect(validateEngraving(glyphs).errors.map((e) => e.code)).toContain('UNSUPPORTED_GLYPHS');
    const font = compose({ profile: P25, back: { kind: 'text', texts: { name: 'Lucero' }, fonts: { name: 'serif-300' } } });
    expect(validateEngraving(font).errors.map((e) => e.code)).toContain('FONT_NOT_ALLOWED');
    const twoSkies20 = compose({ profile: P20, back: { kind: 'sky', sky: north } });
    expect(validateEngraving(twoSkies20).errors.map((e) => e.code)).toContain('BACK_SKY_NOT_ALLOWED');
  });

  it('dos momentos: un cielo por cara en 30 mm, cada uno en su proyección', () => {
    const design = compose({ profile: P30, back: { kind: 'sky', sky: north } });
    expect(validateEngraving(design).errors).toEqual([]);
    const back = design.back;
    if (back === null) throw new Error('reverso');
    const { skyCenter: c, skyRadius: R } = design.piece;
    for (const dot of stars(back.sheet.engrave).slice(0, 20)) {
      if (dot.source.type !== 'star') continue;
      const star = north.stars[dot.source.index];
      if (star === undefined) throw new Error('estrella');
      const d = projectToDisc(star, DEFAULT_PROJECTION);
      // Visto desde atrás: centro reflejado en x (simétrico en el círculo), carta sin espejar.
      expect(dot.cx).toBeCloseTo(design.piece.width - c.x + R * d.x, 9);
      expect(dot.cy).toBeCloseTo(c.y + R * d.y, 9);
    }
  });
});

describe('validación geométrica', () => {
  const base = compose({ profile: P25 });
  const withFront = (engrave: readonly EngraveElement[]): EngravingDesign => ({ ...base, front: { ...base.front, sheet: { ...base.front.sheet, engrave } } });
  const codes = (d: EngravingDesign): string[] => validateEngraving(d).errors.map((e) => e.code);
  const first = stars(base.front.sheet.engrave)[0];
  if (first === undefined) throw new Error('estrella');
  const c = base.piece.skyCenter;

  it('el diseño base es válido y solo advierte que el perfil es provisional', () => {
    const v = validateEngraving(base);
    expect(v.ok).toBe(true);
    expect(v.warnings.map((w) => w.code)).toEqual(['PROFILE_PROVISIONAL']);
    expect(v.warnings[0]?.message).toMatch(/conceptual.*no es un archivo certificado/);
    expect(v.certified).toBe(false);
    expect(v.basis).toBe('conceptual');
    expect(v.rendererVersion).toBe(ENGRAVING_RENDERER_VERSION);
    expect(v.profile).toEqual({ id: P25.id, version: 2 });
  });

  it('detecta cada tipo de problema con su código', () => {
    const drilled = compose({ profile: EXAMPLE_DRILLED_PROFILE });
    const hole = drilled.piece.hole;
    if (hole === null) throw new Error('agujero');
    expect(codes(withFront([...base.front.sheet.engrave, { ...first, cx: 30 }]))).toContain('OUT_OF_AREA');
    expect(validateEngraving({ ...drilled, front: { ...drilled.front, sheet: { ...drilled.front.sheet, engrave: [{ ...first, cx: hole.cx, cy: hole.cy }] } } }).errors.map((e) => e.code)).toContain('IN_FORBIDDEN_ZONE');
    expect(codes(withFront([{ ...first, r: 0.04 }]))).toContain('DOT_TOO_SMALL');
    expect(codes(withFront([{ ...first, cx: Number.NaN }]))).toContain('NON_FINITE');
    expect(codes(withFront([first, { ...first, cx: first.cx + first.r * 2 + 0.05 }]))).toContain('SPACING_TOO_SMALL');
    const line = { kind: 'line' as const, points: [{ x: c.x - 2, y: c.y }, { x: c.x + 2, y: c.y }], closed: false, width: 0.03, source: { type: 'border' as const } };
    expect(codes(withFront([line]))).toContain('LINE_TOO_THIN');
    expect(codes(withFront([{ ...line, points: [{ x: c.x, y: c.y }, { x: c.x, y: c.y }], width: 0.1 }]))).toContain('INVALID_GEOMETRY');
    const small = fonts.layout('AB', 'sans-500', 0.8, c.x, c.y);
    expect(codes(withFront([{ kind: 'area', d: small.d, source: { type: 'text', role: 'name' }, text: { capHeight: 0.56, minStroke: 0.1, font: 'sans-500', value: 'AB' } }]))).toContain('TEXT_TOO_SMALL');
    const big = { kind: 'dot' as const, cx: c.x, cy: c.y, r: 6, source: { type: 'border' as const } };
    expect(codes(withFront([big]))).toEqual(expect.arrayContaining(['DENSITY_EXCESSIVE', 'LOCAL_DENSITY_EXCESSIVE']));
    expect(codes({ ...base, piece: { ...base.piece, width: 26 } })).toContain('INCONSISTENT_DIMENSIONS');
    expect(validateEngraving(withFront([])).warnings.map((w) => w.code)).toContain('EMPTY_FACE');
  });
});

describe('exportación de fabricación', () => {
  const design = compose({ profile: P25, level: 'celestial', back: { kind: 'text', texts: { initials: 'L & M', date: '05.12.2024', place: 'Buenos Aires' } } });
  const svg = exportEngravingSvg(design, 'front');

  it('SVG en mm, solo trazados absolutos, sin estilos ni recursos', () => {
    expect(svg).toContain('width="25mm" height="25mm" viewBox="0 0 25 25"');
    expect(svg).toContain('<g id="engrave-front">');
    expect(svg).toContain(`renderer="${ENGRAVING_RENDERER_VERSION}"`);
    expect(svg).toContain(`profile="${P25.id}" profile-version="2"`);
    expect(svg).toContain('certification="conceptual-not-certified"');
    expect(svg).toContain('NO es un archivo certificado');
    for (const forbidden of ['<circle', '<text', '<image', '<script', '<style', 'style=', 'transform', 'filter', 'Gradient', 'opacity', 'clip', 'mask', 'xlink', 'href', '<use', 'font', 'NaN', 'undefined', 'Infinity', 'reference']) {
      expect(svg).not.toContain(forbidden);
    }
    const ds = [...svg.matchAll(/ d="([^"]*)"/g)].map((m) => m[1] ?? '');
    expect(ds.length).toBe(design.front.sheet.engrave.length);
    for (const d of ds) expect(d).toMatch(/^M[-\d. MLCZ]*$/);
    // Ninguna coordenada fuera de la pieza.
    const numbers = ds.flatMap((d) => d.split(/[MLCZ ]/).filter((t) => t !== '').map(Number));
    expect(Math.min(...numbers)).toBeGreaterThan(0);
    expect(Math.max(...numbers)).toBeLessThan(25);
  });

  it('la referencia va en un archivo aparte, marcado como no grabable', () => {
    const ref = exportEngravingReferenceSvg(design, 'front');
    expect(ref).toContain('NO GRABAR');
    expect(ref).toContain('data-engrave="false"');
    for (const id of ['ref-outline', 'ref-keepout', 'ref-alignment', 'ref-inspection']) expect(ref).toContain(`id="${id}"`);
    expect(ref).not.toContain('engrave-front');
  });

  it('el preview usa exactamente los trazados que se fabrican', () => {
    for (const side of ['front', 'back'] as const) {
      const preview = renderEngravingPreviewSvg(design, { side });
      const group = /<g data-layer="engrave">([\s\S]*?)<\/g>/.exec(preview)?.[1] ?? '';
      const previewDs = [...group.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);
      const face = side === 'front' ? design.front : design.back;
      const fabricated = (face?.sheet.engrave ?? []).map((el) => engravePathData(el).d);
      expect(previewDs).toEqual(fabricated);
      const fabricationSvg = exportEngravingSvg(design, side);
      for (const d of fabricated) expect(fabricationSvg).toContain(`d="${d}"`);
    }
  });

  it('el preview no tiene datos de máquina y cambia de acabado sin tocar la geometría', () => {
    const silver = renderEngravingPreviewSvg(design, { side: 'front' });
    const black = renderEngravingPreviewSvg(design, { side: 'front', finish: 'black-coating' });
    expect(silver).not.toBe(black);
    const geometry = (s: string): string[] => [...(/<g data-layer="engrave">([\s\S]*?)<\/g>/.exec(s)?.[1] ?? '').matchAll(/ d="([^"]*)"/g)].map((m) => m[1] ?? '');
    expect(geometry(silver)).toEqual(geometry(black));
    expect(silver).toContain('no una fotografía');
    // La argolla es decorativa: va detrás de la pieza y no altera el grabado.
    expect(silver.indexOf('data-layer="bail"')).toBeGreaterThan(-1);
    expect(silver.indexOf('data-layer="bail"')).toBeLessThan(silver.indexOf('data-layer="engrave"'));
    expect(geometry(renderEngravingPreviewSvg(design, { side: 'front', bail: false }))).toEqual(geometry(silver));
  });
});

describe('patrones de calibración', () => {
  for (const kind of CALIBRATION_KINDS) {
    it(`${kind}: hoja vectorial en mm, rótulos a curvas, sin parámetros de máquina`, () => {
      const sheet = calibrationPattern(kind, P25, fonts, { skies: { north, south } });
      expect(sheet.width).toBeGreaterThan(20);
      expect(sheet.engrave.length).toBeGreaterThan(10);
      const svg = exportSheetSvg(sheet);
      expect(svg).toMatch(/width="[\d.]+mm" height="[\d.]+mm"/);
      expect(svg).toContain(`calibration="${kind}"`);
      for (const forbidden of ['<text', '<circle', 'NaN', 'power', 'speed', 'frequency', 'potencia', 'velocidad']) expect(svg).not.toContain(forbidden);
      for (const el of sheet.engrave) {
        const pts = el.kind === 'line' ? el.points : el.kind === 'area' ? [] : [{ x: el.cx, y: el.cy }];
        for (const p of pts) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(sheet.width);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(sheet.height);
        }
      }
    });
  }
});

describe('superficie artística completa', () => {
  it('los 15 perfiles en cada nivel habilitado: válidos, centrados y sin máscara', () => {
    for (const p of DEFAULT_MANUFACTURING_PROFILES) {
      for (const { level } of listDetailLevels(p).filter((l) => l.enabled)) {
        const design = compose({ profile: p, level, back: { kind: 'text', texts: { date: '05.12.2024', place: 'Rosario' } } });
        const v = validateEngraving(design);
        expect(v.errors, `${p.id} ${level}`).toEqual([]);
        expect(v.certified).toBe(false);
        const r = design.front.report;
        expect(r.kind === 'sky' && r.omitted.forbidden, `${p.id} ${level}`).toBe(0);
      }
    }
  });

  it('frente y reverso: el reverso (texto) se centra en el centro de la pieza, también en el corazón', () => {
    for (const p of [P25, H25]) {
      const design = compose({ profile: p, back: { kind: 'text', texts: { initials: 'L & M', date: '05.12.2024', place: 'Rosario' } } });
      const ys = (design.back?.sheet.engrave ?? []).flatMap((el) => (el.kind === 'area' ? [...el.d.matchAll(/[ML]?-?[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1])) : []));
      expect(ys.length).toBeGreaterThan(0);
      const mid = (Math.min(...ys) + Math.max(...ys)) / 2;
      expect(Math.abs(mid - design.piece.center.y)).toBeLessThan(0.6);
    }
  });

  it('una zona no grabable de un perfil físico omite lo que cae ahí (estrellas y texto) sin mover el resto', () => {
    const clamp: ManufacturingProfile = {
      ...EXAMPLE_DRILLED_PROFILE,
      id: 'test-clamp',
      geometry: { ...EXAMPLE_DRILLED_PROFILE.geometry, bail: { kind: 'none' }, extraZones: [{ id: 'clamp', reason: 'clamp', faces: ['front', 'back'], shape: { kind: 'rect', x: 10.5, y: 10.5, width: 4, height: 4 } }] },
    };
    const texts = { initials: 'L & M' };
    const a = compose({ profile: clamp, back: { kind: 'text', texts } });
    const b = compose({ profile: P25, back: { kind: 'text', texts } });
    expect(a.piece.skyCenter).toEqual(b.piece.skyCenter);
    expect(a.piece.skyRadius).toBe(b.piece.skyRadius);
    for (const d of stars(a.front.sheet.engrave)) expect(d.cx > 10.5 - d.r && d.cx < 14.5 + d.r && d.cy > 10.5 - d.r && d.cy < 14.5 + d.r).toBe(false);
    const errors = validateEngraving(a).errors;
    expect(errors.map((e) => e.code)).toContain('IN_FORBIDDEN_ZONE');
    expect(a.back?.sheet.engrave).toEqual([]);
  });
});

describe('archivo de fabricación DXF', () => {
  const design = compose({ profile: P25, level: 'celestial', back: { kind: 'text', texts: { initials: 'L & M', date: '5 de diciembre de 2024', place: 'Buenos Aires' } } });
  /** Pares (código, valor) del archivo, en orden. */
  const pairs = (dxf: string): [number, string][] => {
    const lines = dxf.trimEnd().split('\n');
    expect(lines.length % 2).toBe(0);
    return Array.from({ length: lines.length / 2 }, (_, i): [number, string] => [Number(lines[2 * i]), lines[2 * i + 1] ?? '']);
  };
  const entities = (dxf: string): { type: string; layer: string; values: Map<number, string> }[] => {
    const all = pairs(dxf);
    const start = all.findIndex(([code, value], i) => code === 2 && value === 'ENTITIES' && all[i - 1]?.[1] === 'SECTION');
    const list: { type: string; layer: string; values: Map<number, string> }[] = [];
    for (const [code, value] of all.slice(start + 1)) {
      if (code === 0) list.push({ type: value, layer: '', values: new Map() });
      else if (code === 8) (list.at(-1) ?? { layer: '' }).layer = value;
      else list.at(-1)?.values.set(code, value);
    }
    return list;
  };

  it('lleva lo mismo que la hoja: un círculo por estrella y por anillo, polilíneas para líneas y superficies, en sus capas y en mm', () => {
    const sheet = design.front.sheet;
    const dxf = exportSheetDxf(sheet);
    const list = entities(dxf);
    const count = (type: string, layer: string): number => list.filter((e) => e.type === type && e.layer === layer).length;
    expect(count('CIRCLE', DXF_LAYERS.fill.name)).toBe(sheet.engrave.filter((e) => e.kind === 'dot').length);
    expect(count('CIRCLE', DXF_LAYERS.line.name)).toBe(sheet.engrave.filter((e) => e.kind === 'ring').length);
    expect(count('POLYLINE', DXF_LAYERS.line.name)).toBe(sheet.engrave.filter((e) => e.kind === 'line' && e.points.length > 1).length);
    expect(count('POLYLINE', DXF_LAYERS.fill.name)).toBeGreaterThanOrEqual(sheet.engrave.filter((e) => e.kind === 'area').length);
    expect(list.at(-1)?.type).toBe('EOF');
    expect(dxf).toContain('$INSUNITS\n70\n4\n');
    expect(list.some((e) => e.layer === DXF_LAYERS.reference.name)).toBe(false);
    // Todo cae dentro de la hoja, con Y hacia arriba: un punto en y de la hoja queda en alto − y.
    for (const e of list.filter((x) => x.type === 'CIRCLE' || x.type === 'VERTEX')) {
      const x = Number(e.values.get(10));
      const y = Number(e.values.get(20));
      expect(x >= 0 && x <= sheet.width && y >= 0 && y <= sheet.height, `${e.type} ${String(x)},${String(y)}`).toBe(true);
    }
    const dot = sheet.engrave.find((e) => e.kind === 'dot');
    const first = list.find((e) => e.type === 'CIRCLE' && e.layer === DXF_LAYERS.fill.name);
    if (dot?.kind !== 'dot') throw new Error('sin estrellas');
    expect(Number(first?.values.get(10))).toBeCloseTo(dot.cx, 3);
    expect(Number(first?.values.get(20))).toBeCloseTo(sheet.height - dot.cy, 3);
    expect(Number(first?.values.get(40))).toBeCloseTo(dot.r, 3);
  });

  it('el texto del reverso sale como contornos cerrados; la referencia solo si se pide; es determinístico', () => {
    const back = design.back?.sheet;
    if (back === undefined) throw new Error('sin reverso');
    const dxf = exportSheetDxf(back);
    const closed = entities(dxf).filter((e) => e.type === 'POLYLINE');
    expect(closed.length).toBeGreaterThan(10);
    expect(closed.every((e) => e.values.get(70) === '1' && e.layer === DXF_LAYERS.fill.name)).toBe(true);
    expect(dxf).not.toMatch(/e[-+]\d/i);
    expect(exportSheetDxf(back)).toBe(dxf);
    const withReference = exportSheetDxf(back, { includeReference: true });
    expect(entities(withReference).some((e) => e.layer === DXF_LAYERS.reference.name)).toBe(true);
    // Muestras para abrir con herramientas externas (ASTRAEON_DXF_SAMPLES=carpeta).
    const samples = process.env['ASTRAEON_DXF_SAMPLES'];
    if (samples !== undefined && samples !== '') {
      mkdirSync(samples, { recursive: true });
      writeFileSync(`${samples}/front.dxf`, exportSheetDxf(design.front.sheet));
      writeFileSync(`${samples}/back.dxf`, dxf);
      writeFileSync(`${samples}/back-reference.dxf`, withReference);
      writeFileSync(`${samples}/front.svg`, exportEngravingSvg(design, 'front'));
    }
  });
});
