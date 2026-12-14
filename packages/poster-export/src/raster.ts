import { renderSvg, type Scene } from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

const MM_PER_INCH = 25.4;

export interface PngOptions {
  /** Resolución en píxeles por pulgada. Predeterminado 300. */
  readonly dpi?: number;
  /** Incluye el sangrado. Predeterminado true (archivo de imprenta). */
  readonly includeBleed?: boolean;
}

export function pixelSize(scene: Scene, dpi: number, includeBleed: boolean): { width: number; height: number } {
  const bleed = includeBleed ? scene.bleed : 0;
  return {
    width: Math.round(((scene.width + 2 * bleed) / MM_PER_INCH) * dpi),
    height: Math.round(((scene.height + 2 * bleed) / MM_PER_INCH) * dpi),
  };
}

function rasterize(scene: Scene, widthPx: number, includeBleed: boolean): Buffer {
  const svg = renderSvg(scene, { includeBleed });
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: widthPx },
    font: { loadSystemFonts: false },
    background: scene.background,
  });
  return resvg.render().asPng();
}

/** PNG opaco con perfil sRGB y densidad declarada, al tamaño físico del póster. */
export async function exportPng(scene: Scene, options: PngOptions = {}): Promise<Buffer> {
  const dpi = options.dpi ?? 300;
  const includeBleed = options.includeBleed ?? true;
  const { width, height } = pixelSize(scene, dpi, includeBleed);
  const raw = rasterize(scene, width, includeBleed);
  return sharp(raw, { limitInputPixels: false })
    .resize(width, height, { fit: 'fill' })
    .flatten({ background: scene.background })
    .withIccProfile('srgb')
    .withMetadata({ density: dpi })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** WebP liviano para previews y miniaturas (sin sangrado). */
export async function exportWebp(scene: Scene, widthPx = 1600, quality = 84): Promise<Buffer> {
  const raw = rasterize(scene, widthPx, false);
  return sharp(raw).flatten({ background: scene.background }).webp({ quality }).toBuffer();
}
