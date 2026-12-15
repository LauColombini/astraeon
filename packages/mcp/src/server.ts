import { AstroInputError, type StarCatalog } from '@astraeon/astro-engine';
import { DESIGNS_EN, FORMATS, PREVIEW_DPI, UsageError, defaultCatalog, clockNote, describeAstroError, describePiece, engrave, renderMapWithNotes } from '@astraeon/cli';
import { STAR_CATALOG_CREDIT, StarCatalogError, defaultDataDirectory, exportPng } from '@astraeon/poster-export';
import { BACK_TEXT_LIMITS, DEFAULT_MANUFACTURING_PROFILES, POSTER_SIZES, POSTER_STYLES, type PosterSizeId, type StyleId } from '@astraeon/render-engine';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { PREVIEW_SUFFIX, RefusedError, safeStem, safeStemWithPreview, writeOutput } from './output.ts';

export interface ServerOptions {
  /** The only folder the server writes to. */
  readonly outputDir: string;
  /** Never download the star catalogue: fail if it is not cached. */
  readonly offline: boolean;
  /** Where progress lines go (never stdout: that is the protocol channel). */
  readonly log: (line: string) => void;
  /** Injected in tests so nothing touches the network or the user's cache. */
  readonly catalog?: () => Promise<StarCatalog>;
}

const STYLES = Object.values(POSTER_STYLES);
const isStyle = (id: string): id is StyleId => Object.hasOwn(POSTER_STYLES, id);
const isSize = (id: string): id is PosterSizeId => Object.hasOwn(POSTER_SIZES, id);

const moment = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('Calendar date at the place, YYYY-MM-DD. Years 1900 to 2050.'),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe('Local time at the place, HH:mm (24 h). Omit it if unknown: midnight is used and no time is printed.'),
  time_zone: z
    .string()
    .min(1)
    .max(64)
    .refine((zone) => !/^(?:UTC|GMT|Etc\/GMT)?\s*[+-]?\s*\d/i.test(zone.trim()), 'Use an IANA time zone name such as Europe/Madrid, not a UTC offset.')
    .describe('IANA time zone of the place, e.g. "America/Argentina/Buenos_Aires". A UTC offset such as "+01:00" is refused: it does not know daylight saving.'),
  latitude: z.number().min(-90).max(90).describe('Degrees, north positive.'),
  longitude: z.number().min(-180).max(180).describe('Degrees, east positive.'),
};
const fileName = z.string().min(1).max(80).optional().describe('File name without folders. The server chooses the folder and the extension, and never overwrites.');

const RenderInput = z.strictObject({
  ...moment,
  place: z.string().max(60).default('').describe('Place name printed on the map. Latin script only.'),
  title: z.string().max(60).default('').describe('Main line printed on the map. Latin script only. Most designs are made around a title: without one, part of the page stays empty, so ask the person for one or propose it.'),
  dedication: z.string().max(160).default('').describe('Optional second line, smaller. Latin script only.'),
  style: z.string().default('celestial-noir').describe('Design id from list_designs. Designs marked with skies: 2 need second_sky.'),
  language: z.enum(['en', 'es']).default('en').describe('Language of the words the map prints on its own: date, cardinal points, planet, Moon and constellation names. Use the language of the person the map is for.'),
  caption: z.string().max(60).default('').describe('Two-sky designs only: short line under the first sky, e.g. "Where we met".'),
  second_sky: z
    .strictObject({ ...moment, place: z.string().max(60).default('').describe('Place name printed under the second sky.'), caption: z.string().max(60).default('').describe('Short line under the second sky.') })
    .optional()
    .describe('The second moment and place. Required by the two-sky designs and refused by the others.'),
  size: z.string().default('a3').describe('Paper size id from list_designs.'),
  format: z.enum(FORMATS).default('pdf').describe('pdf (vector, best for print), png or svg.'),
  dpi: z.number().int().min(72).max(600).default(300).describe('PNG only; ignored for pdf and svg, which are vector.'),
  bleed: z.boolean().default(false).describe('Add a 3 mm print bleed on every side.'),
  file_name: fileName,
});

const EngraveInput = z.strictObject({
  ...moment,
  piece: z.string().default('pendant-circle-25-steel-polished').describe('Piece id from list_designs.'),
  level: z.enum(['minimal', 'constellation', 'celestial']).default('constellation').describe('How much of the sky is engraved. Each piece allows some levels only.'),
  side: z.enum(['front', 'back']).default('front').describe('front is the sky; back is text.'),
  back_initials: z.string().max(BACK_TEXT_LIMITS.initials).optional().describe('Text engraved on the back: initials, e.g. "L & M". Latin script only.'),
  back_name: z.string().max(BACK_TEXT_LIMITS.name).optional().describe('Text engraved on the back: a name or a word.'),
  back_date: z.string().max(BACK_TEXT_LIMITS.date).optional().describe('Text engraved on the back: the date, written as the person wants it.'),
  back_place: z.string().max(BACK_TEXT_LIMITS.place).optional().describe('Text engraved on the back: the place.'),
  format: z.enum(['svg', 'dxf']).default('svg').describe('dxf: what the software of fibre and galvo lasers imports (stars are outlines to fill or hatch). svg: what the software of diode and CO2 lasers usually takes (stars are filled). Ask which laser the person has; make both if unsure.'),
  reference_layer: z.boolean().default(false).describe('Add the outline and safe-area layer, for inspection only.'),
  preview: z.boolean().default(true).describe('Also write a PNG that simulates how the engraved piece would look (both sides if there is a back). Show it to the person before they make anything.'),
  file_name: fileName,
});

/** The version of this package, read from its manifest so the two cannot drift. */
const VERSION: string = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

const text = (value: string): CallToolResult => ({ content: [{ type: 'text', text: value }] });

/** The server, not yet connected to a transport. */
export function createServer(options: ServerOptions): McpServer {
  const server = new McpServer(
    { name: 'astraeon', version: VERSION },
    {
      instructions:
        'Astraeon draws the real sky of a date and place as a star map, on this machine. Ask the person for the date, the place and (if they know it) the time; resolve the place to coordinates and an IANA time zone yourself and tell them what you used. Files are written only inside the server\'s output folder. Star positions are computed, never invented: do not describe what is in the sky beyond what the tools return.',
    },
  );

  let cached: Promise<StarCatalog> | undefined;
  const stars = (): Promise<StarCatalog> => {
    cached ??= (options.catalog ?? (async () => (await defaultCatalog({ allowDownload: !options.offline, onProgress: options.log })).catalog))();
    cached.catch(() => (cached = undefined));
    return cached;
  };

  // One job at a time: rendering is CPU- and memory-heavy, and agents retry in parallel.
  let tail: Promise<unknown> = Promise.resolve();
  const queued = <T>(job: () => Promise<T>): Promise<T> => {
    const next = tail.then(job, job);
    tail = next.catch(() => undefined);
    return next;
  };

  const guarded = async (job: () => Promise<CallToolResult>): Promise<CallToolResult> => {
    try {
      return await queued(job);
    } catch (error) {
      if (error instanceof AstroInputError) return { isError: true, content: [{ type: 'text', text: describeAstroError(error) }] };
      if (error instanceof UsageError || error instanceof RefusedError || error instanceof StarCatalogError) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
      }
      options.log(error instanceof Error ? (error.stack ?? error.message) : String(error));
      return { isError: true, content: [{ type: 'text', text: 'Astraeon failed unexpectedly. The details are in the server log.' }] };
    }
  };

  server.registerTool(
    'list_designs',
    {
      title: 'List designs, paper sizes and engravable pieces',
      description: 'Returns the ids accepted by render_star_map (designs, paper sizes) and engrave_star_map (pieces and the detail levels each allows).',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      text(
        JSON.stringify(
          {
            designs: STYLES.map((style) => ({ id: style.id, name: DESIGNS_EN[style.id].name, summary: DESIGNS_EN[style.id].summary, skies: style.skyCount })),
            sizes: Object.values(POSTER_SIZES).map((size) => ({ id: size.id, width_mm: size.width, height_mm: size.height })),
            pieces: DEFAULT_MANUFACTURING_PROFILES.map((p) => ({ id: p.id, name: describePiece(p), shape: p.geometry.shape, size_mm: p.geometry.size, levels: p.detailLevels })),
          },
          null,
          1,
        ),
      ),
  );

  server.registerTool(
    'star_catalog_status',
    {
      title: 'Star catalogue status',
      description: 'Says whether the star catalogue is already on this machine. It is not shipped with Astraeon: the first map downloads it once (about 53 MB) from its official source and verifies it.',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const found = await (options.catalog === undefined ? defaultCatalog({ allowDownload: false, onProgress: () => undefined }).then((c) => c.catalog) : options.catalog());
        return text(`Ready: ${String(found.meta.count)} stars cached in ${defaultDataDirectory()}. ${STAR_CATALOG_CREDIT}`);
      } catch {
        return text(options.offline ? 'Not downloaded, and this server runs offline: run "astraeon data fetch" in a terminal first.' : 'Not downloaded yet. The first map will download it (about 53 MB, one time).');
      }
    },
  );

  server.registerTool(
    'render_star_map',
    {
      title: 'Render a star map',
      description: `Draws the sky of a date and place as a print-ready map and writes it to ${options.outputDir}. Returns the path of the file. The same inputs always give the same sky.`,
      inputSchema: RenderInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    (input) =>
      guarded(async () => {
        const name = safeStem(input.file_name ?? `star-map-${input.date}`);
        if (!isStyle(input.style)) throw new UsageError(`Unknown design "${input.style}". Call list_designs.`);
        if (!isSize(input.size)) throw new UsageError(`Unknown size "${input.size}". Call list_designs.`);
        const twoSkies = POSTER_STYLES[input.style].skyCount === 2;
        const other = input.second_sky;
        if (twoSkies && other === undefined) throw new UsageError(`Design "${input.style}" draws two skies: add second_sky with its date, time_zone, latitude and longitude.`);
        if (!twoSkies && (other !== undefined || input.caption !== '')) throw new UsageError(`Design "${input.style}" draws one sky. Choose a design with skies: 2 from list_designs, or remove second_sky and caption.`);
        const { bytes, lightNote } = await renderMapWithNotes(
          {
            local: `${input.date}T${input.time ?? '00:00'}`,
            timeZone: input.time_zone,
            latitude: input.latitude,
            longitude: input.longitude,
            showTime: input.time !== undefined,
            placeName: input.place,
            title: input.title,
            dedication: input.dedication,
            styleId: input.style,
            sizeId: input.size,
            format: input.format,
            dpi: input.dpi,
            bleed: input.bleed,
            language: input.language,
            caption: input.caption,
            second:
              other === undefined
                ? undefined
                : { local: `${other.date}T${other.time ?? '00:00'}`, timeZone: other.time_zone, latitude: other.latitude, longitude: other.longitude, showTime: other.time !== undefined, placeName: other.place, caption: other.caption },
          },
          await stars(),
        );
        const path = writeOutput(options.outputDir, name, input.format, bytes);
        const notes = [{ local: `${input.date}T${input.time ?? '00:00'}`, timeZone: input.time_zone, showTime: input.time !== undefined }, ...(other === undefined ? [] : [{ local: `${other.date}T${other.time ?? '00:00'}`, timeZone: other.time_zone, showTime: other.time !== undefined }])]
          .map(clockNote)
          .filter((note) => note !== null);
        return text([`Wrote ${path} (${input.format.toUpperCase()}, ${String(bytes.byteLength)} bytes).`, ...(lightNote === null ? [] : [lightNote]), ...notes, `Star data: ${STAR_CATALOG_CREDIT}`].join('\n'));
      }),
  );

  server.registerTool(
    'engrave_star_map',
    {
      title: 'Make a fabrication file of a star map',
      description: `Composes the sky of a date and place for a small engraved piece and writes an SVG or DXF (millimetres, geometry only) to ${options.outputDir}. It never includes machine settings: power, speed and passes depend on the machine and the material, and must not be suggested without knowing both.`,
      inputSchema: EngraveInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    (input) =>
      guarded(async () => {
        const requested = input.file_name ?? `engraving-${input.side}-${input.date}`;
        const name = input.preview ? safeStemWithPreview(requested) : safeStem(requested);
        const back = {
          ...(input.back_initials !== undefined && { initials: input.back_initials }),
          ...(input.back_name !== undefined && { name: input.back_name }),
          ...(input.back_date !== undefined && { date: input.back_date }),
          ...(input.back_place !== undefined && { place: input.back_place }),
        };
        if (input.side === 'back' && Object.keys(back).length === 0) throw new UsageError('The back side needs some text: back_initials, back_name, back_date or back_place.');
        const { file, preview, notes } = engrave(
          {
            local: `${input.date}T${input.time ?? '00:00'}`,
            timeZone: input.time_zone,
            latitude: input.latitude,
            longitude: input.longitude,
            showTime: input.time !== undefined,
            profileId: input.piece,
            level: input.level,
            side: input.side,
            back,
            format: input.format,
            reference: input.reference_layer,
          },
          await stars(),
        );
        const path = writeOutput(options.outputDir, name, input.format, file);
        const picture = input.preview ? writeOutput(options.outputDir, `${name}${PREVIEW_SUFFIX}`, 'png', await exportPng(preview, { dpi: PREVIEW_DPI, includeBleed: false })) : null;
        return text(
          [`Wrote ${path}.`, ...(picture === null ? [] : [`Wrote ${picture}: a computer simulation of the engraved piece (not a photograph), to show the person before making it. The bar under the piece is 10 mm.`]), ...notes, `Star data: ${STAR_CATALOG_CREDIT}`].join('\n'),
        );
      }),
  );

  return server;
}
