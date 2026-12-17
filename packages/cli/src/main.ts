import { AstroInputError, buildClientSky, type StarCatalog } from '@astraeon/astro-engine';
import { STAR_CATALOG_CREDIT, StarCatalogError, buildPoster, defaultDataDirectory, ensureStarCatalog, exportPdf, exportPng, loadFontLibrary, loadSkyDataWith, pixelSize, type EnsuredStarCatalog } from '@astraeon/poster-export';
import { POSTER_SIZES, POSTER_STYLES, renderSvg } from '@astraeon/render-engine';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { DESIGNS_EN } from './english.ts';
import { UsageError, clockNote, describeAstroError, parseRenderArgs, type RenderRequest } from './args.ts';
import { engrave, listProfiles, parseEngraveArgs } from './engrave.ts';

export interface CliIo {
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  /** Injected in tests so nothing touches the network or the user's cache. */
  readonly catalog?: (options: { readonly localFile?: string; readonly allowDownload: boolean; readonly onProgress: (message: string) => void }) => Promise<EnsuredStarCatalog>;
}

const HELP = `Astraeon — the sky of any date and place, as a print-ready star map.

Usage:
  astraeon render --date YYYY-MM-DD --tz <IANA zone> --lat <deg> --lon <deg> --out <file> [options]
  astraeon engrave --date … --tz … --lat … --lon … --out <file.svg|file.dxf> [options]
  astraeon styles            List the available designs
  astraeon sizes             List the available paper sizes
  astraeon profiles          List the pieces that can be engraved
  astraeon data status       Show where the star catalogue is cached
  astraeon data fetch        Download (or import with --file) the star catalogue
  astraeon version           Print the version

Render options:
  --time HH:mm               Local time at the place (omit it and the map does not print a time)
  --place <text>             Place name printed on the map
  --title <text>             Title        --dedication <text>   Dedication line
  --style <id>               Design (default: celestial-noir)
  --lang en|es               Language of the date, names and labels on the map (default: en)
  --date2 --time2 --tz2 --lat2 --lon2 --place2
                             The second moment, for the two-sky designs
  --caption, --caption2 <text>  Line under each sky (two-sky designs)
  --size <id>                Paper size (default: a3)
  --format pdf|png|svg       Default: taken from the --out extension
  --dpi <72-600>             PNG resolution (default: 300)
  --bleed                    Add a 3 mm print bleed on every side
  --force                    Overwrite --out if it exists
  --catalog-file <path>      Use a hip_main.dat you already downloaded
  --offline                  Never download: fail if the catalogue is not cached

Engrave options (files for a laser engraver; geometry only):
  --profile <id>             Piece (default: pendant-circle-25-steel-polished)
  --level <id>               minimal, constellation (default) or celestial
  --side front|back          front is the sky; back is text
  --back-initials, --back-name, --back-date, --back-place <text>
  --format svg|dxf           Default: taken from the --out extension
  --reference                Add the outline and safe-area layer (inspection only)
  --preview <file.png>       Also write a simulated picture of the engraved piece

The star catalogue (Hipparcos, ESA 1997) is not shipped with Astraeon: it is
downloaded once from its official source, verified, and cached on this machine.
`;

/** Largest PNG the command line will rasterise: beyond this, memory use is unreasonable. */
const MAX_PNG_MEGAPIXELS = 120;

/** The catalogue from the local cache, downloading it the first time unless told not to. */
export const defaultCatalog: NonNullable<CliIo['catalog']> = (options) =>
  ensureStarCatalog({
    ...(options.localFile !== undefined && { localFile: options.localFile }),
    allowDownload: options.allowDownload,
    onProgress: (() => {
      let lastTenth = -1;
      return (event) => {
        if (event.phase === 'download') {
          if (lastTenth === -1) options.onProgress(`Downloading the star catalogue (one time) from ${new URL(event.url).host} …`);
          const tenth = event.totalBytes === null ? 0 : Math.floor((event.receivedBytes / event.totalBytes) * 10);
          if (tenth > lastTenth && lastTenth !== -1 && tenth < 10) options.onProgress(`  ${String(tenth * 10)} %`);
          lastTenth = Math.max(lastTenth, tenth);
        } else if (event.phase === 'source-failed') options.onProgress(`${new URL(event.url).host} failed (${event.reason}); trying the next source …`);
        else if (event.phase === 'verify') options.onProgress('Verifying its checksum …');
        else if (event.phase === 'build') options.onProgress('Building the catalogue …');
      };
    })(),
  });

const VERSION: string = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

/** What a map needs, without where it is written. */
export type MapRequest = Omit<RenderRequest, 'out' | 'force' | 'catalogFile' | 'offline'>;

/** Renders one map to bytes. Throws `UsageError` when the request cannot be drawn. */
/** The file, and lines for the person: the sky of that moment was not a night sky, or a text was cut. */
export interface RenderedMap {
  readonly bytes: Uint8Array;
  readonly lightNote: string | null;
}

const LIGHT_NOTES: Readonly<Record<string, string>> = {
  day: 'Note: the Sun was above the horizon at that moment. The map shows the stars that were over that place, hidden by daylight.',
  'civil-twilight': 'Note: it was twilight at that moment (the Sun just below the horizon). The map shows every star that was over that place; only the brightest were visible to the eye.',
};

export async function renderMap(request: MapRequest, stars: StarCatalog): Promise<Uint8Array> {
  return (await renderMapWithNotes(request, stars)).bytes;
}

export async function renderMapWithNotes(request: MapRequest, stars: StarCatalog): Promise<RenderedMap> {
  const unsupported = [...new Set([...loadFontLibrary().unsupported(request.title.toLocaleUpperCase('es'), POSTER_STYLES[request.styleId].title.font), ...loadFontLibrary().unsupported([request.dedication, request.caption, request.second?.caption ?? '', request.placeName, request.second?.placeName ?? ''].join(' '), 'serif-400i')])];
  if (unsupported.length > 0) throw new UsageError(`The map typefaces cannot draw: ${unsupported.join(' ')}. Remove those characters from the title, the place, the dedication or the captions.`);

  const skyData = loadSkyDataWith(stars);
  const { scene, skies, report } = buildPoster(
    {
      local: request.local,
      timeZone: request.timeZone,
      latitude: request.latitude,
      longitude: request.longitude,
      placeName: request.placeName,
      title: request.title,
      dedication: request.dedication,
      styleId: request.styleId,
      sizeId: request.sizeId,
      showTime: request.showTime,
      language: request.language,
      ...(request.second !== undefined && {
        caption: request.caption,
        extraSkies: [{ local: request.second.local, timeZone: request.second.timeZone, latitude: request.second.latitude, longitude: request.second.longitude, placeName: request.second.placeName, caption: request.second.caption, showTime: request.second.showTime }],
      }),
    },
    { skySource: (moment) => buildClientSky(moment, skyData) },
  );

  const several = skies.length > 1;
  const notes = [
    ...skies.flatMap((sky, i) => {
      const note = LIGHT_NOTES[sky.sun.light];
      return note === undefined ? [] : [several ? note.replace('at that moment', `at the ${i === 0 ? 'first' : 'second'} moment`) : note];
    }),
    ...report.truncated.map((what) => `Note: the ${what} did not fit in this design and was cut with "…". Use a shorter one, or another design.`),
  ];
  const lightNote = notes.length === 0 ? null : notes.join('\n');
  if (request.format === 'svg') return { bytes: Buffer.from(renderSvg(scene, { includeBleed: request.bleed }), 'utf8'), lightNote };
  if (request.format === 'pdf') return { bytes: await exportPdf(scene, { includeBleed: request.bleed, createdAt: new Date() }), lightNote };
  const { width, height } = pixelSize(scene, request.dpi, request.bleed);
  if ((width * height) / 1_000_000 > MAX_PNG_MEGAPIXELS) {
    throw new UsageError(`A ${String(width)} × ${String(height)} px PNG is too large to rasterise here. Lower the dpi, choose a smaller size, or export PDF (vector, any size).`);
  }
  return { bytes: await exportPng(scene, { dpi: request.dpi, includeBleed: request.bleed }), lightNote };
}

async function render(argv: readonly string[], io: CliIo): Promise<number> {
  const request = parseRenderArgs(argv);
  const target = resolve(request.out);
  if (existsSync(target) && !request.force) throw new UsageError(`${target} already exists. Pass --force to overwrite it.`);
  const stars = await (io.catalog ?? defaultCatalog)({ ...(request.catalogFile !== undefined && { localFile: request.catalogFile }), allowDownload: !request.offline, onProgress: io.err });
  const { bytes, lightNote } = await renderMapWithNotes(request, stars.catalog);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
  io.out(target);
  if (lightNote !== null) io.err(lightNote);
  for (const moment of [request, request.second]) {
    const note = moment === undefined ? null : clockNote(moment);
    if (note !== null) io.err(note);
  }
  io.err(`Star data: ${STAR_CATALOG_CREDIT}`);
  return 0;
}

/** A 25 mm piece comes out about 900 px wide: enough to judge the design on a screen. */
export const PREVIEW_DPI = 600;

async function engraveCommand(argv: readonly string[], io: CliIo): Promise<number> {
  const request = parseEngraveArgs(argv);
  const target = resolve(request.out);
  if (existsSync(target) && !request.force) throw new UsageError(`${target} already exists. Pass --force to overwrite it.`);
  const stars = await (io.catalog ?? defaultCatalog)({ ...(request.catalogFile !== undefined && { localFile: request.catalogFile }), allowDownload: !request.offline, onProgress: io.err });
  const previewTarget = request.preview === undefined ? null : resolve(request.preview);
  if (previewTarget !== null && !/\.png$/i.test(previewTarget)) throw new UsageError('--preview must be a .png file.');
  if (previewTarget !== null && existsSync(previewTarget) && !request.force) throw new UsageError(`${previewTarget} already exists. Pass --force to overwrite it.`);
  const { file, preview, notes } = engrave(request, stars.catalog);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, file);
  io.out(target);
  if (previewTarget !== null) {
    mkdirSync(dirname(previewTarget), { recursive: true });
    writeFileSync(previewTarget, await exportPng(preview, { dpi: PREVIEW_DPI, includeBleed: false }));
    io.out(previewTarget);
    io.err('The preview is a computer simulation of the engraved piece, not a photograph. The bar under the piece is 10 mm.');
  }
  for (const note of notes) io.err(note);
  io.err(`Star data: ${STAR_CATALOG_CREDIT}`);
  return 0;
}

function styles(io: CliIo): number {
  for (const style of Object.values(POSTER_STYLES)) {
    io.out(`${style.id.padEnd(28)} ${DESIGNS_EN[style.id].name}${style.skyCount === 2 ? ' (two skies)' : ''} — ${DESIGNS_EN[style.id].summary}`);
  }
  return 0;
}

function sizes(io: CliIo): number {
  for (const size of Object.values(POSTER_SIZES)) io.out(`${size.id.padEnd(8)} ${String(size.width)} × ${String(size.height)} mm`);
  return 0;
}

async function data(argv: readonly string[], io: CliIo): Promise<number> {
  const { values, positionals } = parseArgs({ args: [...argv], strict: true, allowPositionals: true, options: { file: { type: 'string' } } });
  const action = positionals[0];
  if (action === 'status') {
    io.out(`Data folder: ${defaultDataDirectory()}`);
    try {
      const found = await (io.catalog ?? defaultCatalog)({ allowDownload: false, onProgress: () => undefined });
      io.out(`Star catalogue: ready (${String(found.catalog.meta.count)} stars) at ${found.path}`);
    } catch {
      io.out('Star catalogue: not downloaded yet. Run "astraeon data fetch".');
    }
    return 0;
  }
  if (action === 'fetch') {
    if (values.file !== undefined && !existsSync(values.file)) throw new UsageError(`${values.file} does not exist.`);
    const got = await (io.catalog ?? defaultCatalog)({ ...(values.file !== undefined && { localFile: values.file }), allowDownload: true, onProgress: io.err });
    io.out(`Star catalogue ready (${String(got.catalog.meta.count)} stars, ${got.source === 'cache' ? 'already cached' : got.source === 'download' ? 'downloaded' : 'imported from file'}) at ${got.path}`);
    io.err(STAR_CATALOG_CREDIT);
    return 0;
  }
  throw new UsageError('Use "astraeon data status" or "astraeon data fetch [--file hip_main.dat]".');
}

/** Runs a command. Exit codes: 0 ok, 1 failure, 2 wrong usage. */
export async function run(argv: readonly string[], io: CliIo): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === 'version' || command === '--version' || command === '-v') {
      io.out(VERSION);
      return 0;
    }
    if (command === undefined || command === 'help' || command === '--help' || command === '-h' || rest.includes('--help')) {
      io.out(HELP);
      return 0;
    }
    if (command === 'render') return await render(rest, io);
    if (command === 'engrave') return await engraveCommand(rest, io);
    if (command === 'profiles') {
      listProfiles().forEach(io.out);
      return 0;
    }
    if (command === 'styles') return styles(io);
    if (command === 'sizes') return sizes(io);
    if (command === 'data') return await data(rest, io);
    throw new UsageError(`Unknown command "${command}". Run "astraeon help".`);
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`astraeon: ${error.message}`);
      return 2;
    }
    if (error instanceof AstroInputError) {
      io.err(`astraeon: ${describeAstroError(error)}`);
      return 2;
    }
    if (error instanceof StarCatalogError) {
      io.err(`astraeon: ${error.message}`);
      return 1;
    }
    if (error instanceof Error && 'code' in error && 'path' in error && typeof error.code === 'string' && ['EACCES', 'EPERM', 'EROFS', 'ENOTDIR', 'EISDIR', 'ENOSPC'].includes(error.code)) {
      io.err(`astraeon: could not write ${String(error.path)} (${error.code}).`);
      return 1;
    }
    if (error instanceof TypeError && 'code' in error && error.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') {
      io.err(`astraeon: ${error.message}`);
      return 2;
    }
    throw error;
  }
}

export function main(argv: readonly string[]): Promise<number> {
  // `astraeon styles | head`: the reader closing the pipe is not an error.
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EPIPE') process.exit(0);
    throw error;
  });
  return run(argv, { out: (line) => process.stdout.write(`${line}\n`), err: (line) => process.stderr.write(`${line}\n`) });
}
