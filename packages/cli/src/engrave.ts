import { describeIssue, describePiece } from './english.ts';
import { buildClientSky, fromClientSky, resolveCivilTime, type StarCatalog } from '@astraeon/astro-engine';
import { loadFontLibrary, loadSkyDataWith } from '@astraeon/poster-export';
import { DEFAULT_MANUFACTURING_PROFILES, composeEngraving, exportSheetDxf, exportSheetSvg, findManufacturingProfile, renderEngravingPreview, validateEngraving, type Scene, type BackTextRole, type DetailLevel } from '@astraeon/render-engine';
import { parseArgs } from 'node:util';
import { UsageError, joinNegativeNumbers, parseMoment, type Moment } from './args.ts';

/** `atlas` exists in the engine but no piece is large enough for it, so it is not offered. */
const LEVELS = ['minimal', 'constellation', 'celestial'] as const;
const ENGRAVE_FORMATS = ['svg', 'dxf'] as const;
type EngraveFormat = (typeof ENGRAVE_FORMATS)[number];

/** What a piece needs, without where it is written. */
export interface EngraveSpec extends Moment {
  readonly profileId: string;
  readonly level: DetailLevel;
  readonly side: 'front' | 'back';
  readonly back: Partial<Record<BackTextRole, string>>;
  readonly format: EngraveFormat;
  readonly reference: boolean;
}

export interface EngraveRequest extends EngraveSpec {
  readonly out: string;
  /** Where to write the simulated picture of the piece, if asked. */
  readonly preview: string | undefined;
  readonly force: boolean;
  readonly catalogFile: string | undefined;
  readonly offline: boolean;
}

const isLevel = (value: string): value is DetailLevel => (LEVELS as readonly string[]).includes(value);
const isFormat = (value: string): value is EngraveFormat => (ENGRAVE_FORMATS as readonly string[]).includes(value);

/** Arguments of `astraeon engrave`. */
export function parseEngraveArgs(argv: readonly string[]): EngraveRequest {
  let values;
  try {
    ({ values } = parseArgs({
      args: joinNegativeNumbers(argv),
      strict: true,
      allowPositionals: false,
      options: {
        date: { type: 'string' },
        time: { type: 'string' },
        tz: { type: 'string' },
        lat: { type: 'string' },
        lon: { type: 'string' },
        profile: { type: 'string' },
        level: { type: 'string' },
        side: { type: 'string' },
        'back-initials': { type: 'string' },
        'back-name': { type: 'string' },
        'back-date': { type: 'string' },
        'back-place': { type: 'string' },
        format: { type: 'string' },
        reference: { type: 'boolean' },
        preview: { type: 'string' },
        out: { type: 'string', short: 'o' },
        force: { type: 'boolean' },
        'catalog-file': { type: 'string' },
        offline: { type: 'boolean' },
      },
    }));
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const moment = parseMoment(values);
  if (values.out === undefined || values.out === '') throw new UsageError('--out is required: the file to write.');
  const level = values.level ?? 'constellation';
  if (!isLevel(level)) throw new UsageError(`Unknown level "${level}". Use ${LEVELS.join(', ')}.`);
  const side = values.side ?? 'front';
  if (side !== 'front' && side !== 'back') throw new UsageError('--side must be front or back.');
  const format = values.format ?? /\.([a-z]+)$/i.exec(values.out)?.[1]?.toLowerCase() ?? '';
  if (!isFormat(format)) throw new UsageError(`Unknown format "${format}". Use --format svg or dxf (or an --out ending in one of them).`);
  const back: Partial<Record<BackTextRole, string>> = {
    ...(values['back-initials'] !== undefined && { initials: values['back-initials'] }),
    ...(values['back-name'] !== undefined && { name: values['back-name'] }),
    ...(values['back-date'] !== undefined && { date: values['back-date'] }),
    ...(values['back-place'] !== undefined && { place: values['back-place'] }),
  };
  if (side === 'back' && Object.keys(back).length === 0) throw new UsageError('--side back needs some text: --back-initials, --back-name, --back-date or --back-place.');
  return {
    ...moment,
    profileId: values.profile ?? 'pendant-circle-25-steel-polished',
    level,
    side,
    back,
    format,
    reference: values.reference ?? false,
    preview: values.preview,
    out: values.out,
    force: values.force ?? false,
    catalogFile: values['catalog-file'],
    offline: values.offline ?? false,
  };
}

/** Millimetres with at most two decimals. */
const mm = (value: number): string => String(Math.round(value * 100) / 100);

export interface EngraveResult {
  readonly file: string;
  /** A picture of how the engraved piece would look: a computer simulation, in millimetres. Rasterise it with `exportPng`. */
  readonly preview: Scene;
  /** Lines for the person: what the file is and is not. */
  readonly notes: readonly string[];
}

/** Composes the piece, validates it and returns the fabrication file. Throws `UsageError` if it cannot be made. */
export function engrave(request: EngraveSpec, stars: StarCatalog): EngraveResult {
  const profile = findManufacturingProfile(request.profileId, undefined, DEFAULT_MANUFACTURING_PROFILES);
  if (profile === undefined) throw new UsageError(`Unknown piece "${request.profileId}". List them with "astraeon profiles" (list_designs in the MCP server).`);
  const sky = fromClientSky(buildClientSky({ utcMs: resolveCivilTime(request.local, request.timeZone).utcMs, latitude: request.latitude, longitude: request.longitude }, loadSkyDataWith(stars)));
  const design = composeEngraving(
    { profile, level: request.level, language: 'en', front: { kind: 'sky', sky }, ...(Object.keys(request.back).length > 0 && { back: { kind: 'text' as const, texts: request.back } }) },
    loadFontLibrary(),
  );
  const validation = validateEngraving(design);
  if (!validation.ok) {
    throw new UsageError(`This design cannot be engraved on "${profile.id}":\n${validation.errors.map((e) => `  - ${describeIssue(e)}`).join('\n')}`);
  }
  const face = request.side === 'front' ? design.front : design.back;
  if (face === null) throw new UsageError('This design has no back side.');
  const file = request.format === 'dxf' ? exportSheetDxf(face.sheet, { includeReference: request.reference }) : exportSheetSvg(face.sheet, { side: request.side, includeReference: request.reference, language: 'en' });
  const notes = [
    `Piece: ${describePiece(profile)} (${mm(face.sheet.width)} × ${mm(face.sheet.height)} mm). Units are millimetres; the top of the piece is up and nothing is mirrored.`,
    ...(design.back === null ? [] : [`This file is the ${request.side} side. Run again with the other side to get its file.`]),
    ...(request.reference ? [] : ['The file has no outline of the piece. Add the reference layer to align it in your laser software, and set that layer not to engrave.']),
    ...(validation.certified ? [] : ['This profile is a nominal shape, not a measured part: measure your blank, adjust if needed and test on scrap material first.']),
    'The file describes geometry only. Power, speed and passes depend on your machine and material and are not included.',
    ...(request.reference ? ['The REFERENCE layer (outline, safe area, alignment) is for inspection: do not engrave it.'] : []),
    ...validation.warnings
      .filter((w) => w.side === undefined || w.side === request.side)
      .slice(0, 5)
      .map((w) => `Warning ${describeIssue(w)}.`),
  ];
  // Both sides when the piece has a back; a 10 mm bar under it gives the real size. No ring or
  // chain: the built-in pieces have no hole, and the picture should not suggest one.
  const simulated = renderEngravingPreview(design, { side: design.back === null ? 'front' : 'both', scaleBar: true, bail: false });
  const preview: Scene = { ...simulated, title: `Simulation of ${describePiece(profile)}`, description: 'Computer-generated view of the engraved piece, not a photograph. The bar under the piece is 10 mm.' };
  return { file, preview, notes };
}

export function listProfiles(): string[] {
  return DEFAULT_MANUFACTURING_PROFILES.map((p) => `${p.id.padEnd(36)} ${p.geometry.shape} ${String(p.geometry.size)} mm · levels: ${p.detailLevels.join(', ')}`);
}
