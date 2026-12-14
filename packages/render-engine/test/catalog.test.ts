import { describe, expect, it } from 'vitest';
import * as catalog from '../src/catalog.ts';
import { DESIGN_CATALOG, ELEMENT_KEYS, PALETTE_IDS, POSTER_STYLES, STYLE_IDS, elementApplicability, palettesFor, resolveElements, templateElements } from '../src/index.ts';

describe('catálogo público (@astraeon/render-engine/catalog)', () => {
  it('coincide con los templates (si falla: npm run build:catalog)', () => {
    expect(catalog.DESIGN_CATALOG).toEqual(DESIGN_CATALOG);
    for (const id of STYLE_IDS) {
      expect(catalog.STYLE_INFO[id].elements, id).toEqual(templateElements(POSTER_STYLES[id]));
      expect(catalog.STYLE_INFO[id].applicable, id).toEqual(elementApplicability(POSTER_STYLES[id]));
      expect(catalog.STYLE_INFO[id].palettes, id).toEqual(palettesFor(POSTER_STYLES[id]));
    }
    expect(Object.keys(catalog.PALETTE_INFO)).toEqual([...PALETTE_IDS]);
  });

  it('styleElements aplica la misma regla que resolveElements', () => {
    for (const id of STYLE_IDS) {
      const layers = { grid: true, solarSystem: false };
      const elements = { starNames: true, frame: true };
      expect(catalog.styleElements(id, layers, elements)).toEqual(resolveElements(POSTER_STYLES[id], layers, elements));
      expect(catalog.styleElements(id)).toEqual(resolveElements(POSTER_STYLES[id]));
    }
    expect(catalog.ELEMENT_KEYS).toEqual(ELEMENT_KEYS);
  });

  it('no expone el compositor, los templates ni las tipografías', () => {
    const names = Object.keys(catalog);
    for (const forbidden of ['POSTER_STYLES', 'composePoster', 'renderSvg', 'createFontLibrary', 'ALL_FONT_FILES', 'fontFiles', 'effectiveStyle', 'templateElements']) expect(names).not.toContain(forbidden);
    // Ninguna ficha trae geometría ni tipografía del template.
    for (const id of STYLE_IDS) expect(Object.keys(catalog.STYLE_INFO[id]).sort()).toEqual(['applicable', 'basePalette', 'dark', 'description', 'elements', 'family', 'geometry', 'id', 'name', 'palettes', 'skies', 'summary', 'swatches']);
  });
});
