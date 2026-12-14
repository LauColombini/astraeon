import { BODY_NAMES_ES, MOON_PHASE_NAMES_ES } from '../format.ts';
import type { DiscPlacement, Line, LayoutKit } from './kit.ts';
import { fitText } from './text.ts';

/** Planetas que se ven a simple vista: los únicos que nombra la ficha. */
const NAKED_EYE = new Set(['mercury', 'venus', 'mars', 'jupiter', 'saturn']);

interface Block {
  readonly height: number;
  /** Aire antes del bloque, mm. */
  readonly gap: number;
  readonly draw: (top: number) => void;
}

/**
 * Nacimiento: el cielo de la hora exacta y una ficha del bebé. El nombre (o el título, si no hay
 * nombre) es el protagonista tipográfico; la ficha lleva fecha, hora, peso y medida en una fila, y
 * lugar, Luna y planetas de ese momento en la siguiente (o todo en renglones, con `sheet: 'lines'`).
 * La Luna y los planetas salen del modelo del cielo: son datos del momento, no adornos.
 */
export function newbornLayout(k: LayoutKit): DiscPlacement[] {
  const { W, H, u, style } = k;
  const c = style.composition;
  const margin = style.frame === null ? (c.margin ?? 8.5) * u : Math.max((c.margin ?? 8.5) * u, (style.frame.inset + 4) * u);
  const width = W - 2 * margin;
  const nb = k.texts.newborn;
  const name = nb?.name ?? '';
  const headValue = k.cased(name !== '' ? name : k.texts.title, style.title);
  const overValue = name !== '' ? k.texts.title : '';
  const above = c.headline === 'above';

  // ------------------------------------------------------------ nombre, título y dedicatoria
  const head: Line[] = [];
  if (overValue !== '') {
    let size = 1.12 * u;
    const text = k.upper(overValue);
    while (size > 0.8 * u && k.fonts.measure(text, 'sans-400', size, 0.3) > width) size *= 0.95;
    head.push({ text, font: 'sans-400', size, color: style.inkSoft, tracking: 0.3, gapBefore: 0 });
  }
  if (headValue !== '') {
    const fitted = fitText(k.fonts, headValue, style.title.font, 7.6 * u * style.title.scale, width, 2, style.title.tracking, 0.55);
    if (fitted.truncated) k.truncated.add('title');
    fitted.lines.forEach((text, i) =>
      head.push({ text, font: style.title.font, size: fitted.size, color: style.ink, tracking: style.title.tracking, gapBefore: i === 0 ? (head.length > 0 ? 1.4 * u : 0) : fitted.size * 0.04 }),
    );
  }
  k.dedicationLines(2.05 * u * style.typography.dedication.scale, W * 0.64, 2, { gap: 0.5 * u, opacity: 0.84, color: style.inkSoft }).forEach((l, i) =>
    head.push(i === 0 && head.length > 0 ? { ...l, gapBefore: 1.5 * u } : l),
  );
  const headBlock: Block | null = head.length === 0 ? null : { height: k.heightOf(head), gap: 0, draw: (top) => void k.stack(head, W / 2, top, 'center') };

  // ------------------------------------------------------------ datos del momento
  const moon = k.sky.moon;
  const phase = MOON_PHASE_NAMES_ES[moon.phaseName];
  const planets = k.sky.planets.filter((p) => p.aboveHorizon && NAKED_EYE.has(p.id)).map((p) => BODY_NAMES_ES[p.id]);
  const date = nb?.date ?? k.texts.dateLine;
  const time = nb?.time ?? '';
  const weight = nb?.weight ?? '';
  const length = nb?.length ?? '';
  const coords = k.texts.coordinatesLine;

  const sheet: Block = c.sheet === 'lines' ? linesSheet() : gridSheet();

  function gridSheet(): Block {
    const labelSize = 0.92 * u;
    const valueSize = 1.72 * u;
    const rowH = labelSize + 1.05 * u + valueSize;
    const rowGap = 2.6 * u;
    const tableW = Math.min(width, 78 * u);
    const moonR = valueSize * 0.4;
    const rows: (readonly (readonly [string, string])[])[] = [
      ([['FECHA', date], ['HORA', time], ['PESO', weight], ['MEDIDA', length]] as const).filter(([, v]) => v !== ''),
      // Con la Luna como corona (`ornament: 'moon'`) la fase ya está sobre el cielo: no se repite.
      ([['LUGAR', k.texts.place], ['LUNA', c.ornament === 'moon' ? '' : phase], ['PLANETAS', planets.join(' · ')]] as const).filter(([, v]) => v !== ''),
    ].filter((r) => r.length > 0);
    const coordSize = 0.98 * u;
    const coordH = coords === '' ? 0 : 2.4 * u + coordSize;
    const height = rows.length * rowH + Math.max(0, rows.length - 1) * rowGap + coordH;
    return {
      height,
      gap: 0,
      draw: (top) => {
        const x0 = (W - tableW) / 2;
        rows.forEach((cells, r) => {
          const y = top + r * (rowH + rowGap);
          // Columnas al ancho de su contenido, con el aire sobrante repartido parejo.
          const natural = cells.map(([label, value]) =>
            Math.max(k.fonts.measure(label, 'sans-500', labelSize, 0.26), k.fonts.measure(value, 'serif-400', valueSize) + (label === 'LUNA' ? moonR * 2 + 0.9 * u : 0)) + 2.4 * u,
          );
          const sum = natural.reduce((a, b) => a + b, 0);
          const widths = sum >= tableW ? cells.map(() => tableW / cells.length) : natural.map((w) => w + (tableW - sum) / cells.length);
          const starts = widths.map((_, i) => x0 + widths.slice(0, i).reduce((a, b) => a + b, 0));
          cells.forEach(([label, value], i) => {
            const cellW = widths[i] ?? 0;
            const cellX = starts[i] ?? x0;
            const cx = cellX + cellW / 2;
            k.draw({ text: label, font: 'sans-500', size: labelSize, color: style.inkSoft, tracking: 0.26 }, cx, y + labelSize * 0.78, 'center');
            const glyph = label === 'LUNA' ? moonR * 2 + 0.9 * u : 0;
            const maxW = cellW - 2.4 * u - glyph;
            let size = valueSize;
            while (size > valueSize * 0.6 && k.fonts.measure(value, 'serif-400', size) > maxW) size *= 0.95;
            const textW = k.fonts.measure(value, 'serif-400', size);
            const baseline = y + rowH - valueSize * 0.22;
            const left = cx - (textW + glyph) / 2;
            if (glyph > 0) k.moonVignette(left + moonR, baseline - valueSize * 0.3, moonR, { label: false });
            k.draw({ text: value, font: 'serif-400', size, color: style.ink }, left + glyph, baseline, 'left');
            if (i > 0) k.rule(cellX, y + 0.2 * u, cellX, y + rowH, { color: style.inkSoft, width: 0.12, opacity: 0.5 });
          });
          if (r > 0) k.rule(x0 + tableW * 0.18, y - rowGap / 2, x0 + tableW * 0.82, y - rowGap / 2, { color: style.inkSoft, width: 0.12, opacity: 0.4 });
        });
        if (coords !== '') {
          const t = style.typography.data;
          k.draw({ text: k.cased(coords, t), font: t.font, size: coordSize, color: style.inkSoft, tracking: t.tracking, opacity: 0.85 }, W / 2, top + height - coordSize * 0.22, 'center');
        }
      },
    };
  }

  function linesSheet(): Block {
    const t = style.typography;
    const lines: Line[] = [];
    const push = (line: Omit<Line, 'gapBefore'>, gap: number): void => {
      if (line.text === '') return;
      let size = line.size;
      while (size > line.size * 0.6 && k.fonts.measure(line.text, line.font, size, line.tracking ?? 0) > width) size *= 0.95;
      lines.push({ ...line, size, gapBefore: lines.length === 0 ? 0 : gap });
    };
    push({ text: [date, time].filter((v) => v !== '').join('  ·  '), font: 'serif-400i', size: 2.2 * u, color: style.ink }, 0);
    push({ text: [weight, length].filter((v) => v !== '').join('   ·   '), font: 'serif-400', size: 1.75 * u, color: style.ink }, 1.1 * u);
    push({ text: k.cased(k.texts.place, t.place), font: t.place.font, size: 1.3 * u, color: style.ink, tracking: t.place.tracking }, 2.2 * u);
    const moonLineSize = 0.98 * u;
    const moonText = k.upper([phase, ...planets].join('  ·  '));
    const moonR = moonLineSize * 0.72;
    const moonGap = 1.6 * u;
    const coordSize = 0.98 * u;
    const coordLine: Line | null = coords === '' ? null : { text: k.cased(coords, t.data), font: t.data.font, size: coordSize, color: style.inkSoft, tracking: t.data.tracking, gapBefore: 1.2 * u };
    const height = k.heightOf(lines) + moonGap + moonLineSize + (coordLine === null ? 0 : coordLine.gapBefore + coordSize);
    return {
      height,
      gap: 0,
      draw: (top) => {
        let y = k.stack(lines, W / 2, top, 'center');
        y += moonGap;
        let size = moonLineSize;
        while (size > moonLineSize * 0.6 && k.fonts.measure(moonText, 'sans-500', size, 0.26) + moonR * 3 > width) size *= 0.95;
        const textW = k.fonts.measure(moonText, 'sans-500', size, 0.26);
        const left = W / 2 - (textW + moonR * 2 + 1 * u) / 2;
        const baseline = y + size * 0.78;
        k.moonVignette(left + moonR, baseline - size * 0.34, moonR, { label: false });
        k.draw({ text: moonText, font: 'sans-500', size, color: style.inkSoft, tracking: 0.26 }, left + moonR * 2 + 1 * u, baseline, 'left');
        if (coordLine !== null) k.stack([coordLine], W / 2, y + size, 'center');
      },
    };
  }

  // ------------------------------------------------------------ ornamento sobre el cielo
  const ornament = c.ornament ?? 'none';
  const starSize = 2.8 * u;
  const moonR = 2.5 * u;
  const ornamentBlock: Block | null =
    ornament === 'guide-star'
      ? { height: 2 * starSize, gap: 0, draw: (top) => { k.guideStar(W / 2, top + starSize, starSize); } }
      : ornament === 'moon'
        ? { height: 2 * moonR + 1.5 * u + 1.05 * u, gap: 0, draw: (top) => void k.moonVignette(W / 2, top + moonR, moonR, { labelGap: 1.5 * u }) }
        : null;

  // ------------------------------------------------------------ separador
  const rule = c.rule ?? 'none';
  const ruleGap = rule === 'none' ? 0 : 3.2 * u;
  const separator: Block | null = rule === 'none' ? null : { height: 0, gap: 0, draw: (top) => { k.separator(W / 2, top, rule === 'star' ? 16 * u : 7 * u); } };

  // ------------------------------------------------------------ orden vertical
  type Item = Block | 'disc';
  const order: { readonly item: Item; readonly gap: number }[] = [];
  const add = (item: Item | null, gap: number): void => {
    if (item !== null) order.push({ item, gap: order.length === 0 ? 0 : gap });
  };
  if (above) {
    add(headBlock, 0);
    add(ornamentBlock, 3.2 * u);
    add('disc', ornamentBlock === null ? 5 * u : 2.2 * u);
    add(sheet, 5.6 * u);
  } else {
    add(ornamentBlock, 0);
    add('disc', 2.6 * u);
    add(headBlock, 5.2 * u);
    add(separator, ruleGap);
    add(sheet, headBlock === null && separator === null ? 5.2 * u : ruleGap === 0 ? 3.4 * u : ruleGap);
  }
  const fixed = order.reduce((sum, o) => sum + o.gap + (o.item === 'disc' ? 0 : o.item.height), 0);
  const radius = Math.min(width / 2 / k.outer, (H - 2 * margin - fixed) / 2 / k.outer) * (c.discScale ?? 1);
  const total = fixed + 2 * radius * k.outer;
  let y = margin + (H - 2 * margin - total) * 0.45;
  let disc: DiscPlacement = { cx: W / 2, cy: H / 2, radius };
  for (const o of order) {
    y += o.gap;
    if (o.item === 'disc') {
      disc = { cx: W / 2, cy: y + radius * k.outer, radius };
      y += 2 * radius * k.outer;
    } else {
      o.item.draw(y);
      y += o.item.height;
    }
  }
  return [disc];
}
