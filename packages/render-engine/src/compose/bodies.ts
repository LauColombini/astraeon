import type { SkyModel } from '@astraeon/astro-engine';
import { mix } from '../color.ts';
import type { FontLibrary } from '../fonts.ts';
import type { Lexicon } from '../lexicon.ts';
import { n } from '../path.ts';
import type { RadialGradient, SceneNode } from '../scene.ts';
import type { BodiesSpec } from '../templates/types.ts';

/**
 * Sol, Luna y planetas. Las posiciones vienen del modelo de cielo; los tamaños son
 * simbólicos y se documentan como tales (docs/iteration-2/CELESTIAL_OBJECTS.md): la Luna real
 * ocuparía entre 0,2 % y 0,5 % del radio del disco y los planetas serían puntos.
 */

export const VISIBLE_PLANETS: ReadonlySet<string> = new Set(['mercury', 'venus', 'mars', 'jupiter', 'saturn']);

/** Radio base de la Luna, en fracción de R (multiplicado por `moonScale`). */
export const MOON_RADIUS = 0.026;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

type PlanetId = 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn';
type SymbolId = PlanetId | 'sun' | 'moon';

/**
 * Símbolos astronómicos dibujados como trazos (las tipografías del póster no los traen).
 * Coordenadas en una caja de alto 1 centrada en el origen, y hacia abajo.
 */
function symbolPath(id: SymbolId, x: number, y: number, s: number): { stroke: string; fill: string } {
  const P = (px: number, py: number): string => `${n(x + px * s)} ${n(y + py * s)}`;
  const circle = (cx: number, cy: number, r: number): string =>
    `M${P(cx - r, cy)}A${n(r * s)} ${n(r * s)} 0 1 0 ${P(cx + r, cy)}A${n(r * s)} ${n(r * s)} 0 1 0 ${P(cx - r, cy)}Z`;
  switch (id) {
    case 'mercury':
      return {
        stroke: `M${P(-0.2, -0.47)}A${n(0.2 * s)} ${n(0.2 * s)} 0 0 0 ${P(0.2, -0.47)}${circle(0, -0.07, 0.2)}M${P(0, 0.13)}L${P(0, 0.5)}M${P(-0.15, 0.32)}L${P(0.15, 0.32)}`,
        fill: '',
      };
    case 'venus':
      return { stroke: `${circle(0, -0.2, 0.27)}M${P(0, 0.07)}L${P(0, 0.5)}M${P(-0.17, 0.3)}L${P(0.17, 0.3)}`, fill: '' };
    case 'mars':
      return { stroke: `${circle(-0.1, 0.12, 0.27)}M${P(0.091, -0.071)}L${P(0.38, -0.36)}M${P(0.13, -0.36)}L${P(0.38, -0.36)}L${P(0.38, -0.11)}`, fill: '' };
    case 'jupiter':
      return { stroke: `M${P(-0.3, -0.3)}C${P(-0.3, -0.52)} ${P(0.04, -0.52)} ${P(0.04, -0.28)}C${P(0.04, -0.08)} ${P(-0.16, 0.06)} ${P(-0.34, 0.17)}L${P(0.38, 0.17)}M${P(0.2, -0.44)}L${P(0.2, 0.5)}`, fill: '' };
    case 'saturn':
      return {
        stroke: `M${P(-0.2, -0.5)}L${P(-0.2, 0.3)}M${P(-0.36, -0.32)}L${P(-0.02, -0.32)}M${P(-0.2, 0.02)}C${P(-0.2, -0.22)} ${P(0.28, -0.22)} ${P(0.28, 0.02)}C${P(0.28, 0.2)} ${P(0.08, 0.26)} ${P(0.08, 0.4)}C${P(0.08, 0.5)} ${P(0.2, 0.52)} ${P(0.28, 0.44)}`,
        fill: '',
      };
    case 'sun':
      return { stroke: circle(0, 0, 0.4), fill: circle(0, 0, 0.08) };
    case 'moon':
      return { stroke: `M${P(0.1, -0.42)}A${n(0.42 * s)} ${n(0.42 * s)} 0 1 0 ${P(0.1, 0.42)}A${n(0.34 * s)} ${n(0.34 * s)} 0 0 1 ${P(0.1, -0.42)}Z`, fill: '' };
  }
}

export interface MoonGlyphOptions {
  readonly center: Point;
  readonly r: number;
  /** Ángulo (rad, en la página) hacia donde mira el limbo iluminado. */
  readonly towardSun: number;
  readonly illuminated: number;
  readonly spec: BodiesSpec;
  /** Color del fondo sobre el que se dibuja (para el halo y la sombra). */
  readonly ground: string;
  readonly lineScale: number;
  /** Prefijo único para los gradientes de esta Luna. */
  readonly gradientId: string;
}

/**
 * Luna vectorial con su fase: disco en sombra, porción iluminada limitada por el limbo
 * (semicírculo hacia el Sol) y el terminador (semielipse de semieje r·|1 − 2k|).
 */
export function moonGlyph(o: MoonGlyphOptions): { nodes: SceneNode[]; gradients: RadialGradient[] } {
  const { center, r, spec, lineScale } = o;
  const k = Math.min(1, Math.max(0, o.illuminated));
  const cos = Math.cos(o.towardSun);
  const sin = Math.sin(o.towardSun);
  // Ejes locales: x hacia el Sol, y perpendicular. Extremos del terminador en ±y.
  const top = { x: center.x + sin * r, y: center.y - cos * r };
  const bottom = { x: center.x - sin * r, y: center.y + cos * r };
  const rx = Math.max(r * Math.abs(1 - 2 * k), 0.001);
  const rotation = (o.towardSun * 180) / Math.PI;
  const lit =
    `M${n(top.x)} ${n(top.y)}A${n(r)} ${n(r)} 0 0 1 ${n(bottom.x)} ${n(bottom.y)}` +
    `A${n(rx)} ${n(r)} ${n(rotation)} 0 ${k > 0.5 ? 1 : 0} ${n(top.x)} ${n(top.y)}Z`;

  const nodes: SceneNode[] = [];
  const gradients: RadialGradient[] = [];
  const detailed = spec.treatment === 'detailed';
  const darkGround = isDarkHex(o.ground);

  if (detailed && darkGround && k > 0.004) {
    const id = `${o.gradientId}-halo`;
    const hr = r * 2.7;
    gradients.push({
      id,
      cx: center.x,
      cy: center.y,
      r: hr,
      stops: [
        { offset: 0.3, color: spec.moonLight, opacity: 0.2 * (0.35 + 0.65 * k) },
        { offset: 0.55, color: spec.moonLight, opacity: 0.06 * (0.35 + 0.65 * k) },
        { offset: 1, color: spec.moonLight, opacity: 0 },
      ],
    });
    nodes.push({ type: 'circle', cx: center.x, cy: center.y, r: hr, fill: { gradient: id } });
  }

  // Luz cenicienta: en las fases finas la parte oscura se aclara apenas, como se ve a simple vista.
  const earthshine = detailed && k < 0.5 ? 0.16 * (1 - 2 * k) : 0;
  nodes.push({ type: 'circle', cx: center.x, cy: center.y, r, fill: mix(spec.moonShadow, spec.moonLight, earthshine) });

  if (k > 0.004) {
    if (detailed) {
      // Oscurecimiento suave hacia el limbo: da volumen sin texturas inventadas.
      const id = `${o.gradientId}-lit`;
      gradients.push({
        id,
        cx: center.x,
        cy: center.y,
        r,
        stops: [
          { offset: 0, color: spec.moonLight, opacity: 1 },
          { offset: 0.7, color: spec.moonLight, opacity: 1 },
          { offset: 1, color: mix(spec.moonLight, spec.moonShadow, 0.16), opacity: 1 },
        ],
      });
      nodes.push({ type: 'path', d: lit, fill: { gradient: id } });
    } else {
      nodes.push({ type: 'path', d: lit, fill: spec.moonLight });
    }
  }
  nodes.push({
    type: 'circle',
    cx: center.x,
    cy: center.y,
    r,
    stroke: darkGround ? spec.moonLight : spec.moonShadow,
    strokeWidth: Math.max(0.08, 0.12 * lineScale),
    strokeOpacity: darkGround ? 0.55 : 0.85,
  });
  return { nodes, gradients };
}

function isDarkHex(hex: string): boolean {
  const v = Number.parseInt(hex.slice(1), 16);
  const r = (v >> 16) & 255;
  const g = (v >> 8) & 255;
  const b = v & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

export interface BodiesContext {
  readonly names: Lexicon['bodies'];
  readonly sky: SkyModel;
  readonly spec: BodiesSpec;
  readonly fonts: FontLibrary;
  readonly R: number;
  readonly lineScale: number;
  readonly project: (p: { readonly altitude: number; readonly azimuth: number }) => Point;
  /** Color del disco en un punto (para el halo de los rótulos y la sombra de la Luna). */
  readonly groundAt: (p: Point) => string;
  /** ¿La caja entra en el disco sin chocar con otra? */
  readonly fits: (box: Box) => boolean;
  readonly reserve: (box: Box) => void;
  readonly missing: Set<string>;
  /** Prefijo de los id de gradiente. */
  readonly idPrefix: string;
  /** Planetas y Sol (predeterminado: sí). */
  readonly planets?: boolean;
  /** Luna (predeterminado: sí). */
  readonly moon?: boolean;
}

export interface BodiesResult {
  readonly symbols: SceneNode[];
  readonly labels: SceneNode[];
  readonly gradients: RadialGradient[];
}

/** Tamaño de un planeta según su brillo: Venus y Júpiter dominan, Marte y Saturno quedan cerca del mínimo. */
export function planetRadius(magnitude: number, R: number): number {
  const s = Math.min(1, Math.max(0, (1.5 - magnitude) / 6));
  return R * (0.0034 + 0.0034 * s);
}

export function composeBodies(ctx: BodiesContext): BodiesResult {
  const { sky, spec, fonts, R, lineScale } = ctx;
  const symbols: SceneNode[] = [];
  const labels: SceneNode[] = [];
  const gradients: RadialGradient[] = [];
  const labelSize = R * (spec.labelUppercase ? 0.0128 : 0.0175);
  const symbolSize = R * 0.025;
  const hairline = Math.max(0.08, 0.12 * lineScale);

  /** Rótulo con halo del color del fondo: se lee aunque pase sobre estrellas o líneas. */
  const placeLabel = (text: string, symbol: SymbolId | null, at: Point, clearance: number): void => {
    const value = spec.labelUppercase ? text.toLocaleUpperCase('es') : text;
    const showText = spec.label === 'name' || spec.label === 'symbol-name' || symbol === null;
    const showSymbol = symbol !== null && (spec.label === 'symbol' || spec.label === 'symbol-name');
    if (spec.label === 'none') return;
    const textWidth = showText ? fonts.measure(value, spec.labelFont, labelSize, spec.labelTracking) : 0;
    const symbolWidth = showSymbol ? symbolSize * 0.85 : 0;
    const gap = showText && showSymbol ? labelSize * 0.55 : 0;
    const width = textWidth + symbolWidth + gap;
    const height = Math.max(showText ? labelSize * 1.05 : 0, showSymbol ? symbolSize : 0);
    const pad = labelSize * 0.3;
    const candidates: readonly Point[] = [
      { x: at.x - width / 2, y: at.y + clearance + pad },
      { x: at.x + clearance + pad, y: at.y - height / 2 },
      { x: at.x - width / 2, y: at.y - clearance - pad - height },
      { x: at.x - clearance - pad - width, y: at.y - height / 2 },
    ];
    for (const c of candidates) {
      const box: Box = { x0: c.x - pad * 0.5, y0: c.y - pad * 0.3, x1: c.x + width + pad * 0.5, y1: c.y + height + pad * 0.3 };
      if (!ctx.fits(box)) continue;
      ctx.reserve(box);
      const ground = ctx.groundAt({ x: c.x + width / 2, y: c.y + height / 2 });
      const mid = c.y + height / 2;
      let cursor = c.x;
      if (showSymbol) {
        const g = symbolPath(symbol, cursor + symbolWidth / 2, mid, symbolSize * 0.85);
        const sw = Math.max(0.08, symbolSize * 0.075);
        labels.push({ type: 'path', d: g.stroke, stroke: ground, strokeWidth: sw + labelSize * 0.32, strokeOpacity: 0.9, lineCap: 'round', lineJoin: 'round' });
        labels.push({ type: 'path', d: g.stroke, stroke: spec.color, strokeWidth: sw, lineCap: 'round', lineJoin: 'round' });
        if (g.fill !== '') labels.push({ type: 'path', d: g.fill, fill: spec.color });
        cursor += symbolWidth + gap;
      }
      if (showText) {
        const baseline = mid + fonts.capHeight(spec.labelFont) * labelSize * 0.5;
        const run = fonts.layout(value, spec.labelFont, labelSize, cursor, baseline, { tracking: spec.labelTracking });
        run.missing.forEach((m) => ctx.missing.add(m));
        labels.push({ type: 'path', d: run.d, stroke: ground, strokeWidth: Math.max(0.08, labelSize * 0.3), strokeOpacity: 0.9, lineJoin: 'round' });
        labels.push({ type: 'path', d: run.d, fill: spec.color });
      }
      return;
    }
  };

  const showPlanets = ctx.planets !== false;
  for (const planet of sky.planets) {
    if (!showPlanets || !planet.aboveHorizon || !VISIBLE_PLANETS.has(planet.id)) continue;
    const id = planet.id as PlanetId;
    const p = ctx.project(planet);
    const typographic = spec.treatment === 'typographic';
    const r = typographic ? planetRadius(planet.magnitude, R) * 0.85 : planetRadius(planet.magnitude, R);
    const ring = r + R * (typographic ? 0.0036 : 0.0045);
    const ground = ctx.groundAt(p);
    if (spec.treatment === 'detailed' && isDarkHex(ground)) {
      const gid = `${ctx.idPrefix}planet-${id}`;
      gradients.push({
        id: gid,
        cx: p.x,
        cy: p.y,
        r: ring * 1.9,
        stops: [
          { offset: 0.25, color: spec.color, opacity: 0.22 },
          { offset: 1, color: spec.color, opacity: 0 },
        ],
      });
      symbols.push({ type: 'circle', cx: p.x, cy: p.y, r: ring * 1.9, fill: { gradient: gid } });
    }
    // Separación del color del fondo entre el punto y el anillo: el planeta no se confunde con una estrella.
    symbols.push({ type: 'circle', cx: p.x, cy: p.y, r: Math.max(0.09, r + R * 0.0016), fill: ground });
    symbols.push({ type: 'circle', cx: p.x, cy: p.y, r: Math.max(0.09, r), fill: spec.color });
    symbols.push({ type: 'circle', cx: p.x, cy: p.y, r: ring, stroke: spec.color, strokeWidth: hairline, strokeOpacity: typographic ? 0.7 : 0.9 });
    ctx.reserve({ x0: p.x - ring, y0: p.y - ring, x1: p.x + ring, y1: p.y + ring });
    placeLabel(ctx.names[id], id, p, ring);
  }

  if (showPlanets && sky.sun.aboveHorizon) {
    const p = ctx.project(sky.sun);
    const r = R * 0.017;
    symbols.push(
      { type: 'circle', cx: p.x, cy: p.y, r, fill: ctx.groundAt(p), stroke: spec.color, strokeWidth: Math.max(0.08, 0.2 * lineScale) },
      { type: 'circle', cx: p.x, cy: p.y, r: Math.max(0.09, r * 0.2), fill: spec.color },
    );
    if (spec.treatment === 'detailed') {
      let rays = '';
      for (let i = 0; i < 12; i += 1) {
        const a = (i * Math.PI) / 6;
        rays += `M${n(p.x + Math.cos(a) * r * 1.35)} ${n(p.y + Math.sin(a) * r * 1.35)}L${n(p.x + Math.cos(a) * r * (i % 2 === 0 ? 1.85 : 1.6))} ${n(p.y + Math.sin(a) * r * (i % 2 === 0 ? 1.85 : 1.6))}`;
      }
      symbols.push({ type: 'path', d: rays, stroke: spec.color, strokeWidth: hairline, lineCap: 'round' });
    }
    const extent = spec.treatment === 'detailed' ? r * 1.85 : r;
    ctx.reserve({ x0: p.x - extent, y0: p.y - extent, x1: p.x + extent, y1: p.y + extent });
    placeLabel(ctx.names.sun, null, p, extent);
  }

  if (ctx.moon !== false && sky.moon.aboveHorizon) {
    const p = ctx.project(sky.moon);
    const r = R * MOON_RADIUS * spec.moonScale;
    const toward = ctx.project(sky.moon.towardSun);
    const glyph = moonGlyph({
      center: p,
      r,
      towardSun: Math.atan2(toward.y - p.y, toward.x - p.x),
      illuminated: sky.moon.illuminatedFraction,
      spec,
      ground: ctx.groundAt(p),
      lineScale,
      gradientId: `${ctx.idPrefix}moon`,
    });
    symbols.push(...glyph.nodes);
    gradients.push(...glyph.gradients);
    ctx.reserve({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
    placeLabel(ctx.names.moon, null, p, r);
  }

  return { symbols, labels, gradients };
}

