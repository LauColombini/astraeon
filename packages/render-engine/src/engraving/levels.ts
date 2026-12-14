import { buildPiece } from './piece.ts';
import type { DetailLevel, ManufacturingProfile } from './types.ts';

/**
 * Niveles de detalle. Solo deciden cuánto se dibuja; nunca dónde (las posiciones salen de la
 * proyección del cielo y del perfil). Un nivel se habilita si el perfil lo lista y el cielo de la
 * pieza tiene el radio mínimo.
 */
export interface DetailLevelSpec {
  readonly id: DetailLevel;
  readonly name: string;
  readonly description: string;
  /** Magnitud límite de las estrellas candidatas. */
  readonly magnitudeLimit: number;
  /** Tope de estrellas por cm² de cielo (además de las colisiones). */
  readonly starsPerCm2: number;
  readonly lines: boolean;
  /** Figuras automáticas: rango máximo y fracción visible mínima. */
  readonly maxRank: number;
  /** Fracción del rango de diámetros del perfil que usa el nivel (1 = hasta el máximo). */
  readonly dotRange: number;
  /** Tope de figuras automáticas por cm² de cielo. */
  readonly figuresPerCm2: number;
  readonly minVisibleFraction: number;
  readonly bodies: boolean;
  /** Marcas de acimut y cardinales en la banda exterior (solo círculo). */
  readonly atlas: boolean;
  /** Radio mínimo del cielo (horizonte) para habilitarlo, mm. */
  readonly minSkyRadius: number;
}

export const DETAIL_LEVELS: readonly DetailLevelSpec[] = [
  { id: 'minimal', name: 'Minimal', description: 'Solo las estrellas principales del cielo de ese momento.', magnitudeLimit: 4.0, starsPerCm2: 30, dotRange: 1, lines: false, maxRank: 0, figuresPerCm2: 0, minVisibleFraction: 1, bodies: false, atlas: false, minSkyRadius: 4 },
  { id: 'constellation', name: 'Constellation', description: 'Estrellas y las figuras de las constelaciones principales.', magnitudeLimit: 4.6, starsPerCm2: 40, dotRange: 0.55, lines: true, maxRank: 2, figuresPerCm2: 2, minVisibleFraction: 0.6, bodies: false, atlas: false, minSkyRadius: 6 },
  { id: 'celestial', name: 'Celestial', description: 'Estrellas, figuras, la Luna en su fase y los planetas visibles.', magnitudeLimit: 4.6, starsPerCm2: 40, dotRange: 0.55, lines: true, maxRank: 2, figuresPerCm2: 2, minVisibleFraction: 0.6, bodies: true, atlas: false, minSkyRadius: 8 },
  { id: 'atlas', name: 'Atlas', description: 'Más estrellas, todas las figuras y marcas de orientación, como una carta.', magnitudeLimit: 5.3, starsPerCm2: 75, dotRange: 0.55, lines: true, maxRank: 3, figuresPerCm2: 3.5, minVisibleFraction: 0.5, bodies: true, atlas: true, minSkyRadius: 10 },
];

export function detailLevelSpec(level: DetailLevel): DetailLevelSpec {
  const spec = DETAIL_LEVELS.find((l) => l.id === level);
  if (spec === undefined) throw new Error(`Nivel de detalle desconocido: ${level as string}`);
  return spec;
}

export interface DetailLevelAvailability {
  readonly level: DetailLevel;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  /** Por qué no está disponible. */
  readonly reason?: 'not-in-profile' | 'piece-too-small';
}

/** Qué niveles admite un perfil (con su tamaño), en orden. */
export function listDetailLevels(profile: ManufacturingProfile): DetailLevelAvailability[] {
  const piece = buildPiece(profile);
  return DETAIL_LEVELS.map((l) => {
    const base = { level: l.id, name: l.name, description: l.description };
    if (!profile.detailLevels.includes(l.id)) return { ...base, enabled: false, reason: 'not-in-profile' as const };
    if (piece.skyRadius < l.minSkyRadius) return { ...base, enabled: false, reason: 'piece-too-small' as const };
    return { ...base, enabled: true };
  });
}
