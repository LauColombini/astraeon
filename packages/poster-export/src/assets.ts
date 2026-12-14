import type { SkyData, StarCatalog } from '@astraeon/astro-engine';
import { ALL_FONT_FILES, createFontLibrary, type FontLibrary } from '@astraeon/render-engine';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { cachedStarCatalogPath, readCachedStarCatalog } from './star-catalog.ts';

const require = createRequire(import.meta.url);

function packageDir(name: string): string {
  return dirname(require.resolve(`${name}/package.json`));
}

/** Directorio con los archivos de tipografía del póster. */
export function fontsDirectory(): string {
  return join(packageDir('@astraeon/render-engine'), 'assets', 'fonts');
}

/** Directorio con los datos astronómicos (catálogo, constelaciones, Vía Láctea). */
export function skyDataDirectory(): string {
  return join(packageDir('@astraeon/astro-engine'), 'data');
}

let fonts: FontLibrary | undefined;
let sky: SkyData | undefined;

/** Carga (una sola vez) las tipografías del póster desde el disco. */
export function loadFontLibrary(): FontLibrary {
  if (fonts === undefined) {
    const dir = fontsDirectory();
    const files: Record<string, ArrayBuffer> = {};
    for (const name of ALL_FONT_FILES) {
      const buffer = readFileSync(join(dir, name));
      files[name] = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    }
    fonts = createFontLibrary(files);
  }
  return fonts;
}

/**
 * Carga (una sola vez) los datos astronómicos desde el disco. El catálogo estelar sale del paquete
 * si está (copia de desarrollo) y, si no, del caché local donde lo deja `ensureStarCatalog` (distribución
 * pública, que no lo incluye; ADR 0027). Nunca toca la red: si no está en ninguno de los dos, falla
 * diciendo cómo conseguirlo.
 */
export function loadSkyData(): SkyData {
  if (sky === undefined) {
    const bundled = join(skyDataDirectory(), 'stars.json');
    let stars: StarCatalog;
    if (existsSync(bundled)) stars = JSON.parse(readFileSync(bundled, 'utf8')) as StarCatalog;
    else {
      const cached = readCachedStarCatalog();
      if (cached === null) {
        throw new Error(`Falta el catálogo estelar: no viene con Astraeon y todavía no se descargó (se esperaba en ${cachedStarCatalogPath()}). Corré "astraeon data fetch" una vez.`);
      }
      stars = cached;
    }
    sky = loadSkyDataWith(stars);
  }
  return sky;
}

/**
 * Datos astronómicos con un catálogo estelar provisto por quien llama (el de `ensureStarCatalog`):
 * así la distribución pública funciona sin incluir `stars.json`. Constelaciones, nombres y Vía
 * Láctea salen del paquete.
 */
export function loadSkyDataWith(stars: StarCatalog): SkyData {
  const dir = skyDataDirectory();
  const read = <T>(name: string): T => JSON.parse(readFileSync(join(dir, name), 'utf8')) as T;
  return { stars, constellations: read('constellations.json'), starNames: read('star-names.json'), milkyWay: read('milky-way.json') };
}
