import { DEFAULT_PROJECTION, buildSkyModel, projectToDisc, resolveCivilTime, type SkyData } from '@astraeon/astro-engine';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALL_FONT_FILES,
  POSTER_SIZES,
  POSTER_SIZE_IDS,
  DESIGN_CATALOG,
  DESIGN_COUNT,
  DESIGN_FAMILIES,
  ELEMENT_KEYS,
  ELEMENT_PRESETS,
  HEART_BOUNDS,
  MissingSkyError,
  POSTER_STYLES,
  STYLE_CATALOG,
  STYLE_FAMILIES,
  STYLE_IDS,
  TWO_SKY_STYLE_IDS,
  elementApplicability,
  templateElements,
  planetRadius,
  composePoster,
  createFontLibrary,
  fontFiles,
  MissingFontError,
  formatCoordinates,
  formatDotDate,
  formatLongDate,
  formatSiderealTime,
  formatTime,
  renderSvg,
  walkScene,
  wrapText,
  type CircleNode,
  type GroupNode,
  type PosterTexts,
  type SkySlot,
  type SceneNode,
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
const data: SkyData = {
  stars: json('stars.json'),
  constellations: json('constellations.json'),
  starNames: json('star-names.json'),
  milkyWay: json('milky-way.json'),
};
const sky = buildSkyModel(
  { utcMs: resolveCivilTime('2020-06-21T22:00', 'America/Argentina/Buenos_Aires').utcMs, latitude: -34.6037, longitude: -58.3816 },
  data,
);
/** Luna creciente (23 %) con Venus, Júpiter y Saturno sobre el horizonte. */
const crescentSky = buildSkyModel(
  { utcMs: resolveCivilTime('2024-12-05T22:00', 'America/Argentina/Buenos_Aires').utcMs, latitude: -34.6037, longitude: -58.3816 },
  data,
);
const texts: PosterTexts = {
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.\nDesde entonces, todas las noches se parecen un poco a esta.',
  place: 'Buenos Aires, Argentina',
  dateLine: '21 de junio de 2020 · 22:00 h',
  coordinatesLine: formatCoordinates(-34.6037, -58.3816),
};

/** Segundo cielo para los diseños de dos cielos: otro momento y otro lugar (Madrid, Luna llena). */
const madridSky = buildSkyModel({ utcMs: resolveCivilTime('2025-01-12T23:00', 'Europe/Madrid').utcMs, latitude: 40.4168, longitude: -3.7038 }, data);
const second: SkySlot = {
  sky: madridSky,
  texts: { caption: 'Donde dijimos que sí', place: 'Madrid, España', dateLine: '12 de enero de 2025 · 23:00 h', coordinatesLine: formatCoordinates(40.4168, -3.7038) },
};
const extraSkies = [second];

/** Caja (mm) de cada cielo dibujado, según su geometría. */
function skyBoxes(styleId: (typeof STYLE_IDS)[number], skies: readonly { disc: { cx: number; cy: number; radius: number } }[]): { x0: number; x1: number; y0: number; y1: number }[] {
  const heart = POSTER_STYLES[styleId].geometry === 'heart';
  return skies.map(({ disc: { cx, cy, radius: r } }) =>
    heart
      ? { x0: cx + HEART_BOUNDS.left * r, x1: cx + HEART_BOUNDS.right * r, y0: cy + HEART_BOUNDS.top * r, y1: cy + HEART_BOUNDS.bottom * r }
      : { x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r },
  );
}

/** Extrae todos los pares de coordenadas absolutas de un trazado (M, L, C, Q). */
function coordinates(d: string): [number, number][] {
  const out: [number, number][] = [];
  for (const match of d.matchAll(/[MLCQ]([^MLCQAZaz]+)/g)) {
    const values = (match[1] ?? '').trim().split(/[\s,]+/).map(Number);
    for (let i = 0; i + 1 < values.length; i += 2) out.push([values[i] ?? 0, values[i + 1] ?? 0]);
  }
  return out;
}

describe('formato de textos', () => {
  it('fechas, horas y coordenadas en español', () => {
    expect(formatLongDate('2020-06-21T22:00')).toBe('21 de junio de 2020');
    expect(formatLongDate('1976-07-06T03:05')).toBe('6 de julio de 1976');
    expect(formatTime('1976-07-06T03:05')).toBe('03:05 h');
    expect(formatDotDate('1976-07-06T03:05')).toBe('06 · 07 · 1976');
    expect(formatCoordinates(-34.6037, -58.3816)).toBe('34,6037° S · 58,3816° O');
    expect(formatCoordinates(40.4168, 139.65)).toBe('40,4168° N · 139,6500° E');
    expect(formatSiderealTime(15.153)).toBe('15 h 09 min');
    expect(formatSiderealTime(23.9999)).toBe('0 h 00 min');
  });
});

describe('tipografía', () => {
  it('mide con tracking y detecta caracteres sin glifo', () => {
    const plain = fonts.measure('CRUZ DEL SUR', 'sans-500', 10);
    expect(fonts.measure('CRUZ DEL SUR', 'sans-500', 10, 0.2)).toBeCloseTo(plain + 11 * 0.2 * 10, 6);
    expect(fonts.unsupported('Ñandú, pingüino ¿y vos? ¡Sí! 34,6° · — …', 'serif-400')).toEqual([]);
    expect(fonts.unsupported('Łódź', 'serif-400')).toEqual([]); // latín extendido
    expect(fonts.unsupported('te amo ❤ 星', 'serif-400')).toEqual(['❤', '星']);
  });

  it('parte el texto en líneas y trunca con puntos suspensivos', () => {
    const lines = wrapText(fonts, 'uno dos tres cuatro cinco seis siete ocho nueve diez', 'serif-400', 10, 60, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith('…')).toBe(true);
    for (const line of lines) expect(fonts.measure(line, 'serif-400', 10)).toBeLessThanOrEqual(60);
    expect(wrapText(fonts, 'a\nb', 'serif-400', 10, 100, 4)).toEqual(['a', 'b']);
  });
});

describe('composición del póster', () => {
  for (const styleId of STYLE_IDS) {
    for (const sizeId of POSTER_SIZE_IDS) {
      it(`${styleId} en ${sizeId}: todo dentro de la página y por encima de los mínimos de impresión`, () => {
        const size = POSTER_SIZES[sizeId];
        const { scene, report } = composePoster({ sky: crescentSky, styleId, sizeId, texts, extraSkies }, fonts);
        expect(scene.width).toBe(size.width);
        expect(scene.height).toBe(size.height);
        expect(report.missingGlyphs).toEqual([]);
        expect(report.skies).toHaveLength(POSTER_STYLES[styleId].skyCount);

        // Cada cielo entra completo y ocupa una parte sustancial del ancho (los de dos cielos, la mitad).
        const minShare = POSTER_STYLES[styleId].skyCount === 1 ? 0.4 : 0.2;
        for (const box of skyBoxes(styleId, report.skies)) {
          expect(box.x1 - box.x0).toBeGreaterThan(size.width * minShare);
          expect(box.x0).toBeGreaterThan(size.width * 0.04);
          expect(box.x1).toBeLessThan(size.width * 0.96);
          expect(box.y0).toBeGreaterThan(size.width * 0.04);
          expect(box.y1).toBeLessThan(size.height - size.width * 0.04);
        }

        let minStroke = Infinity;
        let minRadius = Infinity;
        walkScene(scene.nodes, (node: SceneNode) => {
          if ((node.type === 'path' || node.type === 'circle') && node.stroke !== undefined) minStroke = Math.min(minStroke, node.strokeWidth ?? 0);
          if (node.type === 'circle') minRadius = Math.min(minRadius, node.r);
        });
        expect(minStroke).toBeGreaterThanOrEqual(0.08); // ~0,23 pt
        expect(minRadius).toBeGreaterThanOrEqual(0.09);

        // Ningún texto ni ornamento relleno se sale del área de corte ni invade el margen de seguridad de 5 mm.
        const textGroup = scene.nodes.find((n) => n.type === 'group' && n.id === 'texts');
        expect(textGroup?.type).toBe('group');
        const checked = scene.nodes.filter((n) => n.type === 'group' && (n.id === 'texts' || n.id === 'ornaments'));
        for (const group of checked) {
          if (group.type !== 'group') continue;
          walkScene(group.children, (node) => {
            if (node.type !== 'path' || node.fill === undefined) return;
            for (const [x, y] of coordinates(node.d)) {
              expect(x).toBeGreaterThanOrEqual(5);
              expect(x).toBeLessThanOrEqual(size.width - 5);
              expect(y).toBeGreaterThanOrEqual(5);
              expect(y).toBeLessThanOrEqual(size.height - 5);
            }
          });
        }
      });
    }
  }

  it('el estilo no cambia la astronomía: mismas estrellas en todos los estilos', () => {
    const counts = STYLE_CATALOG.map(({ id }) => composePoster({ sky, styleId: id, sizeId: '40x50', texts }, fonts).report.starCount);
    expect(new Set(counts).size).toBe(1);
  });

  it('los planetas y la Luna van exactamente en la posición del modelo', () => {
    for (const styleId of ['celestial-noir', 'ivory-atlas', 'contemporary', 'museum'] as const) {
      const { scene, report } = composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts }, fonts);
      const group = scene.nodes.find((n) => n.type === 'group' && n.id === 'sky');
      if (group?.type !== 'group') throw new Error('falta el cielo');
      const solar = group.children.find((n) => n.type === 'group' && n.id === 'solar-system');
      if (solar?.type !== 'group') throw new Error('falta el sistema solar');
      const circles = solar.children.filter((n): n is CircleNode => n.type === 'circle');
      const at = (p: { altitude: number; azimuth: number }): { x: number; y: number } => {
        const d = projectToDisc(p, DEFAULT_PROJECTION);
        return { x: report.disc.cx + report.disc.radius * d.x, y: report.disc.cy + report.disc.radius * d.y };
      };
      const visible = crescentSky.planets.filter((p) => p.aboveHorizon && ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(p.id));
      expect(visible.map((p) => p.id).sort()).toEqual(['jupiter', 'saturn', 'venus']);
      for (const planet of visible) {
        const p = at(planet);
        const dot = circles.find((c) => c.fill === POSTER_STYLES[styleId].bodies.color && Math.hypot(c.cx - p.x, c.cy - p.y) < 1e-6);
        expect(dot, `${styleId}: ${planet.id}`).toBeDefined();
      }
      const moon = at(crescentSky.moon);
      expect(circles.some((c) => Math.hypot(c.cx - moon.x, c.cy - moon.y) < 1e-6)).toBe(true);
    }
  });

  it('el tamaño de los planetas sigue su brillo (Venus > Júpiter > Saturno)', () => {
    expect(planetRadius(-4.2, 100)).toBeGreaterThan(planetRadius(-2.4, 100));
    expect(planetRadius(-2.4, 100)).toBeGreaterThan(planetRadius(0.7, 100));
  });

  it('los formatos chicos usan una magnitud límite menor', () => {
    const small = composePoster({ sky, styleId: 'celestial-noir', sizeId: 'a4', texts }, fonts).report;
    const large = composePoster({ sky, styleId: 'celestial-noir', sizeId: '50x70', texts }, fonts).report;
    expect(small.magnitudeLimit).toBe(5.8);
    expect(large.magnitudeLimit).toBe(6.5);
    expect(small.starCount).toBeLessThan(large.starCount);
  });

  it('las capas se pueden apagar', () => {
    const layerIds = (layers: Record<string, boolean>): string => {
      const { scene } = composePoster({ sky, styleId: 'observatory', sizeId: 'a3', texts, layers }, fonts);
      return renderSvg(scene);
    };
    const full = layerIds({});
    const bare = layerIds({ constellations: false, constellationNames: false, starNames: false, milkyWay: false, grid: false, ecliptic: false, solarSystem: false, cardinals: false });
    expect(full).toContain('data-layer="solar-system"');
    expect(full).toContain('data-layer="labels"');
    expect(bare).not.toContain('data-layer="solar-system"');
    expect(bare).not.toContain('data-layer="labels"');
    expect(bare.length).toBeLessThan(full.length * 0.7);
  });

  it('funciona sin título ni dedicatoria e informa los caracteres que no puede dibujar', () => {
    const empty = composePoster({ sky, styleId: 'celestial-noir', sizeId: 'a3', texts: { ...texts, title: '', dedication: '' } }, fonts);
    expect(empty.scene.title).toBe('Mapa estelar');
    const odd = composePoster({ sky, styleId: 'ivory-atlas', sizeId: 'a3', texts: { ...texts, title: 'Para Sofi ❤' } }, fonts);
    expect(odd.report.missingGlyphs).toEqual(['❤']);
  });

  it('achica el título antes de cortarlo y avisa cuando un texto no entra', () => {
    const long = 'Nochebuena en la ciudad que nunca duerme, bajo Orión';
    const fits = composePoster({ sky, styleId: 'celestial-noir', sizeId: 'a3', texts: { ...texts, title: long } }, fonts);
    expect(fits.report.truncated).toEqual([]);
    const tooLong = composePoster(
      { sky, styleId: 'observatory', sizeId: 'a4', texts: { ...texts, title: 'W'.repeat(60), dedication: 'mmmmmmm '.repeat(30) } },
      fonts,
    );
    expect(tooLong.report.truncated).toEqual(['title', 'dedication']);
  });

  it('la ficha técnica no superpone celdas en formatos angostos', () => {
    const { scene } = composePoster(
      { sky, styleId: 'observatory', sizeId: 'a4', texts: { ...texts, place: 'San Fernando del Valle de Catamarca, Argentina' } },
      fonts,
    );
    const group = scene.nodes.find((n) => n.type === 'group' && n.id === 'texts');
    if (group?.type !== 'group') throw new Error('falta el grupo de textos');
    const boxes = group.children
      .filter((n) => n.type === 'path' && n.fill !== undefined)
      .map((n) => {
        const pts = coordinates(n.type === 'path' ? n.d : '');
        const xs = pts.map(([x]) => x);
        const ys = pts.map(([, y]) => y);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      })
      .filter((b) => b.y0 > scene.height * 0.8);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        if (a === undefined || b === undefined) continue;
        const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
        expect(overlap, `celdas ${i} y ${j} superpuestas`).toBe(false);
      }
    }
  });

  it('recorta los textos demasiado largos al límite', () => {
    const { scene } = composePoster({ sky, styleId: 'deep-cosmos', sizeId: 'a3', texts: { ...texts, title: 'x'.repeat(500) } }, fonts);
    expect(scene.title).toHaveLength(60);
  });
});

describe('catálogo de diseños', () => {
  it('tiene al menos 20 diseños, con nombre y descripción únicos y todas las familias presentes', () => {
    expect(STYLE_IDS.length).toBeGreaterThanOrEqual(20);
    expect(DESIGN_CATALOG.map((s) => s.id)).toEqual([...STYLE_IDS]);
    expect(DESIGN_COUNT).toBe(STYLE_IDS.length);
    expect(new Set(DESIGN_CATALOG.map((s) => s.name)).size).toBe(STYLE_IDS.length);
    // Mascotas es una familia de un diseño (que acepta paletas); las demás tienen al menos tres.
    for (const family of DESIGN_FAMILIES) expect(DESIGN_CATALOG.filter((s) => s.family === family.id).length).toBeGreaterThanOrEqual(family.id === 'pets' ? 1 : 3);
    // El catálogo de un cielo (el que lista hoy el configurador) no trae diseños de dos cielos ni familias vacías.
    expect(STYLE_CATALOG.every((s) => s.skies === 1)).toBe(true);
    for (const family of STYLE_FAMILIES) expect(STYLE_CATALOG.some((s) => s.family === family.id)).toBe(true);
    expect(TWO_SKY_STYLE_IDS.length).toBeGreaterThanOrEqual(3);
    expect(DESIGN_CATALOG.filter((s) => s.geometry === 'heart' && s.skies === 1).length).toBeGreaterThanOrEqual(3);
    for (const id of STYLE_IDS) {
      expect(POSTER_STYLES[id].id).toBe(id);
      expect(POSTER_STYLES[id].description.length).toBeGreaterThan(20);
    }
  });

  it('conserva los cuatro estilos históricos', () => {
    expect(STYLE_IDS.slice(0, 4)).toEqual(['celestial-noir', 'ivory-atlas', 'deep-cosmos', 'observatory']);
  });

  it('los gradientes de cada escena tienen id único', () => {
    for (const styleId of STYLE_IDS) {
      const { scene } = composePoster({ sky: crescentSky, styleId, sizeId: 'a3', texts, extraSkies }, fonts);
      expect(new Set(scene.gradients.map((g) => g.id)).size, styleId).toBe(scene.gradients.length);
    }
  });
});


/** Puntos por los que pasa un trazado (extremos de cada comando; sin los puntos de control). */
function endpoints(d: string): [number, number][] {
  const out: [number, number][] = [];
  for (const match of d.matchAll(/[MLCQ]([^MLCQAZaz]+)/g)) {
    const values = (match[1] ?? '').trim().split(/[\s,]+/).map(Number);
    out.push([values.at(-2) ?? 0, values.at(-1) ?? 0]);
  }
  return out;
}

/** Biblioteca que anota cada texto que se dibuja (el SVG solo tiene trazos). */
function spyFonts(): { fonts: typeof fonts; seen: string[] } {
  const seen: string[] = [];
  return { seen, fonts: { ...fonts, layout: (value, ...rest) => (seen.push(value), fonts.layout(value, ...rest)) } };
}

function groupsById(nodes: readonly SceneNode[], id: string): GroupNode[] {
  const out: GroupNode[] = [];
  walkScene(nodes, (n) => {
    if (n.type === 'group' && n.id === id) out.push(n);
  });
  return out;
}

describe('Luna sin porcentaje', () => {
  it('ningún diseño escribe el porcentaje iluminado en el póster; la fase se sigue nombrando', () => {
    for (const styleId of STYLE_IDS) {
      const spy = spyFonts();
      composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts, extraSkies }, spy.fonts);
      expect(spy.seen.filter((t) => t.includes('%')), styleId).toEqual([]);
    }
    const noir = spyFonts();
    composePoster({ sky: crescentSky, styleId: 'celestial-noir', sizeId: '40x50', texts }, noir.fonts);
    expect(noir.seen).toContain('LUNA');
    const silver = spyFonts();
    composePoster({ sky: crescentSky, styleId: 'lunar-silver', sizeId: '40x50', texts }, silver.fonts);
    expect(silver.seen).toContain('LUNA CRECIENTE');
  }, 60_000);
});

describe('elementos cartográficos', () => {
  it('por defecto cada diseño dibuja exactamente lo mismo que con sus elementos explícitos', () => {
    for (const styleId of STYLE_IDS) {
      const plain = renderSvg(composePoster({ sky: crescentSky, styleId, sizeId: 'a3', texts, extraSkies }, fonts).scene);
      const explicit = renderSvg(composePoster({ sky: crescentSky, styleId, sizeId: 'a3', texts, extraSkies, elements: templateElements(POSTER_STYLES[styleId]) }, fonts).scene);
      expect(explicit === plain, styleId).toBe(true);
    }
  }, 30_000);

  it('las capas anteriores se traducen a elementos (pedidos y borradores viejos)', () => {
    const viaLayers = renderSvg(composePoster({ sky: crescentSky, styleId: 'ivory-atlas', sizeId: 'a3', texts, layers: { solarSystem: false, constellations: false } }, fonts).scene);
    const viaElements = renderSvg(composePoster({ sky: crescentSky, styleId: 'ivory-atlas', sizeId: 'a3', texts, elements: { moon: false, planets: false, constellationLines: false } }, fonts).scene);
    expect(viaElements).toBe(viaLayers);
  });

  it('ningún ajuste cambia qué estrellas hay ni, si el disco no cambia de tamaño, dónde están', () => {
    for (const styleId of ['celestial-noir', 'observatory', 'vintage-chart', 'heart-noir'] as const) {
      const base = composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts }, fonts);
      const starsOf = (r: typeof base): string => JSON.stringify(groupsById(r.scene.nodes, 'stars'));
      for (const preset of Object.values(ELEMENT_PRESETS)) {
        expect(composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts, elements: preset }, fonts).report.starCount).toBe(base.report.starCount);
      }
      // Lo que se dibuja dentro del cielo no mueve el disco: las estrellas quedan idénticas.
      const inner = composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts, elements: { grid: true, ecliptic: true, starNames: true, constellationNames: true, orientationLines: true, milkyWay: false, constellationLines: false, moon: false, planets: false } }, fonts);
      expect(inner.report.disc).toEqual(base.report.disc);
      expect(starsOf(inner)).toBe(starsOf(base));
    }
  });

  it('cada elemento prende o apaga lo suyo', () => {
    const svg = (elements: Parameters<typeof composePoster>[0]['elements']): string =>
      renderSvg(composePoster({ sky: crescentSky, styleId: 'celestial-noir', sizeId: 'a3', texts, ...(elements !== undefined && { elements }) }, fonts).scene);
    const base = svg(undefined);
    expect(svg({ orientationLines: true }).length).toBeGreaterThan(base.length);
    expect(svg({ orientationMarks: true }).length).toBeGreaterThan(base.length);
    expect(svg({ frame: true }).length).toBeGreaterThan(base.length);
    expect(svg({ border: false }).length).toBeLessThan(base.length);
    // Sin Luna, el sistema solar sigue con los planetas; sin planetas ni Luna, desaparece.
    const moonless = composePoster({ sky: crescentSky, styleId: 'celestial-noir', sizeId: 'a3', texts, elements: { moon: false } }, fonts);
    const solar = groupsById(moonless.scene.nodes, 'solar-system')[0];
    const d = projectToDisc(crescentSky.moon, DEFAULT_PROJECTION);
    const moonAt = { x: moonless.report.disc.cx + moonless.report.disc.radius * d.x, y: moonless.report.disc.cy + moonless.report.disc.radius * d.y };
    expect(solar).toBeDefined();
    walkScene(solar?.children ?? [], (n) => {
      if (n.type === 'circle') expect(Math.hypot(n.cx - moonAt.x, n.cy - moonAt.y)).toBeGreaterThan(1e-3);
    });
    expect(svg({ moon: false, planets: false })).not.toContain('data-layer="solar-system"');
  });

  it('las claves y la aplicabilidad están completas', () => {
    expect(Object.keys(templateElements(POSTER_STYLES['celestial-noir'])).sort()).toEqual([...ELEMENT_KEYS].sort());
    expect(elementApplicability(POSTER_STYLES['heart-noir']).orientationMarks).toBe(false);
    expect(elementApplicability(POSTER_STYLES.observatory).orientationMarks).toBe(true);
  });
});

describe('corazón', () => {
  it('es una máscara inscripta en el horizonte: no mueve ningún astro', () => {
    for (const styleId of ['heart-noir', 'heart-ivory', 'heart-blush'] as const) {
      const { scene, report } = composePoster({ sky: crescentSky, styleId, sizeId: '40x50', texts }, fonts);
      const skyGroup = groupsById(scene.nodes, 'sky')[0];
      expect(skyGroup?.clipCircle).toBeUndefined();
      const clip = skyGroup?.clipPath?.d ?? '';
      expect(clip).toMatch(/C/);
      // Todo el contorno queda dentro del disco del horizonte (solo hay cielo real adentro).
      for (const [x, y] of endpoints(clip)) expect(Math.hypot(x - report.disc.cx, y - report.disc.cy)).toBeLessThanOrEqual(report.disc.radius * 1.001);
      // Los planetas siguen en su posición proyectada.
      const solar = groupsById(scene.nodes, 'solar-system')[0];
      for (const planet of crescentSky.planets.filter((p) => p.aboveHorizon && ['venus', 'jupiter', 'saturn'].includes(p.id))) {
        const d = projectToDisc(planet, DEFAULT_PROJECTION);
        const at = { x: report.disc.cx + report.disc.radius * d.x, y: report.disc.cy + report.disc.radius * d.y };
        let found = false;
        walkScene(solar?.children ?? [], (n) => {
          if (n.type === 'circle' && Math.hypot(n.cx - at.x, n.cy - at.y) < 1e-6) found = true;
        });
        expect(found, `${styleId}: ${planet.id}`).toBe(true);
      }
    }
  });

  it('el corazón es simétrico y llena su caja', () => {
    expect(HEART_BOUNDS.left).toBeCloseTo(-HEART_BOUNDS.right, 6);
    expect(HEART_BOUNDS.right - HEART_BOUNDS.left).toBeGreaterThan(1.8);
    expect(HEART_BOUNDS.bottom - HEART_BOUNDS.top).toBeGreaterThan(1.7);
  });
});

describe('dos cielos', () => {
  it('un diseño de dos cielos sin el segundo momento falla con un error claro', () => {
    expect(() => composePoster({ sky, styleId: 'two-skies-side', sizeId: '40x50', texts }, fonts)).toThrow(MissingSkyError);
  });

  it('cada cielo se compone con su propio modelo: dos momentos distintos dan cielos distintos', () => {
    for (const styleId of TWO_SKY_STYLE_IDS) {
      const { scene, report } = composePoster({ sky, styleId, sizeId: '50x70', texts, extraSkies }, fonts);
      const stars = groupsById(scene.nodes, 'stars');
      expect(stars, styleId).toHaveLength(2);
      expect(JSON.stringify(stars[0])).not.toBe(JSON.stringify(stars[1]));
      expect(report.skies[0]?.starCount).not.toBe(report.skies[1]?.starCount);
      // El mismo momento dos veces da el mismo cielo (mismas estrellas y figuras rotuladas).
      const twin = composePoster({ sky, styleId, sizeId: '50x70', texts, extraSkies: [{ sky, texts: second.texts }] }, fonts).report;
      expect(twin.skies[1]?.starCount).toBe(twin.skies[0]?.starCount);
      expect(twin.skies[1]?.constellationLabels).toEqual(twin.skies[0]?.constellationLabels);
      expect(scene.description).toContain('Madrid');
    }
  });

  it('en la superposición el cielo de atrás se recorta: ninguna estrella de los dos se mezcla', () => {
    const { scene, report } = composePoster({ sky, styleId: 'two-skies-overlap', sizeId: '40x50', texts, extraSkies }, fonts);
    const back = groupsById(scene.nodes, 'sky-1')[0];
    expect(back?.clipPath?.rule).toBe('evenodd');
    const [a, b] = report.skies;
    if (a === undefined || b === undefined) throw new Error('faltan cielos');
    const distance = Math.hypot(a.disc.cx - b.disc.cx, a.disc.cy - b.disc.cy);
    expect(distance).toBeLessThan(a.disc.radius + b.disc.radius);
    expect(renderSvg(scene)).toContain('clip-rule="evenodd"');
  });
});

describe('SVG', () => {
  const { scene } = composePoster({ sky, styleId: 'deep-cosmos', sizeId: '30x40', texts }, fonts);

  it('es determinista', () => {
    const again = composePoster({ sky, styleId: 'deep-cosmos', sizeId: '30x40', texts }, fonts).scene;
    expect(renderSvg(again)).toBe(renderSvg(scene));
  });

  it('no usa texto vivo, filtros, imágenes ni estilos externos', () => {
    const svg = renderSvg(scene);
    for (const forbidden of ['<text', '<filter', '<image', '<style', 'font-family', 'NaN', 'undefined', 'Infinity']) {
      expect(svg).not.toContain(forbidden);
    }
    expect(svg).toContain('<title');
    expect(svg).toContain('role="img"');
  });

  it('el lienzo coincide con el área de corte, o con el sangrado si se pide', () => {
    expect(renderSvg(scene)).toContain('viewBox="0 0 300 400"');
    expect(renderSvg(scene, { includeBleed: true })).toContain('viewBox="-3 -3 306 406"');
  });

  it('escapa los textos del usuario en la descripción accesible', () => {
    const risky = composePoster({ sky, styleId: 'deep-cosmos', sizeId: '30x40', texts: { ...texts, title: '<script>alert(1)</script> & "x"' } }, fonts).scene;
    const svg = renderSvg(risky);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
  });
});

describe('tipografías a demanda', () => {
  it('avisa qué archivos faltan y funciona al recibirlos', () => {
    const available = new Map<string, ArrayBufferLike>();
    const lazy = createFontLibrary((name) => available.get(name));
    let missing: readonly string[] = [];
    try {
      lazy.measure('Hola', 'serif-400', 10);
    } catch (error) {
      expect(error).toBeInstanceOf(MissingFontError);
      if (error instanceof MissingFontError) missing = error.files;
    }
    const [latin, latinExt] = fontFiles('serif-400');
    // Para el español alcanza con el latín básico: el extendido no se pide.
    expect(missing).toEqual([latin]);
    const provide = (name: string | undefined): void => {
      if (name === undefined) return;
      const b = read(`../assets/fonts/${name}`);
      available.set(name, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    };
    provide(latin);
    expect(lazy.measure('Ñandú, pingüino ¿y vos?', 'serif-400', 10)).toBeCloseTo(fonts.measure('Ñandú, pingüino ¿y vos?', 'serif-400', 10), 9);
    // Un carácter fuera del latín básico pide el extendido.
    expect(() => lazy.measure('Łódź', 'serif-400', 10)).toThrow(MissingFontError);
    provide(latinExt);
    expect(lazy.measure('Łódź', 'serif-400', 10)).toBeCloseTo(fonts.measure('Łódź', 'serif-400', 10), 9);
    // Las demás familias siguen faltando hasta que se carguen.
    expect(() => lazy.measure('Hola', 'mono-400', 10)).toThrow(MissingFontError);
  });
});
