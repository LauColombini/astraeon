import type { FontLibrary } from '../fonts.ts';
import { circlePolygon } from './geometry.ts';
import { DETAIL_LEVELS, listDetailLevels } from './levels.ts';
import { buildPiece, zoneOutline } from './piece.ts';
import { ENGRAVING_RENDERER_VERSION } from './profiles.ts';
import { composeSkyFace } from './sky-face.ts';
import { composeTextFace } from './text-face.ts';
import type {
  EngraveElement,
  FabricationSheet,
  EngravingDesign,
  EngravingFaceDesign,
  EngravingInput,
  EngravingIssue,
  EngravingSide,
  ManufacturingProfile,
  PieceGeometry,
  ReferenceElement,
} from './types.ts';

/** Revisión estructural de un perfil (valores positivos, mínimos ≤ máximos, listas no vacías). */
export function checkManufacturingProfile(profile: ManufacturingProfile): EngravingIssue[] {
  const issues: EngravingIssue[] = [];
  const bad = (message: string): void => {
    issues.push({ code: 'INVALID_PROFILE', severity: 'error', message });
  };
  const e = profile.engraving;
  const positive: readonly (readonly [string, number])[] = [
    ['geometry.size', profile.geometry.size],
    ['engraving.minDotDiameter', e.minDotDiameter],
    ['engraving.maxDotDiameter', e.maxDotDiameter],
    ['engraving.minLineWidth', e.minLineWidth],
    ['engraving.minSpacing', e.minSpacing],
    ['engraving.minSegmentLength', e.minSegmentLength],
    ['engraving.minTextHeight', e.minTextHeight],
    ['engraving.maxCoverage', e.maxCoverage],
    ['engraving.maxLocalCoverage', e.maxLocalCoverage],
    ['engraving.maxFeaturesPerCm2', e.maxFeaturesPerCm2],
    ['engraving.dotSteps', e.dotSteps],
  ];
  for (const [name, value] of positive) if (!Number.isFinite(value) || value <= 0) bad(`${name} debe ser un número positivo.`);
  if (!Number.isFinite(e.safetyMargin) || e.safetyMargin < 0) bad('engraving.safetyMargin no puede ser negativo.');
  if (!Number.isFinite(e.holeClearance) || e.holeClearance < 0) bad('engraving.holeClearance no puede ser negativo.');
  const margin = profile.composition.margin;
  if (!Number.isFinite(margin) || margin < 0 || margin >= profile.geometry.size / 4) bad('composition.margin tiene que estar entre 0 y un cuarto del tamaño.');
  if (profile.basis === 'conceptual' && (profile.geometry.bail.kind !== 'none' || profile.geometry.extraZones.length > 0) && profile.offered) {
    bad('Un perfil conceptual que se ofrece no define perforaciones ni zonas: eso es de un perfil físico validado.');
  }
  if (Number.isFinite(margin) && margin < e.safetyMargin - 1e-9) {
    issues.push({ code: 'INVALID_PROFILE', severity: 'warning', message: 'El margen estético es menor que el margen físico: el borde del cielo y lo que quede afuera del área grabable se recortan.' });
  }
  if (e.maxDotDiameter < e.minDotDiameter) bad('El punto máximo es menor que el mínimo.');
  if (e.maxCoverage > 1 || e.maxLocalCoverage > 1) bad('La cobertura es una fracción entre 0 y 1.');
  if (!Number.isInteger(profile.version) || profile.version < 1) bad('La versión del perfil es un entero ≥ 1.');
  if (profile.id.trim() === '') bad('El perfil no tiene id.');
  if (profile.textFonts.length === 0) bad('El perfil no admite ninguna tipografía.');
  if (profile.detailLevels.length === 0) bad('El perfil no admite ningún nivel de detalle.');
  if (!profile.formats.includes('svg')) bad('El perfil tiene que admitir SVG (formato de fabricación v1).');
  for (const level of profile.detailLevels) if (!DETAIL_LEVELS.some((l) => l.id === level)) bad(`Nivel desconocido: ${level}`);
  const bail = profile.geometry.bail;
  if (bail.kind === 'hole' && (bail.diameter <= 0 || bail.edgeDistance < 0)) bad('El agujero de la argolla tiene medidas inválidas.');
  if (bail.kind === 'hole' && bail.diameter + bail.edgeDistance + e.holeClearance >= profile.geometry.size / 2) bad('El agujero no deja lugar para el grabado.');
  return issues;
}

/** Geometría de referencia de una cara: NO se graba. */
function referenceFor(piece: PieceGeometry, side: EngravingSide, fonts: FontLibrary, english: boolean): ReferenceElement[] {
  const face = side === 'front' ? piece.front : piece.back;
  const out: ReferenceElement[] = [
    { role: 'outline', points: face.outline, closed: true },
    { role: 'engrave-area', points: face.engraveArea, closed: true },
    ...face.zones.map((z) => ({ role: 'forbidden' as const, points: zoneOutline(z), closed: true })),
  ];
  if (piece.hole !== null) {
    const hx = side === 'front' ? piece.hole.cx : piece.width - piece.hole.cx;
    out.push({ role: 'hole', points: circlePolygon(hx, piece.hole.cy, piece.hole.r, 72), closed: true });
  }
  // Cruz en el centro de la caja de la pieza (alineación con el puntero del láser).
  const cx = piece.width / 2;
  const cy = piece.height / 2;
  const arm = Math.min(1.5, piece.width * 0.05);
  out.push({ role: 'center', points: [{ x: cx - arm, y: cy }, { x: cx + arm, y: cy }], closed: false });
  out.push({ role: 'center', points: [{ x: cx, y: cy - arm }, { x: cx, y: cy + arm }], closed: false });
  // Orientación: flecha hacia arriba (parte superior de la pieza) en la esquina superior derecha, fuera de la pieza.
  const ax = piece.width - 1.2;
  out.push({ role: 'orientation', points: [{ x: ax, y: 2.6 }, { x: ax, y: 0.5 }], closed: false });
  out.push({ role: 'orientation', points: [{ x: ax - 0.5, y: 1.1 }, { x: ax, y: 0.5 }, { x: ax + 0.5, y: 1.1 }], closed: false });
  // Rótulo de inspección en la esquina superior izquierda.
  const label = side === 'front' ? (english ? 'FRONT' : 'FRENTE') : english ? 'BACK' : 'REVERSO';
  const size = 0.7 / fonts.capHeight('sans-500');
  const run = fonts.layout(label, 'sans-500', size, 0.4, 1.1);
  out.push({ role: 'label', points: [], closed: true, d: run.d });
  return out;
}

function sheetFor(design: { profile: ManufacturingProfile; level: string; english: boolean }, piece: PieceGeometry, side: EngravingSide, engrave: readonly EngraveElement[], fonts: FontLibrary, content: string): FabricationSheet {
  return {
    width: piece.width,
    height: piece.height,
    engrave,
    reference: referenceFor(piece, side, fonts, design.english),
    meta: {
      renderer: ENGRAVING_RENDERER_VERSION,
      profile: design.profile.id,
      'profile-version': design.profile.version,
      provisional: design.profile.provisional ? 'true' : 'false',
      basis: design.profile.basis,
      // Un archivo de un perfil conceptual o provisional nunca es certificado para fabricación.
      certification: design.profile.basis === 'conceptual' ? 'conceptual-not-certified' : design.profile.provisional ? 'provisional-not-certified' : 'validated-profile',
      face: side,
      content,
      level: design.level,
      shape: piece.shape,
      size: design.profile.geometry.size,
      units: 'mm',
      orientation: 'top-up',
      mirrored: 'false',
    },
  };
}

/**
 * Compone una joya: frente (cielo) y reverso opcional (texto o un segundo cielo). Pura y
 * determinística: mismo cielo, perfil, nivel y textos producen la misma geometría. Recibe el
 * mismo `SkyModel` que Art (`fromClientSky` del cielo compacto); no recalcula nada.
 */
export function composeEngraving(input: EngravingInput, fonts: FontLibrary): EngravingDesign {
  const { profile, level } = input;
  const issues: EngravingIssue[] = [...checkManufacturingProfile(profile)];
  const piece = buildPiece(profile);
  // Mismo código para las dos advertencias (la interfaz ya lo trata como aviso silencioso); el
  // mensaje para el staff distingue un perfil conceptual de uno físico todavía provisional.
  if (profile.basis === 'conceptual') {
    issues.push({
      code: 'PROFILE_PROVISIONAL',
      severity: 'warning',
      message: 'Perfil conceptual de superficie completa, sin pieza física validada: el diseño no es un archivo certificado para fabricación.',
    });
  } else if (profile.provisional) {
    issues.push({ code: 'PROFILE_PROVISIONAL', severity: 'warning', message: 'El perfil de fabricación es provisional: falta validarlo con pruebas físicas.' });
  }
  const availability = listDetailLevels(profile).find((l) => l.level === level);
  if (availability?.enabled !== true) {
    issues.push({ code: 'LEVEL_NOT_ALLOWED', severity: 'error', message: `El nivel ${level} no está habilitado para este perfil (${availability?.reason ?? 'desconocido'}).` });
  }
  if (!profile.faces.front) issues.push({ code: 'FACE_NOT_ALLOWED', severity: 'error', side: 'front', message: 'El perfil no admite grabado en el frente.' });

  const base = { profile, level, english: input.language === 'en' };
  const frontSky = composeSkyFace(input.front, piece, 'front', profile, level, fonts);
  issues.push(...frontSky.issues);
  const front: EngravingFaceDesign = { side: 'front', sheet: sheetFor(base, piece, 'front', frontSky.engrave, fonts, 'sky'), report: frontSky.report };

  let back: EngravingFaceDesign | null = null;
  if (input.back !== undefined) {
    if (!profile.faces.back) issues.push({ code: 'FACE_NOT_ALLOWED', severity: 'error', side: 'back', message: 'El perfil no admite grabado en el reverso.' });
    if (input.back.kind === 'sky') {
      if (!profile.faces.backSky) issues.push({ code: 'BACK_SKY_NOT_ALLOWED', severity: 'error', side: 'back', message: 'Esta pieza no admite un segundo cielo en el reverso (área insuficiente).' });
      const result = composeSkyFace(input.back, piece, 'back', profile, level, fonts);
      issues.push(...result.issues);
      back = { side: 'back', sheet: sheetFor(base, piece, 'back', result.engrave, fonts, 'sky'), report: result.report };
    } else {
      const result = composeTextFace(input.back, piece, 'back', profile, fonts);
      issues.push(...result.issues);
      back = { side: 'back', sheet: sheetFor(base, piece, 'back', result.engrave, fonts, 'text'), report: result.report };
    }
  }

  return { rendererVersion: ENGRAVING_RENDERER_VERSION, profile, level, piece, front, back, issues };
}
