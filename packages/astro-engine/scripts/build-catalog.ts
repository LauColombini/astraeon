/**
 * Regenera el catálogo estelar del repo a partir de Hipparcos (ESA 1997, hip_main.dat).
 *
 *   npm run build:catalog -w @astraeon/astro-engine
 *
 * Entrada:  var/ref-data/hip_main.dat  (no versionado; CDS I/239). Otra ruta: HIP_MAIN_PATH.
 * Salida:   packages/astro-engine/data/stars.json y fixtures/faint-reference-stars.json
 *
 * La lógica vive en src/catalog/build-catalog.ts (pura): es la misma que usa la descarga en el primer uso.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { HIP_MAIN_SHA256, buildStarCatalog } from '../src/catalog/build-catalog.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const input = process.env['HIP_MAIN_PATH'] ?? resolve(root, 'var/ref-data/hip_main.dat');
const output = resolve(here, '../data/stars.json');

const bytes = readFileSync(input);
const sha = createHash('sha256').update(bytes).digest('hex');
if (sha !== HIP_MAIN_SHA256) {
  console.error(`build-catalog: ${input} no es el hip_main.dat validado (sha256 ${sha})`);
  process.exit(1);
}
/** Estrellas débiles de alto movimiento propio: solo para los fixtures de validación. */
const { catalog, extra } = buildStarCatalog(bytes.toString('latin1'), { extraHips: [87937, 70890, 24186, 3829, 57939] });

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(catalog)}\n`);
writeFileSync(resolve(here, '../fixtures/faint-reference-stars.json'), `${JSON.stringify(extra)}\n`);

const sirius = catalog.hip.indexOf(32349);
console.log(`stars.json: ${String(catalog.meta.count)} estrellas (mag <= ${String(catalog.meta.magLimit)}); fallback: ${(catalog.meta.fallback ?? []).join(', ') || 'ninguna'}`);
console.log(`control Sirius: ra=${String(catalog.ra[sirius])} dec=${String(catalog.dec[sirius])} mag=${String(catalog.mag[sirius])} bv=${String(catalog.bv[sirius])}`);
