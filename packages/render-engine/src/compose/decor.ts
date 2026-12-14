import { hashSeed, seededRandom } from '../color.ts';
import { circlePath, linePath, n } from '../path.ts';
import type { RadialGradient, SceneNode } from '../scene.ts';
import type { PosterStyle } from '../styles.ts';
import type { FrameSpec } from '../templates/types.ts';
import type { DiscPlacement } from './kit.ts';
import { shapeOutside } from './shape.ts';

/**
 * Fondo del papel y marco. Todo vectorial y determinista (la semilla sale del id del diseño):
 * el mismo diseño produce siempre la misma textura. Las texturas quedan fuera del disco —el
 * disco es opaco y se dibuja encima—, así nunca se confunden con estrellas.
 */
export function composeBackground(
  style: PosterStyle,
  W: number,
  H: number,
  bleed: number,
  discs: readonly DiscPlacement[],
  outer: number,
): { nodes: SceneNode[]; gradients: RadialGradient[] } {
  const u = W / 100;
  const lineScale = Math.min(1.5, Math.max(0.75, W / 400));
  const nodes: SceneNode[] = [];
  const gradients: RadialGradient[] = [];
  const random = seededRandom(hashSeed(style.id));
  const x0 = -bleed;
  const y0 = -bleed;
  const fullW = W + 2 * bleed;
  const fullH = H + 2 * bleed;
  const outsideTests = discs.map((d) =>
    d.shape === 'heart'
      ? ((test) => (x: number, y: number, pad: number) => test(x, y, d.radius * (outer - 1) + pad))(shapeOutside('heart', d.cx, d.cy, d.radius))
      : (x: number, y: number, pad: number) => Math.hypot(x - d.cx, y - d.cy) > d.radius * outer + pad,
  );
  const outsideDiscs = (x: number, y: number, pad: number): boolean => outsideTests.every((test) => test(x, y, pad));

  style.background.forEach((layer, index) => {
    const id = `bg${index}`;
    switch (layer.kind) {
      case 'vignette': {
        gradients.push({
          id,
          cx: W / 2,
          cy: H * 0.45,
          r: Math.hypot(W, H) * 0.62,
          stops: [
            { offset: 0, color: layer.inner, opacity: 1 },
            { offset: 1, color: layer.outer, opacity: 1 },
          ],
        });
        nodes.push({ type: 'rect', x: x0, y: y0, width: fullW, height: fullH, fill: { gradient: id } });
        return;
      }
      case 'glow': {
        const r = layer.radius * W;
        gradients.push({
          id,
          cx: layer.x * W,
          cy: layer.y * H,
          r,
          stops: [
            // Caída casi gaussiana: sin "codo" visible en el degradé.
            { offset: 0, color: layer.color, opacity: layer.opacity },
            { offset: 0.25, color: layer.color, opacity: layer.opacity * 0.72 },
            { offset: 0.5, color: layer.color, opacity: layer.opacity * 0.36 },
            { offset: 0.75, color: layer.color, opacity: layer.opacity * 0.11 },
            { offset: 1, color: layer.color, opacity: 0 },
          ],
        });
        nodes.push({ type: 'circle', cx: layer.x * W, cy: layer.y * H, r, fill: { gradient: id } });
        return;
      }
      case 'block': {
        const disc = discs[0];
        if (layer.anchor === 'disc' && disc !== undefined) {
          nodes.push({ type: 'rect', x: layer.x * W, y: disc.cy + layer.y * disc.radius, width: layer.width * W, height: layer.height * disc.radius, fill: layer.color });
        } else {
          nodes.push({ type: 'rect', x: layer.x * W, y: layer.y * H, width: layer.width * W, height: layer.height * H, fill: layer.color });
        }
        return;
      }
      case 'grain': {
        const count = Math.round(layer.density * 100 * (H / u));
        let d = '';
        for (let i = 0; i < count; i += 1) {
          const x = x0 + random() * fullW;
          const y = y0 + random() * fullH;
          const r = 0.09 + random() * 0.07 * lineScale;
          if (outsideDiscs(x, y, u * 1.2)) d += circlePath(x, y, r);
        }
        if (d !== '') nodes.push({ type: 'path', d, fill: layer.color, fillOpacity: layer.opacity });
        return;
      }
      case 'hatch': {
        const spacing = layer.spacing * u;
        const families = layer.cross ? [layer.angle, layer.angle + 90] : [layer.angle];
        let d = '';
        for (const angle of families) {
          const a = (angle * Math.PI) / 180;
          const dir = { x: Math.cos(a), y: Math.sin(a) };
          const normal = { x: -dir.y, y: dir.x };
          const half = Math.hypot(fullW, fullH) / 2;
          const cx = W / 2;
          const cy = H / 2;
          // Separación irregular: se lee como fibra o trama de tela, no como papel cuadriculado.
          for (let o = -half; o <= half; o += spacing * (0.55 + random() * 0.9)) {
            const px = cx + normal.x * o;
            const py = cy + normal.y * o;
            d += linePath(px - dir.x * half, py - dir.y * half, px + dir.x * half, py + dir.y * half);
          }
        }
        nodes.push({ type: 'path', d, stroke: layer.color, strokeWidth: Math.max(0.08, 0.09 * lineScale), strokeOpacity: layer.opacity });
        return;
      }
      case 'ripples': {
        for (const disc of discs) {
          let r = disc.radius * outer + u * 1.6;
          let step = u * 1.1;
          for (let i = 0; i < layer.count; i += 1) {
            nodes.push({
              type: 'circle',
              cx: disc.cx,
              cy: disc.cy,
              r,
              stroke: layer.color,
              strokeWidth: Math.max(0.08, 0.12 * lineScale),
              strokeOpacity: layer.opacity * (1 - i / (layer.count + 1)),
            });
            r += step;
            step *= layer.spread;
          }
        }
        return;
      }
      case 'rays': {
        for (const disc of discs) {
          let d = '';
          const r0 = disc.radius * outer + u * 1.2;
          for (let i = 0; i < layer.count; i += 1) {
            const a = (i / layer.count) * Math.PI * 2;
            const long = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.62 : 0.36;
            const r1 = r0 + layer.length * u * long;
            d += `M${n(disc.cx + Math.cos(a) * r0)} ${n(disc.cy + Math.sin(a) * r0)}L${n(disc.cx + Math.cos(a) * r1)} ${n(disc.cy + Math.sin(a) * r1)}`;
          }
          nodes.push({ type: 'path', d, stroke: layer.color, strokeWidth: Math.max(0.08, 0.1 * lineScale), strokeOpacity: layer.opacity, lineCap: 'round' });
        }
        return;
      }
    }
  });
  return { nodes, gradients };
}

/** Marco del póster: filete simple, doble o con esquinas ornamentales. */
export function composeFrame(frame: FrameSpec, W: number, H: number): SceneNode[] {
  const u = W / 100;
  const lineScale = Math.min(1.5, Math.max(0.75, W / 400));
  const inset = frame.inset * u;
  const rect = (i: number): string => `M${n(i)} ${n(i)}L${n(W - i)} ${n(i)}L${n(W - i)} ${n(H - i)}L${n(i)} ${n(H - i)}Z`;
  const stroke = (d: string, width: number, opacity = frame.opacity): SceneNode => ({
    type: 'path',
    d,
    stroke: frame.color,
    strokeWidth: Math.max(0.08, width * lineScale),
    strokeOpacity: opacity,
  });
  const nodes: SceneNode[] = [stroke(rect(inset), frame.kind === 'single' ? 0.18 : 0.36)];
  if (frame.kind === 'double' || frame.kind === 'ornate') nodes.push(stroke(rect(inset + u * 0.9), 0.14));
  if (frame.kind === 'ornate') {
    // Esquinas: cuarto de círculo cóncavo entre los dos filetes y un rombo pequeño.
    const s = u * 2.4;
    let d = '';
    let diamonds = '';
    for (const [sx, sy, ox, oy] of [
      [1, 1, inset, inset],
      [-1, 1, W - inset, inset],
      [1, -1, inset, H - inset],
      [-1, -1, W - inset, H - inset],
    ] as const) {
      const ix = ox + sx * u * 0.9;
      const iy = oy + sy * u * 0.9;
      d += `M${n(ix + sx * s)} ${n(iy)}A${n(s)} ${n(s)} 0 0 ${sx * sy > 0 ? 1 : 0} ${n(ix)} ${n(iy + sy * s)}`;
      const cx = ix + sx * s * 0.62;
      const cy = iy + sy * s * 0.62;
      const r = u * 0.45;
      diamonds += `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}Z`;
    }
    nodes.push(stroke(d, 0.14));
    nodes.push({ type: 'path', d: diamonds, fill: frame.color, fillOpacity: frame.opacity });
  }
  return nodes;
}
