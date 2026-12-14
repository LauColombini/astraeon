/**
 * One-time data setup for working on this repository:
 *
 *   npm run data                      download the star catalogue from its official source
 *   npm run data -- path/to/hip_main.dat   use a file you already have
 *
 * The Hipparcos catalogue is not shipped with Astraeon (see NOTICE). This script gets it, verifies
 * its checksum and writes the two files the engine and its tests read. Both are git-ignored.
 */
import { buildStarCatalog } from '@astraeon/astro-engine';
import { STAR_CATALOG_CREDIT, ensureStarCatalog } from '@astraeon/poster-export';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { gunzipSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const localFile = process.argv[2];
let reported = 0;
const ensured = await ensureStarCatalog({
  ...(localFile !== undefined && { localFile }),
  onProgress: (event) => {
    if (event.phase === 'source-failed') {
      console.error(`${new URL(event.url).host} failed (${event.reason}); trying the next source …`);
      return;
    }
    if (event.phase !== 'download') {
      console.error(event.phase === 'cached' ? 'Star catalogue already cached.' : `${event.phase} …`);
      return;
    }
    // One line every 10 MB: the file is 53 MB and some mirrors are slow.
    const step = Math.floor(event.receivedBytes / 10_000_000);
    if (step > reported) {
      reported = step;
      console.error(`downloading … ${String(step * 10)} MB`);
    }
  },
});
copyFileSync(ensured.path, resolve(root, 'packages/astro-engine/data/stars.json'));
console.error(`Star catalogue ready: ${String(ensured.catalog.meta.count)} stars (${ensured.source}).`);

// Faint high-proper-motion stars used only by the validation tests: they need the raw file.
if (localFile !== undefined) {
  const raw = readFileSync(localFile);
  const text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('latin1');
  const { extra } = buildStarCatalog(text, { extraHips: [87937, 70890, 24186, 3829, 57939] });
  writeFileSync(resolve(root, 'packages/astro-engine/fixtures/faint-reference-stars.json'), `${JSON.stringify(extra)}\n`);
  console.error('Validation stars written.');
}
console.error(STAR_CATALOG_CREDIT);
