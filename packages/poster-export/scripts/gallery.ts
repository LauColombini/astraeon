/**
 * Galería local de diseños: todos los estilos con exactamente el mismo cielo, una grilla de
 * casos difíciles (otros lugares, fases de la Luna, de día, textos largos o vacíos) y las
 * comparativas de Luna y planetas.
 *
 *   npm run gallery -w @astraeon/poster-export -- [dirSalida] [--only=id1,id2] [--skip-grid]
 *
 * Escribe `index.html` y las imágenes en `var/gallery/` (raíz del repo) por defecto.
 */
import { buildSkyModel, projectToDisc, DEFAULT_PROJECTION, resolveCivilTime, type SkyModel } from '@astraeon/astro-engine';
import {
  DESIGN_FAMILIES,
  ELEMENT_PRESETS,
  POSTER_STYLES,
  STYLE_IDS,
  PALETTES,
  PALETTE_READY,
  composePoster,
  formatCoordinates,
  formatLength,
  formatWeight,
  palettesFor,
  formatLongDate,
  formatTime,
  renderSvg,
  type PosterElements,
  type PosterSizeId,
  type PosterTexts,
  type SkySlot,
  type Scene,
  type StyleId,
} from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { loadFontLibrary, loadSkyData } from '../src/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith('--')) ?? join(root, 'var/gallery'));
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const skipGrid = args.includes('--skip-grid');
const styles = STYLE_IDS.filter((id) => only === undefined || only.includes(id));
mkdirSync(join(outDir, 'img'), { recursive: true });

const fonts = loadFontLibrary();
const data = loadSkyData();

interface Case {
  readonly id: string;
  readonly label: string;
  readonly local: string;
  readonly timeZone: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly place: string;
  readonly title: string;
  readonly dedication: string;
  readonly sizeId: PosterSizeId;
}

const BASE: Case = {
  id: 'base',
  label: 'Buenos Aires · 21/06/2020 22:00',
  local: '2020-06-21T22:00',
  timeZone: 'America/Argentina/Buenos_Aires',
  latitude: -34.6037,
  longitude: -58.3816,
  place: 'Buenos Aires, Argentina',
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.\nDesde entonces, todas las noches se parecen un poco a esta.',
  sizeId: '40x50',
};

const CASES: readonly Case[] = [
  { ...BASE, id: 'norte-llena', label: 'Madrid · Luna llena alta (12/01/2025 23:00) · A3', local: '2025-01-12T23:00', timeZone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038, place: 'Madrid, España', title: 'Nuestra primera noche', sizeId: 'a3' },
  { ...BASE, id: 'ecuador-cuarto', label: 'Quito · cuarto creciente y 3 planetas (06/01/2025 21:00) · 30×40', local: '2025-01-06T21:00', timeZone: 'America/Guayaquil', latitude: -0.1807, longitude: -78.4678, place: 'Quito, Ecuador', title: 'Mitad del mundo', sizeId: '30x40' },
  { ...BASE, id: 'creciente', label: 'Buenos Aires · Luna creciente, Venus, Júpiter y Saturno (05/12/2024 22:00) · A4', local: '2024-12-05T22:00', timeZone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816, title: 'Martina', dedication: 'Llegaste con la Luna creciente.', sizeId: 'a4' },
  { ...BASE, id: 'menguante', label: 'Buenos Aires · gibosa menguante de madrugada (10/10/2025 04:30) · 50×70', local: '2025-10-10T04:30', timeZone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816, sizeId: '50x70' },
  { ...BASE, id: 'dia', label: 'Buenos Aires · de día (05/12/2024 15:00) · 60×90', local: '2024-12-05T15:00', timeZone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816, title: 'El sí', dedication: 'A las tres de la tarde, con el Sol en lo alto.', sizeId: '60x90' },
  { ...BASE, id: 'titulo-largo', label: 'Título de 60 caracteres y lugar largo · A4', place: 'San Fernando del Valle de Catamarca, Argentina', title: 'Nochebuena en la ciudad que nunca duerme, bajo Orión y vos', sizeId: 'a4' },
  { ...BASE, id: 'sin-textos', label: 'Sin título ni dedicatoria · 40×50', title: '', dedication: '' },
];

const skyFor = (c: Case): SkyModel =>
  buildSkyModel({ utcMs: resolveCivilTime(c.local, c.timeZone).utcMs, latitude: c.latitude, longitude: c.longitude }, data);
const textsFor = (c: Case): PosterTexts => ({
  title: c.title,
  dedication: c.dedication,
  place: c.place,
  dateLine: `${formatLongDate(c.local)} · ${formatTime(c.local)}`,
  coordinatesLine: formatCoordinates(c.latitude, c.longitude),
});
/** Segundo cielo de los diseños de dos cielos: Madrid con Luna llena (otro momento, otro lugar). */
const SECOND: Case = { ...BASE, id: 'madrid', label: 'Madrid', local: '2025-01-12T23:00', timeZone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038, place: 'Madrid, España' };
const secondSlot = (): SkySlot => ({ sky: skyFor(SECOND), texts: { caption: 'Donde dijimos que sí', place: SECOND.place, dateLine: textsFor(SECOND).dateLine, coordinatesLine: textsFor(SECOND).coordinatesLine } });
/** Textos y cielos de un diseño: los de dos cielos reciben el segundo momento y una frase por cielo. */
const inputFor = (styleId: StyleId, c: Case, sky: SkyModel, elements?: Partial<PosterElements>) => ({
  sky,
  styleId,
  sizeId: c.sizeId,
  texts: {
    ...textsFor(c),
    ...(POSTER_STYLES[styleId].skyCount === 2 && { caption: 'Donde nos conocimos' }),
    // Nacimiento: ficha de ejemplo (fecha y hora separadas, peso y medida).
    ...(POSTER_STYLES[styleId].family === 'newborn' && {
      newborn: { name: 'Martina Sofía', date: formatLongDate(c.local), time: formatTime(c.local), weight: formatWeight(3250, 'kg'), length: formatLength(495) },
    }),
  },
  ...(POSTER_STYLES[styleId].skyCount === 2 && { extraSkies: [secondSlot()] }),
  ...(elements !== undefined && { elements }),
});
const raster = (scene: Scene, width: number): Buffer =>
  new Resvg(renderSvg(scene), { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false }, background: scene.background }).render().asPng();

const html: string[] = [];
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const started = performance.now();

// 1. Todos los diseños con el mismo cielo.
const baseSky = skyFor(BASE);
html.push('<h2>Todos los diseños · mismo cielo (Buenos Aires, 21/06/2020 22:00, 40×50)</h2>');
for (const family of DESIGN_FAMILIES) {
  const ids = styles.filter((id) => POSTER_STYLES[id].family === family.id);
  if (ids.length === 0) continue;
  html.push(`<h3>${esc(family.name)}</h3><div class="row">`);
  for (const styleId of ids) {
    const t0 = performance.now();
    const { scene, report } = composePoster(inputFor(styleId, BASE, baseSky), fonts);
    const png = raster(scene, 1000);
    await sharp(png).webp({ quality: 86 }).toFile(join(outDir, 'img', `${styleId}.webp`));
    await sharp(png).resize(500).png().toFile(join(outDir, 'img', `${styleId}-500.png`));
    const style = POSTER_STYLES[styleId];
    html.push(
      `<figure><a href="img/${styleId}.webp"><img src="img/${styleId}.webp" width="300"></a><figcaption><b>${esc(style.name)}</b> <code>${styleId}</code> · ${style.layout}<br>${esc(style.summary)}<br><small>${report.starCount} estrellas · sin glifo [${report.missingGlyphs.join('')}] · truncado [${report.truncated.join(',')}] · ${(performance.now() - t0).toFixed(0)} ms</small></figcaption></figure>`,
    );
    console.log(`${styleId.padEnd(16)} ${(performance.now() - t0).toFixed(0)} ms`);
  }
  html.push('</div>');
}

// 2. Grilla de casos difíciles.
if (!skipGrid) {
  html.push('<h2>Casos de composición</h2>');
  const skies = new Map(CASES.map((c) => [c.id, skyFor(c)]));
  for (const styleId of styles) {
    html.push(`<h3>${esc(POSTER_STYLES[styleId].name)} <code>${styleId}</code></h3><div class="row">`);
    for (const c of CASES) {
      const sky = skies.get(c.id);
      if (sky === undefined) continue;
      const { scene, report } = composePoster(inputFor(styleId, c, sky), fonts);
      const file = `grid-${styleId}-${c.id}.png`;
      await sharp(raster(scene, 520)).resize(260).png().toFile(join(outDir, 'img', file));
      html.push(`<figure class="small"><img src="img/${file}" width="200"><figcaption>${esc(c.label)}${report.truncated.length > 0 ? ` · <i>truncado: ${report.truncated.join(', ')}</i>` : ''}</figcaption></figure>`);
    }
    html.push('</div>');
  }
}

// 3. Luna y planetas: recortes al 150 % (antes, si existen en var/celestial/before, y después).
const CROP_CASES = ['creciente', 'norte-llena', 'ecuador-cuarto', 'menguante'] as const;
const CROP_STYLES: readonly StyleId[] = ['celestial-noir', 'ivory-atlas', 'deep-cosmos', 'observatory', 'celestial-gold', 'vintage-chart', 'contemporary', 'museum'];
html.push('<h2>Luna y planetas · recortes con los mismos datos (40×50, 150 ppi)</h2>');
for (const caseId of CROP_CASES) {
  const c = CASES.find((x) => x.id === caseId);
  if (c === undefined) continue;
  const sky = skyFor(c);
  const bodies = [sky.moon, ...sky.planets.filter((p) => ['mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(p.id))].filter((b) => b.aboveHorizon);
  const rows: Buffer[] = [];
  for (const styleId of CROP_STYLES.filter((s) => (styles as readonly string[]).includes(s))) {
    const { scene, report } = composePoster({ sky, styleId, sizeId: '40x50', texts: textsFor(c) }, fonts);
    const pxPerMm = 6;
    const png = raster(scene, scene.width * pxPerMm);
    const tiles: Buffer[] = [];
    for (const b of bodies) {
      const d = projectToDisc(b, DEFAULT_PROJECTION);
      const half = 90;
      const left = Math.round(Math.min(Math.max(0, (report.disc.cx + report.disc.radius * d.x) * pxPerMm - half), scene.width * pxPerMm - 2 * half));
      const top = Math.round(Math.min(Math.max(0, (report.disc.cy + report.disc.radius * d.y) * pxPerMm - half), scene.height * pxPerMm - 2 * half));
      tiles.push(await sharp(png).extract({ left, top, width: 2 * half, height: 2 * half }).resize(240, 240).png().toBuffer());
    }
    rows.push(
      await sharp({ create: { width: 250 * Math.max(1, tiles.length), height: 250, channels: 3, background: '#888888' } })
        .composite(tiles.map((t, i) => ({ input: t, left: i * 250 + 5, top: 5 })))
        .png()
        .toBuffer(),
    );
  }
  const width = 250 * Math.max(1, bodies.length);
  const sheet = join(outDir, 'img', `celestial-after-${caseId}.png`);
  await sharp({ create: { width, height: 250 * rows.length, channels: 3, background: '#888888' } })
    .composite(rows.map((r, i) => ({ input: r, left: 0, top: i * 250 })))
    .png()
    .toFile(sheet);
  const before = join(root, 'var/celestial/before', `${caseId}.png`);
  html.push(`<h3>${esc(c.label)} — fase ${esc(sky.moon.phaseName)}, ${Math.round(sky.moon.illuminatedFraction * 100)} %</h3><p>Filas: ${CROP_STYLES.join(', ')}</p><div class="row">`);
  if (existsSync(before)) html.push(`<figure><img src="../celestial/before/${caseId}.png" width="560"><figcaption>Antes (4 estilos históricos)</figcaption></figure>`);
  html.push(`<figure><img src="img/celestial-after-${caseId}.png" width="560"><figcaption>Después</figcaption></figure></div>`);
}

// 4. Elementos cartográficos: el diseño tal cual, astronómico y minimalista (mismo cielo).
{
  const presets: readonly (readonly [string, Partial<PosterElements> | undefined])[] = [
    ['diseño', undefined],
    ['astronómico', ELEMENT_PRESETS.astronomical],
    ['minimalista', ELEMENT_PRESETS.minimal],
  ];
  html.push('<h2>Elementos cartográficos · por defecto, astronómico y minimalista</h2>');
  for (const styleId of (['celestial-noir', 'ivory-atlas', 'vintage-chart', 'heart-noir'] as const).filter((s) => (styles as readonly string[]).includes(s))) {
    html.push(`<h3>${esc(POSTER_STYLES[styleId].name)}</h3><div class="row">`);
    for (const [label, elements] of presets) {
      const { scene } = composePoster(inputFor(styleId, BASE, baseSky, elements), fonts);
      const file = `elements-${styleId}-${label === 'diseño' ? 'default' : label === 'astronómico' ? 'astronomical' : 'minimal'}.webp`;
      await sharp(raster(scene, 1000)).webp({ quality: 86 }).toFile(join(outDir, 'img', file));
      html.push(`<figure><img src="img/${file}" width="300"><figcaption>${esc(label)}</figcaption></figure>`);
    }
    html.push('</div>');
  }
}

// 5. Corazones y dos cielos en los formatos extremos.
{
  html.push('<h2>Corazones y dos cielos · A4 y 60×90</h2><div class="row">');
  for (const styleId of styles.filter((id) => POSTER_STYLES[id].family === 'heart' || POSTER_STYLES[id].skyCount === 2)) {
    for (const sizeId of ['a4', '60x90'] as const) {
      const { scene } = composePoster(inputFor(styleId, { ...BASE, sizeId }, baseSky), fonts);
      const file = `size-${styleId}-${sizeId}.webp`;
      await sharp(raster(scene, 700)).webp({ quality: 86 }).toFile(join(outDir, 'img', file));
      html.push(`<figure class="small"><img src="img/${file}" width="200"><figcaption>${esc(POSTER_STYLES[styleId].name)} · ${sizeId}</figcaption></figure>`);
    }
  }
  html.push('</div>');
}

// Paletas por ocasión (ADR 0024): cada diseño que las acepta, con cada paleta, mismo cielo.
html.push('<h2>Paletas por ocasión · mismo cielo</h2>');
for (const styleId of (Object.keys(PALETTE_READY) as StyleId[]).filter((id) => styles.includes(id))) {
  html.push(`<h3>${esc(POSTER_STYLES[styleId].name)}</h3><div class="row">`);
  for (const paletteId of palettesFor(POSTER_STYLES[styleId])) {
    const { scene } = composePoster({ ...inputFor(styleId, BASE, baseSky), paletteId }, fonts);
    const file = `palette-${styleId}-${paletteId}.webp`;
    await sharp(raster(scene, 700)).webp({ quality: 86 }).toFile(join(outDir, 'img', file));
    html.push(`<figure><a href="img/${file}"><img src="img/${file}" width="220"></a><figcaption>${esc(PALETTES[paletteId].name)} <code>${paletteId}</code></figcaption></figure>`);
  }
  html.push('</div>');
}

writeFileSync(
  join(outDir, 'index.html'),
  `<!doctype html><html lang="es"><meta charset="utf-8"><title>Astraeon · galería de diseños</title><style>body{font:14px system-ui;background:#d8d6d0;margin:24px}.row{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0;width:300px}figure.small{width:200px}img{display:block;box-shadow:0 2px 10px #0003;height:auto}figcaption{margin-top:6px;font-size:12px;line-height:1.4}code{font-size:11px}</style><h1>Astraeon · galería de diseños (${styles.length})</h1>${html.join('\n')}</html>`,
);
console.log(`galería en ${outDir} (${readdirSync(join(outDir, 'img')).length} imágenes, ${((performance.now() - started) / 1000).toFixed(1)} s)`);
