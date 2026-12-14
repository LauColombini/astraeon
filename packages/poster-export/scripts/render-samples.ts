/**
 * Genera mapas de ejemplo de los cuatro estilos con exactamente el mismo cielo, para
 * comparar solo las decisiones gráficas.
 *
 *   npm run samples -w @astraeon/poster-export -- [dirSalida] [sizeId]
 */
import { POSTER_STYLES, renderSvg, STYLE_IDS, type PosterSizeId } from '@astraeon/render-engine';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildPoster, exportWebp, type PosterSpec } from '../src/index.ts';

const outDir = resolve(process.argv[2] ?? 'var/samples');
const sizeId = (process.argv[3] ?? '40x50') as PosterSizeId;
mkdirSync(outDir, { recursive: true });

const base: Omit<PosterSpec, 'styleId' | 'sizeId'> = {
  local: '2020-06-21T22:00',
  timeZone: 'America/Argentina/Buenos_Aires',
  latitude: -34.6037,
  longitude: -58.3816,
  placeName: 'Buenos Aires, Argentina',
  title: 'La noche que empezó todo',
  dedication: 'Bajo este cielo nos encontramos.\nDesde entonces, todas las noches se parecen un poco a esta.',
};

// Los diseños de dos cielos piden un segundo momento: esta muestra recorre solo los de un cielo.
for (const styleId of STYLE_IDS.filter((id) => POSTER_STYLES[id].skyCount === 1)) {
  const started = performance.now();
  const poster = buildPoster({ ...base, styleId, sizeId });
  const composed = performance.now();
  const svg = renderSvg(poster.scene);
  writeFileSync(resolve(outDir, `${styleId}-${sizeId}.svg`), svg);
  writeFileSync(resolve(outDir, `${styleId}-${sizeId}.webp`), await exportWebp(poster.scene, 1500));
  console.log(
    `${styleId.padEnd(15)} ${sizeId} estrellas=${poster.report.starCount} rótulos=${poster.report.constellationLabels.length} svg=${(svg.length / 1024).toFixed(0)}KB ` +
      `cielo+escena=${(composed - started).toFixed(0)}ms sinGlifo=[${poster.report.missingGlyphs.join('')}]`,
  );
}
