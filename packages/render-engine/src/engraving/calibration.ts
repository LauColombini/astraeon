import type { SkyModel } from '@astraeon/astro-engine';
import type { FontKey, FontLibrary } from '../fonts.ts';
import { n } from '../path.ts';
import { composeEngraving } from './compose.ts';
import { circlePolygon, rectPolygon } from './geometry.ts';
import { ENGRAVING_RENDERER_VERSION } from './profiles.ts';
import type { DetailLevel, EngraveElement, FabricationSheet, ManufacturingProfile, Point, ReferenceElement } from './types.ts';

/**
 * Patrones de calibración para el Manufacturing Lab: hojas vectoriales en mm con detalles de
 * tamaño conocido (puntos, líneas, texto, mapas, alineación) y rótulos convertidos a curvas.
 * Son geometría pura: no llevan potencias, velocidades ni frecuencias (las decide el operador y se
 * registran aparte). Varios detalles están a propósito por debajo de los mínimos del perfil: sirven
 * para encontrar el límite real, así que se exportan sin validar (`allowInvalid`).
 */

export type CalibrationKind = 'dots' | 'lines' | 'text' | 'maps' | 'alignment';
export const CALIBRATION_KINDS: readonly CalibrationKind[] = ['dots', 'lines', 'text', 'maps', 'alignment'];

export interface CalibrationOptions {
  /** Cielos para el patrón de mapas (uno del hemisferio norte y otro del sur). */
  readonly skies?: { readonly north: SkyModel; readonly south: SkyModel };
  /** Cara del patrón de alineación. */
  readonly side?: 'front' | 'back';
}

const LABEL_FONT: FontKey = 'sans-500';
const LABEL_CAP = 1.0;

class Sheet {
  readonly engrave: EngraveElement[] = [];
  readonly reference: ReferenceElement[] = [];
  readonly fonts: FontLibrary;

  constructor(fonts: FontLibrary) {
    this.fonts = fonts;
  }

  label(text: string, x: number, baseline: number, cap = LABEL_CAP, anchor: 'start' | 'middle' | 'end' = 'start', font: FontKey = LABEL_FONT): number {
    const size = cap / this.fonts.capHeight(font);
    const width = this.fonts.measure(text, font, size, 0.04);
    const x0 = anchor === 'start' ? x : anchor === 'middle' ? x - width / 2 : x - width;
    const run = this.fonts.layout(text, font, size, x0, baseline, { tracking: 0.04 });
    this.engrave.push({ kind: 'area', d: run.d, source: { type: 'calibration', label: text }, text: { capHeight: cap, minStroke: 0, font, value: text } });
    return width;
  }

  dot(cx: number, cy: number, d: number, label: string): void {
    this.engrave.push({ kind: 'dot', cx, cy, r: d / 2, source: { type: 'calibration', label } });
  }

  line(points: readonly Point[], width: number, label: string, closed = false): void {
    this.engrave.push({ kind: 'line', points, closed, width, source: { type: 'calibration', label } });
  }

  ref(role: ReferenceElement['role'], points: readonly Point[], closed: boolean): void {
    this.reference.push({ role, points, closed });
  }

  build(width: number, height: number, kind: string, profile: ManufacturingProfile): FabricationSheet {
    this.ref('outline', rectPolygon(0, 0, width, height), true);
    return {
      width,
      height,
      engrave: this.engrave,
      reference: this.reference,
      meta: {
        renderer: ENGRAVING_RENDERER_VERSION,
        calibration: kind,
        profile: profile.id,
        'profile-version': profile.version,
        provisional: profile.provisional ? 'true' : 'false',
        face: 'test-plate',
        units: 'mm',
        orientation: 'label-up',
        mirrored: 'false',
      },
    };
  }
}

const fmt = (v: number): string => (Math.round(v * 1000) / 1000).toString().replace('.', ',');

/** Desplaza un trazado absoluto (M, L, C, Q, Z) sin cambiar su forma. */
function translatePath(d: string, dx: number, dy: number): string {
  let isX = true;
  return d.replace(/[MLCQZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g, (token) => {
    if (/^[MLCQZ]$/.test(token)) {
      isX = true;
      return token;
    }
    const value = Number(token) + (isX ? dx : dy);
    isX = !isX;
    return n(value);
  });
}

function translateElement(el: EngraveElement, dx: number, dy: number): EngraveElement {
  switch (el.kind) {
    case 'dot':
    case 'ring':
      return { ...el, cx: el.cx + dx, cy: el.cy + dy };
    case 'line':
      return { ...el, points: el.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    case 'area':
      return { ...el, d: translatePath(el.d, dx, dy) };
  }
}

// ------------------------------------------------------------------ puntos

function dotsPattern(profile: ManufacturingProfile, fonts: FontLibrary): FabricationSheet {
  const s = new Sheet(fonts);
  const diameters = [0.08, 0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];
  const spacings = [0.05, 0.08, 0.1, 0.12, 0.15, 0.2, 0.3];
  const cellW = 4.6;
  const cellH = 3.4;
  const left = 7;
  const top = 6.5;
  s.label('PUNTOS Ø × SEPARACIÓN (mm)', 1.5, 2.6, 1.2);
  spacings.forEach((sp, j) => s.label(fmt(sp), left + j * cellW + cellW / 2, top - 1.2, 0.9, 'middle'));
  diameters.forEach((d, i) => {
    const cy = top + i * cellH + cellH / 2;
    s.label(fmt(d), left - 0.8, cy + 0.45, 0.9, 'end');
    spacings.forEach((sp, j) => {
      const cx = left + j * cellW + cellW / 2;
      // Grupo de 3 × 3 puntos a la separación borde a borde indicada.
      const pitch = d + sp;
      for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) s.dot(cx + a * pitch, cy + b * pitch, d, `dot ${fmt(d)}/${fmt(sp)}`);
    });
  });
  // Densidades: parches de 3 × 3 mm con cobertura creciente (puntos de 0,2 mm en grilla regular).
  const y0 = top + diameters.length * cellH + 2.6;
  s.label('COBERTURA %', 1.5, y0 + 1.9, 0.9);
  [10, 20, 30, 40, 50].forEach((pct, k) => {
    const x0 = 13 + k * 5.4;
    const d = 0.2;
    const pitch = Math.sqrt((Math.PI * (d / 2) ** 2) / (pct / 100));
    for (let y = y0 + pitch / 2; y + d / 2 <= y0 + 3; y += pitch) for (let x = x0 + pitch / 2; x + d / 2 <= x0 + 3; x += pitch) s.dot(x, y, d, `cov ${pct}`);
    s.ref('ruler', rectPolygon(x0, y0, 3, 3), true);
    s.label(String(pct), x0 + 1.5, y0 + 4.6, 0.9, 'middle');
  });
  return s.build(left + spacings.length * cellW + 1.5, y0 + 6, 'dots', profile);
}

// ------------------------------------------------------------------ líneas

function linesPattern(profile: ManufacturingProfile, fonts: FontLibrary): FabricationSheet {
  const s = new Sheet(fonts);
  const widths = [0.05, 0.06, 0.08, 0.1, 0.12, 0.15, 0.2];
  const rowH = 4.2;
  const top = 5.5;
  s.label('LÍNEAS: ANCHO NOMINAL (mm)', 1.5, 2.6, 1.2);
  ['H', 'V', '45°', 'ARCO', 'CRUCE', 'PAR.'].forEach((name, k) => s.label(name, 8.5 + k * 5.2 + 1.8, top - 0.6, 0.8, 'middle'));
  widths.forEach((w, i) => {
    const y = top + i * rowH + 1;
    const label = `w ${fmt(w)}`;
    s.label(fmt(w), 6.8, y + 1.9, 0.9, 'end');
    let x = 8.5;
    s.line([{ x, y: y + 1.5 }, { x: x + 3.6, y: y + 1.5 }], w, label); // horizontal
    x += 5.2;
    s.line([{ x: x + 1.8, y }, { x: x + 1.8, y: y + 3 }], w, label); // vertical
    x += 5.2;
    s.line([{ x: x + 0.3, y: y + 3 }, { x: x + 3.3, y }], w, label); // diagonal
    x += 5.2;
    const arc: Point[] = [];
    for (let k = 0; k <= 24; k += 1) {
      const a = Math.PI + (k / 24) * Math.PI;
      arc.push({ x: x + 1.8 + 1.6 * Math.cos(a), y: y + 2.6 + 1.6 * Math.sin(a) });
    }
    s.line(arc, w, label); // curva
    x += 5.2;
    s.line([{ x: x + 0.3, y }, { x: x + 3.3, y: y + 3 }], w, label); // cruce
    s.line([{ x: x + 0.3, y: y + 3 }, { x: x + 3.3, y }], w, label);
    x += 5.2;
    // Paralelas a distancias (borde a borde) crecientes.
    let py = y;
    for (const gap of [0.05, 0.1, 0.15, 0.2]) {
      s.line([{ x, y: py }, { x: x + 3.6, y: py }], w, `${label} gap ${fmt(gap)}`);
      py += gap + w;
      s.line([{ x, y: py }, { x: x + 3.6, y: py }], w, `${label} gap ${fmt(gap)}`);
      py += 0.6;
    }
  });
  // Unión línea-estrella: separación entre el extremo de la línea y el borde de un punto de 0,3 mm.
  const y0 = top + widths.length * rowH + 2;
  s.label('LÍNEA → PUNTO Ø 0,3 (separación)', 1.5, y0 + 1, 0.9);
  [0, 0.05, 0.1, 0.15, 0.2].forEach((gap, k) => {
    const cx = 6 + k * 6.4;
    const cy = y0 + 3.4;
    s.dot(cx + 2.5, cy, 0.3, `join ${fmt(gap)}`);
    s.line([{ x: cx, y: cy }, { x: cx + 2.5 - 0.15 - gap - 0.04, y: cy }], 0.08, `join ${fmt(gap)}`);
    s.label(fmt(gap), cx + 1.5, cy + 2.2, 0.9, 'middle');
  });
  return s.build(8.5 + 6 * 5.2 + 1, y0 + 7, 'lines', profile);
}

// ------------------------------------------------------------------ texto

function textPattern(profile: ManufacturingProfile, fonts: FontLibrary): FabricationSheet {
  const s = new Sheet(fonts);
  const caps = [0.6, 0.8, 0.9, 1.0, 1.2, 1.5, 2.0];
  const families: readonly FontKey[] = ['sans-500', 'sans-600', 'mono-400', 'serif-500'];
  s.label('TEXTO: ALTURA DE MAYÚSCULA (mm)', 1.5, 2.6, 1.2);
  let y = 5.5;
  for (const font of families) {
    s.label(font.toUpperCase(), 1.5, y + 1, 0.9);
    y += 2;
    for (const cap of caps) {
      y += cap * 1.6;
      s.label(fmt(cap), 6, y, 0.9, 'end');
      s.label('L&M 12.06.2024 Ñandú 34°S', 7.5, y, cap, 'start', font);
      y += 0.5;
    }
    y += 1.2;
  }
  return s.build(48, y + 1, 'text', profile);
}

// ------------------------------------------------------------------ mapas

function mapsPattern(profile: ManufacturingProfile, fonts: FontLibrary, options: CalibrationOptions): FabricationSheet {
  const skies = options.skies;
  if (skies === undefined) throw new Error('El patrón de mapas necesita un cielo del norte y uno del sur.');
  const s = new Sheet(fonts);
  const sizes = [20, 25, 30];
  const rows: readonly { readonly label: string; readonly sky: SkyModel; readonly level: DetailLevel }[] = [
    { label: 'NORTE · CONSTELLATION', sky: skies.north, level: 'constellation' },
    { label: 'SUR · CONSTELLATION', sky: skies.south, level: 'constellation' },
    { label: 'SUR · MINIMAL', sky: skies.south, level: 'minimal' },
  ];
  s.label('MAPAS: DIÁMETRO × HEMISFERIO × NIVEL', 1.5, 2.6, 1.2);
  let y = 6;
  for (const row of rows) {
    s.label(row.label, 1.5, y + 0.5, 0.9);
    y += 2;
    let x = 2;
    for (const size of sizes) {
      // Mismo perfil con otro diámetro: solo para la prueba (no es un perfil de catálogo).
      const p: ManufacturingProfile = {
        ...profile,
        geometry: { ...profile.geometry, shape: 'circle', size },
        detailLevels: ['minimal', 'constellation', 'celestial', 'atlas'],
      };
      const design = composeEngraving({ profile: p, level: row.level, front: { kind: 'sky', sky: row.sky } }, fonts);
      s.engrave.push(...design.front.sheet.engrave.map((el) => translateElement(el, x, y)));
      s.ref('outline', circlePolygon(x + size / 2, y + size / 2, size / 2, 180), true);
      if (design.piece.hole !== null) s.ref('hole', circlePolygon(x + design.piece.hole.cx, y + design.piece.hole.cy, design.piece.hole.r, 48), true);
      s.label(`Ø${size}`, x + size / 2, y + size + 1.6, 0.9, 'middle');
      x += size + 3;
    }
    y += 30 + 3.5;
  }
  return s.build(2 + 20 + 25 + 30 + 3 * 3 - 1, y, 'maps', profile);
}

// ------------------------------------------------------------------ alineación

function alignmentPattern(profile: ManufacturingProfile, fonts: FontLibrary, options: CalibrationOptions): FabricationSheet {
  const s = new Sheet(fonts);
  const size = profile.geometry.size;
  const side = options.side ?? 'front';
  const W = size + 16;
  const H = size + 16;
  const cx = W / 2;
  const cy = H / 2;
  const R = size / 2;
  // Contorno nominal de la pieza como referencia; anillos grabados a 0,5 / 1,0 / 1,5 mm del borde
  // para medir el centrado y los márgenes reales.
  s.ref('outline', circlePolygon(cx, cy, R, 180), true);
  for (const inset of [0.5, 1.0, 1.5]) s.engrave.push({ kind: 'ring', cx, cy, r: R - inset, width: 0.08, source: { type: 'calibration', label: `margin ${fmt(inset)}` } });
  // Cruz central grabada.
  s.line([{ x: cx - 2, y: cy }, { x: cx + 2, y: cy }], 0.08, 'center');
  s.line([{ x: cx, y: cy - 2 }, { x: cx, y: cy + 2 }], 0.08, 'center');
  // Reglas en mm (marcas cada 0,5 y 1 mm, más largas cada 5), horizontal y vertical, sobre la pieza.
  const ruler = (horizontal: boolean): void => {
    for (let k = -8; k <= 8; k += 0.5) {
      const len = k % 5 === 0 ? 0.9 : Number.isInteger(k) ? 0.6 : 0.35;
      const a = horizontal ? { x: cx + k, y: cy + 3 } : { x: cx + 3, y: cy + k };
      const b = horizontal ? { x: cx + k, y: cy + 3 + len } : { x: cx + 3 + len, y: cy + k };
      s.line([a, b], 0.08, 'ruler');
    }
  };
  ruler(true);
  ruler(false);
  // Orientación: flecha hacia la argolla y rótulo de la cara.
  s.line([{ x: cx - 4, y: cy - 4 }, { x: cx - 4, y: cy - 7 }], 0.1, 'arrow');
  s.line([{ x: cx - 4.7, y: cy - 6.2 }, { x: cx - 4, y: cy - 7 }, { x: cx - 3.3, y: cy - 6.2 }], 0.1, 'arrow');
  s.label(side === 'front' ? 'F' : 'R', cx - 4, cy - 1.6, 1.5, 'middle');
  s.label(`${side === 'front' ? 'FRENTE' : 'REVERSO'} Ø${size} · ARGOLLA ARRIBA`, cx, 3, 1.0, 'middle');
  return s.build(W, H, 'alignment', profile);
}

/** Hoja de calibración de un tipo. */
export function calibrationPattern(kind: CalibrationKind, profile: ManufacturingProfile, fonts: FontLibrary, options: CalibrationOptions = {}): FabricationSheet {
  switch (kind) {
    case 'dots':
      return dotsPattern(profile, fonts);
    case 'lines':
      return linesPattern(profile, fonts);
    case 'text':
      return textPattern(profile, fonts);
    case 'maps':
      return mapsPattern(profile, fonts, options);
    case 'alignment':
      return alignmentPattern(profile, fonts, options);
  }
}
