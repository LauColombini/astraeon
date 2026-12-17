/**
 * Catálogo estelar "en el primer uso".
 *
 * El catálogo Hipparcos es de ESA y se distribuye bajo CC BY-NC 3.0 IGO: la distribución pública de
 * Astraeon NO lo incluye. La primera vez que hace falta, la herramienta baja `hip_main.dat` de su
 * fuente oficial a la máquina de quien la usa, verifica su SHA-256 contra el valor fijo con el que
 * se validó el motor, construye el catálogo compacto (misma función pura que usa el repo) y lo deja
 * en un caché local. Después no vuelve a tocar la red.
 *
 * Nada se instala ni se ejecuta: lo descargado es un archivo de datos de texto, con tope de tamaño,
 * y si el checksum no coincide se descarta sin leerlo.
 */
import { HIP_MAIN_SHA256, buildStarCatalog, type StarCatalog } from '@astraeon/astro-engine';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { gunzipSync } from 'node:zlib';

/**
 * Dónde se publica `hip_main.dat` (catálogo I/239): el espejo oficial de VizieR en el CfA (Harvard)
 * y, de respaldo, la copia que el Internet Archive guardó del CDS, que dejó de responder en esa ruta
 * (diciembre de 2026). Se prueban en orden y da igual cuál responda, porque el contenido se verifica
 * contra el checksum; ninguno garantiza URLs estables, así que la lista es configurable (`ASTRAEON_HIP_MAIN_URL`).
 */
export const HIP_MAIN_SOURCES: readonly string[] = ['https://vizier.cfa.harvard.edu/ftp/cats/I/239/hip_main.dat', 'https://web.archive.org/web/20250627160000id_/https://cdsarc.cds.unistra.fr/ftp/cats/I/239/hip_main.dat'];
/** SHA-256 del catálogo compacto que sale del `hip_main.dat` validado (la construcción es determinista). */
export const STAR_CATALOG_SHA256 = 'ea27703edbacd30127eb78ca172d8df72c782366760e3f7bc64d712761b3fb57';
/** Atribución que hay que mostrar donde se use el catálogo. */
export const STAR_CATALOG_CREDIT = 'ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200 (CC BY-NC 3.0 IGO). Credit: ESA.';

const CACHE_FILE = 'stars-hipparcos-v1.json';
/** El archivo pesa 53 MB; por encima de esto no es el catálogo y se corta la descarga. */
const MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024;
/**
 * Se corta por inactividad, no por duración total: los espejos pueden ser lentos (53 MB a poca
 * velocidad superan cualquier tope fijo razonable) y una descarga que avanza no debe abortarse.
 */
const DOWNLOAD_STALL_MS = 60_000;

export type StarCatalogErrorCode = 'DOWNLOAD_FAILED' | 'CHECKSUM_MISMATCH' | 'LOCAL_FILE_UNREADABLE';

export class StarCatalogError extends Error {
  readonly code: StarCatalogErrorCode;
  constructor(code: StarCatalogErrorCode, message: string) {
    super(message);
    this.name = 'StarCatalogError';
    this.code = code;
  }
}

export interface EnsureStarCatalogOptions {
  /** Carpeta del caché. Por defecto: `ASTRAEON_DATA_DIR` o la carpeta de caché del sistema. */
  readonly cacheDir?: string;
  /** Un `hip_main.dat` (o `.gz`) ya descargado: se usa en lugar de la red. */
  readonly localFile?: string;
  /** URLs a probar en orden. Por defecto: `ASTRAEON_HIP_MAIN_URL` o `HIP_MAIN_SOURCES`. */
  readonly sources?: readonly string[];
  /** `false`: si no está en caché, falla en vez de descargar (para entornos sin red). */
  readonly allowDownload?: boolean;
  readonly fetch?: typeof globalThis.fetch;
  readonly onProgress?: (event: StarCatalogProgress) => void;
}

export type StarCatalogProgress =
  | { readonly phase: 'download'; readonly url: string; readonly receivedBytes: number; readonly totalBytes: number | null }
  | { readonly phase: 'source-failed'; readonly url: string; readonly reason: string }
  | { readonly phase: 'verify' | 'build' | 'cached' };

export interface EnsuredStarCatalog {
  readonly catalog: StarCatalog;
  readonly path: string;
  readonly source: 'cache' | 'download' | 'local-file';
}

/** Carpeta de caché por defecto, según el sistema. */
export function defaultDataDirectory(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string {
  const explicit = env['ASTRAEON_DATA_DIR'];
  if (explicit !== undefined && explicit !== '') return explicit;
  if (platform === 'win32') return join(env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'astraeon');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'astraeon');
  const xdg = env['XDG_CACHE_HOME'];
  return join(xdg !== undefined && xdg !== '' ? xdg : join(homedir(), '.cache'), 'astraeon');
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

function readCached(path: string): StarCatalog | null {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    return null;
  }
  // El caché solo vale si es exactamente el catálogo esperado: un archivo cortado o editado se rehace.
  if (sha256(bytes) !== STAR_CATALOG_SHA256) return null;
  // La forma está garantizada por el checksum de arriba (mismo contenido que el validado).
  return JSON.parse(bytes.toString('utf8')) as StarCatalog;
}

async function download(url: string, options: EnsureStarCatalogOptions): Promise<Buffer> {
  const doFetch = options.fetch ?? globalThis.fetch;
  const controller = new AbortController();
  let stall = setTimeout(() => { controller.abort(); }, DOWNLOAD_STALL_MS);
  const alive = (): void => {
    clearTimeout(stall);
    stall = setTimeout(() => { controller.abort(); }, DOWNLOAD_STALL_MS);
  };
  try {
    return await receive(await doFetch(url, { redirect: 'follow', signal: controller.signal }), url, options, alive);
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`no data for ${String(DOWNLOAD_STALL_MS / 1000)} s`, { cause: error });
    throw error;
  } finally {
    clearTimeout(stall);
  }
}

async function receive(response: Response, url: string, options: EnsureStarCatalogOptions, alive: () => void): Promise<Buffer> {
  if (!response.ok || response.body === null) throw new Error(`HTTP ${String(response.status)}`);
  const declared = Number(response.headers.get('content-length'));
  const totalBytes = Number.isFinite(declared) && declared > 0 ? declared : null;
  if (totalBytes !== null && totalBytes > MAX_DOWNLOAD_BYTES) throw new Error('the file is larger than expected');
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    alive();
    receivedBytes += value.byteLength;
    if (receivedBytes > MAX_DOWNLOAD_BYTES) {
      await reader.cancel();
      throw new Error('the file is larger than expected');
    }
    chunks.push(value);
    options.onProgress?.({ phase: 'download', url, receivedBytes, totalBytes });
  }
  return Buffer.concat(chunks);
}

/** Ruta del catálogo en el caché local (exista o no). */
export function cachedStarCatalogPath(cacheDir: string = defaultDataDirectory()): string {
  return join(cacheDir, CACHE_FILE);
}

/** El catálogo del caché local, o `null` si no está o no es el esperado. Sin red. */
export function readCachedStarCatalog(cacheDir: string = defaultDataDirectory()): StarCatalog | null {
  return readCached(cachedStarCatalogPath(cacheDir));
}

/** CDS sirvió el archivo comprimido y sin comprimir en distintas épocas: se acepta cualquiera de los dos. */
function inflateIfGzip(bytes: Buffer): Buffer {
  return bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes, { maxOutputLength: MAX_DOWNLOAD_BYTES }) : bytes;
}

/** Descomprime si hace falta y exige el checksum del `hip_main.dat` validado. */
function verified(raw: Buffer): Buffer {
  let data: Buffer;
  try {
    data = inflateIfGzip(raw);
  } catch {
    throw new StarCatalogError('CHECKSUM_MISMATCH', 'The file received is not valid gzip; it was discarded.');
  }
  const actual = sha256(data);
  if (actual !== HIP_MAIN_SHA256) {
    throw new StarCatalogError('CHECKSUM_MISMATCH', `The file is not the validated hip_main.dat (sha256 ${actual}, expected ${HIP_MAIN_SHA256}); it was discarded unused.`);
  }
  return data;
}

function manualHint(cacheDir: string): string {
  return `You can download hip_main.dat by hand (catalogue I/239 at CDS, or from https://www.cosmos.esa.int/web/hipparcos/catalogues) and import it with "astraeon data fetch --file hip_main.dat"; the result is kept in ${cacheDir}.`;
}

/**
 * Devuelve el catálogo estelar, consiguiéndolo si hace falta. Orden: caché local → `localFile` →
 * descarga. Lo que entra por `localFile` o por la red pasa siempre por el mismo checksum.
 */
export async function ensureStarCatalog(options: EnsureStarCatalogOptions = {}): Promise<EnsuredStarCatalog> {
  const cacheDir = options.cacheDir ?? defaultDataDirectory();
  const path = cachedStarCatalogPath(cacheDir);
  const cached = readCached(path);
  if (cached !== null) {
    options.onProgress?.({ phase: 'cached' });
    return { catalog: cached, path, source: 'cache' };
  }

  let raw: Buffer;
  let source: 'download' | 'local-file';
  if (options.localFile !== undefined) {
    try {
      raw = readFileSync(options.localFile);
    } catch {
      throw new StarCatalogError('LOCAL_FILE_UNREADABLE', `Could not read ${options.localFile}.`);
    }
    source = 'local-file';
  } else {
    if (options.allowDownload === false) {
      throw new StarCatalogError('DOWNLOAD_FAILED', `The star catalogue is not in ${cacheDir} and downloading is disabled. ${manualHint(cacheDir)}`);
    }
    const override = process.env['ASTRAEON_HIP_MAIN_URL'];
    const sources = options.sources ?? (override !== undefined && override !== '' ? [override] : HIP_MAIN_SOURCES);
    const failures: string[] = [];
    let downloaded: Buffer | null = null;
    // Dos pasadas: los servidores de catálogos tienen caídas breves y un segundo intento suele alcanzar.
    // Lo que llega se verifica acá mismo: un archivo cortado o equivocado cuenta como fuente caída.
    const mismatches: StarCatalogError[] = [];
    for (let pass = 0; pass < 2 && downloaded === null; pass += 1) {
      for (const url of sources) {
        try {
          const received = verified(await download(url, options));
          downloaded = received;
          break;
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          if (error instanceof StarCatalogError && error.code === 'CHECKSUM_MISMATCH') mismatches.push(error);
          failures.push(`${url}: ${reason}`);
          options.onProgress?.({ phase: 'source-failed', url, reason });
        }
      }
    }
    if (downloaded === null) {
      // Si todas respondieron pero con otro archivo, el problema no es la red: se dice tal cual.
      const mismatch = mismatches.at(-1);
      if (mismatch !== undefined && mismatches.length === failures.length) throw mismatch;
      throw new StarCatalogError('DOWNLOAD_FAILED', `Could not download the star catalogue (${[...new Set(failures)].join('; ')}). ${manualHint(cacheDir)}`);
    }
    raw = downloaded;
    source = 'download';
  }

  options.onProgress?.({ phase: 'verify' });
  // Lo descargado ya pasó por acá; un archivo local se verifica ahora, con el error a la vista.
  const data = verified(raw);

  options.onProgress?.({ phase: 'build' });
  const { catalog } = buildStarCatalog(data.toString('latin1'));
  const json = `${JSON.stringify(catalog)}\n`;
  // Escritura atómica: otro proceso nunca ve un caché a medio escribir.
  mkdirSync(cacheDir, { recursive: true });
  const temp = `${path}.${String(process.pid)}.tmp`;
  try {
    writeFileSync(temp, json);
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
  return { catalog, path, source };
}
