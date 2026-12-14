import { heartOutlineExtent, skyOutlinePath } from './disc.ts';
import type { DiscPlacement, Line, LayoutKit, SkyView } from './kit.ts';
import { HEART_BOUNDS } from './shape.ts';

/**
 * Composiciones de la iteración 3: el cielo con forma de corazón y la familia "Dos cielos". Igual
 * que los layouts clásicos, solo deciden geometría y jerarquía; cada cielo lo dibuja `composeDisc`
 * con su propio modelo. Ninguna mueve ni deforma estrellas: el corazón es una máscara inscripta en
 * el horizonte y los cielos superpuestos se recortan, no se mezclan.
 */
export type CompositionFn = (k: LayoutKit) => DiscPlacement[];

const frameMargin = (k: LayoutKit, base: number): number => (k.style.frame === null ? base : Math.max(base, (k.style.frame.inset + 4) * k.u));

/** Lo que sobresale el borde del corazón (contorno y cardinales), en unidades de R. */
const heartPad = (k: LayoutKit): number => heartOutlineExtent(k.style, k.elements);

/** Caja del corazón con su borde, en unidades de R, respecto del centro del disco. */
function heartBox(k: LayoutKit): { left: number; right: number; top: number; bottom: number; width: number; height: number } {
  const e = heartPad(k);
  const left = HEART_BOUNDS.left - e;
  const right = HEART_BOUNDS.right + e;
  const top = HEART_BOUNDS.top - e;
  const bottom = HEART_BOUNDS.bottom + e;
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

/** Frase, lugar, fecha y coordenadas de un cielo, con la tipografía del diseño. */
function captionLines(k: LayoutKit, view: SkyView, size: number, opts: { caption?: boolean } = {}): Line[] {
  const t = k.style.typography;
  const lines: Line[] = [];
  if (opts.caption !== false && view.texts.caption !== '') {
    lines.push({ text: view.texts.caption, font: t.dedication.font, size: size * 1.55, color: k.style.ink, opacity: 0.9, gapBefore: 0 });
  }
  const meta: Line[] = [
    { text: k.cased(view.texts.place, t.place), font: t.place.font, size: size * 1.1, color: k.style.ink, tracking: t.place.tracking, gapBefore: 0 },
    { text: k.cased(view.texts.dateLine, t.date), font: t.date.font, size, color: k.style.inkSoft, tracking: t.date.tracking, gapBefore: 0 },
    { text: view.texts.coordinatesLine, font: t.data.font, size: size * 0.95, color: k.style.inkSoft, tracking: t.data.tracking, gapBefore: 0 },
  ].filter((l) => l.text !== '');
  meta.forEach((l, i) => lines.push({ ...l, gapBefore: i === 0 ? (lines.length > 0 ? size * 0.95 : 0) : size * 0.7 }));
  return lines;
}

/** Achica las líneas que no entran en `width` (cada una por separado, nunca las agranda). */
function fitWidth(k: LayoutKit, lines: readonly Line[], width: number): Line[] {
  return lines.map((l) => {
    const w = k.fonts.measure(l.text, l.font, l.size, l.tracking ?? 0);
    return w > width ? { ...l, size: l.size * (width / w) } : l;
  });
}

// ------------------------------------------------------------------ corazón

/**
 * Un cielo con forma de corazón. El corazón va inscripto en el horizonte (su círculo mínimo
 * envolvente es el disco), así que todo lo que muestra es cielo real. Debajo (o arriba, según el
 * diseño), el título; después la dedicatoria y los datos.
 */
export const heart: CompositionFn = (k) => {
  const { W, H, u, style } = k;
  const c = style.composition;
  const margin = frameMargin(k, (c.margin ?? 8) * u);
  const above = c.headline === 'above';
  const title = k.titleLines(5.4 * u * style.title.scale, W * 0.8);
  const dedication = k.dedicationLines(2.45 * u * style.typography.dedication.scale, W * 0.62, 3, { gap: 0.7 * u, opacity: 0.84 });
  const head: Line[] = above ? [...dedication] : [...title];
  if (!above) dedication.forEach((l, i) => head.push(i === 0 && head.length > 0 ? { ...l, gapBefore: 2.2 * u } : l));
  const hasHead = head.length > 0;
  const ruleGap = hasHead && (c.rule ?? 'line') !== 'none' ? 3.2 * u : hasHead ? 0.6 * u : 0;
  const meta = k.metaLines(1.28 * u, 1.15 * u).map((l, i) => (i === 0 && hasHead ? { ...l, gapBefore: 3 * u } : l));
  const aboveHeight = above && title.length > 0 ? k.heightOf(title) + 4.5 * u : 0;
  const textHeight = k.heightOf(head) + ruleGap + k.heightOf(meta);
  const gap = 5.6 * u;
  const box = heartBox(k);
  const maxR = Math.min((W - 2 * margin) / box.width, (H - 2 * margin - aboveHeight - textHeight - gap) / box.height);
  const R = maxR * (c.discScale ?? 0.94);
  const total = aboveHeight + box.height * R + gap + textHeight;
  const top = margin + (H - 2 * margin - total) * 0.44;
  if (above && title.length > 0) k.stack(title, W / 2, top, 'center');
  const heartTop = top + aboveHeight;
  // El corazón se centra en la página por su caja; el cenit queda donde cae el centro del disco.
  const cx = W / 2 - ((box.left + box.right) / 2) * R;
  const cy = heartTop - box.top * R;
  let y = heartTop + box.height * R + gap;
  y = k.stack(head, W / 2, y, 'center');
  if (hasHead) {
    y += ruleGap;
    k.separator(W / 2, y, (c.rule ?? 'line') === 'star' ? 14 * u : 6 * u);
  }
  k.stack(meta, W / 2, y, 'center');
  return [{ cx, cy, radius: R, shape: 'heart' }];
};

// ------------------------------------------------------------------ dos cielos: lado a lado

/**
 * Dos cielos lado a lado con el mismo tamaño, unidos por un filete fino con una estrella en el
 * medio. Arriba el título común; debajo de cada cielo su frase y sus datos; al pie la dedicatoria.
 */
export const pairSide: CompositionFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 7) * u);
  const [a, b] = k.skies;
  if (a === undefined || b === undefined) return [];
  const title = k.titleLines(5 * u * style.title.scale, W - 2 * margin);
  const dedication = k.dedicationLines(2.2 * u * style.typography.dedication.scale, W * 0.66, 3, { gap: 0.6 * u, opacity: 0.84 });
  const gap = 7 * u;
  const column = (W - 2 * margin - gap) / 2;
  const radius = (column / 2 / k.outer) * (style.composition.discScale ?? 1);
  const extent = radius * k.outer;
  const captionA = fitWidth(k, captionLines(k, a, 1.12 * u), column);
  const captionB = fitWidth(k, captionLines(k, b, 1.12 * u), column);
  const captionH = Math.max(k.heightOf(captionA), k.heightOf(captionB));
  const titleH = k.heightOf(title);
  const dedH = k.heightOf(dedication);
  const total = titleH + (titleH > 0 ? 6 * u : 0) + 2 * extent + 4 * u + captionH + (dedH > 0 ? 6 * u + dedH : 0);
  // En formatos altos el aire se reparte entre los bloques (no queda un bloque chico flotando).
  const free = Math.max(0, H - 2 * margin - total);
  const spread = free * 0.13;
  const top = margin + free * 0.3;
  const titleBottom = k.stack(title, W / 2, top, 'center');
  const cy = titleBottom + (titleH > 0 ? 6 * u + spread : 0) + extent;
  const cxA = margin + column / 2;
  const cxB = W - margin - column / 2;
  const captionTop = cy + extent + 4 * u;
  k.stack(captionA, cxA, captionTop, 'center');
  k.stack(captionB, cxB, captionTop, 'center');
  if (dedH > 0) k.stack(dedication, W / 2, captionTop + captionH + 6 * u + spread, 'center');
  // Unión: filete entre los dos limbos, con una estrella de cuatro puntas en el medio.
  const x0 = cxA + extent + 1.2 * u;
  const x1 = cxB - extent - 1.2 * u;
  if (x1 - x0 > 3 * u) {
    const s = u * 0.7;
    k.rule(x0, cy, W / 2 - s * 2, cy, { color: style.accent, width: 0.16, opacity: 0.85 });
    k.rule(W / 2 + s * 2, cy, x1, cy, { color: style.accent, width: 0.16, opacity: 0.85 });
    k.starMark(W / 2, cy, s);
  }
  return [
    { cx: cxA, cy, radius },
    { cx: cxB, cy, radius },
  ];
};

// ------------------------------------------------------------------ dos cielos: uno sobre otro

/**
 * Dos cielos en zigzag, unidos por el título: el primero arriba a la izquierda con sus datos a la
 * derecha, el título común en el medio, el segundo abajo a la derecha con sus datos a la izquierda.
 */
export const pairStacked: CompositionFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 7) * u);
  const [a, b] = k.skies;
  if (a === undefined || b === undefined) return [];
  const title = k.titleLines(5.6 * u * style.title.scale, W - 2 * margin, { leading: 0.06 });
  const dedication = k.dedicationLines(2.15 * u * style.typography.dedication.scale, W * 0.62, 2, { gap: 0.55 * u, opacity: 0.84 });
  const middle: Line[] = [...title];
  dedication.forEach((l, i) => middle.push(i === 0 && middle.length > 0 ? { ...l, gapBefore: 1.8 * u } : l));
  const middleH = k.heightOf(middle);
  const band = middleH > 0 ? middleH + 2 * 4.5 * u : 6 * u;
  const textColumn = 30 * u;
  const radiusByHeight = (H - 2 * margin - band) / 4 / k.outer;
  const radiusByWidth = (W - 2 * margin - textColumn - 4 * u) / 2 / k.outer;
  const radius = Math.min(radiusByHeight, radiusByWidth) * (style.composition.discScale ?? 1);
  const extent = radius * k.outer;
  const free = H - 2 * margin - 4 * extent - band;
  const topA = margin + free * 0.5;
  const cyA = topA + extent;
  const cyB = cyA + 2 * extent + band;
  const cxA = margin + extent + (W - 2 * margin - 2 * extent - textColumn - 4 * u) * 0.5;
  const cxB = W - cxA;
  const column = W - 2 * margin - 2 * extent - 4 * u - (cxA - margin - extent);
  const captionA = fitWidth(k, captionLines(k, a, 1.15 * u), column);
  const captionB = fitWidth(k, captionLines(k, b, 1.15 * u), column);
  k.stack(captionA, cxA + extent + 4 * u, cyA - k.heightOf(captionA) / 2, 'left');
  k.stack(captionB, cxB - extent - 4 * u, cyB - k.heightOf(captionB) / 2, 'right');
  const middleTop = cyA + extent + (band - middleH) / 2;
  k.stack(middle, W / 2, middleTop, 'center');
  return [
    { cx: cxA, cy: cyA, radius },
    { cx: cxB, cy: cyB, radius },
  ];
};

// ------------------------------------------------------------------ dos cielos en diagonal

interface Diagonal {
  readonly a: { readonly cx: number; readonly cy: number };
  readonly b: { readonly cx: number; readonly cy: number };
  readonly radius: number;
  readonly extent: number;
  readonly bottom: number;
}

/**
 * Dos cielos en diagonal (el primero arriba a la izquierda), con los centros a `distance` radios
 * exteriores. Deja abajo el lugar para el título y la dedicatoria.
 */
function diagonal(k: LayoutKit, margin: number, distance: number, footer: number, reach = 1): Diagonal {
  const { W, H, u } = k;
  const usableW = W - 2 * margin;
  const usableH = H - 2 * margin - footer - (footer > 0 ? 5 * u : 0);
  // Ángulo de la diagonal: lo más vertical que permita el alto, sin pasar de 52°.
  let best: Diagonal | null = null;
  for (let deg = 20; deg <= 52; deg += 1) {
    const t = (deg * Math.PI) / 180;
    const extentByW = usableW / (2 * reach + distance * Math.cos(t));
    const extentByH = usableH / (2 * reach + distance * Math.sin(t));
    const extent = Math.min(extentByW, extentByH);
    if (best !== null && extent <= best.extent) continue;
    const radius = extent / k.outer;
    const spanW = 2 * reach * extent + distance * extent * Math.cos(t);
    const spanH = 2 * reach * extent + distance * extent * Math.sin(t);
    const x0 = margin + (usableW - spanW) / 2 + reach * extent;
    const y0 = margin + (usableH - spanH) * 0.4 + reach * extent;
    best = {
      a: { cx: x0, cy: y0 },
      b: { cx: x0 + distance * extent * Math.cos(t), cy: y0 + distance * extent * Math.sin(t) },
      radius,
      extent,
      bottom: y0 + distance * extent * Math.sin(t) + reach * extent,
    };
  }
  if (best === null) throw new Error('Sin lugar para dos cielos');
  return best;
}

/** Título y dedicatoria comunes, centrados al pie. Devuelve el alto que ocupan. */
function footerBlock(k: LayoutKit): { lines: Line[]; height: number } {
  const { W, u, style } = k;
  const title = k.titleLines(4.8 * u * style.title.scale, W * 0.8);
  const lines: Line[] = [...title];
  k.dedicationLines(2.1 * u * style.typography.dedication.scale, W * 0.64, 2, { gap: 0.55 * u, opacity: 0.84 }).forEach((l, i) =>
    lines.push(i === 0 && lines.length > 0 ? { ...l, gapBefore: 1.6 * u } : l),
  );
  return { lines, height: k.heightOf(lines) };
}

/** Datos de cada cielo en las esquinas libres de la diagonal: el primero bajo él, el segundo sobre él. */
function diagonalCaptions(k: LayoutKit, d: Diagonal, margin: number, reach: number): void {
  const [a, b] = k.skies;
  if (a === undefined || b === undefined) return;
  const { W, u } = k;
  const columnA = d.b.cx - d.extent * reach - margin - 3 * u;
  const columnB = W - margin - (d.a.cx + d.extent * reach) - 3 * u;
  const captionA = fitWidth(k, captionLines(k, a, 1.1 * u), Math.max(10 * u, columnA));
  const captionB = fitWidth(k, captionLines(k, b, 1.1 * u), Math.max(10 * u, columnB));
  const xA = d.a.cx - d.extent * Math.min(1, reach) * 0.92;
  const xB = d.b.cx + d.extent * Math.min(1, reach) * 0.92;
  k.stack(captionA, Math.max(margin, xA), d.a.cy + d.extent * reach + 3.5 * u, 'left');
  k.stack(captionB, Math.min(W - margin, xB), d.b.cy - d.extent * reach - 3.5 * u - k.heightOf(captionB), 'right');
}

/**
 * Dos cielos que se cruzan. El de adelante (el segundo) tapa al de atrás con un aire del color del
 * papel: en la zona compartida solo se ve uno de los dos cielos, con su borde, y nunca se mezclan
 * estrellas de dos momentos distintos.
 */
export const pairOverlap: CompositionFn = (k) => {
  const { H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 7) * u);
  const footer = footerBlock(k);
  const d = diagonal(k, margin, 1.62, footer.height);
  k.stack(footer.lines, k.W / 2, Math.max(d.bottom + 6 * u, H - margin - footer.height - (H - margin - footer.height - d.bottom - 6 * u) * 0.5), 'center');
  diagonalCaptions(k, d, margin, 1);
  const gap = Math.max(0.9 * u, d.radius * 0.035);
  return [
    { cx: d.a.cx, cy: d.a.cy, radius: d.radius, hiddenBy: skyOutlinePath('circle', d.b.cx, d.b.cy, d.extent + gap) },
    { cx: d.b.cx, cy: d.b.cy, radius: d.radius },
  ];
};

// ------------------------------------------------------------------ dos corazones

/** Dos corazones lado a lado, cada uno con su cielo, el título arriba y los datos de cada uno debajo. */
export const pairHearts: CompositionFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 7) * u);
  const [a, b] = k.skies;
  if (a === undefined || b === undefined) return [];
  const title = k.titleLines(5 * u * style.title.scale, W - 2 * margin);
  const dedication = k.dedicationLines(2.2 * u * style.typography.dedication.scale, W * 0.66, 3, { gap: 0.6 * u, opacity: 0.84 });
  const gap = 4 * u;
  const column = (W - 2 * margin - gap) / 2;
  const box = heartBox(k);
  const R = (column / box.width) * (style.composition.discScale ?? 1);
  const captionA = fitWidth(k, captionLines(k, a, 1.1 * u), column);
  const captionB = fitWidth(k, captionLines(k, b, 1.1 * u), column);
  const captionH = Math.max(k.heightOf(captionA), k.heightOf(captionB));
  const titleH = k.heightOf(title);
  const dedH = k.heightOf(dedication);
  const total = titleH + (titleH > 0 ? 6 * u : 0) + box.height * R + 4 * u + captionH + (dedH > 0 ? 6 * u + dedH : 0);
  const free = Math.max(0, H - 2 * margin - total);
  const spread = free * 0.13;
  const top = margin + free * 0.3;
  const titleBottom = k.stack(title, W / 2, top, 'center');
  const heartTop = titleBottom + (titleH > 0 ? 6 * u + spread : 0);
  const cy = heartTop - box.top * R;
  const centerShift = ((box.left + box.right) / 2) * R;
  const cxA = margin + column / 2 - centerShift;
  const cxB = W - margin - column / 2 - centerShift;
  const captionTop = heartTop + box.height * R + 4 * u;
  k.stack(captionA, margin + column / 2, captionTop, 'center');
  k.stack(captionB, W - margin - column / 2, captionTop, 'center');
  if (dedH > 0) k.stack(dedication, W / 2, captionTop + captionH + 6 * u + spread, 'center');
  return [
    { cx: cxA, cy, radius: R, shape: 'heart' },
    { cx: cxB, cy, radius: R, shape: 'heart' },
  ];
};
