import type { Fill, Scene, SceneNode } from './scene.ts';

export interface SvgOptions {
  /** Incluye el sangrado en el lienzo (archivos de imprenta). Predeterminado: false. */
  readonly includeBleed?: boolean;
  /** Prefijo para los id internos (gradientes, recortes); evita choques al incrustar varios SVG en una página. */
  readonly idPrefix?: string;
}

const fmt = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
};

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Serializa la escena a SVG. Salida determinista: mismo modelo, mismos bytes.
 * El lienzo usa `viewBox` en mm y no declara unidades físicas en width/height (hay
 * rasterizadores que aplican la densidad dos veces si se usan mm).
 */
export function renderSvg(scene: Scene, options: SvgOptions = {}): string {
  const bleed = options.includeBleed === true ? scene.bleed : 0;
  const prefix = options.idPrefix ?? 'a';
  const width = scene.width + 2 * bleed;
  const height = scene.height + 2 * bleed;
  const out: string[] = [];
  let clipCount = 0;

  const paint = (fill: Fill): string => (typeof fill === 'string' ? fill : `url(#${prefix}-${fill.gradient})`);
  const opacity = (name: string, value: number | undefined): string =>
    value === undefined || value >= 1 ? '' : ` ${name}="${fmt(value)}"`;

  const emit = (node: SceneNode): void => {
    switch (node.type) {
      case 'rect':
        out.push(`<rect x="${fmt(node.x)}" y="${fmt(node.y)}" width="${fmt(node.width)}" height="${fmt(node.height)}" fill="${paint(node.fill)}"/>`);
        return;
      case 'circle': {
        const fill = node.fill === undefined ? 'none' : paint(node.fill);
        const stroke = node.stroke === undefined ? '' : ` stroke="${node.stroke}" stroke-width="${fmt(node.strokeWidth ?? 0.1)}"${opacity('stroke-opacity', node.strokeOpacity)}`;
        out.push(`<circle cx="${fmt(node.cx)}" cy="${fmt(node.cy)}" r="${fmt(node.r)}" fill="${fill}"${opacity('fill-opacity', node.fillOpacity)}${stroke}/>`);
        return;
      }
      case 'path': {
        let attrs = ` fill="${node.fill === undefined ? 'none' : paint(node.fill)}"${opacity('fill-opacity', node.fillOpacity)}`;
        if (node.fillRule === 'evenodd') attrs += ' fill-rule="evenodd"';
        if (node.stroke !== undefined) {
          attrs += ` stroke="${node.stroke}" stroke-width="${fmt(node.strokeWidth ?? 0.1)}"${opacity('stroke-opacity', node.strokeOpacity)}`;
          if (node.lineCap === 'round') attrs += ' stroke-linecap="round"';
          if (node.lineJoin === 'round') attrs += ' stroke-linejoin="round"';
          if (node.dash !== undefined) attrs += ` stroke-dasharray="${node.dash.map(fmt).join(' ')}"`;
        }
        out.push(`<path d="${node.d}"${attrs}/>`);
        return;
      }
      case 'group': {
        let attrs = node.id === undefined ? '' : ` data-layer="${escapeXml(node.id)}"`;
        if (node.translate !== undefined) attrs += ` transform="translate(${fmt(node.translate.x)} ${fmt(node.translate.y)})"`;
        if (node.clipCircle !== undefined) {
          clipCount += 1;
          const id = `${prefix}-clip${clipCount}`;
          out.push(`<clipPath id="${id}"><circle cx="${fmt(node.clipCircle.cx)}" cy="${fmt(node.clipCircle.cy)}" r="${fmt(node.clipCircle.r)}"/></clipPath>`);
          attrs += ` clip-path="url(#${id})"`;
        }
        if (node.clipPath !== undefined) {
          clipCount += 1;
          const id = `${prefix}-clip${clipCount}`;
          const rule = node.clipPath.rule === 'evenodd' ? ' clip-rule="evenodd"' : '';
          out.push(`<clipPath id="${id}"><path d="${node.clipPath.d}"${rule}/></clipPath>`);
          // Con los dos recortes, el trazado va en un grupo interior: los recortes se intersecan.
          if (node.clipCircle !== undefined) {
            out.push(`<g${attrs}>`, `<g clip-path="url(#${id})">`);
            node.children.forEach(emit);
            out.push('</g>', '</g>');
            return;
          }
          attrs += ` clip-path="url(#${id})"`;
        }
        out.push(`<g${attrs}>`);
        node.children.forEach(emit);
        out.push('</g>');
      }
    }
  };

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(-bleed)} ${fmt(-bleed)} ${fmt(width)} ${fmt(height)}" width="${fmt(width)}" height="${fmt(height)}" role="img" aria-labelledby="${prefix}-title ${prefix}-desc">`,
    `<title id="${prefix}-title">${escapeXml(scene.title)}</title>`,
    `<desc id="${prefix}-desc">${escapeXml(scene.description)}</desc>`,
  );
  if (scene.gradients.length > 0) {
    out.push('<defs>');
    for (const g of scene.gradients) {
      const stops = g.stops
        .map((s) => `<stop offset="${fmt(s.offset)}" stop-color="${s.color}"${s.opacity >= 1 ? '' : ` stop-opacity="${fmt(s.opacity)}"`}/>`)
        .join('');
      out.push(`<radialGradient id="${prefix}-${g.id}" gradientUnits="userSpaceOnUse" cx="${fmt(g.cx)}" cy="${fmt(g.cy)}" r="${fmt(g.r)}">${stops}</radialGradient>`);
    }
    out.push('</defs>');
  }
  out.push(`<rect x="${fmt(-scene.bleed)}" y="${fmt(-scene.bleed)}" width="${fmt(scene.width + 2 * scene.bleed)}" height="${fmt(scene.height + 2 * scene.bleed)}" fill="${scene.background}"/>`);
  scene.nodes.forEach(emit);
  out.push('</svg>');
  return out.join('\n');
}
