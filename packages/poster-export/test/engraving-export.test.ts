import { buildClientSky, fromClientSky, resolveCivilTime } from '@astraeon/astro-engine';
import { composeEngraving, findManufacturingProfile } from '@astraeon/render-engine';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { MONO_PNG_MIN_DPI, exportEngravingPdf, exportSheetPng1bit, loadFontLibrary, loadSkyData } from '../src/index.ts';

const hasPoppler = spawnSync('pdfinfo', ['-v']).error === undefined;
const profile = findManufacturingProfile('pendant-circle-25-steel-black');
if (profile === undefined) throw new Error('perfil');
const sky = fromClientSky(buildClientSky({ utcMs: resolveCivilTime('2024-12-05T22:00', 'America/Argentina/Buenos_Aires').utcMs, latitude: -34.6037, longitude: -58.3816 }, loadSkyData()));
const design = composeEngraving({ profile, level: 'celestial', front: { kind: 'sky', sky }, back: { kind: 'text', texts: { initials: 'L & M', date: '05.12.2024' } } }, loadFontLibrary());

describe('joyería: PDF y PNG de respaldo', () => {
  it('el PDF es reproducible byte a byte', async () => {
    const a = await exportEngravingPdf(design, 'front');
    const b = await exportEngravingPdf(design, 'front');
    expect(a.equals(b)).toBe(true);
  });

  it.runIf(hasPoppler)('PDF: una página de 25 × 25 mm, sin fuentes ni imágenes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'engraving-'));
    const path = join(dir, 'front.pdf');
    writeFileSync(path, await exportEngravingPdf(design, 'back', { includeReference: true }));
    const info = execFileSync('pdfinfo', [path], { encoding: 'utf8' });
    expect(info).toMatch(/Pages:\s+1/);
    const size = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info);
    expect(Number(size?.[1]) * (25.4 / 72)).toBeCloseTo(25, 2);
    expect(Number(size?.[2]) * (25.4 / 72)).toBeCloseTo(25, 2);
    expect(execFileSync('pdffonts', [path], { encoding: 'utf8' }).trim().split('\n')).toHaveLength(2);
    expect(execFileSync('pdfimages', ['-list', path], { encoding: 'utf8' }).trim().split('\n')).toHaveLength(2);
  });

  it('PNG de 1 bit a 1270 dpi: 0,02 mm por píxel, solo blanco y negro', async () => {
    const png = await exportSheetPng1bit(design.front.sheet);
    const meta = await sharp(png).metadata();
    expect(meta.width).toBe(1250);
    expect(meta.height).toBe(1250);
    expect(meta.density).toBe(MONO_PNG_MIN_DPI);
    expect(meta.bitsPerSample).toBe(1);
    const { data } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
    const values = new Set(data);
    expect([...values].sort((a, b) => a - b)).toEqual([0, 255]);
    await expect(exportSheetPng1bit(design.front.sheet, 600)).rejects.toThrow();
  });
});
