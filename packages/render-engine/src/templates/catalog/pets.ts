import type { PosterStyle } from '../../styles.ts';
import { defineTemplate } from '../define.ts';

/**
 * Mascotas (iteración 7): la noche que llegó a casa. Composición centrada y serena; el único guiño
 * es una huella mínima como separador, fuera del cielo. Acepta las paletas por ocasión.
 */
export const PET_TEMPLATES = {
  'pet-home': defineTemplate({
    id: 'pet-home',
    name: 'Llegaste a casa',
    summary: 'Papel cálido y tinta; el nombre en itálica y una huella mínima como separador.',
    family: 'pets',
    description: 'La noche en que llegó a casa, con su nombre y el cielo que la recibió.',
    layout: 'centered',
    composition: { rule: 'paw', discScale: 0.92, margin: 9 },
    palette: { paper: '#f2ede4', disc: '#f6f2ea', ink: '#33302b', inkSoft: '#857e72', accent: '#a9876a' },
    ring: { kind: 'hairline', color: '#33302b', width: 0.28 },
    stars: { color: '#2f2c27', maxRadius: 0.0096, minOpacity: 0.68 },
    constellations: { color: '#5b554b', opacity: 0.55, width: 0.12 },
    milkyWay: { color: '#8a7a62', opacity: 0.06 },
    bodies: { treatment: 'minimal', color: '#a9876a', label: 'name', labelFont: 'serif-500i', labelUppercase: false, labelTracking: 0.02 },
    title: { font: 'serif-400i', tracking: 0, uppercase: false, scale: 1.02 },
    typography: { place: { font: 'sans-400', tracking: 0.3, uppercase: true }, cardinals: 'serif-500' },
    layers: { cardinals: false },
  }),
} as const satisfies Record<string, PosterStyle>;
