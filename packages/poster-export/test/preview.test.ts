/**
 * Previews: un raster limitado, sin metadatos y sin marca (ADR 0026), que es el MISMO póster que el
 * archivo exportado.
 */
import { POSTER_SIZE_IDS } from '@astraeon/render-engine';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PREVIEW_DETAIL, PREVIEW_PROFILES, buildPoster, exportPng, renderPreview, renderPreviewDetail, snapRegion, type PosterSpec, type PreviewProfile } from '../src/index.ts';
import { rasterizePreview } from '../src/preview/raster.ts';

const base: PosterSpec = {
  local: '2020-06-21T22:00',
  timeZone: 'America/Argentina/Buenos_Aires',
  latitude: -34.6037,
  longitude: -58.3816,
  placeName: 'Buenos Aires, Argentina',
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.',
  styleId: 'celestial-noir',
  sizeId: '40x50',
};

/** Fragmentos (chunks) RIFF de un WebP. */
function webpChunks(buffer: Buffer): string[] {
  expect(buffer.subarray(0, 4).toString('latin1')).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString('latin1')).toBe('WEBP');
  const chunks: string[] = [];
  for (let offset = 12; offset + 8 <= buffer.length; ) {
    const id = buffer.subarray(offset, offset + 4).toString('latin1');
    const size = buffer.readUInt32LE(offset + 4);
    chunks.push(id);
    offset += 8 + size + (size % 2);
  }
  return chunks;
}

async function decode(image: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

describe('preview: límites del perfil', () => {
  it('el lado mayor es exactamente el del perfil en todos los tamaños', async () => {
    for (const sizeId of POSTER_SIZE_IDS) {
      const poster = buildPoster({ ...base, sizeId });
      const preview = await renderPreview(poster.scene, 'main');
      const long = Math.max(preview.width, preview.height);
      expect(long, sizeId).toBe(PREVIEW_PROFILES.main.longSide);
      const meta = await sharp(preview.image).metadata();
      expect([meta.width, meta.height]).toEqual([preview.width, preview.height]);
    }
  });

  it('comparar sale en miniatura (≤ 480 px)', async () => {
    const poster = buildPoster(base);
    const preview = await renderPreview(poster.scene, 'compare');
    expect(Math.max(preview.width, preview.height)).toBeLessThanOrEqual(PREVIEW_PROFILES.compare.longSide);
  });

  it('WebP sin metadatos: ni EXIF, ni XMP, ni perfil ICC, ni densidad', async () => {
    const poster = buildPoster(base);
    const { image } = await renderPreview(poster.scene, 'main');
    const chunks = webpChunks(image);
    expect(chunks.every((c) => ['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(c)), chunks.join(',')).toBe(true);
    const meta = await sharp(image).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    // Ni texto del cliente ni rastros del SVG dentro del archivo.
    expect(image.toString('latin1')).not.toMatch(/<svg|La noche que|Buenos Aires|resvg/);
  });
});

describe('preview: fidelidad con el archivo exportado', () => {
  it('la preview es el PNG final reducido (mismo cielo, estilo, textos y composición)', async () => {
    for (const spec of [base, { ...base, styleId: 'heart-ivory' as const }, { ...base, styleId: 'two-skies-side' as const, sizeId: '50x70' as const, extraSkies: [{ local: '2023-12-09T21:30', timeZone: 'America/Argentina/Cordoba', latitude: -31.4201, longitude: -64.1888, placeName: 'Córdoba, Argentina' }] }]) {
      const poster = buildPoster(spec);
      const preview = await decode((await renderPreview(poster.scene, 'main')).image);
      // Final: el PNG de imprenta (sin sangrado, a baja densidad para el test), reducido al tamaño de la preview.
      const finalPng = await exportPng(poster.scene, { dpi: 150, includeBleed: false });
      const final = await decode(await sharp(finalPng).resize(preview.width, preview.height, { fit: 'fill' }).png().toBuffer());
      let diff = 0;
      for (let i = 0; i < preview.data.length; i++) diff += Math.abs((preview.data[i] ?? 0) - (final.data[i] ?? 0));
      // Diferencias solo de reescalado y compresión (WebP con pérdida): error medio de pocos niveles.
      expect(diff / preview.data.length, spec.styleId).toBeLessThan(4);
    }
  });

  it('otro cielo (otra fecha) sí cambia la preview: el test de arriba no es trivial', async () => {
    const a = buildPoster(base);
    const b = buildPoster({ ...base, local: '2020-12-21T22:00' });
    const pa = await decode((await renderPreview(a.scene, 'main')).image);
    const pb = await decode((await renderPreview(b.scene, 'main')).image);
    let diff = 0;
    for (let i = 0; i < pa.data.length; i++) diff += Math.abs((pa.data[i] ?? 0) - (pb.data[i] ?? 0));
    expect(diff / pa.data.length).toBeGreaterThan(1);
  });
});

describe('preview: ningún perfil lleva marca (ADR 0026)', () => {
  /** Diferencia por canal (0-255) entre la preview y el raster limpio del mismo tamaño. */
  async function diffFromClean(profile: PreviewProfile): Promise<{ mean: number; bottomBandMax: number }> {
    const poster = buildPoster(base);
    const preview = await decode((await renderPreview(poster.scene, profile)).image);
    const raw = await rasterizePreview(poster.scene, PREVIEW_PROFILES[profile].longSide);
    const clean = await decode(await sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } }).png().toBuffer());
    let sum = 0;
    let bottomBandMax = 0;
    for (let y = 0; y < preview.height; y++) {
      for (let x = 0; x < preview.width; x++) {
        const i = (y * preview.width + x) * 3;
        let d = 0;
        for (let c = 0; c < 3; c++) d += Math.abs((preview.data[i + c] ?? 0) - (clean.data[i + c] ?? 0));
        sum += d / 3;
        // El margen inferior es donde iba el sello del zoom.
        if (y > preview.height * 0.93) bottomBandMax = Math.max(bottomBandMax, d / 3);
      }
    }
    return { mean: sum / (preview.width * preview.height), bottomBandMax };
  }

  it.each(Object.keys(PREVIEW_PROFILES) as PreviewProfile[])('%s es el póster limpio (solo cambia la compresión)', async (profile) => {
    const { mean, bottomBandMax } = await diffFromClean(profile);
    expect(mean).toBeLessThan(2);
    // El sello chico del zoom dejaba diferencias > 40 en el margen inferior.
    expect(bottomBandMax).toBeLessThan(40);
  });

  it('los perfiles son solo los del póster y ninguno supera 1080 px de lado mayor', () => {
    expect(Object.keys(PREVIEW_PROFILES).sort()).toEqual(['compare', 'main', 'zoom']);
    for (const profile of Object.values(PREVIEW_PROFILES)) expect(profile.longSide).toBeLessThanOrEqual(1080);
  });
});

describe('zoom con detalle: recortes en alta (ADR 0025)', () => {
  it('snapRegion fuerza el tamaño mínimo, la grilla y el lienzo', () => {
    expect(snapRegion({ x: 0.3, y: 0.3, w: 0.05, h: 0.05 })).toEqual({ x: 0.3, y: 0.3, w: 0.45, h: 0.45 });
    expect(snapRegion({ x: 0.9, y: -0.2, w: 0.5, h: 0.5 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
    const r = snapRegion({ x: 0.1234, y: 0.4567, w: 0.6011, h: 0.5 });
    for (const v of [r.x, r.y, r.w, r.h]) expect(Math.abs(v * 40 - Math.round(v * 40))).toBeLessThan(1e-9);
  });

  it('el recorte es la misma zona del póster, con más detalle, y nunca pasa el tope', async () => {
    const poster = buildPoster(base);
    const region = snapRegion({ x: 0.25, y: 0.2, w: 0.5, h: 0.5 });
    const detail = await renderPreviewDetail(poster.scene, region);
    // Densidad fija: el póster entero equivaldría a `fullLongSide` px de lado mayor, nunca más.
    expect(Math.max(detail.width / region.w, detail.height / region.h)).toBeLessThanOrEqual(PREVIEW_DETAIL.fullLongSide + 2);
    expect(Math.max(detail.width / region.w, detail.height / region.h)).toBeGreaterThan(PREVIEW_DETAIL.fullLongSide - 4);
    // Misma zona: el recorte reducido coincide con esa zona de la preview completa.
    const full = await rasterizePreview(poster.scene, 1080);
    const zone = await sharp(full.data, { raw: { width: full.width, height: full.height, channels: 4 } })
      .extract({ left: Math.round(region.x * full.width), top: Math.round(region.y * full.height), width: Math.round(region.w * full.width), height: Math.round(region.h * full.height) })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const small = await sharp(detail.image).resize(zone.info.width, zone.info.height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    let sum = 0;
    for (let i = 0; i < small.length; i++) sum += Math.abs((small[i] ?? 0) - (zone.data[i] ?? 0));
    expect(sum / small.length).toBeLessThan(6);
  });
});
