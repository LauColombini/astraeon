export { AstroInputError, type AstroErrorCode } from './errors.ts';
export { DEG, RAD, ARCSEC_PER_RAD, normalizeDegrees } from './math/angles.ts';
export { angularSeparation, sphericalToUnit, unitToSpherical, type Vec3, type Mat3 } from './math/vec.ts';
export { MAX_YEAR, MIN_YEAR, resolveCivilTime, utcOffsetSeconds, type CivilTimeResolution, type ResolvedMoment } from './time/civil-time.ts';
export type { StarCatalog } from './catalog/types.ts';
export { HIP_MAIN_SHA256, STAR_CATALOG_MAG_LIMIT, buildStarCatalog, type BuildStarCatalogOptions, type BuiltStarCatalog } from './catalog/build-catalog.ts';
export { createObserverFrame, type ObserverFrame } from './positions/frame.ts';
export { computeStarPositions, type StarPositions } from './positions/stars.ts';
export { BODY_IDS, computeBodyPosition, computeMoonPhase, type BodyId, type BodyPosition, type MoonPhaseInfo } from './positions/bodies.ts';
export {
  clipArcToHorizon,
  clipPolylineToHorizon,
  horizontalToVector,
  subdivideArc,
  vectorToHorizontal,
  type HorizontalPoint,
} from './horizontal.ts';
export {
  DEFAULT_PROJECTION,
  localScale,
  projectToDisc,
  radialDistance,
  unprojectFromDisc,
  type ChartProjection,
  type ChartView,
  type DiscPoint,
  type ProjectionKind,
} from './projection/projection.ts';
export { equatorialToHorizontalVector } from './positions/equatorial.ts';
export { buildSkyModel, moonPhaseName, type SkyModelInput, type SkyModelOptions } from './sky/sky-model.ts';
export {
  CLIENT_SKY_PRECISION,
  CLIENT_SKY_VERSION,
  buildClientSky,
  canonicalSkyInput,
  clientSkyKey,
  compactSky,
  fromClientSky,
  toClientSky,
  type ClientSky,
  type ClientSkyConstellation,
  type ClientSkyPrecision,
  type ClientSkyStarName,
} from './sky/client-sky.ts';
export { altitudeCircle, declinationCircle, eclipticPath, rightAscensionArc } from './sky/reference-lines.ts';
export type {
  ConstellationData,
  ConstellationVertex,
  MilkyWayData,
  MilkyWaySample,
  MoonPhaseName,
  SkyBody,
  SkyConstellation,
  SkyData,
  SkyLight,
  SkyModel,
  SkyMoon,
  SkyStar,
  StarNameData,
} from './sky/types.ts';
