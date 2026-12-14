import { formatSiderealTime } from '../format.ts';
import { projectionLine } from '../lexicon.ts';
import { n } from '../path.ts';
import type { LayoutKind } from '../templates/types.ts';
import { heart, pairHearts, pairOverlap, pairSide, pairStacked } from './compositions.ts';
import type { DiscPlacement, Line, LayoutKit } from './kit.ts';
import { newbornLayout } from './newborn.ts';

/**
 * Layouts: cada uno decide la geometría de la página (dónde va el disco, qué jerarquía tienen
 * los textos) y dibuja los textos con el kit. No saben nada de astronomía: devuelven dónde
 * va cada disco y el compositor lo dibuja.
 */
export type LayoutFn = (k: LayoutKit) => DiscPlacement[];

const frameMargin = (k: LayoutKit, base: number): number =>
  k.style.frame === null ? base : Math.max(base, (k.style.frame.inset + 4) * k.u);

// ------------------------------------------------------------------ centrado

const centered: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const c = style.composition;
  const margin = frameMargin(k, (c.margin ?? 7.5) * u);
  const title = k.titleLines(5.6 * u * style.title.scale, W * 0.8);
  const dedSize = 2.55 * u * style.typography.dedication.scale;
  const dedication = k.dedicationLines(dedSize, W * 0.6, 4, { gap: 0.75 * u, opacity: 0.82 });
  const above: Line[] = c.titleAbove === true ? title : [];
  const head: Line[] = c.titleAbove === true ? dedication : [...title];
  if (c.titleAbove !== true) dedication.forEach((l, i) => head.push(i === 0 && head.length > 0 ? { ...l, gapBefore: 2.3 * u } : l));
  const hasHeadline = head.length > 0;
  const ruleGap = hasHeadline && (c.rule ?? 'line') !== 'none' ? 3.4 * u : hasHeadline ? 0.6 * u : 0;
  const meta = k.metaLines(1.32 * u, 1.2 * u).map((l, i) => (i === 0 && hasHeadline ? { ...l, gapBefore: 3.2 * u } : l));
  const aboveHeight = above.length > 0 ? k.heightOf(above) + 5 * u : 0;
  const moonR = 2.3 * u;
  const vignetteHeight = c.moonVignette === true ? 2 * moonR + 1.6 * u + 1.05 * u + 4.2 * u : 0;
  const textHeight = k.heightOf(head) + ruleGap + k.heightOf(meta);
  const gap = 6.2 * u;
  const maxRadius = Math.min((W - 2 * margin) / 2 / k.outer, (H - 2 * margin - aboveHeight - vignetteHeight - textHeight - gap) / 2 / k.outer);
  const radius = maxRadius * (c.discScale ?? 1);
  const total = aboveHeight + 2 * radius * k.outer + gap + vignetteHeight + textHeight;
  const top = margin + (H - 2 * margin - total) * 0.46;
  if (above.length > 0) k.stack(above, W / 2, top, 'center');
  const disc = { cx: W / 2, cy: top + aboveHeight + radius * k.outer, radius };
  let y = disc.cy + radius * k.outer + gap;
  if (c.moonVignette === true) y += k.moonVignette(W / 2, y + moonR, moonR) + 4.2 * u;
  y = k.stack(head, W / 2, y, 'center');
  if (hasHeadline) {
    y += ruleGap;
    k.separator(W / 2, y, (c.rule ?? 'line') === 'star' || c.rule === 'paw' ? 16 * u : 6.4 * u);
  }
  k.stack(meta, W / 2, y, 'center');
  return [disc];
};

// ------------------------------------------------------------------ editorial

const editorial: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 9) * u);
  const title = k.titleLines(6 * u * style.title.scale, W - 2 * margin, { leading: 0.08 });
  const t = style.typography;
  const kickerText = k.upper([k.texts.place, k.texts.dateLine].filter((v) => v !== '').join('  ·  '));
  const header: Line[] = kickerText === '' ? [] : [{ text: kickerText, font: t.place.font, size: 1.28 * u, color: style.inkSoft, tracking: 0.24, gapBefore: 0 }];
  title.forEach((l, i) => header.push(i === 0 && header.length > 0 ? { ...l, gapBefore: 2.2 * u } : l));
  const headerBottom = k.stack(header, margin, margin, 'left');

  const dedication = k.dedicationLines(2.4 * u * t.dedication.scale, W * 0.5, 5, { gap: 0.7 * u, opacity: 0.86 });
  const data: Line[] = k.texts.coordinatesLine === '' ? [] : [{ text: k.texts.coordinatesLine, font: t.data.font, size: 1.3 * u, color: style.inkSoft, tracking: 0.04, gapBefore: 0 }];
  const footerHeight = Math.max(k.heightOf(dedication), k.heightOf(data));
  const footerTop = H - margin - footerHeight;
  k.stack(dedication, margin, footerTop + footerHeight - k.heightOf(dedication), 'left');
  k.stack(data, W - margin, footerTop + footerHeight - k.heightOf(data), 'right');

  const available = footerTop - headerBottom - 9 * u;
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, available / 2 / k.outer) * (style.composition.discScale ?? 1);
  return [{ cx: W / 2, cy: headerBottom + 4.5 * u + available / 2, radius }];
};

// ------------------------------------------------------------------ técnico

const technical: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, 8 * u);
  const title = k.titleLines(5.6 * u * style.title.scale, W * 0.62, { leading: 0.3 });
  const headerHeight = Math.max(k.heightOf(title), title[0]?.size ?? 0);
  k.stack(title, margin, margin, 'left');
  k.stack(
    [
      { text: k.lex.labels.chart, font: 'sans-500', size: 1.12 * u, color: style.ink, tracking: 0.26, gapBefore: 0 },
      { text: projectionLine(k.lex, k.projection.kind), font: 'mono-400', size: 1.02 * u, color: style.inkSoft, tracking: 0.1, gapBefore: 0.75 * u },
    ],
    W - margin,
    margin,
    'right',
  );
  const headerRule = margin + headerHeight + 2.4 * u;
  k.rule(margin, headerRule, W - margin, headerRule, { opacity: 0.7 });

  const cells = (
    [
      [k.lex.labels.place, k.texts.place],
      [k.lex.labels.dateTime, k.texts.dateLine],
      [k.lex.labels.coordinates, k.texts.coordinatesLine],
      [k.lex.labels.siderealTime, formatSiderealTime(k.sky.instant.localSiderealHours)],
    ] as const
  ).filter(([, value]) => value !== '');
  const footerRule = dataTable(k, cells, margin, H - margin);
  k.rule(margin, footerRule, W - margin, footerRule, { opacity: 0.7 });

  const dedication = k.dedicationLines(2.2 * u, W * 0.7, 3, { gap: 0.6 * u, opacity: 0.88 });
  const dedicationHeight = k.heightOf(dedication);
  const dedicationTop = footerRule - (dedicationHeight > 0 ? dedicationHeight + 2.6 * u : 0);
  k.stack(dedication, W / 2, dedicationTop, 'center');
  const top = headerRule + 4 * u;
  const bottom = dedicationTop - (dedicationHeight > 0 ? 3.4 * u : 4 * u);
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, (bottom - top) / 2 / k.outer);
  return [{ cx: W / 2, cy: (top + bottom) / 2, radius }];
};

/**
 * Ficha de datos con rótulo y valor, en una fila o en dos columnas si no entran con aire.
 * Se apoya sobre `bottom`; devuelve la coordenada de su borde superior menos el aire del filete.
 */
function dataTable(k: LayoutKit, cells: readonly (readonly [string, string])[], margin: number, bottom: number, opts: { valueFont?: 'mono-400' | 'serif-400' | 'sans-400'; columns?: number } = {}): number {
  const { W, u, style } = k;
  const valueFont = opts.valueFont ?? 'mono-400';
  const labelSize = 0.98 * u;
  const valueSize = valueFont === 'serif-400' ? 1.75 * u : valueFont === 'sans-400' ? 1.6 * u : 1.36 * u;
  const rowHeight = labelSize + 1.1 * u + valueSize;
  const natural = cells.map(([label, value]) => Math.max(k.fonts.measure(label, 'sans-500', labelSize, 0.22), k.fonts.measure(value, valueFont, valueSize)));
  const usable = W - 2 * margin;
  const minGap = 3 * u;
  const singleRow = opts.columns === undefined && natural.reduce((sum, w) => sum + w, 0) + minGap * (cells.length - 1) <= usable;
  const columns = singleRow ? cells.length : (opts.columns ?? 2);
  const rows = Math.ceil(cells.length / columns);
  const rowGap = 2 * u;
  const tableHeight = rows * rowHeight + (rows - 1) * rowGap;
  const tableTop = bottom - tableHeight;
  const spare = singleRow ? Math.max(0, usable - natural.reduce((sum, w) => sum + w, 0)) / Math.max(1, cells.length - 1) : 0;
  let cursor = margin;
  cells.forEach(([label, value], i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    if (column === 0) cursor = margin;
    const cellX = singleRow ? cursor : margin + column * (usable / columns);
    const top = tableTop + row * (rowHeight + rowGap);
    const maxWidth = singleRow ? usable : usable / columns - 2 * u;
    let fittedSize = valueSize;
    while (fittedSize > valueSize * 0.7 && k.fonts.measure(value, valueFont, fittedSize) > maxWidth) fittedSize *= 0.95;
    k.draw({ text: label, font: 'sans-500', size: labelSize, color: style.inkSoft, tracking: 0.22 }, cellX, top + labelSize * 0.78, 'left');
    k.draw({ text: value, font: valueFont, size: fittedSize, color: style.ink, maxWidth }, cellX, top + rowHeight - valueSize * 0.22, 'left');
    cursor += (natural[i] ?? 0) + spare;
  });
  return tableTop - 2.4 * u;
}

// ------------------------------------------------------------------ museo

/** Mucho passe-partout: el cielo es una obra chica dentro de una ventana, con su cédula. */
const museum: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const side = 14 * u;
  const windowW = W - 2 * side;
  const t = style.typography;
  // La columna de datos se achica si es muy ancha; la cédula usa lo que queda, con aire.
  const rightMax = windowW * 0.42;
  const right = k.metaLines(1.05 * u, 0.9 * u).map((l) => {
    const w = k.fonts.measure(l.text, l.font, l.size, l.tracking ?? 0);
    return w > rightMax ? { ...l, size: l.size * (rightMax / w) } : l;
  });
  const leftMax = windowW - k.widthOf(right) - 5 * u;
  const title = k.titleLines(3.3 * u * style.title.scale, Math.min(windowW * 0.62, leftMax), { leading: 0.1 });
  const dedication = k.dedicationLines(1.75 * u * t.dedication.scale, Math.min(windowW * 0.56, leftMax), 3, { gap: 0.4 * u, opacity: 0.8 });
  const left: Line[] = [...title];
  dedication.forEach((l, i) => left.push(i === 0 && left.length > 0 ? { ...l, gapBefore: 1.4 * u } : l));
  const captionHeight = Math.max(k.heightOf(left), k.heightOf(right));
  const windowTop = side;
  const captionGap = 4.5 * u;
  const windowH = Math.min(windowW * 1.12, H - windowTop - side * 0.9 - captionGap - captionHeight);
  const panel = style.composition.panel ?? (typeof style.disc === 'string' ? style.disc : style.disc.outer);
  k.under.push({ type: 'rect', x: side, y: windowTop, width: windowW, height: windowH, fill: panel });
  // Bisel del passe-partout: un filete claro y una sombra fina.
  const bevel = (offset: number, color: string, opacity: number, width: number): void => {
    const d = `M${n(side - offset)} ${n(windowTop - offset)}L${n(side + windowW + offset)} ${n(windowTop - offset)}L${n(side + windowW + offset)} ${n(windowTop + windowH + offset)}L${n(side - offset)} ${n(windowTop + windowH + offset)}Z`;
    k.decor.push({ type: 'path', d, stroke: color, strokeWidth: Math.max(0.08, width * k.lineScale), strokeOpacity: opacity });
  };
  bevel(0.35 * u, '#ffffff', 0.55, 0.5);
  bevel(0, style.ink, 0.22, 0.12);
  const captionTop = windowTop + windowH + captionGap;
  k.stack(left, side, captionTop, 'left');
  k.stack(right, side + windowW, captionTop, 'right');
  const radius = (Math.min(windowW, windowH) / 2 / k.outer) * (style.composition.discScale ?? 0.78);
  return [{ cx: W / 2, cy: windowTop + windowH / 2, radius }];
};

// ------------------------------------------------------------------ tipográfico

/** El título es protagonista: cuerpo enorme arriba, el cielo abajo, datos al pie. */
const typographic: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 7) * u);
  const title = k.titleLines(12 * u * style.title.scale, W - 2 * margin, { maxLines: 3, leading: -0.04, minScale: 0.5 });
  let y = k.stack(title, margin, margin, 'left');
  const dedication = k.dedicationLines(2.1 * u * style.typography.dedication.scale, W * 0.58, 3, { gap: 0.55 * u, opacity: 0.85 });
  if (dedication.length > 0) y = k.stack(dedication, margin, y + (title.length > 0 ? 2.6 * u : 0), 'left');
  const metaLeft = k.metaLines(1.2 * u, 0.9 * u, ['place', 'date']);
  const metaRight = k.metaLines(1.2 * u, 0.9 * u, ['data']);
  const footHeight = Math.max(k.heightOf(metaLeft), k.heightOf(metaRight));
  const footTop = H - margin - footHeight;
  k.stack(metaLeft, margin, footTop, 'left');
  k.stack(metaRight, W - margin, footTop + footHeight - k.heightOf(metaRight), 'right');
  k.rule(margin, footTop - 2.6 * u, W - margin, footTop - 2.6 * u, { width: 0.3, color: style.ink });
  const top = y + 4.5 * u;
  const bottom = footTop - 5.5 * u;
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, (bottom - top) / 2 / k.outer) * (style.composition.discScale ?? 1);
  const extent = radius * k.outer;
  const side = style.composition.side ?? 'right';
  const cx = side === 'right' ? W - margin - extent : W / 2;
  return [{ cx, cy: (top + bottom) / 2, radius }];
};

// ------------------------------------------------------------------ asimétrico

/** Disco grande contra un margen, datos en vertical sobre el otro y título abajo. */
const asymmetric: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 6.5) * u);
  const side = style.composition.side ?? 'left';
  const t = style.typography;
  const strip = 7 * u;
  const verticalSize = 1.15 * u;
  const verticalText = k.upper([k.texts.place, k.texts.dateLine, k.texts.coordinatesLine].filter((v) => v !== '').join('   ·   '));
  const title = k.titleLines(7.4 * u * style.title.scale, W - 2 * margin - strip, { leading: 0.02 });
  const dedication = k.dedicationLines(2.15 * u * t.dedication.scale, W * 0.56, 4, { gap: 0.55 * u, opacity: 0.85 });
  const block: Line[] = [...title];
  dedication.forEach((l, i) => block.push(i === 0 && block.length > 0 ? { ...l, gapBefore: 2.6 * u } : l));
  const blockHeight = k.heightOf(block);
  const maxByWidth = (W - 2 * margin - strip) / 2 / k.outer;
  const maxByHeight = (H - 2 * margin - blockHeight - 7 * u) / 2 / k.outer;
  const radius = Math.min(maxByWidth, maxByHeight);
  const extent = radius * k.outer;
  const cx = side === 'left' ? margin + extent : W - margin - extent;
  const cy = margin + extent;
  const textX = side === 'left' ? margin : W - margin;
  k.stack(block, textX, H - margin - blockHeight, side === 'left' ? 'left' : 'right');
  // Línea vertical de datos, de arriba hacia abajo, pegada al margen libre.
  const cap = k.fonts.capHeight(t.date.font) * verticalSize;
  const vx = side === 'left' ? W - margin - cap : margin + cap;
  const length = k.fonts.measure(verticalText, t.date.font, verticalSize, 0.28);
  const maxLength = 2 * extent;
  const size = length > maxLength ? verticalSize * (maxLength / length) : verticalSize;
  if (side === 'left') k.drawRotated({ text: verticalText, font: t.date.font, size, color: style.inkSoft, tracking: 0.28 }, vx, margin, 90);
  else k.drawRotated({ text: verticalText, font: t.date.font, size, color: style.inkSoft, tracking: 0.28 }, vx, margin + Math.min(length, maxLength), -90);
  const ruleX = side === 'left' ? vx - 2.2 * u : vx + 2.2 * u;
  k.rule(ruleX, margin, ruleX, margin + 2 * extent, { width: 0.16, opacity: 0.5 });
  return [{ cx, cy, radius }];
};

// ------------------------------------------------------------------ arquitectónico

/** Retícula: título, coordenadas en grande, el cielo dentro de un panel con marcas de registro y una ficha. */
const architectural: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 6.5) * u);
  const t = style.typography;
  const title = k.titleLines(4.6 * u * style.title.scale, W - 2 * margin, { leading: 0.06 });
  let y = k.stack(title, margin, margin, 'left');
  if (title.length > 0) y += 2.2 * u;
  k.rule(margin, y, W - margin, y, { width: 0.7, color: style.ink });
  const big: Line[] = k.texts.coordinatesLine === '' ? [] : [{ text: k.texts.coordinatesLine, font: t.data.font, size: 2.5 * u, color: style.ink, tracking: 0.02, gapBefore: 0 }];
  const bigWidth = k.widthOf(big);
  const fittedBig = bigWidth > W - 2 * margin ? big.map((l) => ({ ...l, size: l.size * ((W - 2 * margin) / bigWidth) })) : big;
  y = k.stack(fittedBig, margin, y + 2.2 * u, 'left');
  const date: Line[] = k.metaLines(1.35 * u, 0, ['date']);
  y = k.stack(date, margin, y + 1.3 * u, 'left');
  y += 3 * u;
  k.rule(margin, y, W - margin, y, { width: 0.16, opacity: 0.6 });

  const moon = k.sky.moon;
  const cells: (readonly [string, string])[] = [
    [k.lex.labels.place, k.texts.place],
    [k.lex.labels.moon, k.lex.moonPhases[moon.phaseName]],
  ];
  const dedication = k.dedicationLines(1.55 * u * t.dedication.scale, W - 2 * margin, 2, { gap: 0.45 * u, opacity: 0.85 });
  const dedicationHeight = k.heightOf(dedication);
  const tableBottom = H - margin - (dedicationHeight > 0 ? dedicationHeight + 2.4 * u : 0);
  const tableTop = dataTable(k, cells.filter(([, v]) => v !== ''), margin, tableBottom, { valueFont: 'sans-400', columns: 2 });
  k.stack(dedication, margin, H - margin - dedicationHeight, 'left');
  k.rule(margin, tableTop, W - margin, tableTop, { width: 0.7, color: style.ink });

  const panelTop = y + 3 * u;
  const panelBottom = tableTop - 3 * u;
  const size = Math.min(W - 2 * margin, panelBottom - panelTop);
  const px = (W - size) / 2;
  const py = panelTop + (panelBottom - panelTop - size) / 2;
  const mark = 2 * u;
  let d = `M${n(px)} ${n(py)}L${n(px + size)} ${n(py)}L${n(px + size)} ${n(py + size)}L${n(px)} ${n(py + size)}Z`;
  for (const [x, yy] of [
    [px, py],
    [px + size, py],
    [px, py + size],
    [px + size, py + size],
  ] as const) {
    d += `M${n(x - mark)} ${n(yy)}L${n(x + mark)} ${n(yy)}M${n(x)} ${n(yy - mark)}L${n(x)} ${n(yy + mark)}`;
  }
  k.decor.push({ type: 'path', d, stroke: style.ink, strokeWidth: Math.max(0.08, 0.14 * k.lineScale), strokeOpacity: 0.55 });
  if (style.composition.panel !== undefined) k.under.push({ type: 'rect', x: px, y: py, width: size, height: size, fill: style.composition.panel });
  const radius = (size / 2 / k.outer) * (style.composition.discScale ?? 0.9);
  return [{ cx: W / 2, cy: py + size / 2, radius }];
};

// ------------------------------------------------------------------ inmersivo

/** El cielo casi de borde a borde; los textos, chicos y en voz baja. */
const immersive: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 5) * u);
  const title = k.titleLines(4.6 * u * style.title.scale, W * 0.8);
  const block: Line[] = [...title];
  k.dedicationLines(2.2 * u * style.typography.dedication.scale, W * 0.62, 3, { gap: 0.6 * u, opacity: 0.8 }).forEach((l, i) =>
    block.push(i === 0 && block.length > 0 ? { ...l, gapBefore: 1.8 * u } : l),
  );
  const metaLine = k.upper([k.texts.place, k.texts.dateLine].filter((v) => v !== '').join('   ·   '));
  const meta: Line[] = metaLine === '' ? [] : [{ text: metaLine, font: style.typography.date.font, size: 1.12 * u, color: style.inkSoft, tracking: 0.26, gapBefore: block.length > 0 ? 3 * u : 0 }];
  const metaWidth = k.widthOf(meta);
  const fittedMeta = metaWidth > W - 2 * margin ? meta.map((l) => ({ ...l, size: l.size * ((W - 2 * margin) / metaWidth) })) : meta;
  const coords = k.metaLines(1.05 * u, 0, ['data']).map((l) => ({ ...l, gapBefore: 1 * u }));
  const all = [...block, ...fittedMeta, ...coords];
  const textHeight = k.heightOf(all);
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, (H - 2 * margin - textHeight - 5 * u) / 2 / k.outer);
  const extent = radius * k.outer;
  const cy = margin + extent;
  const free = H - margin - (cy + extent);
  k.stack(all, W / 2, cy + extent + (free - textHeight) * 0.42, 'center');
  return [{ cx: W / 2, cy, radius }];
};

// ------------------------------------------------------------------ medalla

/** El título abraza el disco en arco, como una medalla o un sello; lugar y fecha por debajo. */
const medallion: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 8) * u);
  const t = style.typography;
  const titleValue = k.cased(k.texts.title, style.title);
  const arcGap = 2.4 * u;
  const titleSize = 3.1 * u * style.title.scale;
  const lowerValue = k.upper([k.texts.place, k.texts.dateLine].filter((v) => v !== '').join('  ·  '));
  const lowerSize = 1.15 * u;
  const dedication = k.dedicationLines(2.2 * u * t.dedication.scale, W * 0.64, 3, { gap: 0.6 * u, opacity: 0.84 });
  const coords = k.metaLines(1.1 * u, 0, ['data']).map((l) => ({ ...l, gapBefore: dedication.length > 0 ? 2.4 * u : 0 }));
  const below = [...dedication, ...coords];
  const belowHeight = k.heightOf(below);
  // Un título largo va en dos arcos: se reserva más alto para la segunda línea.
  const estimateR = (W / 2 - margin) * 0.8;
  const twoLines = titleValue !== '' && k.fonts.measure(titleValue, style.title.font, titleSize * 0.72, style.title.tracking) / estimateR > (128 * Math.PI) / 180;
  const titleBand = twoLines ? titleSize * 1.9 : titleSize;
  const ring = (r: number): number => r * k.outer + arcGap + titleBand;
  const maxByWidth = (W / 2 - margin - arcGap - titleBand) / k.outer;
  const maxByHeight = ((H - 2 * margin - belowHeight - 5 * u) / 2 - arcGap - titleBand) / k.outer;
  const radius = Math.min(maxByWidth, maxByHeight) * (style.composition.discScale ?? 1);
  const half = ring(radius);
  const total = 2 * half + 5 * u + belowHeight;
  const cy = margin + (H - 2 * margin - total) * 0.45 + half;
  const arcR = radius * k.outer + arcGap;
  const maxSpan = (128 * Math.PI) / 180;
  const arcLine = (text: string, size: number, radius: number): boolean =>
    k.drawArc({ text, font: style.title.font, size, color: style.ink, tracking: style.title.tracking }, W / 2, cy, radius, 'top', maxSpan) !== null;
  const fitsArc = (text: string, size: number, radius: number): boolean =>
    k.fonts.measure(text, style.title.font, size, style.title.tracking) / radius <= maxSpan;
  let size = titleSize;
  while (titleValue !== '' && !fitsArc(titleValue, size, arcR) && size > titleSize * 0.72) size *= 0.95;
  if (titleValue === '') {
    // Sin título: el arco queda libre.
  } else if (fitsArc(titleValue, size, arcR)) {
    arcLine(titleValue, size, arcR);
  } else {
    // Títulos largos: dos arcos concéntricos, partidos en la palabra más cercana a la mitad.
    const words = titleValue.split(' ');
    let best = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i += 1) {
      const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    const first = words.slice(0, best).join(' ');
    const second = words.slice(best).join(' ');
    size = titleSize * 0.8;
    while ((!fitsArc(first, size, arcR + size * 1.15) || !fitsArc(second, size, arcR)) && size > titleSize * 0.45) size *= 0.95;
    if (!fitsArc(first, size, arcR + size * 1.15) || !fitsArc(second, size, arcR)) k.truncated.add('title');
    arcLine(first, size, arcR + size * 1.15);
    arcLine(second, size, arcR);
  }
  if (lowerValue !== '') {
    let s = lowerSize;
    while (k.drawArc({ text: lowerValue, font: t.date.font, size: s, color: style.inkSoft, tracking: 0.3 }, W / 2, cy, arcR + s * 0.78, 'bottom', (130 * Math.PI) / 180) === null && s > lowerSize * 0.5) s *= 0.92;
  }
  k.stack(below, W / 2, cy + half + 5 * u, 'center');
  return [{ cx: W / 2, cy, radius }];
};

// ------------------------------------------------------------------ cartela

/** Carta antigua: el cielo con rosa de rumbos y una cartela con el título al pie. */
const cartouche: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 9.5) * u);
  const t = style.typography;
  const boxW = W * 0.68;
  const pad = 2.6 * u;
  const title = k.titleLines(3.6 * u * style.title.scale, boxW - 2 * pad, { leading: 0.1 });
  const content: Line[] = [...title];
  k.dedicationLines(1.9 * u * t.dedication.scale, boxW - 2 * pad, 3, { gap: 0.45 * u, opacity: 0.86 }).forEach((l, i) =>
    content.push(i === 0 && content.length > 0 ? { ...l, gapBefore: 1.4 * u } : l),
  );
  k.metaLines(1.05 * u, 0.8 * u).forEach((l, i) => content.push({ ...(i === 0 && content.length > 0 ? { ...l, gapBefore: 2.2 * u } : l), maxWidth: boxW - 2 * pad }));
  const boxH = k.heightOf(content) + 2 * pad;
  const boxTop = H - margin - boxH;
  const x0 = (W - boxW) / 2;
  const x1 = x0 + boxW;
  const notch = 1.6 * u;
  const outline = (inset: number): string => {
    const a = x0 + inset;
    const b = x1 - inset;
    const c = boxTop + inset;
    const d = boxTop + boxH - inset;
    const m = notch;
    return (
      `M${n(a + m)} ${n(c)}L${n(b - m)} ${n(c)}A${n(m)} ${n(m)} 0 0 0 ${n(b)} ${n(c + m)}L${n(b)} ${n(d - m)}A${n(m)} ${n(m)} 0 0 0 ${n(b - m)} ${n(d)}` +
      `L${n(a + m)} ${n(d)}A${n(m)} ${n(m)} 0 0 0 ${n(a)} ${n(d - m)}L${n(a)} ${n(c + m)}A${n(m)} ${n(m)} 0 0 0 ${n(a + m)} ${n(c)}Z`
    );
  };
  k.decor.push({ type: 'path', d: outline(0), stroke: style.ink, strokeWidth: Math.max(0.08, 0.3 * k.lineScale), strokeOpacity: 0.8 });
  k.decor.push({ type: 'path', d: outline(0.7 * u), stroke: style.ink, strokeWidth: Math.max(0.08, 0.12 * k.lineScale), strokeOpacity: 0.6 });
  k.stack(content, W / 2, boxTop + pad, 'center');
  const top = margin + 1 * u;
  const bottom = boxTop - 4.5 * u;
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, (bottom - top) / 2 / k.outer);
  return [{ cx: W / 2, cy: (top + bottom) / 2, radius }];
};

// ------------------------------------------------------------------ anuncio

/** Para un nacimiento o un comienzo: el nombre arriba, el cielo y una ficha con la Luna de esa noche. */
const announcement: LayoutFn = (k) => {
  const { W, H, u, style } = k;
  const margin = frameMargin(k, (style.composition.margin ?? 8) * u);
  const t = style.typography;
  const title = k.titleLines(6.4 * u * style.title.scale, W - 2 * margin, { leading: 0.06 });
  const head: Line[] = [...title];
  k.dedicationLines(2.2 * u * t.dedication.scale, W * 0.66, 2, { gap: 0.5 * u, opacity: 0.84 }).forEach((l, i) =>
    head.push(i === 0 && head.length > 0 ? { ...l, gapBefore: 1.6 * u } : l),
  );
  const headBottom = k.stack(head, W / 2, margin, 'center');

  // Ficha de 2 × 2: lugar, fecha, Luna (con su fase dibujada) y coordenadas.
  const moon = k.sky.moon;
  const cells: (readonly [string, string])[] = [
    [k.lex.labels.place, k.texts.place],
    [k.lex.labels.date, k.texts.dateLine],
    [k.lex.labels.moon, k.lex.moonPhases[moon.phaseName]],
    [k.lex.labels.coordinates, k.texts.coordinatesLine],
  ];
  const usable = W - 2 * margin;
  const colW = usable / 2;
  const labelSize = 0.95 * u;
  const valueSize = 1.7 * u;
  const rowH = labelSize + 1 * u + valueSize;
  const rowGap = 2.6 * u;
  const tableH = 2 * rowH + rowGap;
  const tableTop = H - margin - tableH;
  const moonR = valueSize * 0.42;
  cells.forEach(([label, value], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = margin + col * colW + (col === 1 ? 3 * u : 0);
    const top = tableTop + row * (rowH + rowGap);
    k.draw({ text: label, font: 'sans-500', size: labelSize, color: style.inkSoft, tracking: 0.26 }, x, top + labelSize * 0.78, 'left');
    let vx = x;
    const baseline = top + rowH - valueSize * 0.22;
    if (label === k.lex.labels.moon) {
      k.moonVignette(x + moonR, baseline - valueSize * 0.33, moonR, { label: false });
      vx += moonR * 2 + 1 * u;
    }
    const maxW = colW - 4 * u - (vx - x);
    let size = valueSize;
    while (size > valueSize * 0.65 && k.fonts.measure(value, 'serif-400', size) > maxW) size *= 0.95;
    k.draw({ text: value, font: 'serif-400', size, color: style.ink }, vx, baseline, 'left');
  });
  k.rule(W / 2, tableTop, W / 2, tableTop + tableH, { width: 0.14, opacity: 0.45 });
  k.rule(margin, tableTop - 3 * u, W - margin, tableTop - 3 * u, { width: 0.14, opacity: 0.45 });
  const top = headBottom + (head.length > 0 ? 5 * u : 0);
  const bottom = tableTop - 6.5 * u;
  const radius = Math.min((W - 2 * margin) / 2 / k.outer, (bottom - top) / 2 / k.outer) * (style.composition.discScale ?? 1);
  return [{ cx: W / 2, cy: (top + bottom) / 2, radius }];
};

export const LAYOUTS: Readonly<Record<LayoutKind, LayoutFn>> = {
  centered,
  editorial,
  technical,
  museum,
  typographic,
  asymmetric,
  architectural,
  immersive,
  medallion,
  cartouche,
  announcement,
  heart,
  'pair-side': pairSide,
  'pair-stacked': pairStacked,
  'pair-overlap': pairOverlap,
  'pair-hearts': pairHearts,
  newborn: newbornLayout,
};
