/**
 * Genera `src/catalog-data.ts`: lo que la tienda web necesita saber de cada diseño (nombre, familia,
 * colores de muestra, elementos por defecto y cuáles aplican) sin importar los templates.
 * Correr después de tocar un template: `npm run build:catalog -w @astraeon/render-engine`.
 * `test/catalog.test.ts` falla si el archivo quedó desactualizado.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DESIGN_CATALOG, OCCASION_NAMES_ES, PALETTES, PALETTE_IDS, PALETTE_READY, POSTER_STYLES, elementApplicability, palettesFor, templateElements, type PaletteColors } from '../src/index.ts';

const entries = DESIGN_CATALOG.map((summary) => {
  const style = POSTER_STYLES[summary.id];
  return { ...summary, elements: templateElements(style), applicable: elementApplicability(style), palettes: palettesFor(style), basePalette: PALETTE_READY[summary.id]?.base ?? null };
});

const swatch = (c: PaletteColors): { paper: string; disc: string; ink: string; accent: string } => ({ paper: c.paper, disc: typeof c.disc === 'string' ? c.disc : c.disc.inner, ink: c.ink, accent: c.accent });
const palettes = PALETTE_IDS.map((id) => {
  const p = PALETTES[id];
  return {
    id,
    name: p.name,
    occasion: p.occasion,
    occasionName: OCCASION_NAMES_ES[p.occasion],
    swatches: { ...(p.variants.dark !== undefined && { dark: swatch(p.variants.dark) }), ...(p.variants.light !== undefined && { light: swatch(p.variants.light) }) },
  };
});

const body = `// Generado por scripts/build-catalog.ts a partir de los templates. No editar a mano.
import type { PaletteInfo, StyleInfo } from './catalog.ts';

export const STYLE_INFO_LIST: readonly StyleInfo[] = ${JSON.stringify(entries, null, 2)};

export const PALETTE_INFO_LIST: readonly PaletteInfo[] = ${JSON.stringify(palettes, null, 2)};
`;
writeFileSync(fileURLToPath(new URL('../src/catalog-data.ts', import.meta.url)), body);
process.stdout.write(`catalog-data.ts: ${entries.length} diseños\n`);
