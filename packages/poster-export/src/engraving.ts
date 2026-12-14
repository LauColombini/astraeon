import {
  FABRICATION_COLORS,
  engravePathData,
  renderSvg,
  type FabricationSheet,
  type EngravingDesign,
  type EngravingSide,
  type Scene,
  type SceneNode,
} from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { exportPdf } from './pdf.ts';

/**
 * Salidas de Node para joyería, a partir de la misma hoja de fabricación que el SVG:
 *  - PDF vectorial: hoja para una persona (inspección, orden), no archivo de máquina.
 *  - PNG monocromo de 1 bit: respaldo para software que solo acepta imagen.
 */

function polyline(points: readonly { readonly x: number; readonly y: number }[], closed: boolean): string {
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('');
  return closed ? `${d}Z` : d;
}

export interface SheetSceneOptions {
  /** Dibuja la referencia (contorno, zonas, alineación) en verde. Predeterminado: no. */
  readonly includeReference?: boolean;
  /** Todo en negro (para el PNG de 1 bit). */
  readonly monochrome?: boolean;
}

/** Escena (mm) con la geometría de una hoja de fabricación: los mismos trazados que el SVG. */
export function sheetScene(sheet: FabricationSheet, options: SheetSceneOptions = {}): Scene {
  const mono = options.monochrome === true;
  const fill = FABRICATION_COLORS.fill;
  const line = mono ? FABRICATION_COLORS.fill : FABRICATION_COLORS.line;
  const nodes: SceneNode[] = sheet.engrave.map((el) => {
    const { d, paint, width } = engravePathData(el);
    return paint === 'fill' ? { type: 'path', d, fill } : { type: 'path', d, stroke: line, strokeWidth: width, lineCap: 'round', lineJoin: 'round' };
  });
  if (options.includeReference === true) {
    nodes.push({
      type: 'group',
      id: 'reference',
      children: sheet.reference.map((r) => ({ type: 'path', d: r.d ?? polyline(r.points, r.closed), stroke: FABRICATION_COLORS.reference, strokeWidth: 0.05 })),
    });
  }
  return {
    width: sheet.width,
    height: sheet.height,
    bleed: 0,
    background: '#ffffff',
    gradients: [],
    nodes: [{ type: 'group', id: 'engrave', children: nodes }],
    title: `Astraeon · grabado · ${String(sheet.meta['face'] ?? 'hoja')} · renderer ${String(sheet.meta['renderer'] ?? '')}`,
    description: `Perfil ${String(sheet.meta['profile'] ?? '')} v${String(sheet.meta['profile-version'] ?? '')}. Unidades: mm. Argolla arriba, sin espejar.`,
  };
}

/** PDF vectorial de una hoja al tamaño real (1 página, sin fuentes ni imágenes). */
export function exportSheetPdf(sheet: FabricationSheet, options: SheetSceneOptions = {}): Promise<Buffer> {
  return exportPdf(sheetScene(sheet, options), { includeBleed: false });
}

/** PDF de una cara de la joya. */
export function exportEngravingPdf(design: EngravingDesign, side: EngravingSide, options: SheetSceneOptions = {}): Promise<Buffer> {
  const face = side === 'front' ? design.front : design.back;
  if (face === null) throw new Error('El diseño no tiene reverso.');
  return exportSheetPdf(face.sheet, options);
}

/** Resolución mínima del PNG de respaldo: 1270 dpi = 0,02 mm por píxel. */
export const MONO_PNG_MIN_DPI = 1270;

/** PNG de 1 bit (negro = grabar) a la resolución pedida, con la densidad declarada. */
export async function exportSheetPng1bit(sheet: FabricationSheet, dpi = MONO_PNG_MIN_DPI): Promise<Buffer> {
  if (dpi < MONO_PNG_MIN_DPI) throw new Error(`El PNG de fabricación necesita al menos ${MONO_PNG_MIN_DPI} dpi.`);
  const widthPx = Math.round((sheet.width / 25.4) * dpi);
  const svg = renderSvg(sheetScene(sheet, { monochrome: true }));
  const raw = new Resvg(svg, { fitTo: { mode: 'width', value: widthPx }, font: { loadSystemFonts: false }, background: '#ffffff' }).render().asPng();
  return sharp(raw).flatten({ background: '#ffffff' }).greyscale().threshold(128).png({ palette: true, colours: 2, compressionLevel: 9 }).withMetadata({ density: dpi }).toBuffer();
}
