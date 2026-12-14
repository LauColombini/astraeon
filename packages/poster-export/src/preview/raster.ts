import { renderSvg, type Scene } from '@astraeon/render-engine';
import { renderAsync } from '@resvg/resvg-js';

export interface RawImage {
  /** RGBA sin premultiplicar, fila por fila. */
  readonly data: Buffer;
  readonly width: number;
  readonly height: number;
}

/** Tamaño en píxeles de la escena (sin sangrado) con el lado mayor fijado. */
export function previewPixelSize(scene: Scene, longSide: number): { width: number; height: number } {
  const landscape = scene.width >= scene.height;
  const width = landscape ? longSide : Math.round((longSide * scene.width) / scene.height);
  const height = landscape ? Math.round((longSide * scene.height) / scene.width) : longSide;
  return { width, height };
}

/**
 * Rasteriza la escena sin sangrado, con el lado mayor en `longSide` px. El SVG se arma y se
 * rasteriza dentro del proceso: nunca se devuelve. `renderAsync` corre en el pool de libuv, así
 * varias previews se rasterizan en paralelo sin bloquear el hilo principal.
 */
export async function rasterizePreview(scene: Scene, longSide: number): Promise<RawImage> {
  const landscape = scene.width >= scene.height;
  const svg = renderSvg(scene, { includeBleed: false });
  // Se fija el lado mayor (el otro se redondea): así nunca pasa del perfil por redondeo.
  const rendered = await renderAsync(svg, {
    fitTo: landscape ? { mode: 'width', value: longSide } : { mode: 'height', value: longSide },
    font: { loadSystemFonts: false },
    ...(scene.background !== 'transparent' && { background: scene.background }),
  });
  return { data: rendered.pixels, width: rendered.width, height: rendered.height };
}

/** Región del póster en fracciones del lienzo (0–1), sin sangrado. */
export interface PreviewRegion {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Rasteriza solo una región del póster, con su lado mayor en `longSide` px (zoom con detalle,
 * ADR 0025). Se recorta cambiando el `viewBox` del lienzo: no se dibuja el póster entero en alta.
 */
export async function rasterizeRegion(scene: Scene, region: PreviewRegion, longSide: number): Promise<RawImage> {
  const fmt = (v: number): string => String(Math.round(v * 10_000) / 10_000);
  const x = region.x * scene.width;
  const y = region.y * scene.height;
  const w = region.w * scene.width;
  const h = region.h * scene.height;
  const full = renderSvg(scene, { includeBleed: false });
  const root = /^(<svg[^>]*?) viewBox="[^"]*" width="[^"]*" height="[^"]*"/;
  if (!root.test(full)) throw new Error('El SVG del póster no tiene el lienzo esperado');
  const svg = full.replace(root, `$1 viewBox="${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)}" width="${fmt(w)}" height="${fmt(h)}"`);
  const rendered = await renderAsync(svg, {
    fitTo: w >= h ? { mode: 'width', value: longSide } : { mode: 'height', value: longSide },
    font: { loadSystemFonts: false },
    ...(scene.background !== 'transparent' && { background: scene.background }),
  });
  return { data: rendered.pixels, width: rendered.width, height: rendered.height };
}
