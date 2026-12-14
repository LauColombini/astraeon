import type { Scene } from '@astraeon/render-engine';
import sharp from 'sharp';
import { previewPixelSize, rasterizePreview, rasterizeRegion, type PreviewRegion } from './raster.ts';

/**
 * Previews del póster: la misma escena que el archivo exportado (`buildPoster` → `composePoster`),
 * rasterizada en el servidor con el lado mayor limitado y codificada en WebP sin metadatos. Sin
 * marca de agua (ADR 0026): lo que cambia respecto del archivo exportado es solo la resolución, el
 * formato y la calidad.
 *
 * Los perfiles los fija el servidor: no hay parámetro de tamaño, calidad ni formato. El límite de
 * resolución ya no protege un producto: acota el costo de cada render.
 */
export const PREVIEW_PROFILES = {
  /** Vista de diseño del configurador: 1080 px de lado mayor. */
  main: { longSide: 1080, quality: 80 },
  /** Zoom a pantalla completa: misma resolución. */
  zoom: { longSide: 1080, quality: 80 },
  /** Comparar estilos (hasta cinco a la vez) y miniaturas: 480 px. */
  compare: { longSide: 480, quality: 78 },
} as const satisfies Record<string, { readonly longSide: number; readonly quality: number }>;
export type PreviewProfile = keyof typeof PREVIEW_PROFILES;

/**
 * Versión del pipeline de preview: entra en la clave de caché, así un cambio de perfil o de
 * codificación no sirve imágenes viejas.
 */
export const PREVIEW_PIPELINE_VERSION = 'p4';

export interface PreviewImage {
  readonly image: Buffer;
  readonly contentType: 'image/webp';
  readonly width: number;
  readonly height: number;
}

/** Preview de una escena: raster limitado por el perfil, en WebP sin metadatos. */
export async function renderPreview(scene: Scene, profile: PreviewProfile): Promise<PreviewImage> {
  const { longSide, quality } = PREVIEW_PROFILES[profile];
  const expected = previewPixelSize(scene, longSide);
  const raw = await rasterizePreview(scene, longSide);
  if (raw.width !== expected.width || raw.height !== expected.height) throw new Error('El raster de la preview no tiene el tamaño esperado');
  let pipeline = sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } });
  if (scene.background !== 'transparent') pipeline = pipeline.removeAlpha();
  // sharp no copia metadatos salvo que se le pida (`keepMetadata`/`withMetadata`): sin EXIF, XMP ni ICC.
  // Esfuerzo 2: ~25 ms contra ~90 ms del 4 con submuestreo inteligente, por ~4 % más de bytes (medido).
  const image = await pipeline.webp({ quality, effort: 2 }).toBuffer();
  return { image, contentType: 'image/webp', width: raw.width, height: raw.height };
}

/**
 * Zoom con detalle (ADR 0025): densidad fija de los recortes, como si el póster entero midiera
 * `fullLongSide` px (el doble de la vista de diseño; el PNG exportado de 40 × 50 tiene ~5900), y
 * tamaño mínimo de la región en fracciones del lienzo.
 */
export const PREVIEW_DETAIL = { fullLongSide: 2400, quality: 80, minFraction: 0.45, grid: 40 } as const;

/** Ajusta una región pedida a la grilla y al tamaño mínimo, dentro del lienzo. */
export function snapRegion(region: PreviewRegion): PreviewRegion {
  const { minFraction, grid } = PREVIEW_DETAIL;
  const size = (v: number): number => Math.min(1, Math.max(minFraction, Math.ceil(v * grid) / grid));
  const w = size(region.w);
  const h = size(region.h);
  const at = (v: number, extent: number): number => Math.min(1 - extent, Math.max(0, Math.round(v * grid) / grid));
  return { x: at(region.x, w), y: at(region.y, h), w, h };
}

/** Recorte en alta de una región (ya ajustada con `snapRegion`), en WebP sin metadatos. */
export async function renderPreviewDetail(scene: Scene, region: PreviewRegion): Promise<PreviewImage> {
  const full = previewPixelSize(scene, PREVIEW_DETAIL.fullLongSide);
  const raw = await rasterizeRegion(scene, region, Math.round(Math.max(region.w * full.width, region.h * full.height)));
  let pipeline = sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } });
  if (scene.background !== 'transparent') pipeline = pipeline.removeAlpha();
  const image = await pipeline.webp({ quality: PREVIEW_DETAIL.quality, effort: 2 }).toBuffer();
  return { image, contentType: 'image/webp', width: raw.width, height: raw.height };
}

export type { PreviewRegion } from './raster.ts';
