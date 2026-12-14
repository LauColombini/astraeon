/**
 * Motor de grabado para piezas chicas: API pública. Ver
 * docs/iteration-4/JEWELRY_RENDERING_ENGINE.md y los ADR 0018 y 0020.
 */
export type * from './types.ts';
export {
  DEFAULT_MANUFACTURING_PROFILES,
  EXAMPLE_DRILLED_PROFILE,
  EXAMPLE_MANUFACTURING_PROFILES,
  JEWELRY_RENDERER_VERSION,
  KNOWN_MANUFACTURING_PROFILES,
  SUPERSEDED_MANUFACTURING_PROFILES,
  findManufacturingProfile,
  profileKey,
} from './profiles.ts';
export { DETAIL_LEVELS, detailLevelSpec, listDetailLevels, type DetailLevelAvailability, type DetailLevelSpec } from './levels.ts';
export { buildPiece } from './piece.ts';
export { checkManufacturingProfile, composeJewelry } from './compose.ts';
export { dotDiameters } from './sky-face.ts';
export { BACK_TEXT_LIMITS, BACK_TEXT_ROLES, normalizeBackText } from './text-face.ts';
export { faceCoverage, validateFace, validateJewelry } from './validate.ts';
export {
  FABRICATION_COLORS,
  JewelryValidationError,
  engravePathData,
  exportJewelryReferenceSvg,
  exportJewelrySvg,
  exportSheetReferenceSvg,
  exportSheetSvg,
  type JewelryExportOptions,
} from './export-svg.ts';
export { DXF_LAYERS, exportSheetDxf, type DxfExportOptions } from './export-dxf.ts';
export { FINISH_LOOKS, renderJewelryPreview, renderJewelryPreviewSvg, type JewelryPreviewOptions } from './preview.ts';
export { CALIBRATION_KINDS, calibrationPattern, type CalibrationKind, type CalibrationOptions } from './calibration.ts';
