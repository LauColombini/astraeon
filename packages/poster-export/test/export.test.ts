import { renderSvg } from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildPoster, exportPdf, exportPng, exportWebp, pixelSize, type PosterSpec } from '../src/index.ts';

const spec: PosterSpec = {
  local: '2020-06-21T22:00',
  timeZone: 'America/Argentina/Buenos_Aires',
  latitude: -34.6037,
  longitude: -58.3816,
  placeName: 'Buenos Aires, Argentina',
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.',
  styleId: 'deep-cosmos',
  sizeId: 'a4',
};
const poster = buildPoster(spec);
const dir = mkdtempSync(join(tmpdir(), 'astraeon-export-'));
const hasPoppler = spawnSync('pdfinfo', ['-v']).error === undefined;
const PT_PER_MM = 72 / 25.4;

describe('PDF de imprenta', () => {
  let pdf: Buffer;
  const path = join(dir, 'poster.pdf');
  beforeAll(async () => {
    pdf = await exportPdf(poster.scene);
    writeFileSync(path, pdf);
  });

  it('es reproducible byte a byte', async () => {
    expect((await exportPdf(poster.scene)).equals(pdf)).toBe(true);
  });

  it.runIf(hasPoppler)('una página al tamaño final con sangrado de 3 mm y cajas de corte', () => {
    const info = execFileSync('pdfinfo', ['-box', path], { encoding: 'utf8' });
    const box = (name: string): number[] => (new RegExp(`${name}:\\s+([\\d.\\s-]+)`).exec(info)?.[1] ?? '').trim().split(/\s+/).map(Number);
    expect(/Pages:\s+1\b/.test(info)).toBe(true);
    expect(/PDF version:\s+1\.7/.test(info)).toBe(true);
    const media = box('MediaBox');
    const trim = box('TrimBox');
    expect(media[2]).toBeCloseTo(216 * PT_PER_MM, 1);
    expect(media[3]).toBeCloseTo(303 * PT_PER_MM, 1);
    expect(trim[0]).toBeCloseTo(3 * PT_PER_MM, 1);
    expect((trim[2] ?? 0) - (trim[0] ?? 0)).toBeCloseTo(210 * PT_PER_MM, 1);
    expect((trim[3] ?? 0) - (trim[1] ?? 0)).toBeCloseTo(297 * PT_PER_MM, 1);
    expect(box('BleedBox')).toEqual(media);
  });

  it.runIf(hasPoppler)('es 100 % vectorial: sin fuentes ni imágenes embebidas', () => {
    const fonts = execFileSync('pdffonts', [path], { encoding: 'utf8' }).trim().split('\n');
    expect(fonts.length).toBeLessThanOrEqual(2); // solo el encabezado de la tabla
    const images = execFileSync('pdfimages', ['-list', path], { encoding: 'utf8' }).trim().split('\n');
    expect(images.length).toBeLessThanOrEqual(2);
  });

  it.runIf(hasPoppler)('coincide visualmente con el raster del SVG (mismo modelo de escena)', async () => {
    const width = 620;
    const prefix = join(dir, 'pdf-raster');
    execFileSync('pdftoppm', ['-png', '-singlefile', '-scale-to-x', String(width), '-scale-to-y', '-1', path, prefix]);
    const fromSvg = new Resvg(renderSvg(poster.scene, { includeBleed: true }), { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false } }).render().asPng();
    const a = await sharp(readFileSync(`${prefix}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const b = await sharp(fromSvg).resize(a.info.width, a.info.height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    let diff = 0;
    for (let i = 0; i < a.data.length; i += 1) diff += Math.abs((a.data[i] ?? 0) - (b[i] ?? 0));
    const meanDifference = diff / a.data.length; // 0..255
    expect(meanDifference).toBeLessThan(2.5);
  });
});

describe('PNG de imprenta', () => {
  it('300 ppi, tamaño exacto con sangrado, perfil sRGB y sin transparencia', async () => {
    const png = await exportPng(poster.scene);
    const meta = await sharp(png).metadata();
    expect(pixelSize(poster.scene, 300, true)).toEqual({ width: 2551, height: 3579 });
    expect(meta.width).toBe(2551);
    expect(meta.height).toBe(3579);
    expect(meta.density).toBe(300);
    expect(meta.hasProfile).toBe(true);
    expect(meta.hasAlpha).toBe(false);
    expect(meta.format).toBe('png');
  });

  it('sin sangrado coincide con el área de corte', async () => {
    const meta = await sharp(await exportPng(poster.scene, { dpi: 150, includeBleed: false })).metadata();
    expect([meta.width, meta.height]).toEqual([1240, 1754]);
  });
});

describe('WebP de preview', () => {
  it('se genera al ancho indicado', async () => {
    const meta = await sharp(await exportWebp(poster.scene, 800)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(800);
  });
});

describe('póster desde la especificación', () => {
  it('resuelve la hora civil y arma los textos del evento', () => {
    expect(poster.moment.utcIso).toBe('2020-06-22T01:00:00Z');
    expect(poster.scene.description).toContain('Buenos Aires, Argentina');
    expect(poster.scene.description).toContain('21 de junio de 2020 · 22:00 h');
  });

  it('si no se conoce la hora, el póster no la muestra', () => {
    const noTime = buildPoster({ ...spec, showTime: false });
    expect(noTime.scene.description).toContain('21 de junio de 2020.');
    expect(noTime.scene.description).not.toContain('22:00');
  });
});

describe('corazón y dos cielos en los archivos finales', () => {
  const madrid = { local: '2025-01-12T23:00', timeZone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038, placeName: 'Madrid, España', caption: 'Donde dijimos que sí' } as const;

  for (const [label, extra] of [
    ['corazón', { styleId: 'heart-ivory' }],
    ['dos cielos superpuestos', { styleId: 'two-skies-overlap', extraSkies: [madrid] }],
    ['dos corazones', { styleId: 'two-hearts', extraSkies: [madrid] }],
  ] as const) {
    it.runIf(hasPoppler)(`${label}: el PDF (recortes por trazado) coincide con el raster del SVG`, async () => {
      const built = buildPoster({ ...spec, sizeId: 'a4', ...extra });
      const path = join(dir, `${extra.styleId}.pdf`);
      writeFileSync(path, await exportPdf(built.scene, { includeBleed: true }));
      const width = 620;
      const prefix = join(dir, `${extra.styleId}-raster`);
      execFileSync('pdftoppm', ['-png', '-singlefile', '-scale-to-x', String(width), '-scale-to-y', '-1', path, prefix]);
      const fromSvg = new Resvg(renderSvg(built.scene, { includeBleed: true }), { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false } }).render().asPng();
      const a = await sharp(readFileSync(`${prefix}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const b = await sharp(fromSvg).resize(a.info.width, a.info.height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
      let diff = 0;
      for (let i = 0; i < a.data.length; i += 1) diff += Math.abs((a.data[i] ?? 0) - (b[i] ?? 0));
      expect(diff / a.data.length).toBeLessThan(2.5);
    });
  }

  it('cada cielo se calcula con su momento: dos momentos distintos, dos cielos distintos', () => {
    const built = buildPoster({ ...spec, styleId: 'two-skies-side', extraSkies: [madrid] });
    expect(built.moments.map((m) => m.utcIso)).toEqual(['2020-06-22T01:00:00Z', '2025-01-12T22:00:00Z']);
    expect(built.skies[1]?.options).toBeDefined();
    expect(built.skies[0]?.stars.length).not.toBe(built.skies[1]?.stars.length);
    expect(built.report.skies).toHaveLength(2);
    expect(built.skies[1]?.moon.phaseName).toBe('full');
  });
});
