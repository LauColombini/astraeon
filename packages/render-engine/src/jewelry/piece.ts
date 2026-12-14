import { heartGeometry } from '../compose/shape.ts';
import { circlePolygon, distanceToPolyline, insetPolygon, pointInPolygon, polygonArea, rectPolygon } from './geometry.ts';
import type { ForbiddenZone, ManufacturingProfile, PieceFace, PieceGeometry, Point, ZoneShape } from './types.ts';

/**
 * Punta del corazón de la pieza, en coordenadas de diseño (ancho 2). El póster usa 0,02 (casi en
 * punta); una pieza de metal necesita una punta redondeada: 0,09 da ~1,1 mm de radio en 25 mm.
 * Misma construcción geométrica del ADR 0017 (lóbulos en arco, flancos tangentes).
 */
export const PIECE_HEART_TIP = 0.09;
const PIECE_HEART = heartGeometry(PIECE_HEART_TIP);
/** Holgura del borde del cielo respecto del margen, mm (muestreo de los contornos). */
const EDGE_SLACK = 0.005;

/** Ancho del borde grabado del cielo según el perfil (nunca bajo la línea mínima). */
export function borderWidthFor(profile: ManufacturingProfile): number {
  return Math.max(profile.engraving.minLineWidth, 0.12);
}

function zonePolygon(shape: ZoneShape): Point[] {
  return shape.kind === 'circle' ? circlePolygon(shape.cx, shape.cy, shape.r, 72) : rectPolygon(shape.x, shape.y, shape.width, shape.height);
}

/** ¿El punto (x, y) está a menos de `clearance` mm de la zona (o adentro)? */
export function zoneHits(shape: ZoneShape, x: number, y: number, clearance: number): boolean {
  if (shape.kind === 'circle') return Math.hypot(x - shape.cx, y - shape.cy) < shape.r + clearance;
  const dx = Math.max(shape.x - x, 0, x - (shape.x + shape.width));
  const dy = Math.max(shape.y - y, 0, y - (shape.y + shape.height));
  return Math.hypot(dx, dy) < clearance || (dx === 0 && dy === 0);
}

/** Distancia de un punto al borde de la zona (negativa adentro). */
export function zoneDistance(shape: ZoneShape, x: number, y: number): number {
  if (shape.kind === 'circle') return Math.hypot(x - shape.cx, y - shape.cy) - shape.r;
  const dx = Math.max(shape.x - x, 0, x - (shape.x + shape.width));
  const dy = Math.max(shape.y - y, 0, y - (shape.y + shape.height));
  if (dx === 0 && dy === 0) return -Math.min(x - shape.x, shape.x + shape.width - x, y - shape.y, shape.y + shape.height - y);
  return Math.hypot(dx, dy);
}

export function zoneOutline(zone: ForbiddenZone): Point[] {
  return zonePolygon(zone.shape);
}

function mirrorZone(zone: ForbiddenZone, width: number): ForbiddenZone {
  const s = zone.shape;
  const shape: ZoneShape = s.kind === 'circle' ? { ...s, cx: width - s.cx } : { ...s, x: width - s.x - s.width };
  return { ...zone, shape };
}

const mirrorPoints = (points: readonly Point[], width: number): Point[] => [...points].reverse().map((p) => ({ x: width - p.x, y: p.y }));

/**
 * Resuelve la geometría de un perfil (ADR 0020):
 *  - composición artística: el cielo es concéntrico con la pieza y ocupa todo su contorno menos el
 *    margen estético (`composition.margin`). Depende solo de forma, tamaño y margen: ninguna
 *    argolla, perforación ni zona la desplaza o la achica;
 *  - máscara física: contorno contraído en el margen de seguridad, agujero de la argolla y zonas no
 *    grabables del perfil. El compositor omite o recorta lo que cae ahí, sin mover nada.
 * Todo en mm; nunca depende del cielo ni del nivel, así que la posición de cada estrella en una
 * pieza dada es siempre la misma.
 */
const pieceCache = new Map<string, PieceGeometry>();

export function buildPiece(profile: ManufacturingProfile): PieceGeometry {
  const key = JSON.stringify([profile.geometry, profile.composition.margin, profile.engraving.safetyMargin, profile.engraving.holeClearance, profile.engraving.minLineWidth]);
  const cached = pieceCache.get(key);
  if (cached !== undefined) return cached;
  const built = computePiece(profile);
  if (pieceCache.size > 64) pieceCache.clear();
  pieceCache.set(key, built);
  return built;
}

function computePiece(profile: ManufacturingProfile): PieceGeometry {
  const { shape, size, bail, extraZones } = profile.geometry;
  const { safetyMargin, holeClearance } = profile.engraving;
  const artMargin = profile.composition.margin;
  const borderWidth = borderWidthFor(profile);
  const half = borderWidth / 2;

  let width: number;
  let height: number;
  let center: Point;
  let outline: Point[];
  let skyRadius: number;
  let heartMask: Point[] = [];

  if (shape === 'circle') {
    const R = size / 2;
    width = size;
    height = size;
    center = { x: R, y: R };
    outline = circlePolygon(R, R, R, 360);
    // El borde del cielo (eje) a medio ancho del margen estético: su canto exterior queda en el
    // margen. 5 µm de holgura: el área grabable es un polígono de 360 lados, apenas adentro del círculo.
    skyRadius = R - artMargin - half - EDGE_SLACK;
  } else {
    const b = PIECE_HEART.bounds;
    const R = size / (b.right - b.left);
    width = size;
    height = (b.bottom - b.top) * R;
    // Centro del círculo mínimo envolvente del corazón: el cenit, como en Art (ADR 0017).
    center = { x: size / 2, y: -b.top * R };
    const c = center;
    outline = PIECE_HEART.unitPolygon.map((p) => ({ x: c.x + p.x * R, y: c.y + p.y * R }));
    // El cielo es la superficie artística (contorno contraído en el margen estético) contraída medio
    // borde más 20 µm: un corazón completo con margen parejo. Se contrae el MISMO polígono que la
    // superficie artística para que los muestreos queden anidados. Es una máscara sobre la proyección
    // centrada en el cenit (ADR 0017); el horizonte es el círculo que la inscribe.
    heartMask = insetPolygon(insetPolygon(outline, artMargin), half + 0.02);
    skyRadius = Math.max(...heartMask.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
  }
  // Redondeo a 1 µm (hacia abajo en el círculo, hacia arriba en el corazón para que el horizonte
  // inscriba la máscara): valor estable en JSON y en todos los runtimes.
  skyRadius = shape === 'circle' ? Math.floor(skyRadius * 1000) / 1000 : Math.ceil(skyRadius * 1000) / 1000;
  const skyCenter = center;
  const skyMask = shape === 'circle' ? circlePolygon(center.x, center.y, skyRadius, 360) : heartMask;

  // --- máscara física: perforación de la argolla y zonas no grabables (solo perfiles que las definen)
  let hole: PieceGeometry['hole'] = null;
  const zones: ForbiddenZone[] = [];
  if (bail.kind === 'hole') {
    const r = bail.diameter / 2;
    // Sobre el eje, lo más arriba posible a `edgeDistance` del borde exterior. En el círculo es
    // exacto; en el corazón (hendidura en V) se busca bajando de a 5 µm.
    let y = bail.edgeDistance + r;
    if (shape === 'heart') {
      for (let k = 0; k * 0.005 < center.y; k += 1) {
        y = Math.round(k * 5) / 1000;
        if (pointInPolygon(outline, center.x, y) && distanceToPolyline(outline, center.x, y, true) >= bail.edgeDistance + r) break;
      }
    }
    hole = { cx: center.x, cy: y, r };
    zones.push({ id: 'bail-hole', reason: 'bail', faces: ['front', 'back'], shape: { kind: 'circle', cx: center.x, cy: y, r: r + holeClearance } });
  } else if (bail.kind === 'soldered') {
    zones.push({ id: 'bail-solder', reason: 'bail', faces: ['back'], shape: { kind: 'rect', x: center.x - bail.width / 2, y: 0, width: bail.width, height: bail.backZoneHeight } });
  }
  // Una pieza física de corazón puede sumar acá su zona de la punta (investigación 7.2) como `extraZones`.
  zones.push(...extraZones);

  const inset = (margin: number): Point[] => (shape === 'circle' ? circlePolygon(center.x, center.y, size / 2 - margin, 360) : insetPolygon(outline, margin));
  const engraveArea = inset(safetyMargin);
  const artArea = artMargin === safetyMargin ? engraveArea : inset(artMargin);
  const front: PieceFace = { side: 'front', outline, artArea, engraveArea, zones: zones.filter((z) => z.faces.includes('front')) };
  // El reverso se ve desde atrás: la pieza gira sobre su eje vertical (lo de arriba sigue arriba).
  const back: PieceFace = {
    side: 'back',
    outline: mirrorPoints(outline, width),
    artArea: mirrorPoints(artArea, width),
    engraveArea: mirrorPoints(engraveArea, width),
    zones: zones.filter((z) => z.faces.includes('back')).map((z) => mirrorZone(z, width)),
  };

  return {
    shape,
    width,
    height,
    center,
    skyCenter,
    skyRadius,
    skyMask,
    borderWidth,
    hole,
    // El margen físico mayor que el estético también recorta (el borde del cielo caería fuera del área).
    masked: zones.length > 0 || safetyMargin > artMargin + 1e-9,
    front,
    back,
    engraveAreaMm2: Math.abs(polygonArea(engraveArea)),
  };
}

/** Contorno de la pieza como trazado exacto (para el preview): círculo o corazón con curvas. */
export function pieceOutlinePath(piece: PieceGeometry): string {
  if (piece.shape === 'circle') {
    const r = piece.width / 2;
    const { x, y } = piece.center;
    return `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
  }
  const b = PIECE_HEART.bounds;
  const R = piece.width / (b.right - b.left);
  // El corazón es simétrico: frente y reverso tienen el mismo contorno.
  return PIECE_HEART.path(piece.center.x, piece.center.y, R);
}

/** Trazado exacto del contorno del cielo (borde) para el preview. */
export function skyMaskPath(piece: PieceGeometry): string {
  if (piece.shape === 'circle') {
    const r = piece.skyRadius;
    const { x, y } = piece.skyCenter;
    return `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
  }
  // En el corazón la máscara es el contorno contraído (polígono muestreado).
  return `${piece.skyMask.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join('')}Z`;
}
