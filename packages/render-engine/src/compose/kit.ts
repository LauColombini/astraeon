import { projectToDisc, type ChartProjection, type SkyModel } from '@astraeon/astro-engine';
import type { FontKey, FontLibrary } from '../fonts.ts';
import type { Lexicon } from '../lexicon.ts';
import { linePath, n, type Affine } from '../path.ts';
import type { RadialGradient, SceneNode } from '../scene.ts';
import type { PosterStyle } from '../styles.ts';
import type { PosterElements } from '../templates/elements.ts';
import type { TextSpec } from '../templates/types.ts';
import { moonGlyph } from './bodies.ts';
import type { SkyShape } from './shape.ts';
import { fitText, wrapText, type PosterTexts } from './text.ts';

export type Align = 'left' | 'center' | 'right';

export interface Line {
  readonly text: string;
  readonly font: FontKey;
  readonly size: number;
  readonly color: string;
  readonly opacity?: number;
  readonly tracking?: number;
  /** Espacio sobre la línea, mm. */
  readonly gapBefore: number;
  /** Ancho disponible, mm: si la línea no entra, se achica (una celda, un marco). */
  readonly maxWidth?: number;
}

export interface DiscPlacement {
  /** Centro del disco del horizonte (= cenit) y su radio, mm. La forma, si la hay, va inscripta. */
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  /** Geometría del cielo; predeterminado: la del diseño. */
  readonly shape?: SkyShape;
  /**
   * Zona de la página que este cielo no puede ocupar (trazado cerrado, mm): otro cielo que va
   * adelante, con su aire. Se recorta el cielo entero, limbo y cardinales incluidos.
   */
  readonly hiddenBy?: string;
}

/** Datos de cada cielo que se escriben junto a él en las composiciones de varios cielos. */
export interface SkyCaption {
  /** Frase corta propia de ese cielo ("Donde nos conocimos"). Puede quedar vacía. */
  readonly caption: string;
  readonly place: string;
  readonly dateLine: string;
  readonly coordinatesLine: string;
}

export interface SkyView {
  readonly sky: SkyModel;
  readonly texts: SkyCaption;
}

/**
 * Herramientas que comparten los layouts: dibujan texto convertido a trazos, reglas y
 * ornamentos en tres planos (fondo, ornamentos y textos) y registran truncados y glifos
 * faltantes. Un layout solo decide geometría y jerarquía.
 */
export class LayoutKit {
  readonly u: number;
  readonly lineScale: number;
  /** Fondo del papel: se dibuja antes del disco. */
  readonly under: SceneNode[] = [];
  /** Filetes, marcos y ornamentos: después del disco, antes de los textos. */
  readonly decor: SceneNode[] = [];
  readonly textNodes: SceneNode[] = [];
  readonly gradients: RadialGradient[] = [];
  readonly truncated = new Set<'title' | 'dedication'>();
  readonly missing = new Set<string>();

  readonly W: number;
  readonly H: number;
  readonly style: PosterStyle;
  readonly elements: PosterElements;
  readonly texts: PosterTexts;
  /** Cielo principal (el primero). */
  readonly sky: SkyModel;
  /** Todos los cielos, en orden, con sus textos propios. */
  readonly skies: readonly SkyView[];
  readonly fonts: FontLibrary;
  readonly projection: ChartProjection;
  /** Cuánto sobresale el limbo del disco (fracción de R). */
  readonly outer: number;
  /** Palabras que el póster escribe por su cuenta, en el idioma pedido. */
  readonly lex: Lexicon;

  // Sin "parameter properties": los paquetes se ejecutan también con el modo de Node que solo
  // quita tipos (worker de render de la API), que no las soporta (`erasableSyntaxOnly`).
  constructor(
    W: number,
    H: number,
    style: PosterStyle,
    elements: PosterElements,
    texts: PosterTexts,
    skies: readonly SkyView[],
    fonts: FontLibrary,
    projection: ChartProjection,
    outer: number,
    lex: Lexicon,
  ) {
    this.W = W;
    this.H = H;
    this.style = style;
    this.elements = elements;
    this.texts = texts;
    this.skies = skies;
    const first = skies[0];
    if (first === undefined) throw new Error('El póster necesita al menos un cielo');
    this.sky = first.sky;
    this.fonts = fonts;
    this.projection = projection;
    this.outer = outer;
    this.lex = lex;
    this.u = W / 100;
    this.lineScale = Math.min(1.5, Math.max(0.75, W / 400));
  }

  upper(value: string): string {
    return value.toLocaleUpperCase('es');
  }

  cased(value: string, spec: TextSpec | { readonly uppercase: boolean }): string {
    return spec.uppercase ? this.upper(value) : value;
  }

  /** Dibuja una línea. Devuelve su ancho. */
  draw(line: Omit<Line, 'gapBefore'>, x: number, baseline: number, align: Align, target: SceneNode[] = this.textNodes): number {
    const tracking = line.tracking ?? 0;
    let size = line.size;
    let width = this.fonts.measure(line.text, line.font, size, tracking);
    // Una línea que se sale de la página se achica hasta entrar (un lugar muy largo, por ejemplo).
    // Solo en coordenadas de página: los grupos rotados o trasladados miden otra cosa. Lo que ya
    // entra no cambia.
    const page = target === this.textNodes ? (align === 'center' ? 2 * Math.min(x, this.W - x) : align === 'left' ? this.W - x : x) - 3 * this.u : Infinity;
    const room = Math.min(page, line.maxWidth ?? Infinity);
    if (room > 0 && width > room) {
      size *= room / width;
      width = this.fonts.measure(line.text, line.font, size, tracking);
    }
    const x0 = align === 'left' ? x : align === 'center' ? x - width / 2 : x - width;
    const run = this.fonts.layout(line.text, line.font, size, x0, baseline, { tracking });
    run.missing.forEach((c) => this.missing.add(c));
    if (run.d !== '') target.push({ type: 'path', d: run.d, fill: line.color, ...(line.opacity !== undefined && { fillOpacity: line.opacity }) });
    return width;
  }

  /** Bloque de líneas apiladas desde `top`. Devuelve la coordenada inferior. */
  stack(lines: readonly Line[], x: number, top: number, align: Align): number {
    let y = top;
    for (const line of lines) {
      y += line.gapBefore + line.size * 0.78;
      this.draw(line, x, y, align);
      y += line.size * 0.22;
    }
    return y;
  }

  heightOf(lines: readonly Line[]): number {
    return lines.reduce((sum, l) => sum + l.gapBefore + l.size, 0);
  }

  widthOf(lines: readonly Line[]): number {
    return Math.max(0, ...lines.map((l) => this.fonts.measure(l.text, l.font, l.size, l.tracking ?? 0)));
  }

  /** Título ajustado: achica antes de cortar. `leading` es el espacio entre líneas en cuerpos. */
  titleLines(baseSize: number, maxWidth: number, opts: { maxLines?: number; leading?: number; color?: string; minScale?: number } = {}): Line[] {
    const { title } = this.style;
    const value = this.cased(this.texts.title, title);
    if (value === '') return [];
    const fitted = fitText(this.fonts, value, title.font, baseSize, maxWidth, opts.maxLines ?? 2, title.tracking, opts.minScale ?? 0.7);
    if (fitted.truncated) this.truncated.add('title');
    return fitted.lines.map((text, i) => ({
      text,
      font: title.font,
      size: fitted.size,
      color: opts.color ?? this.style.ink,
      tracking: title.tracking,
      gapBefore: i === 0 ? 0 : fitted.size * (opts.leading ?? 0.12),
    }));
  }

  dedicationLines(size: number, maxWidth: number, maxLines: number, opts: { gap?: number; opacity?: number; color?: string } = {}): Line[] {
    const font = this.style.typography.dedication.font;
    const all = wrapText(this.fonts, this.texts.dedication, font, size, maxWidth, Number.MAX_SAFE_INTEGER);
    if (all.length > maxLines) this.truncated.add('dedication');
    return wrapText(this.fonts, this.texts.dedication, font, size, maxWidth, maxLines).map((text, i) => ({
      text,
      font,
      size,
      color: opts.color ?? this.style.ink,
      opacity: opts.opacity ?? 0.84,
      gapBefore: i === 0 ? 0 : (opts.gap ?? size * 0.3),
    }));
  }

  /** Lugar, fecha y coordenadas con la tipografía del diseño (las vacías se omiten). */
  metaLines(size: number, gap: number, which: readonly ('place' | 'date' | 'data')[] = ['place', 'date', 'data']): Line[] {
    const t = this.style.typography;
    const all: Record<'place' | 'date' | 'data', Line> = {
      place: { text: this.cased(this.texts.place, t.place), font: t.place.font, size: size * 1.14, color: this.style.ink, tracking: t.place.tracking, gapBefore: 0 },
      date: { text: this.cased(this.texts.dateLine, t.date), font: t.date.font, size, color: this.style.inkSoft, tracking: t.date.tracking, gapBefore: 0 },
      data: { text: this.cased(this.texts.coordinatesLine, t.data), font: t.data.font, size: size * 0.98, color: this.style.inkSoft, tracking: t.data.tracking, gapBefore: 0 },
    };
    return which
      .map((key) => all[key])
      .filter((l) => l.text !== '')
      .map((l, i) => ({ ...l, gapBefore: i === 0 ? 0 : gap }));
  }

  rule(x1: number, y1: number, x2: number, y2: number, opts: { color?: string; width?: number; opacity?: number } = {}): void {
    this.decor.push({
      type: 'path',
      d: linePath(x1, y1, x2, y2),
      stroke: opts.color ?? this.style.ink,
      strokeWidth: Math.max(0.08, (opts.width ?? 0.2) * this.lineScale),
      ...(opts.opacity !== undefined && { strokeOpacity: opts.opacity }),
    });
  }

  /** Estrella de cuatro puntas como separador (ornamento, nunca dentro del disco). */
  starMark(x: number, y: number, size: number, color = this.style.accent): void {
    const a = size;
    const b = size * 0.18;
    const d = `M${n(x)} ${n(y - a)}Q${n(x + b)} ${n(y - b)} ${n(x + a)} ${n(y)}Q${n(x + b)} ${n(y + b)} ${n(x)} ${n(y + a)}Q${n(x - b)} ${n(y + b)} ${n(x - a)} ${n(y)}Q${n(x - b)} ${n(y - b)} ${n(x)} ${n(y - a)}Z`;
    this.decor.push({ type: 'path', d, fill: color });
  }

  /**
   * Estrella guía de ocho puntas (familia Nacimiento): brazos verticales largos y finos, diagonales
   * cortas. Es un ornamento de papel, nunca va dentro del disco.
   */
  guideStar(x: number, y: number, size: number, color = this.style.accent): void {
    const arm = (ax: number, ay: number, w: number): string => {
      // Un rombo curvo con cintura `w` en el centro y puntas en (±ax, ±ay) rotadas.
      const px = -ay;
      const py = ax;
      const len = Math.hypot(ax, ay);
      const nx = (px / len) * w;
      const ny = (py / len) * w;
      return `M${n(x + ax)} ${n(y + ay)}Q${n(x + nx)} ${n(y + ny)} ${n(x - ax)} ${n(y - ay)}Q${n(x - nx)} ${n(y - ny)} ${n(x + ax)} ${n(y + ay)}Z`;
    };
    const d = arm(0, size, size * 0.075) + arm(size * 0.62, 0, size * 0.075) + arm(size * 0.24, size * 0.24, size * 0.045) + arm(size * 0.24, -size * 0.24, size * 0.045);
    this.decor.push({ type: 'path', d, fill: color });
  }

  /** Huella mínima (familia Mascotas): almohadilla y cuatro dedos, en el acento. */
  pawMark(x: number, y: number, size: number, color = this.style.accent): void {
    const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
      `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
    const s = size;
    const d =
      ellipse(x, y + 0.3 * s, 0.46 * s, 0.38 * s) +
      ellipse(x - 0.6 * s, y - 0.2 * s, 0.16 * s, 0.21 * s) +
      ellipse(x - 0.22 * s, y - 0.56 * s, 0.17 * s, 0.23 * s) +
      ellipse(x + 0.22 * s, y - 0.56 * s, 0.17 * s, 0.23 * s) +
      ellipse(x + 0.6 * s, y - 0.2 * s, 0.16 * s, 0.21 * s);
    this.decor.push({ type: 'path', d, fill: color });
  }

  /** Separador del diseño entre el bloque del título y los datos. Devuelve el alto que ocupa. */
  separator(x: number, y: number, width: number): void {
    const kind = this.style.composition.rule ?? 'line';
    if (kind === 'none') return;
    if (kind === 'paw') {
      const s = this.u * 0.95;
      this.pawMark(x, y, s);
      this.rule(x - width / 2, y, x - s * 2.1, y, { color: this.style.accent, width: 0.16, opacity: 0.8 });
      this.rule(x + s * 2.1, y, x + width / 2, y, { color: this.style.accent, width: 0.16, opacity: 0.8 });
      return;
    }
    if (kind === 'star') {
      const s = this.u * 0.75;
      this.starMark(x, y, s);
      this.rule(x - width / 2, y, x - s * 2.2, y, { color: this.style.accent, width: 0.16, opacity: 0.8 });
      this.rule(x + s * 2.2, y, x + width / 2, y, { color: this.style.accent, width: 0.16, opacity: 0.8 });
      return;
    }
    this.rule(x - width / 2, y, x + width / 2, y, { color: this.style.accent, width: 0.22 });
  }

  /** Texto rotado (p. ej. vertical en un margen). `angle` en grados; (x, y) es el inicio de la línea base. */
  drawRotated(line: Omit<Line, 'gapBefore'>, x: number, y: number, angle: number): number {
    const tracking = line.tracking ?? 0;
    const a = (angle * Math.PI) / 180;
    const transform: Affine = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y];
    const run = this.fonts.layout(line.text, line.font, line.size, 0, 0, { tracking, transform });
    run.missing.forEach((c) => this.missing.add(c));
    if (run.d !== '') this.textNodes.push({ type: 'path', d: run.d, fill: line.color, ...(line.opacity !== undefined && { fillOpacity: line.opacity }) });
    return run.width;
  }

  /**
   * Texto sobre un arco centrado en (cx, cy). `side: 'top'` se lee de izquierda a derecha por
   * arriba con la línea base sobre el círculo; `'bottom'`, por abajo con las letras hacia
   * adentro. Devuelve el ángulo que ocupa (rad) o null si no entra en `maxSpan`.
   */
  drawArc(line: Omit<Line, 'gapBefore'>, cx: number, cy: number, radius: number, side: 'top' | 'bottom', maxSpan: number): number | null {
    const tracking = line.tracking ?? 0;
    const chars = Array.from(line.text);
    const total = this.fonts.measure(line.text, line.font, line.size, tracking);
    const span = total / radius;
    if (span > maxSpan) return null;
    const center = side === 'top' ? -Math.PI / 2 : Math.PI / 2;
    const direction = side === 'top' ? 1 : -1;
    let cursor = 0;
    let d = '';
    chars.forEach((char, i) => {
      const advance = this.fonts.measure(char, line.font, line.size) + (i < chars.length - 1 ? tracking * line.size : 0);
      const glyphWidth = this.fonts.measure(char, line.font, line.size);
      const phi = center + direction * ((cursor + glyphWidth / 2) / radius - span / 2);
      const t = side === 'top' ? { x: -Math.sin(phi), y: Math.cos(phi) } : { x: Math.sin(phi), y: -Math.cos(phi) };
      const down = side === 'top' ? { x: -Math.cos(phi), y: -Math.sin(phi) } : { x: Math.cos(phi), y: Math.sin(phi) };
      const px = cx + radius * Math.cos(phi) - t.x * (glyphWidth / 2);
      const py = cy + radius * Math.sin(phi) - t.y * (glyphWidth / 2);
      const run = this.fonts.layout(char, line.font, line.size, 0, 0, { transform: [t.x, t.y, down.x, down.y, px, py] });
      run.missing.forEach((c) => this.missing.add(c));
      d += run.d;
      cursor += advance;
    });
    if (d !== '') this.textNodes.push({ type: 'path', d, fill: line.color, ...(line.opacity !== undefined && { fillOpacity: line.opacity }) });
    return span;
  }

  /**
   * Fase real de la Luna de esa noche, fuera del disco, con su orientación en el cielo y su
   * nombre. No indica posición: es un dato del momento, como la fecha.
   */
  moonVignette(cx: number, cy: number, r: number, opts: { label?: boolean; labelGap?: number; ground?: string; sky?: SkyModel } = {}): number {
    const { moon } = opts.sky ?? this.sky;
    const p = this.projectPoint(moon);
    const q = this.projectPoint(moon.towardSun);
    const glyph = moonGlyph({
      center: { x: cx, y: cy },
      r,
      towardSun: Math.atan2(q.y - p.y, q.x - p.x),
      illuminated: moon.illuminatedFraction,
      spec: this.style.bodies,
      ground: opts.ground ?? this.style.paper,
      lineScale: this.lineScale,
      gradientId: `vignette${this.gradients.length}`,
    });
    this.decor.push(...glyph.nodes);
    this.gradients.push(...glyph.gradients);
    if (opts.label === false) return r;
    const size = this.u * 1.05;
    // Solo el nombre de la fase: el porcentaje iluminado no va en el póster (iteración 3).
    const text = this.upper(this.lex.moonPhases[moon.phaseName]);
    const baseline = cy + r + (opts.labelGap ?? this.u * 1.6) + size * 0.78;
    this.draw({ text, font: this.style.typography.date.font, size, color: this.style.inkSoft, tracking: 0.24 }, cx, baseline, 'center');
    return baseline + size * 0.22 - (cy - r);
  }

  private projectPoint(p: { readonly altitude: number; readonly azimuth: number }): { x: number; y: number } {
    return projectToDisc(p, this.projection);
  }
}
