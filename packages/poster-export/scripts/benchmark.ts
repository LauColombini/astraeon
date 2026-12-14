/**
 * Mide el pipeline completo por tamaño: cálculo astronómico, composición, SVG, PDF, PNG a 300 ppi y WebP.
 *
 *   npm run benchmark -w @astraeon/poster-export
 */
import { buildSkyModel, resolveCivilTime } from '@astraeon/astro-engine';
import { POSTER_SIZE_IDS, composePoster, renderSvg } from '@astraeon/render-engine';
import { exportPdf, exportPng, exportWebp, loadFontLibrary, loadSkyData, posterTexts, type PosterSpec } from '../src/index.ts';

const spec: Omit<PosterSpec, 'sizeId'> = {
  local: '2020-06-21T22:00',
  timeZone: 'America/Argentina/Buenos_Aires',
  latitude: -34.6037,
  longitude: -58.3816,
  placeName: 'Buenos Aires, Argentina',
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.',
  styleId: 'deep-cosmos',
};

const time = async <T>(fn: () => T | Promise<T>): Promise<[T, number]> => {
  const start = performance.now();
  const value = await fn();
  return [value, performance.now() - start];
};
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const [, loadMs] = await time(() => {
  loadSkyData();
  loadFontLibrary();
});
const data = loadSkyData();
const fonts = loadFontLibrary();
const moment = resolveCivilTime(spec.local, spec.timeZone);

const skyRuns: number[] = [];
for (let i = 0; i < 25; i += 1) skyRuns.push((await time(() => buildSkyModel({ utcMs: moment.utcMs, latitude: spec.latitude, longitude: spec.longitude }, data)))[1]);
const sky = buildSkyModel({ utcMs: moment.utcMs, latitude: spec.latitude, longitude: spec.longitude }, data);

console.log(`carga de datos y tipografías (una vez): ${loadMs.toFixed(0)} ms`);
console.log(`modelo de cielo (mediana de 25): ${median(skyRuns).toFixed(1)} ms; primera corrida ${skyRuns[0]?.toFixed(1)} ms`);
console.log('tamaño   | escena ms | svg ms | svg KB | pdf ms | pdf KB | png300 ms | png MB | px             | webp ms | RSS MB');

for (const sizeId of POSTER_SIZE_IDS) {
  const composeRuns: number[] = [];
  for (let i = 0; i < 9; i += 1) composeRuns.push((await time(() => composePoster({ sky, styleId: spec.styleId, sizeId, texts: posterTexts({ ...spec, sizeId }) }, fonts)))[1]);
  const { scene } = composePoster({ sky, styleId: spec.styleId, sizeId, texts: posterTexts({ ...spec, sizeId }) }, fonts);
  const [svg, svgMs] = await time(() => renderSvg(scene));
  const [pdf, pdfMs] = await time(() => exportPdf(scene));
  const [png, pngMs] = await time(() => exportPng(scene));
  const [, webpMs] = await time(() => exportWebp(scene, 1200));
  const px = `${Math.round(((scene.width + 6) / 25.4) * 300)}x${Math.round(((scene.height + 6) / 25.4) * 300)}`;
  console.log(
    `${sizeId.padEnd(8)} | ${median(composeRuns).toFixed(0).padStart(9)} | ${svgMs.toFixed(0).padStart(6)} | ${(svg.length / 1024).toFixed(0).padStart(6)} | ${pdfMs.toFixed(0).padStart(6)} | ${(pdf.length / 1024).toFixed(0).padStart(6)} | ${pngMs.toFixed(0).padStart(9)} | ${(png.length / 1e6).toFixed(1).padStart(6)} | ${px.padEnd(14)} | ${webpMs.toFixed(0).padStart(7)} | ${(process.memoryUsage().rss / 1e6).toFixed(0)}`,
  );
}
