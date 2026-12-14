/**
 * Muestras del motor de grabado de joyería: previews (frente y reverso, 3 acabados, círculo y
 * corazón, 20/25/30 mm, niveles), vistas a escala real, archivos de fabricación y patrones de
 * calibración. Todo es simulación digital: ninguna pieza se grabó.
 *
 *   npm run jewelry-samples -w @astraeon/poster-export [-- <directorio>]
 */
import { buildClientSky, fromClientSky, resolveCivilTime, type SkyModel } from '@astraeon/astro-engine';
import {
  CALIBRATION_KINDS,
  DEFAULT_MANUFACTURING_PROFILES,
  EXAMPLE_DRILLED_PROFILE,
  JEWELRY_RENDERER_VERSION,
  calibrationPattern,
  composeJewelry,
  exportJewelryReferenceSvg,
  exportJewelrySvg,
  exportSheetSvg,
  findManufacturingProfile,
  renderJewelryPreview,
  renderSvg,
  validateJewelry,
  type DetailLevel,
  type JewelryDesign,
  type ManufacturingProfile,
  type TextFaceInput,
} from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { exportJewelryPdf, exportSheetPng1bit, loadFontLibrary, loadSkyData, sheetScene } from '../src/index.ts';

const out = process.argv[2] ?? join(process.cwd(), '../../docs/iteration-4/jewelry-samples');
mkdirSync(out, { recursive: true });
const fonts = loadFontLibrary();

const skyAt = (local: string, timeZone: string, latitude: number, longitude: number): SkyModel =>
  fromClientSky(buildClientSky({ utcMs: resolveCivilTime(local, timeZone).utcMs, latitude, longitude }, loadSkyData()));
const south = skyAt('2024-12-05T22:00', 'America/Argentina/Buenos_Aires', -34.6037, -58.3816);
const north = skyAt('2023-02-14T21:30', 'Europe/Madrid', 40.4168, -3.7038);

const profile = (id: string): ManufacturingProfile => {
  const p = findManufacturingProfile(id);
  if (p === undefined) throw new Error(id);
  return p;
};

function backTexts(p: ManufacturingProfile): TextFaceInput {
  const big = p.geometry.shape === 'circle' && p.geometry.size >= 25;
  return {
    kind: 'text',
    texts: big
      ? { initials: 'L & M', date: '5 de diciembre de 2024', place: 'Buenos Aires', coordinates: '34,6037° S · 58,3816° O' }
      : { initials: 'L & M', date: '05.12.2024', place: 'Buenos Aires' },
  };
}

const lines: string[] = [];
function log(name: string, design: JewelryDesign): void {
  const v = validateJewelry(design);
  const r = design.front.report;
  const sky = r.kind === 'sky' ? `${r.kept} estrellas, figuras [${r.constellations.join(' ')}], cuerpos [${r.bodies.join(' ')}]` : '';
  const certified = v.certified ? 'certificado' : design.profile.basis === 'conceptual' ? 'CONCEPTUAL, no certificado para fabricación' : 'no certificado';
  const line = `${name}: ${design.profile.id} v${design.profile.version} · ${design.level} · ${sky} · ${certified} · errores [${v.errors.map((e) => e.code).join(' ')}] · advertencias [${v.warnings.map((e) => e.code).join(' ')}]`;
  lines.push(line);
  console.log(line);
}

async function png(svg: string, widthPx: number, file: string): Promise<void> {
  const raw = new Resvg(svg, { fitTo: { mode: 'width', value: widthPx }, font: { loadSystemFonts: false } }).render().asPng();
  await sharp(raw).png({ compressionLevel: 9 }).toFile(join(out, file));
}

async function strip(files: readonly Buffer[], file: string, background = '#f1ede6'): Promise<void> {
  const metas = await Promise.all(files.map((f) => sharp(f).metadata()));
  const width = metas.reduce((s, m) => s + m.width, 0);
  const height = Math.max(...metas.map((m) => m.height));
  let left = 0;
  const composite = files.map((input, i) => {
    const entry = { input, left, top: 0 };
    left += metas[i]?.width ?? 0;
    return entry;
  });
  await sharp({ create: { width, height, channels: 3, background } }).composite(composite).png({ compressionLevel: 9 }).toFile(join(out, file));
}

const previewPng = (design: JewelryDesign, widthPx: number, side: 'front' | 'back' | 'both'): Buffer =>
  new Resvg(renderSvg(renderJewelryPreview(design, { side })), { fitTo: { mode: 'width', value: widthPx }, font: { loadSystemFonts: false } }).render().asPng();

// 1) Catálogo: cada perfil con su nivel más alto habilitado, frente y reverso.
for (const p of DEFAULT_MANUFACTURING_PROFILES) {
  const level: DetailLevel = p.detailLevels.includes('celestial') ? 'celestial' : 'constellation';
  const design = composeJewelry({ profile: p, level, front: { kind: 'sky', sky: south }, back: backTexts(p) }, fonts);
  log(`catalog-${p.id}`, design);
  await png(renderSvg(renderJewelryPreview(design, { side: 'both' })), 1200, `catalog-${p.id}.png`);
}

// 2) Niveles en 30 mm (Atlas con un perfil experimental: ningún perfil inicial lo habilita).
{
  const base = profile('pendant-circle-30-steel-polished');
  const experimental: ManufacturingProfile = { ...base, id: `${base.id}-atlas-experimental`, detailLevels: ['minimal', 'constellation', 'celestial', 'atlas'] };
  const images: Buffer[] = [];
  for (const level of ['minimal', 'constellation', 'celestial', 'atlas'] as const) {
    const design = composeJewelry({ profile: experimental, level, front: { kind: 'sky', sky: south, cardinals: true } }, fonts);
    log(`levels-30-${level}`, design);
    images.push(previewPng(design, 520, 'front'));
  }
  await strip(images, 'levels-30-polished-minimal-constellation-celestial-atlas.png');
}

// 3) Hemisferios: el mismo perfil con un cielo del norte (Madrid) y uno del sur (Buenos Aires).
{
  const p = profile('pendant-circle-25-steel-black');
  const images: Buffer[] = [];
  for (const [name, sky] of [['norte', north], ['sur', south]] as const) {
    const design = composeJewelry({ profile: p, level: 'constellation', front: { kind: 'sky', sky } }, fonts);
    log(`hemisphere-${name}`, design);
    images.push(previewPng(design, 600, 'front'));
  }
  await strip(images, 'hemispheres-25-black-norte-sur.png');
}

// 4) Dos momentos: un cielo en cada cara (30 mm admite cielo en el reverso).
{
  const p = profile('pendant-circle-30-steel-gold');
  const design = composeJewelry({ profile: p, level: 'constellation', front: { kind: 'sky', sky: south }, back: { kind: 'sky', sky: north } }, fonts);
  log('two-moments-30-gold', design);
  await png(renderSvg(renderJewelryPreview(design, { side: 'both' })), 1200, 'two-moments-30-gold.png');
}

// 5) Escala real: 25 mm a 1:1 en pantalla (96 px por pulgada CSS y ~220 ppi de una pantalla densa) y ampliación 4×.
{
  const p = profile('pendant-circle-25-steel-polished');
  const design = composeJewelry({ profile: p, level: 'celestial', front: { kind: 'sky', sky: south }, back: backTexts(p) }, fonts);
  const scene = renderJewelryPreview(design, { side: 'both', bail: false, scaleBar: true });
  const pxAt = (dpi: number): number => Math.round((scene.width / 25.4) * dpi);
  await png(renderSvg(scene), pxAt(96), 'scale-1to1-96dpi-25-polished.png');
  await png(renderSvg(scene), pxAt(220), 'scale-1to1-220dpi-25-polished.png');
  await png(renderSvg(scene), pxAt(96 * 4), 'zoom-4x-25-polished.png');

  // 6) Archivos de fabricación de esa misma pieza.
  writeFileSync(join(out, 'fabrication-25-polished-front.svg'), exportJewelrySvg(design, 'front'));
  writeFileSync(join(out, 'fabrication-25-polished-back.svg'), exportJewelrySvg(design, 'back'));
  writeFileSync(join(out, 'fabrication-25-polished-front-reference.svg'), exportJewelryReferenceSvg(design, 'front'));
  writeFileSync(join(out, 'fabrication-25-polished-front.pdf'), await exportJewelryPdf(design, 'front', { includeReference: true }));
  writeFileSync(join(out, 'fabrication-25-polished-front-1bit-1270dpi.png'), await exportSheetPng1bit(design.front.sheet));
  // Inspección: el archivo de grabado con la referencia superpuesta, ampliado.
  await png(renderSvg(sheetScene(design.front.sheet, { includeReference: true })), 1500, 'fabrication-25-polished-front-inspection.png');
  if (design.back !== null) await png(renderSvg(sheetScene(design.back.sheet, { includeReference: true })), 1500, 'fabrication-25-polished-back-inspection.png');
}

// 7) Perfil físico de EJEMPLO (no comercial): la perforación recorta la misma composición, sin moverla.
{
  const images: Buffer[] = [];
  for (const p of [profile('pendant-circle-25-steel-polished'), EXAMPLE_DRILLED_PROFILE]) {
    const design = composeJewelry({ profile: p, level: 'constellation', front: { kind: 'sky', sky: south } }, fonts);
    log(`drilled-example-${p.id}`, design);
    images.push(previewPng(design, 600, 'front'));
    if (p === EXAMPLE_DRILLED_PROFILE) await png(renderSvg(sheetScene(design.front.sheet, { includeReference: true })), 1500, 'example-drilled-25-front-inspection.png');
  }
  await strip(images, 'example-drilled-25-conceptual-vs-perforado.png');
}

// 8) Patrones de calibración.
{
  const p = profile('pendant-circle-25-steel-polished');
  for (const kind of CALIBRATION_KINDS) {
    const sheet = calibrationPattern(kind, p, fonts, { skies: { north, south } });
    writeFileSync(join(out, `calibration-${kind}.svg`), exportSheetSvg(sheet));
    await png(renderSvg(sheetScene(sheet, { includeReference: true })), Math.round(sheet.width * 40), `calibration-${kind}.png`);
    console.log(`calibration-${kind}: ${sheet.width.toFixed(1)} × ${sheet.height.toFixed(1)} mm, ${sheet.engrave.length} elementos`);
  }
}

const header = [
  `Muestras del renderer de joyería ${JEWELRY_RENDERER_VERSION}: simulación digital, ninguna pieza se grabó.`,
  'Los perfiles comerciales son CONCEPTUALES de superficie completa (ADR 0020): sus archivos NO están certificados para fabricación.',
  '',
];
writeFileSync(join(out, 'samples-report.txt'), `${[...header, ...lines].join('\n')}\n`);
