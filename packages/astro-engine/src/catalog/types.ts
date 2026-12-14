/** Catálogo estelar en columnas (ver scripts/build-catalog.ts). Ordenado por magnitud ascendente. */
export interface StarCatalog {
  readonly meta: {
    readonly source: string;
    readonly frame: string;
    readonly epoch: string;
    readonly magLimit: number;
    readonly count: number;
    readonly note?: string;
    readonly sourceRows?: number;
    /** HIP de las entradas sin astrometría (posición sexagesimal, movimiento propio nulo). */
    readonly fallback?: readonly number[];
    readonly columns?: Readonly<Record<string, string>>;
  };
  readonly hip: readonly number[];
  /** Ascensión recta ICRS en J2000.0, grados. */
  readonly ra: readonly number[];
  /** Declinación ICRS en J2000.0, grados. */
  readonly dec: readonly number[];
  /** Movimiento propio en RA (incluye cos dec), mas/año. */
  readonly pmRa: readonly number[];
  /** Movimiento propio en Dec, mas/año. */
  readonly pmDec: readonly number[];
  readonly mag: readonly number[];
  readonly bv: readonly (number | null)[];
}
