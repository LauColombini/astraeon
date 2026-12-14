import opentype from 'opentype.js';
import { n, type Affine } from './path.ts';

/**
 * Tipografías del póster. Instancias estáticas (sin fuentes variables) bajo SIL OFL 1.1:
 *  - serif: Cormorant Garamond — títulos y dedicatorias.
 *  - sans:  Hanken Grotesk — rótulos y datos.
 *  - mono:  DM Mono — coordenadas y cifras.
 * El texto se convierte a trazos dentro de la escena: preview y archivo final son idénticos
 * por construcción y los archivos no dependen de fuentes instaladas ni embebidas.
 */
export type FontKey =
  | 'serif-300' | 'serif-400' | 'serif-400i' | 'serif-500' | 'serif-500i' | 'serif-600'
  | 'sans-300' | 'sans-400' | 'sans-500' | 'sans-600'
  | 'mono-300' | 'mono-400';

const FAMILY: Record<'serif' | 'sans' | 'mono', string> = {
  serif: 'cormorant-garamond',
  sans: 'hanken-grotesk',
  mono: 'dm-mono',
};

export const FONT_KEYS: readonly FontKey[] = [
  'serif-300', 'serif-400', 'serif-400i', 'serif-500', 'serif-500i', 'serif-600',
  'sans-300', 'sans-400', 'sans-500', 'sans-600',
  'mono-300', 'mono-400',
];

/** Archivos (en orden de preferencia) que cubren cada tipografía: latín básico y extendido. */
export function fontFiles(key: FontKey): readonly string[] {
  const [family, variant] = key.split('-') as ['serif' | 'sans' | 'mono', string];
  const italic = variant.endsWith('i');
  const weight = italic ? variant.slice(0, -1) : variant;
  const base = `${FAMILY[family]}-%s-${weight}-${italic ? 'italic' : 'normal'}.woff`;
  return [base.replace('%s', 'latin'), base.replace('%s', 'latin-ext')];
}

export const ALL_FONT_FILES: readonly string[] = [...new Set(FONT_KEYS.flatMap(fontFiles))];

export interface TextRun {
  /** Trazado con el origen en el extremo izquierdo de la línea base. */
  readonly d: string;
  /** Ancho de avance total, en las mismas unidades que `size`. */
  readonly width: number;
  /** Caracteres sin glifo en la tipografía (no se dibujan). */
  readonly missing: readonly string[];
}

export interface TextOptions {
  /** Espaciado adicional entre caracteres, en em. */
  readonly tracking?: number;
  /** Transformación aplicada a todos los puntos del trazado. */
  readonly transform?: Affine;
}

export interface FontLibrary {
  /** Convierte texto a trazos. `x`, `y`: posición del inicio de la línea base. */
  layout(text: string, key: FontKey, size: number, x: number, y: number, options?: TextOptions): TextRun;
  measure(text: string, key: FontKey, size: number, tracking?: number): number;
  /** Altura de las mayúsculas en proporción al cuerpo. */
  capHeight(key: FontKey): number;
  /** Caracteres de `text` que ninguna tipografía de la clave puede dibujar. */
  unsupported(text: string, key: FontKey): string[];
}

interface Placed {
  readonly font: opentype.Font;
  readonly glyph: opentype.Glyph;
}

function applyAffine(t: Affine, x: number, y: number): [number, number] {
  return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
}

function serialize(commands: readonly opentype.PathCommand[], transform: Affine | undefined): string {
  let d = '';
  const pt = (x: number, y: number): string => {
    const [tx, ty] = transform === undefined ? [x, y] : applyAffine(transform, x, y);
    return `${n(tx)} ${n(ty)}`;
  };
  for (const c of commands) {
    switch (c.type) {
      case 'M':
        d += `M${pt(c.x, c.y)}`;
        break;
      case 'L':
        d += `L${pt(c.x, c.y)}`;
        break;
      case 'C':
        d += `C${pt(c.x1, c.y1)} ${pt(c.x2, c.y2)} ${pt(c.x, c.y)}`;
        break;
      case 'Q':
        d += `Q${pt(c.x1, c.y1)} ${pt(c.x, c.y)}`;
        break;
      case 'Z':
        d += 'Z';
        break;
    }
  }
  return d;
}

/** Se pidió dibujar con una tipografía cuyos archivos todavía no están cargados. */
export class MissingFontError extends Error {
  readonly files: readonly string[];

  constructor(files: readonly string[]) {
    super(`Faltan archivos de tipografía: ${files.join(', ')}`);
    this.name = 'MissingFontError';
    this.files = files;
  }
}

/** Archivos de tipografía: un mapa fijo o una función que los provee a medida que se cargan. */
export type FontSource = Readonly<Record<string, ArrayBufferLike>> | ((name: string) => ArrayBufferLike | undefined);

/**
 * Crea la biblioteca tipográfica a partir de los archivos de fuente (`nombre de archivo -> contenido`).
 * Cada archivo se parsea recién la primera vez que se usa. Si falta alguno, se lanza
 * `MissingFontError` con los archivos necesarios: el navegador los descarga y vuelve a componer,
 * así solo baja las tipografías que usa el diseño elegido. Quien la usa decide cómo cargarlos.
 */
export function createFontLibrary(source: FontSource): FontLibrary {
  const read = typeof source === 'function' ? source : (name: string): ArrayBufferLike | undefined => source[name];
  const parsed = new Map<string, opentype.Font>();
  const known = new Set<string>(FONT_KEYS);

  /** Fuente parseada de un archivo; si todavía no está disponible, lo informa con `MissingFontError`. */
  const fontNamed = (name: string): opentype.Font => {
    let font = parsed.get(name);
    if (font === undefined) {
      const buffer = read(name);
      if (buffer === undefined) throw new MissingFontError([name]);
      font = opentype.parse(buffer);
      parsed.set(name, font);
    }
    return font;
  };

  /**
   * Archivos de la tipografía en orden de preferencia: latín básico (alcanza para todo el español)
   * y latín extendido, que solo se pide si un texto usa un carácter que no está en el básico.
   */
  const stackFor = (key: FontKey): readonly string[] => {
    if (!known.has(key)) throw new Error(`Tipografía desconocida: ${key}`);
    return fontFiles(key);
  };

  const place = (char: string, stack: readonly string[]): Placed | null => {
    for (const name of stack) {
      const font = fontNamed(name);
      const glyph = font.charToGlyph(char);
      if (glyph.index !== 0) return { font, glyph };
    }
    return null;
  };

  const run = (
    text: string,
    key: FontKey,
    size: number,
    x: number,
    y: number,
    options: TextOptions | undefined,
    draw: boolean,
  ): TextRun => {
    const stack = stackFor(key);
    const tracking = (options?.tracking ?? 0) * size;
    const missing: string[] = [];
    let d = '';
    let cursor = x;
    let previous: Placed | null = null;
    const chars = Array.from(text.normalize('NFC'));
    chars.forEach((char, index) => {
      const placed = place(char, stack);
      if (placed === null) {
        missing.push(char);
        previous = null;
        return;
      }
      const scale = size / placed.font.unitsPerEm;
      if (previous !== null && previous.font === placed.font) {
        cursor += placed.font.getKerningValue(previous.glyph, placed.glyph) * scale;
      }
      if (draw) d += serialize(placed.glyph.getPath(cursor, y, size).commands, options?.transform);
      cursor += (placed.glyph.advanceWidth ?? 0) * scale;
      if (index < chars.length - 1) cursor += tracking;
      previous = placed;
    });
    return { d, width: cursor - x, missing };
  };

  return {
    layout: (text, key, size, x, y, options) => run(text, key, size, x, y, options, true),
    measure: (text, key, size, tracking = 0) => run(text, key, size, 0, 0, { tracking }, false).width,
    capHeight: (key) => {
      const first = stackFor(key)[0];
      const font = first === undefined ? undefined : fontNamed(first);
      if (font === undefined) return 0.7;
      const os2 = font.tables['os2'] as { sCapHeight?: number } | undefined;
      return (os2?.sCapHeight ?? font.ascender * 0.7) / font.unitsPerEm;
    },
    unsupported: (text, key) => {
      const stack = stackFor(key);
      return [...new Set(Array.from(text.normalize('NFC')).filter((c) => c !== '\n' && place(c, stack) === null))];
    },
  };
}
