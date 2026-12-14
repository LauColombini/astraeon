/**
 * Regresión visual: cada estilo se rasteriza a tamaño chico y se compara con una imagen de
 * referencia versionada. Regenerar a conciencia (tras revisar el cambio a ojo):
 *
 *   UPDATE_GOLDEN=1 npm run test -w @astraeon/poster-export
 */
import { POSTER_STYLES, STYLE_IDS, renderSvg } from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildPoster } from '../src/index.ts';

const WIDTH = 420;
/** Diferencia media por canal admitida (0-255): absorbe el antialiasing entre plataformas, no un cambio de diseño. */
const MAX_MEAN_DIFFERENCE = 1.2;
/** Fracción máxima de píxeles con una diferencia notoria (> 48/255 en algún canal). */
const MAX_CHANGED_FRACTION = 0.01;
const update = process.env['UPDATE_GOLDEN'] === '1';

async function raster(styleId: (typeof STYLE_IDS)[number]): Promise<{ data: Buffer; width: number; height: number }> {
  const { scene } = buildPoster({
    local: '2020-06-21T22:00',
    timeZone: 'America/Argentina/Buenos_Aires',
    latitude: -34.6037,
    longitude: -58.3816,
    placeName: 'Buenos Aires, Argentina',
    title: 'La noche que empezó todo',
    dedication: 'Bajo este cielo nos encontramos.',
    styleId,
    sizeId: '30x40',
    ...(POSTER_STYLES[styleId].skyCount === 2 && {
      caption: 'Donde nos conocimos',
      extraSkies: [{ local: '2025-01-12T23:00', timeZone: 'Europe/Madrid', latitude: 40.4168, longitude: -3.7038, placeName: 'Madrid, España', caption: 'Donde dijimos que sí' }],
    }),
  });
  const png = new Resvg(renderSvg(scene), { fitTo: { mode: 'width', value: WIDTH }, font: { loadSystemFonts: false }, background: scene.background }).render().asPng();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

describe('regresión visual de los estilos', () => {
  for (const styleId of STYLE_IDS) {
    it(styleId, async () => {
      const path = fileURLToPath(new URL(`./golden/${styleId}.png`, import.meta.url));
      const actual = await raster(styleId);
      if (update || !existsSync(path)) {
        writeFileSync(path, await sharp(actual.data, { raw: { width: actual.width, height: actual.height, channels: 3 } }).png({ compressionLevel: 9 }).toBuffer());
        if (!update) throw new Error(`No existía la referencia ${path}: se generó ahora. Revisala y volvé a correr.`);
        return;
      }
      const golden = await sharp(readFileSync(path)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([golden.info.width, golden.info.height]).toEqual([actual.width, actual.height]);
      let sum = 0;
      let changed = 0;
      for (let i = 0; i < actual.data.length; i += 3) {
        const d0 = Math.abs((actual.data[i] ?? 0) - (golden.data[i] ?? 0));
        const d1 = Math.abs((actual.data[i + 1] ?? 0) - (golden.data[i + 1] ?? 0));
        const d2 = Math.abs((actual.data[i + 2] ?? 0) - (golden.data[i + 2] ?? 0));
        sum += d0 + d1 + d2;
        if (Math.max(d0, d1, d2) > 48) changed += 1;
      }
      expect(sum / actual.data.length, 'diferencia media').toBeLessThan(MAX_MEAN_DIFFERENCE);
      expect(changed / (actual.data.length / 3), 'fracción de píxeles cambiados').toBeLessThan(MAX_CHANGED_FRACTION);
    });
  }
});
