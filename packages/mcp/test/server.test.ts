/** The server through the real protocol (in-memory transport), with the catalogue injected: no network, no user cache. */
import { loadSkyData } from '@astraeon/poster-export';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RefusedError, writeOutput } from '../src/output.ts';
import { createServer } from '../src/server.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function workDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'astraeon-mcp-'));
  dirs.push(dir);
  return dir;
}

async function connect(outputDir: string): Promise<Client> {
  const server = createServer({ outputDir, offline: true, log: () => undefined, catalog: () => Promise.resolve(loadSkyData().stars) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

interface Result {
  readonly isError?: boolean;
  readonly content: readonly { readonly type: string; readonly text?: string }[];
}
async function call(client: Client, name: string, args: Record<string, unknown>): Promise<{ error: boolean; text: string }> {
  // The SDK types the result as a union with the legacy shape; this is the modern one.
  const result = (await client.callTool({ name, arguments: args })) as unknown as Result;
  return { error: result.isError === true, text: result.content.map((c) => c.text ?? '').join('\n') };
}

const MOMENT = { date: '1997-05-06', time: '22:00', time_zone: 'America/Argentina/Buenos_Aires', latitude: -34.6037, longitude: -58.3816 };

describe('astraeon-mcp', () => {
  it('announces four tools with closed schemas and honest annotations', async () => {
    const client = await connect(workDir());
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['engrave_star_map', 'list_designs', 'render_star_map', 'star_catalog_status']);
    for (const tool of tools) expect(tool.inputSchema['additionalProperties'], tool.name).toBe(false);
    expect(tools.find((t) => t.name === 'list_designs')?.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === 'render_star_map')?.annotations?.readOnlyHint).toBe(false);
    expect(tools.find((t) => t.name === 'engrave_star_map')?.description).toMatch(/never includes machine settings/);
  });

  it('lists designs and renders a map inside the output folder, without overwriting', async () => {
    const out = workDir();
    const client = await connect(out);
    const designs = JSON.parse((await call(client, 'list_designs', {})).text) as { designs: { id: string }[]; sizes: { id: string }[]; pieces: unknown[] };
    expect(designs.designs.some((d) => d.id === 'celestial-noir')).toBe(true);
    expect(designs.pieces).toHaveLength(15);
    // Two-sky designs are offered, and refused without their second moment.
    expect(designs.designs.some((d) => d.id === 'two-hearts')).toBe(true);
    const missing = await call(client, 'render_star_map', { ...MOMENT, style: 'two-hearts', format: 'svg' });
    expect(missing.error).toBe(true);
    expect(missing.text).toMatch(/second_sky/);
    const two = await call(client, 'render_star_map', { ...MOMENT, style: 'two-hearts', format: 'svg', file_name: 'two', caption: 'Where we met', second_sky: { date: '2021-11-20', time_zone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038, place: 'Madrid' } });
    expect(two.error).toBe(false);

    const first = await call(client, 'render_star_map', { ...MOMENT, place: 'Buenos Aires, Argentina', title: 'Nuestra noche', size: 'a4', file_name: 'nuestra noche' });
    expect(first.error, first.text).toBe(false);
    expect(first.text).toContain(join(out, 'nuestra noche.pdf'));
    expect(first.text).toMatch(/ESA/);
    expect(readFileSync(join(out, 'nuestra noche.pdf')).subarray(0, 5).toString()).toBe('%PDF-');

    const second = await call(client, 'render_star_map', { ...MOMENT, size: 'a4', format: 'svg', file_name: 'nuestra noche.pdf' });
    expect(second.error, second.text).toBe(false);
    const again = await call(client, 'render_star_map', { ...MOMENT, size: 'a4', file_name: 'nuestra noche' });
    expect(again.text).toContain('nuestra noche-2.pdf');
    expect(readdirSync(out).sort()).toEqual(['nuestra noche-2.pdf', 'nuestra noche.pdf', 'nuestra noche.svg', 'two.svg']);
  });

  it('refuses names that leave the folder, unknown fields and impossible requests, writing nothing', async () => {
    const out = workDir();
    const client = await connect(out);
    for (const file_name of ['../escape', '/etc/passwd', 'a/b', '..', '.hidden', 'a\\b', 'x\u0000y']) {
      const res = await call(client, 'render_star_map', { ...MOMENT, size: 'a4', file_name });
      expect(res.error, file_name).toBe(true);
      expect(res.text).toMatch(/file name/);
    }
    const bad: [string, Record<string, unknown>][] = [
      ['render_star_map', { ...MOMENT, output_path: '/tmp/x.pdf' }],
      ['render_star_map', { ...MOMENT, latitude: 123 }],
      ['render_star_map', { ...MOMENT, date: '6 de mayo' }],
      ['render_star_map', { ...MOMENT, style: 'nope' }],
      ['render_star_map', { ...MOMENT, time_zone: 'Mars/Olympus' }],
      ['render_star_map', { ...MOMENT, size: '60x90', format: 'png', dpi: 600 }],
      ['engrave_star_map', { ...MOMENT, piece: 'pendant-circle-20-steel-polished', level: 'atlas' }],
      ['engrave_star_map', { ...MOMENT, side: 'back' }],
      ['engrave_star_map', { ...MOMENT, laser_power: 80 }],
    ];
    for (const [tool, args] of bad) {
      const res = await call(client, tool, args).catch((error: unknown) => ({ error: true, text: String(error) }));
      expect(res.error, JSON.stringify(args)).toBe(true);
    }
    expect(existsSync(out) ? readdirSync(out) : []).toEqual([]);
    expect(existsSync(join(dirname(out), 'escape.pdf'))).toBe(false);
  });

  it('writes fabrication files and repeats the safety notes', async () => {
    const out = workDir();
    const client = await connect(out);
    const front = await call(client, 'engrave_star_map', { ...MOMENT, format: 'dxf', level: 'celestial' });
    expect(front.error, front.text).toBe(false);
    expect(front.text).toMatch(/Power, speed and passes .* are not included/);
    expect(readFileSync(join(out, 'engraving-front-1997-05-06.dxf'), 'utf8')).toContain('ENGRAVE_FILL');
    // A simulated picture comes with it by default, and says what it is.
    expect(front.text).toMatch(/simulation of the engraved piece \(not a photograph\)/);
    expect(readFileSync(join(out, 'engraving-front-1997-05-06-preview.png')).subarray(1, 4).toString('latin1')).toBe('PNG');
    const back = await call(client, 'engrave_star_map', { ...MOMENT, side: 'back', back_initials: 'L & M', preview: false });
    expect(back.error, back.text).toBe(false);
    expect(readFileSync(join(out, 'engraving-back-1997-05-06.svg'), 'utf8')).toMatch(/^<\?xml|^<svg/);
    expect(existsSync(join(out, 'engraving-back-1997-05-06-preview.png'))).toBe(false);
  });
});

describe('writeOutput', () => {
  it('keeps the dots of a name and removes only an extension it writes', async () => {
    const dir = workDir();
    const client = await connect(dir);
    for (const [given, written] of [['madrid-20.11.2021', 'madrid-20.11.2021.png'], ['our.night.v2', 'our.night.v2.png'], ['plain.PNG', 'plain.png']] as const) {
      const result = await call(client, 'render_star_map', { ...MOMENT, format: 'png', dpi: 72, file_name: given });
      expect(result.error, result.text).toBe(false);
      expect(existsSync(join(dir, written)), written).toBe(true);
    }
  });

  it('refuses an engraving name with no room for its preview before writing anything', async () => {
    const dir = workDir();
    const client = await connect(dir);
    const long = 'a'.repeat(73);
    const refused = await call(client, 'engrave_star_map', { date: MOMENT.date, time_zone: MOMENT.time_zone, latitude: MOMENT.latitude, longitude: MOMENT.longitude, file_name: long });
    expect(refused.error).toBe(true);
    expect(refused.text).toContain('72');
    expect(readdirSync(dir)).toEqual([]);
    const fits = await call(client, 'engrave_star_map', { date: MOMENT.date, time_zone: MOMENT.time_zone, latitude: MOMENT.latitude, longitude: MOMENT.longitude, file_name: 'a'.repeat(72) });
    expect(fits.error, fits.text).toBe(false);
    expect(readdirSync(dir).sort()).toEqual([`${'a'.repeat(72)}-preview.png`, `${'a'.repeat(72)}.svg`]);
    const noPreview = await call(client, 'engrave_star_map', { date: MOMENT.date, time_zone: MOMENT.time_zone, latitude: MOMENT.latitude, longitude: MOMENT.longitude, file_name: 'b'.repeat(80), preview: false });
    expect(noPreview.error, noPreview.text).toBe(false);
  });

  it('does not follow a symlink planted at the target', () => {
    const out = workDir();
    const outside = join(workDir(), 'victim.txt');
    writeFileSync(outside, 'untouched');
    symlinkSync(outside, join(out, 'map.pdf'));
    expect(writeOutput(out, 'map', 'pdf', 'data')).toBe(join(realOut(out), 'map-2.pdf'));
    expect(readFileSync(outside, 'utf8')).toBe('untouched');
    expect(() => writeOutput(out, '../x', 'pdf', 'data')).toThrow(RefusedError);
  });
});

function realOut(dir: string): string {
  return dirname(writeOutput(dir, 'probe', 'txt', ''));
}
