/** The command line end to end, with the star catalogue injected (no network, no user cache). */
import { loadSkyData } from '@astraeon/poster-export';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { joinNegativeNumbers, parseRenderArgs } from '../src/args.ts';
import { run, type CliIo } from '../src/main.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function workDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'astraeon-cli-'));
  dirs.push(dir);
  return dir;
}

function io(): CliIo & { readonly stdout: string[]; readonly stderr: string[]; readonly requests: { localFile?: string; allowDownload: boolean }[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const requests: { localFile?: string; allowDownload: boolean }[] = [];
  return {
    stdout,
    stderr,
    requests,
    out: (line) => stdout.push(line),
    err: (line) => stderr.push(line),
    catalog: (options) => {
      requests.push({ allowDownload: options.allowDownload, ...(options.localFile !== undefined && { localFile: options.localFile }) });
      return Promise.resolve({ catalog: loadSkyData().stars, path: '/cache/stars.json', source: 'cache' });
    },
  };
}

const BASE = ['render', '--date', '1997-05-06', '--time', '22:00', '--tz', 'America/Argentina/Buenos_Aires', '--lat', '-34.6037', '--lon', '-58.3816', '--place', 'Buenos Aires, Argentina', '--title', 'Nuestra noche', '--size', 'a4'];

describe('astraeon render', () => {
  it('writes a PDF, an SVG and a PNG of the requested map', async () => {
    const dir = workDir();
    const cli = io();
    expect(await run([...BASE, '--out', join(dir, 'map.pdf')], cli)).toBe(0);
    expect(readFileSync(join(dir, 'map.pdf')).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(cli.stdout).toEqual([join(dir, 'map.pdf')]);
    expect(cli.stderr.join('\n')).toContain('Credit: ESA');

    expect(await run([...BASE, '--bleed', '--out', join(dir, 'map.svg')], cli)).toBe(0);
    const svg = readFileSync(join(dir, 'map.svg'), 'utf8');
    expect(svg).toMatch(/^<svg[^>]*width="216"/);
    expect(svg).not.toMatch(/<text|font-family/);

    expect(await run([...BASE, '--dpi', '72', '--out', join(dir, 'nested', 'map.png')], cli)).toBe(0);
    expect(readFileSync(join(dir, 'nested', 'map.png')).subarray(1, 4).toString('latin1')).toBe('PNG');
  });

  it('prints the map in English by default and in Spanish on request', async () => {
    const dir = workDir();
    const cli = io();
    expect(await run([...BASE, '--out', join(dir, 'en.svg')], cli)).toBe(0);
    expect(readFileSync(join(dir, 'en.svg'), 'utf8')).toMatch(/Sky chart over Buenos Aires, Argentina, 6 May 1997 · 22:00\./);
    expect(await run([...BASE, '--lang', 'es', '--out', join(dir, 'es.svg')], cli)).toBe(0);
    expect(readFileSync(join(dir, 'es.svg'), 'utf8')).toMatch(/Carta del cielo sobre Buenos Aires, Argentina, 6 de mayo de 1997 · 22:00 h\./);
    expect(await run([...BASE, '--lang', 'fr', '--out', join(dir, 'fr.svg')], cli)).toBe(2);
    // Same sky either way: only words change, so both files draw the same number of stars.
    const stars = (file: string): string | undefined => /(\d+) (?:stars|estrellas)/.exec(readFileSync(join(dir, file), 'utf8'))?.[1];
    expect(stars('en.svg')).toBe(stars('es.svg'));
  });

  it('says so when the clock time did not exist that day', async () => {
    const cli = io();
    expect(await run(['render', '--date', '2021-03-28', '--time', '02:30', '--tz', 'Europe/Madrid', '--lat', '40.4', '--lon', '-3.7', '--out', join(workDir(), 'gap.svg')], cli)).toBe(0);
    expect(cli.stderr.join('\n')).toMatch(/02:30 did not exist that day/);
  });

  it('prints the help after any command too', async () => {
    const cli = io();
    expect(await run(['render', '--help'], cli)).toBe(0);
    expect(await run(['engrave', '--help'], cli)).toBe(0);
    expect(cli.stdout.join('\n')).toMatch(/Usage:/);
    expect(cli.stderr).toEqual([]);
  });

  it('does not overwrite a file unless asked to', async () => {
    const dir = workDir();
    const cli = io();
    const out = join(dir, 'map.svg');
    expect(await run([...BASE, '--out', out], cli)).toBe(0);
    expect(await run([...BASE, '--out', out], cli)).toBe(2);
    expect(cli.stderr.at(-1)).toMatch(/already exists/);
    expect(await run([...BASE, '--out', out, '--force'], cli)).toBe(0);
  });

  it('rejects wrong input before touching the catalogue or the disk', async () => {
    const dir = workDir();
    const out = join(dir, 'x.pdf');
    const cases: [string[], RegExp][] = [
      [['render', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', out], /--date is required/],
      [['render', '--date', '1997-05-06', '--lat', '0', '--lon', '0', '--out', out], /--tz is required/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '95', '--lon', '0', '--out', out], /--lat must be a number between -90 and 90/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', out, '--style', 'nope'], /Unknown style/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', join(dir, 'x.tiff')], /Unknown format/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', out, '--dpi', '300'], /--dpi only applies to PNG/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', out, '--bogus'], /bogus/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', out, '--title', 'Noche 🌙'], /cannot draw/],
      [['render', '--date', '1997-05-06', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--size', '60x90', '--dpi', '600', '--out', join(dir, 'x.png')], /too large/],
      [['frobnicate'], /Unknown command/],
    ];
    for (const [argv, message] of cases) {
      const cli = io();
      expect(await run(argv, cli), argv.join(' ')).toBe(2);
      expect(cli.stderr.join('\n')).toMatch(message);
    }
    expect(existsSync(out)).toBe(false);
  });

  it('a bad zone, date or year is a wrong request explained in English', async () => {
    for (const [date, tz, message] of [
      ['1997-05-06', 'Nope/Zone', /Unknown time zone/],
      ['2000-02-30', 'Europe/London', /does not exist/],
      ['2051-01-01', 'Europe/London', /between 1900 and 2050/],
    ] as const) {
      const cli = io();
      expect(await run(['render', '--date', date, '--tz', tz, '--lat', '0', '--lon', '0', '--out', join(workDir(), 'x.pdf')], cli)).toBe(2);
      expect(cli.stderr.join('\n')).toMatch(message);
    }
  });

  it('--offline and --catalog-file reach the catalogue loader', async () => {
    const cli = io();
    await run([...BASE, '--offline', '--catalog-file', '/tmp/hip_main.dat', '--out', join(workDir(), 'm.svg')], cli);
    expect(cli.requests).toEqual([{ allowDownload: false, localFile: '/tmp/hip_main.dat' }]);
  });

  it('negative coordinates work without the = form', () => {
    expect(joinNegativeNumbers(['--lat', '-34.6', '--lon', '-58', '--title', '-x'])).toEqual(['--lat=-34.6', '--lon=-58', '--title', '-x']);
    const request = parseRenderArgs(BASE.slice(1).concat('--out', 'a.pdf'));
    expect([request.latitude, request.longitude, request.local, request.showTime]).toEqual([-34.6037, -58.3816, '1997-05-06T22:00', true]);
    expect(parseRenderArgs(['--date', '2020-01-01', '--tz', 'UTC', '--lat', '0', '--lon', '0', '--out', 'a.pdf']).showTime).toBe(false);
  });
});

describe('listings and data', () => {
  it('lists designs and sizes, and reports the catalogue state', async () => {
    const cli = io();
    expect(await run(['styles'], cli)).toBe(0);
    expect(cli.stdout.some((line) => line.startsWith('celestial-noir'))).toBe(true);
    expect(cli.stdout.find((line) => line.startsWith('two-skies-side'))).toMatch(/\(two skies\)/);
    expect(await run(['sizes'], cli)).toBe(0);
    expect(cli.stdout).toContain('a4       210 × 297 mm');
    expect(await run(['data', 'status'], cli)).toBe(0);
    expect(cli.stdout.at(-1)).toMatch(/ready \(15544 stars\)/);
    expect(await run(['data', 'fetch', '--file', import.meta.filename], cli)).toBe(0);
    expect(await run(['data', 'fetch', '--file', join(workDir(), 'missing.dat')], io())).toBe(2);
    expect(cli.requests.at(-1)).toEqual({ allowDownload: true, localFile: import.meta.filename });
    expect(await run([], cli)).toBe(0);
    expect(cli.stdout.at(-1)).toMatch(/Usage:/);
  });
});

describe('notes about texts and two skies', () => {
  it('says when a title had to be cut, and which of two moments was in twilight', async () => {
    const dir = workDir();
    const long = io();
    expect(await run(['render', '--date', '2021-06-21', '--time', '02:00', '--tz', 'Europe/Madrid', '--lat', '40.4168', '--lon', '-3.7038', '--title', 'W'.repeat(60), '--place', 'M'.repeat(60), '--out', join(dir, 'long.svg')], long)).toBe(0);
    expect(long.stderr.join('\n')).toMatch(/the title did not fit in this design and was cut/);
    expect(await run(['render', '--date', '2021-06-21', '--tz', 'Europe/Madrid', '--lat', '40.4', '--lon', '-3.7', '--place', 'M'.repeat(61), '--out', join(dir, 'x.svg')], io())).toBe(2);
    const two = io();
    const second = ['--date2', '2021-11-20', '--time2', '18:00', '--tz2', 'Europe/Madrid', '--lat2', '40.4168', '--lon2', '-3.7038'];
    expect(await run(['render', '--style', 'two-skies-side', '--date', '2015-02-14', '--time', '23:30', '--tz', 'America/Argentina/Buenos_Aires', '--lat', '-34.6037', '--lon', '-58.3816', ...second, '--out', join(dir, 'two.svg')], two)).toBe(0);
    expect(two.stderr.join('\n')).toMatch(/twilight at the second moment/);
    expect(two.stderr.join('\n')).not.toMatch(/first moment/);
  });
});

describe('time zones', () => {
  it('refuses a UTC offset: it knows nothing about daylight saving', async () => {
    const dir = workDir();
    for (const tz of ['+01:00', 'UTC+1', 'GMT-3', '0100']) {
      const cli = io();
      expect(await run(['render', '--date', '2021-06-21', '--tz', tz, '--lat', '40.4', '--lon', '-3.7', '--out', join(dir, 'x.svg')], cli), tz).toBe(2);
      expect(cli.stderr.join('\n')).toMatch(/IANA time zone name/);
    }
    expect(existsSync(join(dir, 'x.svg'))).toBe(false);
  });
});

describe('notes about the light of the moment', () => {
  it('says so when the Sun was up, and stays quiet at night', async () => {
    const dir = workDir();
    const noon = io();
    expect(await run(['render', '--date', '2021-06-21', '--time', '12:00', '--tz', 'Europe/Madrid', '--lat', '40.4168', '--lon', '-3.7038', '--out', join(dir, 'noon.svg')], noon)).toBe(0);
    expect(noon.stderr.join('\n')).toMatch(/the Sun was above the horizon/);
    const night = io();
    expect(await run(['render', '--date', '2021-06-21', '--time', '02:00', '--tz', 'Europe/Madrid', '--lat', '40.4168', '--lon', '-3.7038', '--out', join(dir, 'night.svg')], night)).toBe(0);
    expect(night.stderr.join('\n')).not.toMatch(/Sun|twilight/);
  });
});

describe('astraeon engrave', () => {
  it('writes a simulated picture of the piece next to the fabrication file when asked', async () => {
    const dir = workDir();
    const cli = io();
    const moment = ['--date', '2021-11-20', '--time', '18:00', '--tz', 'Europe/Madrid', '--lat', '40.4168', '--lon', '-3.7038'];
    expect(await run(['engrave', ...moment, '--back-initials', 'L & M', '--out', join(dir, 'p.dxf'), '--preview', join(dir, 'p.png')], cli)).toBe(0);
    expect(cli.stdout).toEqual([join(dir, 'p.dxf'), join(dir, 'p.png')]);
    expect(readFileSync(join(dir, 'p.png')).subarray(1, 4).toString('latin1')).toBe('PNG');
    expect(cli.stderr.join('\n')).toMatch(/simulation of the engraved piece, not a photograph/);
    // Not a PNG name, or a file that is already there: refused before writing anything.
    expect(await run(['engrave', ...moment, '--out', join(dir, 'q.dxf'), '--preview', join(dir, 'q.jpg')], cli)).toBe(2);
    expect(await run(['engrave', ...moment, '--out', join(dir, 'r.dxf'), '--preview', join(dir, 'p.png')], cli)).toBe(2);
    expect(existsSync(join(dir, 'q.dxf')) || existsSync(join(dir, 'r.dxf'))).toBe(false);
  });

  const MOMENT = ['--date', '1997-05-06', '--time', '22:00', '--tz', 'America/Argentina/Buenos_Aires', '--lat', '-34.6037', '--lon', '-58.3816'];

  it('writes fabrication files in DXF and SVG, front and back, and says what they are not', async () => {
    const dir = workDir();
    const cli = io();
    expect(await run(['engrave', ...MOMENT, '--level', 'celestial', '--out', join(dir, 'front.dxf')], cli)).toBe(0);
    const dxf = readFileSync(join(dir, 'front.dxf'), 'utf8');
    expect(dxf).toContain('ENGRAVE_FILL');
    expect(dxf).not.toContain('REFERENCE');
    expect(dxf.trimEnd().endsWith('EOF')).toBe(true);
    const notes = cli.stderr.join('\n');
    expect(notes).toMatch(/Units are millimetres/);
    expect(notes).toMatch(/Power, speed and passes .* are not included/);
    expect(notes).toMatch(/test on scrap material first/);

    expect(await run(['engrave', ...MOMENT, '--reference', '--out', join(dir, 'front-ref.dxf')], cli)).toBe(0);
    expect(readFileSync(join(dir, 'front-ref.dxf'), 'utf8')).toContain('REFERENCE');
    expect(cli.stderr.at(-2)).toMatch(/do not engrave it|Warning/);

    expect(await run(['engrave', ...MOMENT, '--side', 'back', '--back-initials', 'L & M', '--back-date', '6 de mayo de 1997', '--out', join(dir, 'back.svg')], cli)).toBe(0);
    const svg = readFileSync(join(dir, 'back.svg'), 'utf8');
    expect(svg).toMatch(/width="25mm"/);
    expect(svg).not.toMatch(/<text|font-family/);
  });

  it('refuses what cannot be made, without writing a file', async () => {
    const dir = workDir();
    const cases: [string[], RegExp][] = [
      [['--profile', 'pendant-circle-20-steel-polished', '--level', 'atlas', '--out', join(dir, 'a.dxf')], /Unknown level/],
      [['--side', 'back', '--back-name', 'Un nombre larguísimo que seguramente no entra en la pieza', '--out', join(dir, 'b.dxf')], /TEXT_TOO_LONG/],
      [['--side', 'back', '--out', join(dir, 'c.dxf')], /needs some text/],
      [['--profile', 'nope', '--out', join(dir, 'd.dxf')], /Unknown piece/],
      [['--out', join(dir, 'e.pdf')], /Unknown format/],
      [['--level', 'huge', '--out', join(dir, 'f.dxf')], /Unknown level/],
    ];
    for (const [extra, message] of cases) {
      const cli = io();
      expect(await run(['engrave', ...MOMENT, ...extra], cli), extra.join(' ')).toBe(2);
      expect(cli.stderr.join('\n')).toMatch(message);
    }
    for (const name of ['a.dxf', 'b.dxf', 'c.dxf', 'd.dxf', 'e.pdf', 'f.dxf']) expect(existsSync(join(dir, name)), name).toBe(false);
  });

  it('lists the pieces', async () => {
    const cli = io();
    expect(await run(['profiles'], cli)).toBe(0);
    expect(cli.stdout).toHaveLength(15);
    expect(cli.stdout[0]).toMatch(/^pendant-circle-20-steel-polished\s+circle 20 mm/);
  });
});

describe('astraeon render with two skies', () => {
  const FIRST = ['--date', '2015-03-14', '--time', '21:30', '--tz', 'America/Argentina/Buenos_Aires', '--lat', '-34.6037', '--lon', '-58.3816', '--place', 'Buenos Aires'];
  const SECOND = ['--date2', '2021-11-20', '--time2', '18:00', '--tz2', 'Europe/Madrid', '--lat2', '40.4168', '--lon2', '-3.7038', '--place2', 'Madrid'];

  it('draws both moments, and they are different skies', async () => {
    const dir = workDir();
    const cli = io();
    expect(await run(['render', ...FIRST, ...SECOND, '--style', 'two-skies-side', '--size', 'a4', '--out', join(dir, 'two.svg')], cli), cli.stderr.join('\n')).toBe(0);
    const two = readFileSync(join(dir, 'two.svg'), 'utf8');
    expect(await run(['render', ...FIRST, ...SECOND.map((v, i) => (i % 2 === 1 ? (FIRST[i] ?? v) : v)), '--style', 'two-skies-side', '--size', 'a4', '--out', join(dir, 'same.svg')], cli)).toBe(0);
    expect(two).not.toBe(readFileSync(join(dir, 'same.svg'), 'utf8'));
  });

  it('asks for the second moment, and refuses it on a one-sky design', async () => {
    const dir = workDir();
    let cli = io();
    expect(await run(['render', ...FIRST, '--style', 'two-hearts', '--out', join(dir, 'a.pdf')], cli)).toBe(2);
    expect(cli.stderr.join('\n')).toMatch(/draws two skies/);
    cli = io();
    expect(await run(['render', ...FIRST, ...SECOND, '--out', join(dir, 'b.pdf')], cli)).toBe(2);
    expect(cli.stderr.join('\n')).toMatch(/draws one sky/);
    cli = io();
    expect(await run(['render', ...FIRST, '--date2', '2021-11-20', '--tz2', 'Europe/Madrid', '--lat2', '95', '--lon2', '0', '--style', 'two-hearts', '--out', join(dir, 'c.pdf')], cli)).toBe(2);
    expect(cli.stderr.join('\n')).toMatch(/lat2/);
    expect(existsSync(join(dir, 'a.pdf')) || existsSync(join(dir, 'b.pdf')) || existsSync(join(dir, 'c.pdf'))).toBe(false);
  });
});
