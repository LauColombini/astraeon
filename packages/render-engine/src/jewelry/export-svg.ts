import { n } from '../path.ts';
import { validateJewelry } from './validate.ts';
import type { EngraveElement, FabricationSheet, JewelryDesign, JewelrySide, JewelryValidation, Point, ReferenceElement } from './types.ts';

/**
 * Archivo de fabricación SVG (v1, ver docs/iteration-4/LASER_EXPORT_FORMATS.md):
 *  - `width`/`height` en mm y `viewBox` en mm: 1 unidad = 1 mm, sin ambigüedad de 72/96 DPI.
 *  - Solo `<path>` con comandos absolutos M, L, C, Z: sin `<circle>`, `<text>`, `transform`, CSS,
 *    estilos, filtros, gradientes, máscaras, recortes, opacidades, imágenes ni scripts.
 *  - Puntos y superficies (texto, Luna) como contornos cerrados rellenos; líneas como trazo
 *    abierto de una pasada (el `stroke-width` es informativo: el ancho real lo da el haz).
 *  - Rellenos y trazos en grupos (y colores) separados, para que el software los tome como capas.
 *  - La referencia (contorno, área útil, zonas, alineación) va en otro archivo que nunca se graba.
 * Determinístico: mismo diseño, mismos bytes.
 */

export const FABRICATION_COLORS = {
  /** Superficies rellenas (estrellas, texto, Luna). */
  fill: '#000000',
  /** Líneas de una pasada. */
  line: '#0000ff',
  /** Referencia NO grabable. */
  reference: '#00c000',
} as const;

/** Constante del círculo con cuatro cúbicas (error radial < 0,03 %). */
const KAPPA = 0.5522847498307936;

export function circleToCubics(cx: number, cy: number, r: number): string {
  const k = KAPPA * r;
  const p = (x: number, y: number): string => `${n(x)} ${n(y)}`;
  return (
    `M${p(cx + r, cy)}` +
    `C${p(cx + r, cy + k)} ${p(cx + k, cy + r)} ${p(cx, cy + r)}` +
    `C${p(cx - k, cy + r)} ${p(cx - r, cy + k)} ${p(cx - r, cy)}` +
    `C${p(cx - r, cy - k)} ${p(cx - k, cy - r)} ${p(cx, cy - r)}` +
    `C${p(cx + k, cy - r)} ${p(cx + r, cy - k)} ${p(cx + r, cy)}Z`
  );
}

export function polylineToPath(points: readonly Point[], closed: boolean): string {
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)} ${n(p.y)}`).join('');
  return closed ? `${d}Z` : d;
}

/**
 * Normaliza un trazado a M, L, C, Z absolutos: las cuadráticas de las tipografías pasan a cúbicas
 * por elevación de grado (exacta, la curva no cambia).
 */
export function toCubicPath(d: string): string {
  const tokens = d.match(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  let out = '';
  let i = 0;
  let command = '';
  let cursor = { x: 0, y: 0 };
  let start = cursor;
  const num = (): number => Number(tokens[i++]);
  const p = (x: number, y: number): string => `${n(x)} ${n(y)}`;
  while (i < tokens.length) {
    const t = tokens[i] ?? '';
    if (/^[MLCQZ]$/.test(t)) {
      command = t;
      i += 1;
      if (command === 'Z') {
        out += 'Z';
        cursor = start;
        continue;
      }
    }
    switch (command) {
      case 'M':
        cursor = { x: num(), y: num() };
        start = cursor;
        out += `M${p(cursor.x, cursor.y)}`;
        command = 'L';
        break;
      case 'L':
        cursor = { x: num(), y: num() };
        out += `L${p(cursor.x, cursor.y)}`;
        break;
      case 'C': {
        const x1 = num();
        const y1 = num();
        const x2 = num();
        const y2 = num();
        cursor = { x: num(), y: num() };
        out += `C${p(x1, y1)} ${p(x2, y2)} ${p(cursor.x, cursor.y)}`;
        break;
      }
      case 'Q': {
        const qx = num();
        const qy = num();
        const end = { x: num(), y: num() };
        const c1 = { x: cursor.x + (2 / 3) * (qx - cursor.x), y: cursor.y + (2 / 3) * (qy - cursor.y) };
        const c2 = { x: end.x + (2 / 3) * (qx - end.x), y: end.y + (2 / 3) * (qy - end.y) };
        out += `C${p(c1.x, c1.y)} ${p(c2.x, c2.y)} ${p(end.x, end.y)}`;
        cursor = end;
        break;
      }
      default:
        throw new Error(`Comando de trazado no soportado en fabricación: ${command}`);
    }
  }
  return out;
}

/** Datos del trazado de un elemento grabable, tal como van al archivo (los usa también el preview). */
export function engravePathData(element: EngraveElement): { readonly d: string; readonly paint: 'fill' | 'line'; readonly width: number } {
  switch (element.kind) {
    case 'dot':
      return { d: circleToCubics(element.cx, element.cy, element.r), paint: 'fill', width: 0 };
    case 'ring':
      return { d: circleToCubics(element.cx, element.cy, element.r), paint: 'line', width: element.width };
    case 'line':
      return { d: polylineToPath(element.points, element.closed), paint: 'line', width: element.width };
    case 'area':
      return { d: toCubicPath(element.d), paint: 'fill', width: 0 };
  }
}

const escapeAttr = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function header(sheet: FabricationSheet, kind: 'engrave' | 'reference', english = false): string[] {
  const meta = Object.entries(sheet.meta)
    .map(([k, v]) => ` ${k.replace(/[^a-z0-9-]/gi, '')}="${escapeAttr(String(v))}"`)
    .join('');
  const what = kind === 'engrave' ? (english ? 'engraving file' : 'archivo de grabado') : english ? 'REFERENCE - DO NOT ENGRAVE' : 'REFERENCIA - NO GRABAR';
  const certification = sheet.meta['certification'];
  const warning =
    certification === 'conceptual-not-certified'
      ? [english ? '<!-- CONCEPTUAL DESIGN over the full surface: a nominal piece, not validated with a physical part. NOT a file certified for manufacturing. -->' : '<!-- DISEÑO CONCEPTUAL de superficie completa: perfil sin pieza física validada. NO es un archivo certificado para fabricación. -->']
      : certification === 'provisional-not-certified'
        ? [english ? '<!-- PROVISIONAL physical profile: NOT a file certified for manufacturing until the piece is validated. -->' : '<!-- Perfil físico PROVISIONAL: NO es un archivo certificado para fabricación hasta validar la pieza. -->']
        : [];
  const renderer = escapeAttr(String(sheet.meta['renderer'] ?? ''));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    english ? `<!-- Astraeon · engraving · ${what} · renderer ${renderer} · units: mm · top of the piece is up, not mirrored -->` : `<!-- Astraeon · grabado · ${what} · renderer ${renderer} · unidades: mm · parte superior arriba, sin espejar -->`,
    ...warning,
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${n(sheet.width)}mm" height="${n(sheet.height)}mm" viewBox="0 0 ${n(sheet.width)} ${n(sheet.height)}">`,
    `<metadata><astraeon:fabrication xmlns:astraeon="urn:astraeon:jewelry:fabrication:1" kind="${kind}"${meta}/></metadata>`,
  ];
}

function engraveGroups(sheet: FabricationSheet, side: string): string[] {
  const fills: string[] = [];
  const lines: string[] = [];
  for (const el of sheet.engrave) {
    const { d, paint, width } = engravePathData(el);
    if (paint === 'fill') fills.push(`<path d="${d}"/>`);
    else lines.push(`<path d="${d}" stroke-width="${n(width)}"/>`);
  }
  return [
    `<g id="engrave-${side}">`,
    `<g id="engrave-${side}-fill" fill="${FABRICATION_COLORS.fill}" stroke="none">`,
    ...fills,
    '</g>',
    `<g id="engrave-${side}-line" fill="none" stroke="${FABRICATION_COLORS.line}" stroke-linecap="round" stroke-linejoin="round">`,
    ...lines,
    '</g>',
    '</g>',
  ];
}

function referenceGroups(reference: readonly ReferenceElement[]): string[] {
  const groups: readonly [string, readonly ReferenceElement['role'][]][] = [
    ['ref-outline', ['outline', 'hole']],
    ['ref-keepout', ['engrave-area', 'forbidden']],
    ['ref-alignment', ['center', 'orientation']],
    ['ref-inspection', ['label', 'ruler']],
  ];
  const out: string[] = [`<g id="reference" data-engrave="false" fill="none" stroke="${FABRICATION_COLORS.reference}" stroke-width="0.05">`];
  for (const [id, roles] of groups) {
    out.push(`<g id="${id}">`);
    for (const r of reference.filter((x) => roles.includes(x.role))) out.push(`<path d="${r.d === undefined ? polylineToPath(r.points, r.closed) : toCubicPath(r.d)}"/>`);
    out.push('</g>');
  }
  out.push('</g>');
  return out;
}

/** SVG de grabado de una hoja (sin referencia, salvo que se pida una vista de inspección). */
export function exportSheetSvg(sheet: FabricationSheet, options: { readonly side?: string; readonly includeReference?: boolean; readonly language?: 'es' | 'en' } = {}): string {
  const side = options.side ?? String(sheet.meta['face'] ?? 'sheet');
  const out = [...header(sheet, 'engrave', options.language === 'en'), ...engraveGroups(sheet, side)];
  if (options.includeReference === true) out.push(...referenceGroups(sheet.reference));
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}

/** SVG de referencia (contorno físico, área útil, zonas, alineación, rótulo): nunca se graba. */
export function exportSheetReferenceSvg(sheet: FabricationSheet): string {
  return `${[...header(sheet, 'reference'), ...referenceGroups(sheet.reference), '</svg>'].join('\n')}\n`;
}

/** El diseño tiene errores bloqueantes: no se exporta para fabricar. */
export class JewelryValidationError extends Error {
  readonly validation: JewelryValidation;

  constructor(validation: JewelryValidation) {
    super(`El diseño no se puede fabricar: ${validation.errors.map((e) => e.code).join(', ')}`);
    this.name = 'JewelryValidationError';
    this.validation = validation;
  }
}

export interface JewelryExportOptions {
  /** Agrega la referencia en el mismo archivo (solo para inspección; no mandar a la máquina). */
  readonly includeReference?: boolean;
  /** Exporta aunque haya errores (vistas internas). Nunca para una orden de fabricación. */
  readonly allowInvalid?: boolean;
}

function faceOf(design: JewelryDesign, side: JewelrySide, options: JewelryExportOptions): FabricationSheet {
  if (options.allowInvalid !== true) {
    const validation = validateJewelry(design);
    if (!validation.ok) throw new JewelryValidationError(validation);
  }
  const face = side === 'front' ? design.front : design.back;
  if (face === null) throw new Error('El diseño no tiene reverso.');
  return face.sheet;
}

/** SVG de fabricación de una cara (frente o reverso, un archivo por cara). Valida antes de exportar. */
export function exportJewelrySvg(design: JewelryDesign, side: JewelrySide, options: JewelryExportOptions = {}): string {
  return exportSheetSvg(faceOf(design, side, options), { side, ...(options.includeReference !== undefined && { includeReference: options.includeReference }) });
}

/** SVG de referencia de una cara (archivo aparte, NO GRABAR). */
export function exportJewelryReferenceSvg(design: JewelryDesign, side: JewelrySide): string {
  return exportSheetReferenceSvg(faceOf(design, side, { allowInvalid: true }));
}
