import type { PosterStyle } from '../../styles.ts';
import { mix } from '../../color.ts';
import { defineTemplate, type TemplateInput } from '../define.ts';
import { NEWBORN_TONES, type PaletteColors } from '../palettes.ts';

/**
 * Nacimiento (iteración 7): el cielo de la hora exacta en que llegó, con la Luna en su fase y los
 * planetas de ese momento, y una ficha del bebé (nombre, fecha, hora, lugar y, si se quiere, peso y
 * medida). Tonos suaves y una noche elegante; tipografía cálida (Cormorant itálica para el nombre).
 * Nada infantil de stock: el único ornamento es una estrella fina o la Luna real de esa noche,
 * siempre fuera del disco.
 */
function newborn(tone: PaletteColors, input: Omit<TemplateInput, 'family' | 'layout' | 'palette'>): PosterStyle {
  const dark = input.id === 'newborn-night';
  return defineTemplate({
    family: 'newborn',
    layout: 'newborn',
    palette: { paper: tone.paper, disc: tone.disc, ink: tone.ink, inkSoft: tone.inkSoft, accent: tone.accent },
    ...(tone.vignette !== undefined && { background: [{ kind: 'vignette', inner: tone.vignette.inner, outer: tone.vignette.outer }] }),
    ring: { kind: 'hairline', color: tone.ring, width: 0.3 },
    stars: dark ? { color: tone.star, maxRadius: 0.0102, glowMagnitude: 1.3, glowOpacity: 0.2 } : { color: tone.star, maxRadius: 0.0094, minOpacity: 0.66 },
    constellations: { color: tone.line, opacity: dark ? 0.4 : 0.55, width: 0.12 },
    labels: { color: tone.line, opacity: 0.7, font: 'serif-500i', tracking: 0.03, uppercase: false, starFont: 'serif-400i' },
    milkyWay: { color: tone.milkyWay, opacity: dark ? 0.04 : 0.065 },
    grid: { color: tone.line, opacity: 0.16 },
    bodies: {
      treatment: 'detailed',
      color: tone.accent,
      // Sombra de la Luna más liviana que la de los demás diseños claros: la Luna es protagonista acá.
      ...(!dark && { moonShadow: mix(tone.star, typeof tone.disc === 'string' ? tone.disc : tone.disc.outer, 0.5) }),
      label: 'name', labelFont: 'serif-500i', labelUppercase: false, labelTracking: 0.02,
      moonScale: 1.15,
    },
    title: { font: 'serif-400i', tracking: 0, uppercase: false, scale: 1 },
    typography: {
      dedication: { font: 'serif-400i', scale: 0.92 },
      place: { font: 'sans-400', tracking: 0.3, uppercase: true },
      date: { font: 'serif-400', tracking: 0.02, uppercase: false },
      cardinals: 'serif-500',
    },
    layers: { cardinals: false },
    ...input,
  });
}

export const NEWBORN_TEMPLATES = {
  'newborn-welcome': newborn(NEWBORN_TONES.ivory, {
    id: 'newborn-welcome',
    name: 'Bienvenida',
    summary: 'Marfil y arena; el cielo arriba y, debajo, el nombre y una ficha con filetes finos.',
    description: 'El cielo de la hora exacta en que llegó, con su nombre y sus primeros datos.',
    composition: { headline: 'below', ornament: 'none', sheet: 'grid', rule: 'star', margin: 8.5 },
  }),
  'newborn-guide-star': newborn(NEWBORN_TONES['powder-blue'], {
    id: 'newborn-guide-star',
    name: 'Estrella guía',
    summary: 'Celeste empolvado; el nombre arriba, una estrella fina sobre el cielo y los datos en renglones.',
    description: 'Una estrella que lo esperaba y el cielo de su primera noche.',
    composition: { headline: 'above', ornament: 'guide-star', sheet: 'lines', rule: 'none', margin: 9 },
    ring: { kind: 'double', color: NEWBORN_TONES['powder-blue'].ring, width: 0.22 },
  }),
  'newborn-moon': newborn(NEWBORN_TONES.sage, {
    id: 'newborn-moon',
    name: 'Luna de su noche',
    summary: 'Salvia; la Luna real de esa noche corona el cielo y la ficha va debajo.',
    description: 'La Luna que lo recibió, en su fase exacta, sobre el cielo del día en que nació.',
    composition: { headline: 'below', ornament: 'moon', sheet: 'grid', rule: 'line', margin: 8.5 },
  }),
  'newborn-night': newborn(NEWBORN_TONES.night, {
    id: 'newborn-night',
    name: 'Noche serena',
    summary: 'Azul de noche, marfil y un hilo de oro: la versión oscura y elegante de la ficha.',
    description: 'Para una llegada de noche: azul profundo, oro fino y su nombre.',
    composition: { headline: 'below', ornament: 'guide-star', sheet: 'grid', rule: 'star', margin: 8.5 },
    frame: { kind: 'single', color: NEWBORN_TONES.night.ring, opacity: 0.5, inset: 3.4 },
  }),
} as const satisfies Record<string, PosterStyle>;
