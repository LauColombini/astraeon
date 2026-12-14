import { n } from '../path.ts';
import type { GroupNode, RadialGradient, Scene, SceneNode } from '../scene.ts';
import { renderSvg } from '../svg.ts';
import { engravePathData } from './export-svg.ts';
import { PIECE_HEART_TIP } from './piece.ts';
import { heartGeometry } from '../compose/shape.ts';
import type { JewelryDesign, JewelryFinish, JewelrySide, PieceGeometry } from './types.ts';

/**
 * Vista de la pieza: una SIMULACIÓN (no una foto) de la pieza con metal, reflejos
 * discretos y el grabado como modificación de la superficie. Es otra salida de la misma geometría
 * que se fabrica: el grupo `engrave` usa exactamente los mismos trazados que el archivo de
 * grabado (`engravePathData`), sin transformarlos; la pieza se ubica con una traslación del grupo.
 * Pura (navegador y Node): el configurador la puede correr en un worker, como el preview de Art.
 *
 * La argolla y la cadena son decorativas y externas (ADR 0020): sin un perfil físico con
 * perforación, se dibujan DETRÁS de la pieza, asomando por arriba del contorno, así que nunca tapan
 * ni desplazan el grabado. Con una perforación real (perfil físico), la argolla pasa por el agujero.
 */

interface MetalLook {
  readonly light: string;
  readonly mid: string;
  readonly dark: string;
  readonly edge: string;
  /** Color del grabado sobre ese acabado. */
  readonly engrave: string;
  readonly engraveOpacity: number;
}

/** Apariencia simulada por acabado. Ver docs/iteration-4/JEWELRY_RENDERING_ENGINE.md (preview). */
export const FINISH_LOOKS: Readonly<Record<JewelryFinish, MetalLook>> = {
  // Acero pulido: el marcado por recocido se ve oscuro.
  polished: { light: '#f4f5f7', mid: '#c3c8cf', dark: '#868c95', edge: '#ffffff', engrave: '#2a2d33', engraveOpacity: 0.9 },
  // Recubrimiento dorado: la ablación deja ver el acero, más claro y frío que el dorado (bajo contraste).
  'gold-tone-coating': { light: '#f7e6b8', mid: '#d9b56c', dark: '#a07c3e', edge: '#fff4d6', engrave: '#ecebe6', engraveOpacity: 0.95 },
  // Recubrimiento negro: la ablación deja ver el acero, claro sobre oscuro.
  'black-coating': { light: '#55585e', mid: '#2a2c31', dark: '#121316', edge: '#8a8d94', engrave: '#c9ccd2', engraveOpacity: 1 },
};

export interface JewelryPreviewOptions {
  readonly side?: JewelrySide | 'both';
  /** Color de fondo. Predeterminado: papel cálido claro. */
  readonly backdrop?: string;
  /** Dibuja la argolla y un tramo de cadena (decorativos, por fuera del grabado). Predeterminado: sí. */
  readonly bail?: boolean;
  /** Acabado a simular (por defecto, el del perfil). */
  readonly finish?: JewelryFinish;
  /** Barra de escala de 10 mm debajo de la pieza (vista "tamaño real"). */
  readonly scaleBar?: boolean;
  /** Prefijo de ids (varios previews en una página). */
  readonly idPrefix?: string;
}

const PIECE_HEART = heartGeometry(PIECE_HEART_TIP);

function outlinePath(piece: PieceGeometry, dx = 0, dy = 0): string {
  if (piece.shape === 'circle') {
    const r = piece.width / 2;
    const x = piece.width / 2 + dx;
    const y = piece.height / 2 + dy;
    return `M${n(x - r)} ${n(y)}A${n(r)} ${n(r)} 0 1 0 ${n(x + r)} ${n(y)}A${n(r)} ${n(r)} 0 1 0 ${n(x - r)} ${n(y)}Z`;
  }
  const b = PIECE_HEART.bounds;
  const R = piece.width / (b.right - b.left);
  return PIECE_HEART.path(piece.width / 2 + dx, -b.top * R + dy, R);
}

const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${n(cx)} ${n(cy - ry)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx)} ${n(cy + ry)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx)} ${n(cy - ry)}Z`;

/** Argolla (anillo de alambre) centrada en (hx, rcy) y cadena forzada hacia arriba. */
function bailNodes(look: MetalLook, hx: number, rcy: number, ringR: number): SceneNode[] {
  const nodes: SceneNode[] = [
    { type: 'circle', cx: hx, cy: rcy, r: ringR, stroke: look.dark, strokeWidth: 0.62 },
    { type: 'circle', cx: hx, cy: rcy, r: ringR, stroke: look.mid, strokeWidth: 0.42 },
    { type: 'circle', cx: hx - ringR * 0.25, cy: rcy - ringR * 0.3, r: ringR, stroke: look.light, strokeWidth: 0.12, strokeOpacity: 0.7 },
  ];
  // Cadena forzada: eslabones ovalados que alternan de frente y de canto.
  let y = rcy - ringR - 0.45;
  for (let k = 0; k < 10; k += 1) {
    const rx = k % 2 === 0 ? 0.38 : 0.11;
    nodes.push({ type: 'path', d: ellipse(hx, y, rx, 0.62), stroke: look.dark, strokeWidth: 0.2 });
    nodes.push({ type: 'path', d: ellipse(hx, y, rx, 0.62), stroke: look.mid, strokeWidth: 0.11 });
    y -= 0.95;
  }
  return nodes;
}

/** Punto más alto del contorno sobre el eje (el borde superior del círculo; la hendidura del corazón). */
function topOnAxis(piece: PieceGeometry): number {
  const cx = piece.width / 2;
  const near = piece.front.outline.filter((p) => Math.abs(p.x - cx) < piece.width * 0.05);
  return near.length === 0 ? 0 : Math.min(...near.map((p) => p.y));
}

function pieceNodes(design: JewelryDesign, side: JewelrySide, look: MetalLook, backdrop: string, prefix: string, withBail: boolean): { nodes: SceneNode[]; gradients: RadialGradient[] } {
  const piece = design.piece;
  const W = piece.width;
  const H = piece.height;
  const gradients: RadialGradient[] = [];
  const nodes: SceneNode[] = [];
  const id = (s: string): string => `${prefix}${side}-${s}`;
  const outline = outlinePath(piece);

  // Argolla decorativa sin perforación: detrás de la pieza, con su parte baja escondida tras el
  // borde superior. Se dibuja antes que el cuerpo, así que no puede tapar ni correr el grabado.
  if (withBail && piece.hole === null) {
    const ringR = Math.max(1.6, W * 0.075);
    nodes.push({ type: 'group', id: 'bail', children: bailNodes(look, W / 2, topOnAxis(piece) - ringR * 0.45, ringR) });
  }

  // Sombra suave: copias desplazadas de muy baja opacidad (sin filtros).
  for (const [k, o] of [
    [0.9, 0.05],
    [0.6, 0.06],
    [0.35, 0.08],
  ] as const) {
    nodes.push({ type: 'path', d: outlinePath(piece, k * 0.35, k * 0.8), fill: '#1b1712', fillOpacity: o });
  }

  // Cuerpo: gradiente radial con la luz arriba a la izquierda.
  gradients.push({
    id: id('body'),
    cx: W * 0.32,
    cy: H * 0.26,
    r: Math.max(W, H) * 1.05,
    stops: [
      { offset: 0, color: look.light, opacity: 1 },
      { offset: 0.42, color: look.mid, opacity: 1 },
      { offset: 0.78, color: look.dark, opacity: 1 },
      { offset: 1, color: look.mid, opacity: 1 },
    ],
  });
  nodes.push({ type: 'path', d: outline, fill: { gradient: id('body') } });

  // Reflejos discretos, recortados a la pieza.
  gradients.push({ id: id('spec'), cx: W * 0.3, cy: H * 0.22, r: W * 0.42, stops: [{ offset: 0, color: '#ffffff', opacity: 0.38 }, { offset: 1, color: '#ffffff', opacity: 0 }] });
  gradients.push({ id: id('spec2'), cx: W * 0.78, cy: H * 0.84, r: W * 0.3, stops: [{ offset: 0, color: '#ffffff', opacity: 0.12 }, { offset: 1, color: '#ffffff', opacity: 0 }] });
  nodes.push({
    type: 'group',
    id: 'reflections',
    clipPath: { d: outline },
    children: [
      { type: 'circle', cx: W * 0.3, cy: H * 0.22, r: W * 0.42, fill: { gradient: id('spec') } },
      { type: 'circle', cx: W * 0.78, cy: H * 0.84, r: W * 0.3, fill: { gradient: id('spec2') } },
    ],
  });

  // Bisel: filete claro en el borde y uno oscuro apenas adentro.
  nodes.push({ type: 'path', d: outline, stroke: look.edge, strokeWidth: 0.28, strokeOpacity: 0.55 });
  if (piece.shape === 'circle') {
    nodes.push({ type: 'circle', cx: W / 2, cy: H / 2, r: W / 2 - 0.32, stroke: look.dark, strokeWidth: 0.12, strokeOpacity: 0.35 });
  }

  // Grabado: exactamente los trazados del archivo de fabricación.
  const sheet = (side === 'front' ? design.front : design.back)?.sheet;
  const engraveNodes: SceneNode[] = (sheet?.engrave ?? []).map((el) => {
    const { d, paint, width } = engravePathData(el);
    return paint === 'fill'
      ? { type: 'path', d, fill: look.engrave, fillOpacity: look.engraveOpacity }
      : { type: 'path', d, stroke: look.engrave, strokeWidth: width, strokeOpacity: look.engraveOpacity, lineCap: 'round', lineJoin: 'round' };
  });
  nodes.push({ type: 'group', id: 'engrave', children: engraveNodes });

  // Agujero pasante (solo un perfil físico con perforación) y la argolla que pasa por él.
  if (piece.hole !== null) {
    const hx = side === 'front' ? piece.hole.cx : W - piece.hole.cx;
    const { cy, r } = piece.hole;
    nodes.push({ type: 'circle', cx: hx, cy, r, fill: backdrop });
    nodes.push({ type: 'circle', cx: hx, cy, r, stroke: look.dark, strokeWidth: 0.14, strokeOpacity: 0.8 });
    if (withBail) {
      const ringR = Math.max(1.6, r * 2.3);
      nodes.push({ type: 'group', id: 'bail', children: bailNodes(look, hx, cy - ringR + r * 0.55, ringR) });
    }
  }
  return { nodes, gradients };
}

/** Escena del preview (mm). Con `side: 'both'`, frente y reverso lado a lado. */
export function renderJewelryPreview(design: JewelryDesign, options: JewelryPreviewOptions = {}): Scene {
  const side = options.side ?? 'front';
  const backdrop = options.backdrop ?? '#f1ede6';
  const look = FINISH_LOOKS[options.finish ?? design.profile.finish];
  const prefix = options.idPrefix ?? 'j';
  const withBail = options.bail !== false;
  const piece = design.piece;
  const pad = piece.width * 0.28;
  const top = pad + (withBail ? piece.width * 0.32 : 0);
  const sides: JewelrySide[] = side === 'both' ? (design.back === null ? ['front'] : ['front', 'back']) : [side];
  const width = sides.length * piece.width + (sides.length + 1) * pad;
  const scaleBar = options.scaleBar === true;
  const height = piece.height + top + pad + (scaleBar ? 3 : 0);
  const gradients: RadialGradient[] = [];
  const nodes: SceneNode[] = [];
  sides.forEach((s, i) => {
    const built = pieceNodes(design, s, look, backdrop, prefix, withBail);
    // Los gradientes del SVG se resuelven en el espacio del elemento que los usa: dentro del grupo
    // trasladado, así que quedan en coordenadas locales de la pieza, igual que la geometría.
    const dx = pad + i * (piece.width + pad);
    gradients.push(...built.gradients);
    const group: GroupNode = { type: 'group', id: `piece-${s}`, translate: { x: dx, y: top }, children: built.nodes };
    nodes.push(group);
  });
  if (scaleBar) {
    // 10 mm exactos con marcas cada milímetro: referencia de tamaño real (sin rótulo; lo pone la interfaz).
    const y = top + piece.height + pad * 0.6;
    const x0 = width / 2 - 5;
    let d = `M${n(x0)} ${n(y)}L${n(x0 + 10)} ${n(y)}`;
    for (let k = 0; k <= 10; k += 1) d += `M${n(x0 + k)} ${n(y)}L${n(x0 + k)} ${n(y - (k % 5 === 0 ? 1 : 0.5))}`;
    nodes.push({ type: 'group', id: 'scale-10mm', children: [{ type: 'path', d, stroke: '#5b5650', strokeWidth: 0.12 }] });
  }
  const faces = sides.map((s) => (s === 'front' ? 'frente' : 'reverso')).join(' y ');
  return {
    width,
    height,
    bleed: 0,
    background: backdrop,
    gradients,
    nodes,
    title: `Simulación de ${design.profile.name} (${faces})`,
    description: `Visualización conceptual generada por computadora, no una fotografía. Renderer ${design.rendererVersion}, perfil ${design.profile.id} v${design.profile.version}.`,
  };
}

/** SVG del preview. */
export function renderJewelryPreviewSvg(design: JewelryDesign, options: JewelryPreviewOptions = {}): string {
  return renderSvg(renderJewelryPreview(design, options), { idPrefix: options.idPrefix ?? 'j' });
}
