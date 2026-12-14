/**
 * Catálogo estelar en el primer uso. Sin red: la "descarga" es un fetch inyectado. El caso con el
 * archivo real de Hipparcos corre solo si está en disco (HIP_MAIN_PATH o var/ref-data/hip_main.dat).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { STAR_CATALOG_SHA256, StarCatalogError, defaultDataDirectory, ensureStarCatalog, skyDataDirectory } from '../src/index.ts';

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'astraeon-catalog-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const respond = (body: Uint8Array, status = 200): typeof globalThis.fetch => () => Promise.resolve(new Response(status === 200 ? new Blob([new Uint8Array(body)]) : null, { status }));
const HIP_MAIN = process.env['HIP_MAIN_PATH'] ?? resolve(import.meta.dirname, '../../../var/ref-data/hip_main.dat');

describe('catálogo estelar en el primer uso', () => {
  it('el catálogo versionado es exactamente el que la herramienta espera construir', () => {
    const bundled = readFileSync(join(skyDataDirectory(), 'stars.json'));
    expect(createHash('sha256').update(bundled).digest('hex')).toBe(STAR_CATALOG_SHA256);
  });

  it('un archivo que no es el catálogo validado se descarta y no deja caché', async () => {
    const cacheDir = tempDir();
    const attempt = ensureStarCatalog({ cacheDir, sources: ['https://example.invalid/hip_main.dat'], fetch: respond(new TextEncoder().encode('no soy un catálogo')) });
    await expect(attempt).rejects.toMatchObject({ code: 'CHECKSUM_MISMATCH' });
    expect(existsSync(join(cacheDir, 'stars-hipparcos-v1.json'))).toBe(false);
  });

  it('si una fuente entrega otro archivo, se descarta y se prueba la siguiente', async () => {
    const asked: string[] = [];
    const attempt = ensureStarCatalog({
      cacheDir: tempDir(),
      sources: ['https://a.invalid/x', 'https://b.invalid/x'],
      fetch: (url) => {
        const href = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
        asked.push(href);
        return respond(new TextEncoder().encode(href.includes('a.invalid') ? 'no soy un catálogo' : ''), href.includes('a.invalid') ? 200 : 404)(url);
      },
    });
    await expect(attempt).rejects.toMatchObject({ code: 'DOWNLOAD_FAILED', message: expect.stringMatching(/a\.invalid.*not the validated.*b\.invalid.*404/s) as unknown });
    expect(asked.some((url) => url.includes('b.invalid'))).toBe(true);
  });

  it('si ninguna fuente responde, el error dice cómo hacerlo a mano', async () => {
    const attempt = ensureStarCatalog({ cacheDir: tempDir(), sources: ['https://a.invalid/x', 'https://b.invalid/x'], fetch: respond(new Uint8Array(), 404) });
    await expect(attempt).rejects.toBeInstanceOf(StarCatalogError);
    await expect(attempt).rejects.toMatchObject({ code: 'DOWNLOAD_FAILED', message: expect.stringMatching(/a\.invalid.*404.*b\.invalid.*hip_main\.dat by hand/s) as unknown });
  });

  it('sin caché y con la descarga deshabilitada falla sin tocar la red', async () => {
    let called = false;
    const attempt = ensureStarCatalog({ cacheDir: tempDir(), allowDownload: false, fetch: () => ((called = true), Promise.reject(new Error('no'))) });
    await expect(attempt).rejects.toMatchObject({ code: 'DOWNLOAD_FAILED' });
    expect(called).toBe(false);
  });

  it('un caché válido se usa sin red; uno dañado se ignora', async () => {
    const cacheDir = tempDir();
    const file = join(cacheDir, 'stars-hipparcos-v1.json');
    writeFileSync(file, readFileSync(join(skyDataDirectory(), 'stars.json')));
    const fromCache = await ensureStarCatalog({ cacheDir, allowDownload: false });
    expect(fromCache.source).toBe('cache');
    expect(fromCache.catalog.meta.count).toBe(15544);

    writeFileSync(file, readFileSync(file).subarray(0, 1000));
    await expect(ensureStarCatalog({ cacheDir, allowDownload: false })).rejects.toMatchObject({ code: 'DOWNLOAD_FAILED' });
  });

  it('la carpeta de caché respeta ASTRAEON_DATA_DIR y las convenciones del sistema', () => {
    expect(defaultDataDirectory({ ASTRAEON_DATA_DIR: '/datos' }, 'linux')).toBe('/datos');
    expect(defaultDataDirectory({ XDG_CACHE_HOME: '/x' }, 'linux')).toBe(join('/x', 'astraeon'));
    expect(defaultDataDirectory({ LOCALAPPDATA: 'C:\\L' }, 'win32')).toBe(join('C:\\L', 'astraeon'));
    expect(defaultDataDirectory({}, 'darwin')).toMatch(/Library[/\\]Caches[/\\]astraeon$/);
  });

  it.skipIf(!existsSync(HIP_MAIN))('con el hip_main.dat real: descarga (también en gzip), verifica, construye el mismo catálogo y lo deja en caché', async () => {
    const raw = readFileSync(HIP_MAIN);
    const bundled = readFileSync(join(skyDataDirectory(), 'stars.json'));
    for (const body of [raw, gzipSync(raw)]) {
      const cacheDir = tempDir();
      const phases: string[] = [];
      const first = await ensureStarCatalog({ cacheDir, sources: ['https://example.invalid/hip_main.dat'], fetch: respond(body), onProgress: (event) => phases.push(event.phase) });
      expect(first.source).toBe('download');
      expect(readFileSync(first.path).equals(bundled)).toBe(true);
      expect(phases).toContain('download');
      expect(phases.slice(-2)).toEqual(['verify', 'build']);
      const second = await ensureStarCatalog({ cacheDir, allowDownload: false });
      expect(second.source).toBe('cache');
    }
    const local = await ensureStarCatalog({ cacheDir: tempDir(), localFile: HIP_MAIN, allowDownload: false });
    expect(local.source).toBe('local-file');
  }, 60_000);
});
