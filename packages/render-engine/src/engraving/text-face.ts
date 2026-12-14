import type { FontKey, FontLibrary } from '../fonts.ts';
import { fontMinStroke } from './font-metrics.ts';
import { boundsOf, densestCell, depositFilledArea, flattenPath, insidePolygonWithin } from './geometry.ts';
import { zoneDistance } from './piece.ts';
import type { BackTextRole, EngraveElement, EngravingIssue, EngravingSide, ManufacturingProfile, PieceGeometry, TextFaceInput, TextFaceReport } from './types.ts';

/**
 * Cara de texto (reverso). Se compone tal como se ve mirando esa cara, con la parte de arriba de la
 * pieza arriba, y se exporta así, sin espejar. El texto se convierte a curvas con las tipografías
 * del proyecto. Si no entra, se achica en conjunto, pero nunca por debajo de la altura mínima del
 * perfil: en ese caso se informa el error con el largo máximo sugerido.
 *
 * La composición usa solo la superficie artística (centrada en la pieza). La máscara física de un
 * perfil (perforación, zonas, margen de seguridad) no la mueve: una línea que cae sobre material
 * inexistente o no grabable se omite y se informa como error.
 */

export const BACK_TEXT_ROLES: readonly BackTextRole[] = ['initials', 'name', 'dedication', 'date', 'place', 'coordinates'];

/** Largo máximo de cada texto, en caracteres. */
export const BACK_TEXT_LIMITS: Readonly<Record<BackTextRole, number>> = {
  initials: 5,
  name: 28,
  dedication: 90,
  date: 32,
  place: 40,
  coordinates: 40,
};

interface RoleStyle {
  /** Altura de mayúsculas preferida, en fracción del ancho del área grabable. */
  readonly cap: number;
  readonly font: FontKey;
  readonly tracking: number;
  /** Líneas máximas (la dedicatoria se parte en palabras). */
  readonly maxLines: number;
}

const ROLE_STYLE: Readonly<Record<BackTextRole, RoleStyle>> = {
  initials: { cap: 0.14, font: 'sans-500', tracking: 0.18, maxLines: 1 },
  name: { cap: 0.072, font: 'sans-600', tracking: 0.06, maxLines: 1 },
  dedication: { cap: 0.056, font: 'sans-500', tracking: 0.02, maxLines: 3 },
  date: { cap: 0.054, font: 'sans-500', tracking: 0.06, maxLines: 1 },
  place: { cap: 0.05, font: 'sans-500', tracking: 0.08, maxLines: 1 },
  coordinates: { cap: 0.047, font: 'mono-400', tracking: 0.02, maxLines: 1 },
};

export function normalizeBackText(value: string, role: BackTextRole): string {
  const text = value.normalize('NFC');
  if (role === 'dedication') return text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '').join('\n');
  return text.replace(/\s+/g, ' ').trim();
}

export interface TextFaceResult {
  readonly engrave: EngraveElement[];
  readonly report: TextFaceReport;
  readonly issues: EngravingIssue[];
}

interface Line {
  readonly role: BackTextRole;
  readonly text: string;
  readonly font: FontKey;
  readonly tracking: number;
  readonly cap: number;
  readonly size: number;
  readonly width: number;
}

function wrap(fonts: FontLibrary, text: string, font: FontKey, size: number, tracking: number, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const candidate = line === '' ? word : `${line} ${word}`;
      if (line !== '' && fonts.measure(candidate, font, size, tracking) > width) {
        out.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line !== '') out.push(line);
  }
  return out;
}

export function composeTextFace(input: TextFaceInput, piece: PieceGeometry, side: EngravingSide, profile: ManufacturingProfile, fonts: FontLibrary): TextFaceResult {
  const face = side === 'front' ? piece.front : piece.back;
  const e = profile.engraving;
  const issues: EngravingIssue[] = [];
  const area = face.artArea;
  const box = boundsOf(area);
  const usableWidth = box.x1 - box.x0;
  const cx = piece.width / 2;
  // El bloque se centra en el centro de la pieza (en el corazón, el del círculo envolvente: más
  // abajo que el de la caja, lejos de la hendidura).
  const cy = piece.center.y;

  const texts: { role: BackTextRole; text: string; style: RoleStyle; font: FontKey }[] = [];
  for (const role of BACK_TEXT_ROLES) {
    const raw = input.texts[role];
    if (raw === undefined) continue;
    let text = normalizeBackText(raw, role);
    if (text === '') continue;
    const limit = BACK_TEXT_LIMITS[role];
    if (Array.from(text).length > limit) {
      issues.push({ code: 'TEXT_TOO_LONG', severity: 'error', side, role, message: `El texto (${role}) supera los ${limit} caracteres.`, value: Array.from(text).length, limit, maxLength: limit });
      text = Array.from(text).slice(0, limit).join('');
    }
    const style = ROLE_STYLE[role];
    let font = input.fonts?.[role] ?? style.font;
    if (!profile.textFonts.includes(font)) {
      issues.push({ code: 'FONT_NOT_ALLOWED', severity: input.fonts?.[role] === undefined ? 'warning' : 'error', side, role, message: `La tipografía ${font} no está permitida en este perfil; se usa ${profile.textFonts[0] ?? 'sans-500'}.` });
      font = profile.textFonts[0] ?? 'sans-500';
    }
    const missing = fonts.unsupported(text, font);
    if (missing.length > 0) {
      issues.push({ code: 'UNSUPPORTED_GLYPHS', severity: 'error', side, role, message: `No se pueden grabar estos caracteres: ${missing.join(' ')}` });
    }
    texts.push({ role, text, style, font });
  }

  if (texts.length === 0) {
    return { engrave: [], issues, report: { kind: 'text', scale: 1, lines: [] } };
  }

  const minCap = e.minTextHeight;
  const capAt = (style: RoleStyle, scale: number): number => Math.max(minCap, Math.round(style.cap * usableWidth * scale * 1000) / 1000);
  // Tope en 1: si todos los tamaños preferidos ya están bajo el mínimo (fecha o lugar solos en una
  // pieza chica), se prueba igual la escala 1, donde `capAt` lleva cada línea a la altura mínima.
  const minScale = Math.min(1, ...texts.map((t) => minCap / (t.style.cap * usableWidth)));

  const buildLines = (scale: number): Line[] =>
    texts.flatMap((t) => {
      const cap = capAt(t.style, scale);
      const size = cap / fonts.capHeight(t.font);
      const parts = t.style.maxLines > 1 ? wrap(fonts, t.text, t.font, size, t.style.tracking, usableWidth * 0.86) : [t.text];
      return parts.map((text) => ({ role: t.role, text, font: t.font, tracking: t.style.tracking, cap, size, width: fonts.measure(text, t.font, size, t.style.tracking) }));
    });

  interface Placed {
    readonly line: Line;
    readonly d: string;
    readonly bounds: { x0: number; y0: number; x1: number; y1: number };
  }
  const place = (lines: readonly Line[], offset: number): Placed[] | null => {
    // Interlínea: 0,9 de la altura de mayúsculas, más aire entre grupos distintos.
    const gaps = lines.map((l, i) => {
      const prev = lines[i - 1];
      if (prev === undefined) return 0;
      const base = Math.max(e.minSpacing, Math.max(prev.cap, l.cap) * 0.9);
      return prev.role === l.role ? base : base * 1.35;
    });
    const total = lines.reduce((s, l, i) => s + l.cap + (gaps[i] ?? 0), 0);
    let y = cy - total / 2 + offset;
    const out: Placed[] = [];
    for (const [i, l] of lines.entries()) {
      y += (gaps[i] ?? 0) + l.cap;
      const x = cx - l.width / 2;
      const run = fonts.layout(l.text, l.font, l.size, x, y, { tracking: l.tracking });
      const points = flattenPath(run.d, 0.01).flat();
      if (points.length === 0) continue;
      const b = boundsOf(points);
      const probe = [
        [b.x0, b.y0],
        [b.x1, b.y0],
        [b.x0, b.y1],
        [b.x1, b.y1],
        [(b.x0 + b.x1) / 2, b.y0],
        [(b.x0 + b.x1) / 2, b.y1],
      ] as const;
      const ok = probe.every(([px, py]) => insidePolygonWithin(area, px, py, 0));
      if (!ok) return null;
      const prev = out.at(-1);
      if (prev !== undefined && b.y0 - prev.bounds.y1 < e.minSpacing) return null;
      out.push({ line: l, d: run.d, bounds: b });
    }
    return out;
  };

  const offsets = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6, 2.0, 2.5, 3.0];
  let chosen: { scale: number; placed: Placed[] } | null = null;
  for (let scale = 1; scale >= minScale - 1e-9 && chosen === null; scale = Math.round((scale - 0.02) * 1000) / 1000) {
    const lines = buildLines(scale);
    const overflow = texts.some((t) => lines.filter((l) => l.role === t.role).length > t.style.maxLines);
    if (overflow) continue;
    for (const offset of offsets) {
      const placed = place(lines, offset);
      if (placed === null) continue;
      // Letras grandes y de trazo grueso pueden cargar una celda más de lo que el perfil admite:
      // en ese caso no se corre el bloque, se prueba un tamaño menor.
      const cells = new Map<string, number>();
      for (const p of placed) depositFilledArea(p.d, cells);
      if (densestCell(cells) <= e.maxLocalCoverage) chosen = { scale, placed };
      break;
    }
  }

  if (chosen === null) {
    // No entra ni con todo al mínimo legible: error con el largo máximo sugerido por texto.
    const lines = buildLines(minScale);
    for (const t of texts) {
      const own = lines.filter((l) => l.role === t.role);
      const widest = Math.max(...own.map((l) => l.width));
      const length = Array.from(t.text).length;
      const ratio = t.style.maxLines > 1 ? (t.style.maxLines * usableWidth * 0.86) / own.reduce((s, l) => s + l.width, 0) : (usableWidth * 0.8) / widest;
      const suggested = ratio >= 1 ? length : Math.max(1, Math.floor(length * ratio * 0.95));
      issues.push({
        code: 'TEXT_DOES_NOT_FIT',
        severity: 'error',
        side,
        role: t.role,
        message:
          suggested < length
            ? `El texto (${t.role}) no entra a la altura mínima legible (${minCap} mm). Probá con hasta ${suggested} caracteres.`
            : `Los textos no entran juntos a la altura mínima legible (${minCap} mm). Quitá algún dato o acortalos.`,
        limit: minCap,
        maxLength: suggested,
      });
    }
    return { engrave: [], issues, report: { kind: 'text', scale: minScale, lines: [] } };
  }

  // Máscara física: las líneas que tocan una zona no grabable o salen del área grabable se omiten
  // (nunca se graba sobre material inexistente) y la cara queda con error.
  const masked = (p: { readonly d: string }): 'ok' | 'forbidden' | 'outside' => {
    if (!piece.masked) return 'ok';
    const points = flattenPath(p.d, 0.01).flat();
    if (!points.every((q) => face.zones.every((z) => zoneDistance(z.shape, q.x, q.y) >= e.minSpacing))) return 'forbidden';
    if (!points.every((q) => insidePolygonWithin(face.engraveArea, q.x, q.y, 0))) return 'outside';
    return 'ok';
  };
  const kept = chosen.placed.filter((p) => {
    const verdict = masked(p);
    if (verdict === 'ok') return true;
    issues.push({
      code: verdict === 'forbidden' ? 'IN_FORBIDDEN_ZONE' : 'OUT_OF_AREA',
      severity: 'error',
      side,
      role: p.line.role,
      message:
        verdict === 'forbidden'
          ? `El texto (${p.line.role}) cae sobre una zona no grabable de la pieza (perforación o sujeción): se omite.`
          : `El texto (${p.line.role}) sale del área grabable de la pieza: se omite.`,
    });
    return false;
  });
  chosen = { scale: chosen.scale, placed: kept };

  const engrave: EngraveElement[] = chosen.placed.map((p) => ({
    kind: 'area',
    d: p.d,
    source: { type: 'text', role: p.line.role },
    text: { capHeight: p.line.cap, minStroke: Math.round(fontMinStroke(fonts, p.line.font) * p.line.size * 10000) / 10000, font: p.line.font, value: p.line.text },
  }));
  return {
    engrave,
    issues,
    report: { kind: 'text', scale: chosen.scale, lines: chosen.placed.map((p) => ({ role: p.line.role, text: p.line.text, capHeight: p.line.cap, font: p.line.font })) },
  };
}
