import type { FontKey } from '../fonts.ts';

/**
 * Especificación declarativa de un diseño (template) de póster. Todo es estética: ningún
 * parámetro altera qué estrellas hay ni dónde están. Las longitudes relativas usan `u` = 1 %
 * del ancho del póster o `R` = radio del disco; los grosores están expresados para un póster
 * de 400 mm de ancho y escalan con el formato.
 */

export type StyleFamily = 'classic' | 'celestial' | 'editorial' | 'romantic' | 'fine-art' | 'heart' | 'two-skies' | 'newborn' | 'pets';

/** Composición de la página: cada valor tiene su función de layout en `compose/layouts`. */
export type LayoutKind =
  | 'centered'
  | 'editorial'
  | 'technical'
  | 'museum'
  | 'typographic'
  | 'asymmetric'
  | 'architectural'
  | 'immersive'
  | 'medallion'
  | 'cartouche'
  | 'announcement'
  /** Un cielo con forma de corazón (máscara sobre la proyección, ADR 0017). */
  | 'heart'
  /** Dos cielos lado a lado, unidos por un filete con una estrella. */
  | 'pair-side'
  /** Dos cielos uno sobre otro, unidos por el título. */
  | 'pair-stacked'
  /** Dos cielos que se cruzan: el de adelante tapa al de atrás con un aire del color del papel. */
  | 'pair-overlap'
  /** Dos corazones. */
  | 'pair-hearts'
  /** Nacimiento (iteración 7): el cielo de la hora exacta y una ficha del bebé (nombre, fecha, hora, peso, medida, Luna). */
  | 'newborn';

/** Cuántos cielos y con qué geometría dibuja cada layout. */
export const LAYOUT_SKIES: Readonly<Record<LayoutKind, { readonly count: 1 | 2; readonly shape: 'circle' | 'heart' }>> = {
  centered: { count: 1, shape: 'circle' },
  editorial: { count: 1, shape: 'circle' },
  technical: { count: 1, shape: 'circle' },
  museum: { count: 1, shape: 'circle' },
  typographic: { count: 1, shape: 'circle' },
  asymmetric: { count: 1, shape: 'circle' },
  architectural: { count: 1, shape: 'circle' },
  immersive: { count: 1, shape: 'circle' },
  medallion: { count: 1, shape: 'circle' },
  cartouche: { count: 1, shape: 'circle' },
  announcement: { count: 1, shape: 'circle' },
  heart: { count: 1, shape: 'heart' },
  'pair-side': { count: 2, shape: 'circle' },
  'pair-stacked': { count: 2, shape: 'circle' },
  'pair-overlap': { count: 2, shape: 'circle' },
  'pair-hearts': { count: 2, shape: 'heart' },
  newborn: { count: 1, shape: 'circle' },
};

export interface PosterLayers {
  readonly constellations: boolean;
  readonly constellationNames: boolean;
  readonly starNames: boolean;
  readonly milkyWay: boolean;
  /** Grilla ecuatorial (paralelos y meridianos) y ecuador celeste. */
  readonly grid: boolean;
  readonly ecliptic: boolean;
  /** Planetas visibles a simple vista, Luna y Sol. */
  readonly solarSystem: boolean;
  readonly cardinals: boolean;
}

/** Fondo del disco: color plano o gradiente radial del centro al borde. */
export type DiscFill = string | { readonly inner: string; readonly outer: string };

/**
 * Limbo (horizonte):
 *  - `hairline` / `single` / `double`: uno o dos círculos;
 *  - `graduated`: marcas cada 1° y cifras cada 30°;
 *  - `compass`: rosa de 16 rumbos con marcas cada 5°;
 *  - `beaded`: cuentas cada 3° por fuera del limbo;
 *  - `corona`: halo luminoso por gradiente, como la corona de un eclipse;
 *  - `none`: sin limbo, el cielo flota sobre el papel.
 */
export type RingKind = 'hairline' | 'single' | 'double' | 'graduated' | 'compass' | 'beaded' | 'corona' | 'none';

export interface RingSpec {
  readonly kind: RingKind;
  readonly color: string;
  readonly width: number;
}

export interface StarSpec {
  readonly color: string;
  /** 0 = color uniforme; 1 = color según temperatura (índice B-V). */
  readonly temperatureTint: number;
  /** Radio de la estrella más débil y de la más brillante, en fracción de R. */
  readonly minRadius: number;
  readonly maxRadius: number;
  /** Exponente de la curva magnitud -> radio (mayor = más contraste entre brillantes y débiles). */
  readonly gamma: number;
  readonly minOpacity: number;
  /** Las estrellas más brillantes que esta magnitud llevan halo. */
  readonly glowMagnitude: number;
  readonly glowOpacity: number;
}

export interface LineSpec {
  readonly color: string;
  readonly width: number;
  readonly opacity: number;
  /** Punteado en mm (para 400 mm de ancho). */
  readonly dash?: readonly number[];
}

export interface LabelSpec {
  readonly color: string;
  readonly opacity: number;
  readonly font: FontKey;
  readonly tracking: number;
  readonly uppercase: boolean;
  /** Tipografía de los nombres de estrellas. */
  readonly starFont: FontKey;
}

export interface TextSpec {
  readonly font: FontKey;
  readonly tracking: number;
  readonly uppercase: boolean;
}

export interface TitleSpec extends TextSpec {
  /** Escala del cuerpo respecto del valor base de cada layout. */
  readonly scale: number;
}

export interface TypographySpec {
  readonly dedication: { readonly font: FontKey; readonly scale: number };
  /** Lugar (línea principal de datos). */
  readonly place: TextSpec;
  /** Fecha y hora. */
  readonly date: TextSpec;
  /** Coordenadas y cifras. */
  readonly data: TextSpec;
  /** Puntos cardinales. */
  readonly cardinals: FontKey;
}

/**
 * Tratamiento de Luna y planetas. Los tamaños son simbólicos (no a escala): la Luna real
 * mediría un 0,2-0,5 % de R. Las posiciones salen siempre del modelo de cielo.
 *  - `minimal`: disco con anillo fino; Luna con contorno y fase.
 *  - `detailed`: además halo suave, luz cenicienta en las fases finas y rótulo con símbolo.
 *  - `typographic`: punto con anillo y el símbolo astronómico como protagonista del rótulo.
 */
export interface BodiesSpec {
  readonly treatment: 'minimal' | 'detailed' | 'typographic';
  /** Color de planetas, Sol y rótulos. */
  readonly color: string;
  /** Color de la parte iluminada de la Luna. */
  readonly moonLight: string;
  /** Color de la parte en sombra de la Luna. */
  readonly moonShadow: string;
  readonly label: 'none' | 'name' | 'symbol' | 'symbol-name';
  readonly labelFont: FontKey;
  readonly labelUppercase: boolean;
  readonly labelTracking: number;
  /** Escala del glifo lunar respecto del tamaño base (0,026 R). */
  readonly moonScale: number;
}

/** Capas de fondo del papel (fuera del disco), deterministas y vectoriales. */
export type BackgroundLayer =
  /** Viñeta: gradiente radial del centro al borde de la página. */
  | { readonly kind: 'vignette'; readonly inner: string; readonly outer: string }
  /** Resplandor de color suave en una posición relativa de la página (0-1). */
  | { readonly kind: 'glow'; readonly x: number; readonly y: number; readonly radius: number; readonly color: string; readonly opacity: number }
  /** Grano de papel: puntos finos fuera del disco. Solo en papeles claros. */
  | { readonly kind: 'grain'; readonly color: string; readonly opacity: number; readonly density: number }
  /** Trama de tela o grabado: dos familias de líneas finas cruzadas. */
  | { readonly kind: 'hatch'; readonly color: string; readonly opacity: number; readonly spacing: number; readonly angle: number; readonly cross: boolean }
  /** Ondas concéntricas alrededor del disco. */
  | { readonly kind: 'ripples'; readonly color: string; readonly opacity: number; readonly count: number; readonly spread: number }
  /** Rayos finos que salen del limbo. */
  | { readonly kind: 'rays'; readonly color: string; readonly opacity: number; readonly count: number; readonly length: number }
  /**
   * Bloque de color plano. `x` y `width` son relativos al ancho; `y` y `height`, relativos al
   * alto de la página o, con `anchor: 'disc'`, en radios del disco desde su centro (así el corte
   * cae en el mismo lugar del cielo en todos los formatos).
   */
  | { readonly kind: 'block'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly color: string; readonly anchor?: 'page' | 'disc' };

export interface FrameSpec {
  readonly kind: 'single' | 'double' | 'ornate';
  readonly color: string;
  readonly opacity: number;
  /** Distancia al corte en `u`. */
  readonly inset: number;
}

/** Parámetros de composición que los layouts interpretan. Todos opcionales. */
export interface CompositionSpec {
  /** Separador entre título y datos (`paw`: huella mínima, solo en la familia Mascotas). */
  readonly rule?: 'line' | 'star' | 'paw' | 'none';
  /** Muestra la fase real de la Luna de esa noche como viñeta fuera del disco. */
  readonly moonVignette?: boolean;
  /** Título arriba del disco en vez de abajo (`centered`). */
  readonly titleAbove?: boolean;
  /** Margen exterior en `u` (sobrescribe el del layout). */
  readonly margin?: number;
  /** Tamaño del disco relativo al máximo que permite el layout (0-1). */
  readonly discScale?: number;
  /** Color del passe-partout (`museum`) o de los paneles. */
  readonly panel?: string;
  /** Dónde va el disco en el layout asimétrico. */
  readonly side?: 'left' | 'right';
  /** Título encima del cielo (`heart`); en `newborn`, el nombre. */
  readonly headline?: 'above' | 'below';
  /**
   * Ornamento de `newborn`, siempre fuera del disco (no es un dato del cielo): `guide-star`, una
   * estrella fina de ocho puntas entre el nombre y el cielo; `moon`, la fase real de la Luna de esa
   * noche como corona sobre el cielo (sí es un dato del momento, como la fecha).
   */
  readonly ornament?: 'guide-star' | 'moon' | 'none';
  /** Ficha de `newborn`: en columnas con filetes (`grid`) o en renglones centrados (`lines`). */
  readonly sheet?: 'grid' | 'lines';
}
