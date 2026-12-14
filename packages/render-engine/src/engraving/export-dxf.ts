import { flattenPath } from './geometry.ts';
import type { FabricationSheet, Point, ReferenceElement } from './types.ts';

/**
 * Archivo de fabricación DXF (v1). Mismo contenido que el SVG de fabricación, para los programas de
 * láser, CNC y plotter que prefieren DXF.
 *  - ASCII, formato R12 (AC1009): el más tolerante entre programas; solo CIRCLE y POLYLINE.
 *  - Unidades: milímetros, 1 unidad = 1 mm. El DXF R12 no guarda la unidad: se declara además
 *    `$INSUNITS = 4` (mm) para los programas que la leen; los que no, preguntan al importar.
 *  - Eje Y hacia arriba (convención DXF): la hoja se voltea en Y para que se vea igual que el SVG,
 *    con la parte superior arriba y sin espejar.
 *  - Capas: `ENGRAVE_FILL` (contornos cerrados a rellenar: estrellas, texto, Luna), `ENGRAVE_LINE`
 *    (líneas de una pasada por el eje) y, solo si se pide, `REFERENCE` (no se graba).
 *  - Las curvas van aplanadas a polilíneas con un error de cuerda máximo de `tolerance` mm.
 *  - No lleva potencia, velocidad ni pasadas: dependen de la máquina y del material.
 * Determinístico: misma hoja, mismos bytes.
 */

export const DXF_LAYERS = {
  fill: { name: 'ENGRAVE_FILL', color: 7 },
  line: { name: 'ENGRAVE_LINE', color: 5 },
  reference: { name: 'REFERENCE', color: 3 },
} as const;

export interface DxfExportOptions {
  /** Agrega la capa de referencia (solo para inspección; no mandar a la máquina). */
  readonly includeReference?: boolean;
  /** Error máximo al aplanar curvas, mm. Predeterminado 0,01. */
  readonly tolerance?: number;
}

/** Hasta micras, sin notación exponencial ni `-0`. */
const f = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) || rounded === 0 ? '0.0' : Number.isInteger(rounded) ? `${String(rounded)}.0` : String(rounded);
};

export function exportSheetDxf(sheet: FabricationSheet, options: DxfExportOptions = {}): string {
  const tolerance = options.tolerance ?? 0.01;
  const out: string[] = [];
  const pair = (code: number, value: string | number): void => {
    out.push(String(code), String(value));
  };
  const y = (value: number): number => sheet.height - value;

  const circle = (layer: string, cx: number, cy: number, r: number): void => {
    pair(0, 'CIRCLE');
    pair(8, layer);
    pair(10, f(cx));
    pair(20, f(y(cy)));
    pair(30, '0.0');
    pair(40, f(r));
  };
  const polyline = (layer: string, points: readonly Point[], closed: boolean): void => {
    // Un contorno cerrado repite el primer punto al final: en DXF lo cierra la bandera, no el punto.
    const first = points[0];
    const last = points.at(-1);
    const repeated = closed && points.length > 1 && first?.x === last?.x && first?.y === last?.y;
    const list = repeated ? points.slice(0, -1) : points;
    if (list.length < 2) return;
    pair(0, 'POLYLINE');
    pair(8, layer);
    pair(66, 1);
    pair(70, closed ? 1 : 0);
    for (const p of list) {
      pair(0, 'VERTEX');
      pair(8, layer);
      pair(10, f(p.x));
      pair(20, f(y(p.y)));
      pair(30, '0.0');
    }
    pair(0, 'SEQEND');
    pair(8, layer);
  };

  const layers = options.includeReference === true ? [DXF_LAYERS.fill, DXF_LAYERS.line, DXF_LAYERS.reference] : [DXF_LAYERS.fill, DXF_LAYERS.line];

  pair(999, 'Astraeon fabrication file - units: mm - top side up, not mirrored');
  pair(0, 'SECTION');
  pair(2, 'HEADER');
  pair(9, '$ACADVER');
  pair(1, 'AC1009');
  pair(9, '$INSUNITS');
  pair(70, 4);
  pair(9, '$EXTMIN');
  pair(10, '0.0');
  pair(20, '0.0');
  pair(9, '$EXTMAX');
  pair(10, f(sheet.width));
  pair(20, f(sheet.height));
  pair(0, 'ENDSEC');

  pair(0, 'SECTION');
  pair(2, 'TABLES');
  pair(0, 'TABLE');
  pair(2, 'LAYER');
  pair(70, layers.length);
  for (const layer of layers) {
    pair(0, 'LAYER');
    pair(2, layer.name);
    pair(70, 0);
    pair(62, layer.color);
    pair(6, 'CONTINUOUS');
  }
  pair(0, 'ENDTAB');
  pair(0, 'ENDSEC');

  pair(0, 'SECTION');
  pair(2, 'ENTITIES');
  for (const el of sheet.engrave) {
    switch (el.kind) {
      case 'dot':
        circle(DXF_LAYERS.fill.name, el.cx, el.cy, el.r);
        break;
      case 'ring':
        circle(DXF_LAYERS.line.name, el.cx, el.cy, el.r);
        break;
      case 'line':
        polyline(DXF_LAYERS.line.name, el.points, el.closed);
        break;
      case 'area':
        for (const contour of flattenPath(el.d, tolerance)) polyline(DXF_LAYERS.fill.name, contour, true);
        break;
    }
  }
  if (options.includeReference === true) {
    const reference = (r: ReferenceElement): void => {
      if (r.d === undefined) polyline(DXF_LAYERS.reference.name, r.points, r.closed);
      else for (const contour of flattenPath(r.d, tolerance)) polyline(DXF_LAYERS.reference.name, contour, true);
    };
    sheet.reference.forEach(reference);
  }
  pair(0, 'ENDSEC');
  pair(0, 'EOF');
  return `${out.join('\n')}\n`;
}
