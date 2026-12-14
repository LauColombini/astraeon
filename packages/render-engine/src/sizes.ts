export type PosterSizeId = 'a4' | 'a3' | '30x40' | '40x50' | '50x70' | '60x90';

export interface PosterSize {
  readonly id: PosterSizeId;
  readonly label: string;
  /** Área de corte, mm (vertical). */
  readonly width: number;
  readonly height: number;
}

export const POSTER_SIZES: Readonly<Record<PosterSizeId, PosterSize>> = {
  a4: { id: 'a4', label: 'A4 · 21 × 29,7 cm', width: 210, height: 297 },
  a3: { id: 'a3', label: 'A3 · 29,7 × 42 cm', width: 297, height: 420 },
  '30x40': { id: '30x40', label: '30 × 40 cm', width: 300, height: 400 },
  '40x50': { id: '40x50', label: '40 × 50 cm', width: 400, height: 500 },
  '50x70': { id: '50x70', label: '50 × 70 cm', width: 500, height: 700 },
  '60x90': { id: '60x90', label: '60 × 90 cm', width: 600, height: 900 },
};

export const POSTER_SIZE_IDS = Object.keys(POSTER_SIZES) as readonly PosterSizeId[];

/** Sangrado estándar de imprenta por lado, mm. */
export const PRINT_BLEED_MM = 3;

/**
 * Magnitud límite según el tamaño impreso: en formatos chicos las estrellas más débiles
 * quedarían por debajo del punto mínimo imprimible y solo agregarían ruido.
 */
export function magnitudeLimitForWidth(widthMm: number): number {
  if (widthMm < 250) return 5.8;
  if (widthMm < 350) return 6.2;
  return 6.5;
}
