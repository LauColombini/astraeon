/**
 * Muestras de la ampliación del catálogo (iteración 7) para `docs/iteration-7/catalog/`: cada diseño
 * nuevo y cada paleta sobre el MISMO cielo (Córdoba, 14/09/2024 04:35: Luna gibosa creciente con
 * Marte, Júpiter y Saturno), con el mismo pipeline del archivo final (`buildPoster`). Más una hoja
 * de contacto por grupo.
 *
 *   npm run catalog-samples -w @astraeon/poster-export -- [dirSalida]
 */
import { PALETTES, PALETTE_READY, POSTER_STYLES, palettesFor, renderSvg, type PaletteId, type StyleId } from '@astraeon/render-engine';
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildPoster, type PosterSpec } from '../src/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? join(root, 'docs/iteration-7/catalog'));
mkdirSync(outDir, { recursive: true });

const MOMENT = { local: '2024-09-14T04:35', timeZone: 'America/Argentina/Cordoba', latitude: -31.4201, longitude: -64.1888, placeName: 'Córdoba, Argentina' } as const;

function spec(styleId: StyleId, paletteId?: PaletteId): PosterSpec {
  const family = POSTER_STYLES[styleId].family;
  return {
    ...MOMENT,
    styleId,
    sizeId: '40x50',
    ...(paletteId !== undefined && { paletteId }),
    ...(family === 'newborn'
      ? { title: 'Bienvenida al mundo', dedication: 'Llegaste con las primeras luces y todo cambió.', newborn: { name: 'Martina Sofía', weightGrams: 3250, weightUnit: 'kg', lengthMm: 495 } }
      : family === 'pets'
        ? { title: 'La noche que llegaste a casa', dedication: 'Desde entonces, la casa tiene otro ruido.' }
        : { title: 'La noche que empezó todo', dedication: 'Bajo este cielo nos encontramos.' }),
  };
}

async function render(name: string, s: PosterSpec, width: number): Promise<Buffer> {
  const built = buildPoster(s);
  if (built.report.missingGlyphs.length > 0 || built.report.truncated.length > 0) throw new Error(`${name}: glifos [${built.report.missingGlyphs.join('')}] truncado [${built.report.truncated.join(',')}]`);
  const png = new Resvg(renderSvg(built.scene), { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false }, background: built.scene.background }).render().asPng();
  await sharp(png).webp({ quality: 84 }).toFile(join(outDir, `${name}.webp`));
  return png;
}

/** Hoja de contacto: miniaturas en filas de `columns`, sobre fondo neutro. */
async function sheet(name: string, images: readonly Buffer[], columns: number): Promise<void> {
  const w = 300;
  const h = 375;
  const gap = 12;
  const rows = Math.ceil(images.length / columns);
  const tiles = await Promise.all(images.map((img) => sharp(img).resize(w, h).png().toBuffer()));
  await sharp({ create: { width: columns * (w + gap) + gap, height: rows * (h + gap) + gap, channels: 3, background: '#d9d6cf' } })
    .composite(tiles.map((input, i) => ({ input, left: gap + (i % columns) * (w + gap), top: gap + Math.floor(i / columns) * (h + gap) })))
    .webp({ quality: 82 })
    .toFile(join(outDir, `${name}.webp`));
}

const designs: StyleId[] = ['newborn-welcome', 'newborn-guide-star', 'newborn-moon', 'newborn-night', 'pet-home'];
const designImages: Buffer[] = [];
for (const id of designs) designImages.push(await render(`design-${id}`, spec(id), 1000));
await sheet('sheet-designs', designImages, 5);

const newbornImages: Buffer[] = [];
const occasionImages: Buffer[] = [];
for (const styleId of Object.keys(PALETTE_READY) as StyleId[]) {
  for (const paletteId of palettesFor(POSTER_STYLES[styleId])) {
    const img = await render(`palette-${styleId}-${paletteId}`, spec(styleId, paletteId), 700);
    (PALETTES[paletteId].occasion === 'newborn' ? newbornImages : occasionImages).push(img);
  }
}
await sheet('sheet-newborn-tones', newbornImages, 6);
await sheet('sheet-occasion-palettes', occasionImages, 7);
process.stdout.write(`catalog-samples: ${designImages.length + newbornImages.length + occasionImages.length} muestras en ${outDir}\n`);
