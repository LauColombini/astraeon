/**
 * Motor de grabado para piezas chicas: API pública.
 */
export type * from './types.ts';
export {
  DEFAULT_MANUFACTURING_PROFILES,
  EXAMPLE_DRILLED_PROFILE,
  EXAMPLE_MANUFACTURING_PROFILES,
  ENGRAVING_RENDERER_VERSION,
  KNOWN_MANUFACTURING_PROFILES,
  SUPERSEDED_MANUFACTURING_PROFILES,
  findManufacturingProfile,
  profileKey,
} from './profiles.ts';
export { DETAIL_LEVELS, detailLevelSpec, listDetailLevels, type DetailLevelAvailability, type DetailLevelSpec } from './levels.ts';
export { buildPiece } from './piece.ts';
export { checkManufacturingProfile, composeEngraving } from './compose.ts';
export { dotDiameters } from './sky-face.ts';
export { BACK_TEXT_LIMITS, BACK_TEXT_ROLES, normalizeBackText } from './text-face.ts';
export { faceCoverage, validateFace, validateEngraving } from './validate.ts';
export {
  FABRICATION_COLORS,
  EngravingValidationError,
  engravePathData,
  exportEngravingReferenceSvg,
  exportEngravingSvg,
  exportSheetReferenceSvg,
  exportSheetSvg,
  type EngravingExportOptions,
} from './export-svg.ts';
export { DXF_LAYERS, exportSheetDxf, type DxfExportOptions } from './export-dxf.ts';
export { FINISH_LOOKS, renderEngravingPreview, renderEngravingPreviewSvg, type EngravingPreviewOptions } from './preview.ts';
export { CALIBRATION_KINDS, calibrationPattern, type CalibrationKind, type CalibrationOptions } from './calibration.ts';
