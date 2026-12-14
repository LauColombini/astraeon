import type { FontKey, FontLibrary } from '../fonts.ts';

/** Límites de los textos personalizables (se validan también en la frontera de la API). */
export const TEXT_LIMITS = { title: 60, dedication: 240, place: 60, dateLine: 60, coordinatesLine: 60, caption: 60, newbornName: 40 } as const;

/**
 * Ficha del bebé (familia Nacimiento), con los valores ya formateados ("3,250 kg", "49,5 cm").
 * Las vacías no se dibujan. No tocan el cielo: son texto, como la dedicatoria.
 */
export interface NewbornTexts {
  readonly name: string;
  /** Fecha sola ("21 de junio de 2020"). */
  readonly date: string;
  /** Hora sola ("04:35 h"); vacía si el cliente no la conoce. */
  readonly time: string;
  readonly weight: string;
  readonly length: string;
}

export interface PosterTexts {
  /** Título principal. Puede quedar vacío. */
  readonly title: string;
  /** Dedicatoria o mensaje. Admite saltos de línea. Puede quedar vacía. */
  readonly dedication: string;
  /** Lugar, p. ej. "Buenos Aires, Argentina". */
  readonly place: string;
  /** Fecha y hora ya formateadas, p. ej. "21 de junio de 2020 · 22:00 h". */
  readonly dateLine: string;
  /** Coordenadas ya formateadas, p. ej. "34,6037° S · 58,3816° O". */
  readonly coordinatesLine: string;
  /** Frase propia del primer cielo en las composiciones de varios cielos ("Donde nos conocimos"). */
  readonly caption?: string;
  /** Ficha del bebé: solo la dibujan los diseños de la familia Nacimiento. */
  readonly newborn?: NewbornTexts;
}

/** Parte un texto en líneas que entren en `maxWidth`. Respeta los saltos de línea explícitos. */
export function wrapText(fonts: FontLibrary, text: string, font: FontKey, size: number, maxWidth: number, maxLines: number, tracking = 0): string[] {
  const lines: string[] = [];
  let truncated = false;
  for (const paragraph of text.split('\n')) {
    // Las "palabras" más anchas que la línea (sin espacios) se parten por caracteres.
    const words = paragraph
      .trim()
      .split(/\s+/)
      .filter((w) => w !== '')
      .flatMap((word) => {
        if (fonts.measure(word, font, size, tracking) <= maxWidth) return [word];
        const pieces: string[] = [];
        let piece = '';
        for (const char of Array.from(word)) {
          if (piece !== '' && fonts.measure(piece + char, font, size, tracking) > maxWidth) {
            pieces.push(piece);
            piece = char;
          } else {
            piece += char;
          }
        }
        if (piece !== '') pieces.push(piece);
        return pieces;
      });
    let current = '';
    for (const word of words) {
      const candidate = current === '' ? word : `${current} ${word}`;
      if (current === '' || fonts.measure(candidate, font, size, tracking) <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current !== '') lines.push(current);
  }
  if (lines.length > maxLines) {
    lines.length = maxLines;
    truncated = true;
  }
  if (truncated) {
    let last = lines[maxLines - 1] ?? '';
    while (last.length > 1 && fonts.measure(`${last}…`, font, size, tracking) > maxWidth) last = last.slice(0, -1).trimEnd();
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

/**
 * Ajusta un texto a un máximo de líneas: primero reduce el cuerpo (hasta `minScale`) y recién
 * si no alcanza lo trunca con puntos suspensivos.
 */
export function fitText(
  fonts: FontLibrary,
  text: string,
  font: FontKey,
  baseSize: number,
  maxWidth: number,
  maxLines: number,
  tracking = 0,
  minScale = 0.7,
): { lines: string[]; size: number; truncated: boolean } {
  for (let scale = 1; scale >= minScale - 1e-9; scale -= 0.05) {
    const size = baseSize * scale;
    const all = wrapText(fonts, text, font, size, maxWidth, Number.MAX_SAFE_INTEGER, tracking);
    const widest = Math.max(0, ...all.map((line) => fonts.measure(line, font, size, tracking)));
    if (all.length <= maxLines && widest <= maxWidth) return { lines: all, size, truncated: false };
  }
  const size = baseSize * minScale;
  return { lines: wrapText(fonts, text, font, size, maxWidth, maxLines, tracking), size, truncated: true };
}

/** Normaliza un texto del cliente: NFC, espacios colapsados, recorte al límite. */
export function cleanText(value: string, max: number, multiline = false): string {
  const normalized = value.normalize('NFC').replace(/\r\n?/g, '\n');
  const collapsed = multiline
    ? normalized.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{2,}/g, '\n').trim()
    : normalized.replace(/\s+/g, ' ').trim();
  return Array.from(collapsed).slice(0, max).join('');
}

/** Normaliza (NFC), colapsa espacios y recorta al límite (por caracteres, no por unidades UTF-16). */
export function sanitizeTexts(texts: PosterTexts): PosterTexts {
  const clean = cleanText;
  return {
    title: clean(texts.title, TEXT_LIMITS.title),
    dedication: clean(texts.dedication, TEXT_LIMITS.dedication, true),
    place: clean(texts.place, TEXT_LIMITS.place),
    dateLine: clean(texts.dateLine, TEXT_LIMITS.dateLine),
    coordinatesLine: clean(texts.coordinatesLine, TEXT_LIMITS.coordinatesLine),
    ...(texts.caption !== undefined && { caption: clean(texts.caption, TEXT_LIMITS.caption) }),
    ...(texts.newborn !== undefined && {
      newborn: {
        name: clean(texts.newborn.name, TEXT_LIMITS.newbornName),
        date: clean(texts.newborn.date, TEXT_LIMITS.dateLine),
        time: clean(texts.newborn.time, TEXT_LIMITS.dateLine),
        weight: clean(texts.newborn.weight, 20),
        length: clean(texts.newborn.length, 20),
      },
    }),
  };
}
