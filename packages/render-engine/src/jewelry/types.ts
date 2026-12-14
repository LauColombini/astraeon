/**
 * Tipos públicos del motor de grabado (piezas chicas: dijes, medallas, chapas).
 *
 * Todo en milímetros, con el origen en la esquina superior izquierda de la mesa de trabajo de la
 * pieza (su caja) y el eje y hacia abajo. Los perfiles y los diseños son datos planos serializables
 * en JSON: la API los guarda y los pedidos referencian `id` + `version` del perfil y la versión del
 * renderer (`JEWELRY_RENDERER_VERSION`).
 */
import type { SkyModel } from '@astraeon/astro-engine';
import type { FontKey } from '../fonts.ts';

export type PieceShape = 'circle' | 'heart';
export type JewelryMaterial = 'stainless-steel' | 'sterling-silver-925' | 'brass';
/** Acabado visible de la pieza sin grabar. El proceso del recubrimiento (PVD, IP, galvánico) lo confirma el proveedor. */
export type JewelryFinish = 'polished' | 'gold-tone-coating' | 'black-coating';
/**
 * Cómo se ve el grabado en ese acabado (solo para el preview): `dark-mark` oscurece el metal
 * (marcado por recocido/oxidación en acero pulido); `coating-removal` quita el recubrimiento y deja
 * ver el metal de base, más claro.
 */
export type EngraveEffect = 'dark-mark' | 'coating-removal';
export type DetailLevel = 'minimal' | 'constellation' | 'celestial' | 'atlas';
/** `svg`: archivo de máquina (v1). `pdf`: hoja vectorial para una persona. `png`: respaldo monocromo de 1 bit. */
export type FabricationFormat = 'svg' | 'pdf' | 'png';
export type JewelrySide = 'front' | 'back';

/**
 * Perforación o argolla de una pieza FÍSICA validada. Coordenadas implícitas: centrada arriba,
 * sobre el eje de simetría. Nunca mueve ni achica la composición: se aplica como máscara física
 * sobre la geometría final (ADR 0020). Los perfiles conceptuales usan `none`.
 */
export type BailSpec =
  /** Agujero pasante para una argolla; `edgeDistance` = del borde exterior de la pieza al borde del agujero. */
  | { readonly kind: 'hole'; readonly diameter: number; readonly edgeDistance: number }
  /** Argolla soldada arriba: no perfora, pero tapa una franja del reverso (`backZoneHeight` desde el borde superior). */
  | { readonly kind: 'soldered'; readonly width: number; readonly backZoneHeight: number }
  | { readonly kind: 'none' };

export type ZoneShape =
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number }
  | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** Zona no grabable explícita (argolla, sujeción del fixture, marca del proveedor...). Coordenadas de la cara frontal. */
export interface ForbiddenZone {
  readonly id: string;
  readonly reason: 'bail' | 'clamp' | 'other';
  readonly faces: readonly JewelrySide[];
  readonly shape: ZoneShape;
}

/**
 * Qué respalda la geometría física de un perfil (ADR 0020):
 *  - `conceptual`: superficie artística completa, sin pieza física validada. Sin perforaciones ni
 *    zonas reservadas. Un diseño conceptual NO es un archivo certificado para fabricación.
 *  - `physical`: medidas de una pieza real (contorno, perforaciones, zonas no grabables,
 *    márgenes), que se aplican como máscara física sobre la composición, sin moverla.
 */
export type ProfileBasis = 'conceptual' | 'physical';

/**
 * Perfil de fabricación versionado. Separa tres cosas (ADR 0020):
 *  - la composición artística (`composition`): el cielo ocupa todo el contorno, centrado, con un
 *    margen estético; no supone ningún montaje;
 *  - el perfil físico (`geometry.bail`, `geometry.extraZones`, `engraving.safetyMargin`): solo
 *    recorta lo que caería en material inexistente o no grabable;
 *  - la vista de la pieza (preview.ts), que dibuja la argolla por fuera y no altera la escena.
 * Los valores iniciales son PROVISIONALES (`provisional: true`): se recalibran con pruebas
 * físicas. Un perfil publicado no se modifica: se crea una versión nueva.
 */
export interface ManufacturingProfile {
  readonly id: string;
  readonly version: number;
  readonly provisional: boolean;
  readonly basis: ProfileBasis;
  /** Se ofrece en la tienda. Los perfiles de ejemplo y los reemplazados no. */
  readonly commercial: boolean;
  /** Origen de los valores y qué falta validar. */
  readonly notes: string;
  readonly name: string;
  readonly product: 'pendant';
  readonly material: JewelryMaterial;
  readonly finish: JewelryFinish;
  readonly engraveEffect: EngraveEffect;
  readonly geometry: {
    readonly shape: PieceShape;
    /** Diámetro (círculo) o ancho (corazón) nominal, mm. */
    readonly size: number;
    readonly bail: BailSpec;
    /** Zonas no grabables adicionales (sujeción, marca de proveedor). */
    readonly extraZones: readonly ForbiddenZone[];
  };
  /** Composición artística: independiente del montaje y de las restricciones físicas. */
  readonly composition: {
    /**
     * Margen estético, mm: del contorno de la pieza al borde exterior del cielo grabado. El cielo
     * es concéntrico con la pieza y su radio es el de la pieza menos este margen (y medio borde).
     */
    readonly margin: number;
  };
  readonly engraving: {
    /** Distancia mínima del grabado al borde físico, mm (bisel, tolerancia de posicionamiento). Máscara física. */
    readonly safetyMargin: number;
    /** Distancia mínima del grabado al agujero de la argolla, mm. */
    readonly holeClearance: number;
    /** Diámetro mínimo de un punto, mm. */
    readonly minDotDiameter: number;
    /** Diámetro máximo de un punto (estrella más brillante), mm. */
    readonly maxDotDiameter: number;
    /** Cantidad de diámetros discretos de estrella (3 o 4): el spot no reproduce gradaciones finas. */
    readonly dotSteps: number;
    /** Ancho mínimo de línea, mm. */
    readonly minLineWidth: number;
    /** Separación mínima borde a borde entre dos detalles, mm. */
    readonly minSpacing: number;
    /** Largo mínimo de un tramo de línea, mm. */
    readonly minSegmentLength: number;
    /** Altura mínima de las mayúsculas, mm. */
    readonly minTextHeight: number;
    /** Fracción máxima del área grabable que puede quedar marcada, [0, 1]. */
    readonly maxCoverage: number;
    /** Fracción máxima marcada en cualquier celda de 2 × 2 mm, [0, 1]. */
    readonly maxLocalCoverage: number;
    /** Detalles (puntos, tramos, glifos) por cm² a partir de los cuales se advierte. */
    readonly maxFeaturesPerCm2: number;
  };
  readonly faces: { readonly front: boolean; readonly back: boolean; readonly backSky: boolean };
  readonly textFonts: readonly FontKey[];
  readonly formats: readonly FabricationFormat[];
  readonly detailLevels: readonly DetailLevel[];
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

// ------------------------------------------------------------------ geometría de grabado

/** Qué representa cada elemento (trazabilidad: ninguna estrella se inventa ni se mueve). */
export type EngraveSource =
  | { readonly type: 'star'; readonly index: number; readonly magnitude: number }
  | { readonly type: 'constellation'; readonly id: string }
  | { readonly type: 'moon' }
  | { readonly type: 'planet'; readonly id: string }
  | { readonly type: 'border' }
  | { readonly type: 'tick'; readonly azimuth: number }
  | { readonly type: 'cardinal'; readonly letter: string }
  | { readonly type: 'text'; readonly role: string }
  | { readonly type: 'calibration'; readonly label: string };

/** Punto relleno (estrella, centro de un planeta). */
export interface EngraveDot {
  readonly kind: 'dot';
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly source: EngraveSource;
}

/** Línea de eje (centerline) con su ancho nominal. Abierta o cerrada. */
export interface EngraveLine {
  readonly kind: 'line';
  readonly points: readonly Point[];
  readonly closed: boolean;
  readonly width: number;
  readonly source: EngraveSource;
}

/** Anillo (círculo de eje con ancho). */
export interface EngraveRing {
  readonly kind: 'ring';
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly width: number;
  readonly source: EngraveSource;
}

/** Superficie rellena: texto convertido a curvas o la parte iluminada de la Luna. */
export interface EngraveArea {
  readonly kind: 'area';
  /** Trazado con comandos absolutos M, L, C, Q, Z; regla `nonzero`. */
  readonly d: string;
  readonly source: EngraveSource;
  /** Para texto: altura de mayúsculas y grosor mínimo estimado del trazo de la tipografía, mm. */
  readonly text?: { readonly capHeight: number; readonly minStroke: number; readonly font: FontKey; readonly value: string };
}

export type EngraveElement = EngraveDot | EngraveLine | EngraveRing | EngraveArea;

/** Geometría de referencia: NO se graba (contorno físico, área útil, zonas prohibidas, alineación). */
export interface ReferenceElement {
  readonly role: 'outline' | 'engrave-area' | 'forbidden' | 'hole' | 'center' | 'orientation' | 'ruler' | 'label';
  readonly points: readonly Point[];
  readonly closed: boolean;
  /** Rótulos de inspección: contornos de texto (se dibujan sin relleno). */
  readonly d?: string;
}

/** Una hoja de fabricación: lo que se exporta a un archivo. */
export interface FabricationSheet {
  readonly width: number;
  readonly height: number;
  readonly engrave: readonly EngraveElement[];
  readonly reference: readonly ReferenceElement[];
  /** Datos no personales que viajan en la metadata del archivo. */
  readonly meta: Readonly<Record<string, string | number>>;
}

// ------------------------------------------------------------------ pieza

export interface PieceFace {
  readonly side: JewelrySide;
  /** Contorno físico (polígono muestreado, sentido horario). */
  readonly outline: readonly Point[];
  /** Superficie artística: contorno contraído en el margen estético (dónde se compone). */
  readonly artArea: readonly Point[];
  /** Área grabable física: contorno contraído en el margen de seguridad (máscara). */
  readonly engraveArea: readonly Point[];
  /** Zonas no grabables físicas (máscara): perforaciones, sujeción. Vacío en perfiles conceptuales. */
  readonly zones: readonly ForbiddenZone[];
}

/** Geometría física resuelta de un perfil. */
export interface PieceGeometry {
  readonly shape: PieceShape;
  /** Mesa de trabajo = caja de la pieza, mm. */
  readonly width: number;
  readonly height: number;
  /**
   * Centro de la pieza: el del círculo; en el corazón, el del círculo mínimo envolvente (el mismo
   * centro que usa Art para el corazón, ADR 0017).
   */
  readonly center: Point;
  /**
   * Centro de la carta (cenit) y radio del horizonte proyectado, mm. Dependen solo de la forma, el
   * tamaño y el margen estético: el centro del cielo ES el centro de la pieza (nunca se desplaza
   * por una argolla o una zona).
   */
  readonly skyCenter: Point;
  readonly skyRadius: number;
  /**
   * Contorno del cielo (eje del borde grabado): el horizonte en el círculo; en el corazón, la
   * máscara inscripta en el horizonte (ADR 0017). El contenido queda adentro, a medio borde más la
   * separación mínima.
   */
  readonly skyMask: readonly Point[];
  /** Ancho del borde del cielo, mm. */
  readonly borderWidth: number;
  /** Agujero de la argolla, si el perfil físico lo define. */
  readonly hole: { readonly cx: number; readonly cy: number; readonly r: number } | null;
  /**
   * Hay máscara física que puede recortar la composición: zonas no grabables o un margen físico
   * mayor que el estético. Falso en los perfiles conceptuales.
   */
  readonly masked: boolean;
  readonly front: PieceFace;
  readonly back: PieceFace;
  /** Área grabable de una cara, mm². */
  readonly engraveAreaMm2: number;
}

// ------------------------------------------------------------------ entrada y diseño

export interface SkyFaceInput {
  readonly kind: 'sky';
  /** El mismo cielo compacto que usa Art (`fromClientSky`), sin recalcular. */
  readonly sky: SkyModel;
  /** Figuras a dibujar: `auto` (según el nivel) o una lista de ids. */
  readonly constellations?: 'auto' | readonly string[];
  /** Puntos cardinales si caben (solo Atlas en círculo). */
  readonly cardinals?: boolean;
  /** Borde grabado (horizonte en el círculo, contorno en el corazón). Predeterminado: sí. */
  readonly border?: boolean;
}

export type BackTextRole = 'initials' | 'name' | 'dedication' | 'date' | 'place' | 'coordinates';

export interface TextFaceInput {
  readonly kind: 'text';
  readonly texts: Partial<Record<BackTextRole, string>>;
  /** Tipografía por rol (debe estar en `profile.textFonts`). */
  readonly fonts?: Partial<Record<BackTextRole, FontKey>>;
}

export interface JewelryInput {
  readonly profile: ManufacturingProfile;
  readonly level: DetailLevel;
  readonly front: SkyFaceInput;
  readonly back?: SkyFaceInput | TextFaceInput;
  /** Idioma del rótulo de inspección de la capa de referencia. Predeterminado: español. */
  readonly language?: 'es' | 'en';
}

export type IssueSeverity = 'error' | 'warning';

export type JewelryIssueCode =
  | 'NON_FINITE'
  | 'INVALID_GEOMETRY'
  | 'INCONSISTENT_DIMENSIONS'
  | 'INVALID_PROFILE'
  | 'PROFILE_PROVISIONAL'
  | 'LEVEL_NOT_ALLOWED'
  | 'FACE_NOT_ALLOWED'
  | 'BACK_SKY_NOT_ALLOWED'
  | 'FONT_NOT_ALLOWED'
  | 'DOT_TOO_SMALL'
  | 'LINE_TOO_THIN'
  | 'SEGMENT_TOO_SHORT'
  | 'OUT_OF_AREA'
  | 'IN_FORBIDDEN_ZONE'
  | 'SPACING_TOO_SMALL'
  | 'LINES_CROSS'
  | 'TEXT_TOO_SMALL'
  | 'TEXT_STROKE_THIN'
  | 'TEXT_DOES_NOT_FIT'
  | 'TEXT_TOO_LONG'
  | 'UNSUPPORTED_GLYPHS'
  | 'DENSITY_EXCESSIVE'
  | 'LOCAL_DENSITY_EXCESSIVE'
  | 'FEATURE_DENSITY_HIGH'
  | 'EMPTY_FACE';

export interface JewelryIssue {
  readonly code: JewelryIssueCode;
  readonly severity: IssueSeverity;
  readonly side?: JewelrySide;
  readonly message: string;
  /** Valor medido y límite del perfil, mm o fracción. */
  readonly value?: number;
  readonly limit?: number;
  readonly at?: Point;
  /** Rol del texto afectado y largo máximo sugerido. */
  readonly role?: BackTextRole;
  readonly maxLength?: number;
}

export interface SkyFaceReport {
  readonly kind: 'sky';
  readonly magnitudeLimit: number;
  readonly candidates: number;
  readonly kept: number;
  readonly omitted: { readonly collision: number; readonly density: number; readonly outside: number; readonly forbidden: number; readonly tooFaint: number };
  readonly constellations: readonly string[];
  readonly segments: { readonly kept: number; readonly dropped: number };
  readonly bodies: readonly string[];
  readonly cardinals: boolean;
}

export interface TextFaceReport {
  readonly kind: 'text';
  /** Escala aplicada a los tamaños preferidos (1 = sin achicar). */
  readonly scale: number;
  readonly lines: readonly { readonly role: BackTextRole; readonly text: string; readonly capHeight: number; readonly font: FontKey }[];
}

export interface JewelryFaceDesign {
  readonly side: JewelrySide;
  readonly sheet: FabricationSheet;
  readonly report: SkyFaceReport | TextFaceReport | { readonly kind: 'empty' };
}

export interface JewelryDesign {
  readonly rendererVersion: string;
  readonly profile: ManufacturingProfile;
  readonly level: DetailLevel;
  readonly piece: PieceGeometry;
  readonly front: JewelryFaceDesign;
  readonly back: JewelryFaceDesign | null;
  /** Problemas detectados al componer (texto que no entra, glifos, nivel no permitido). */
  readonly issues: readonly JewelryIssue[];
}

export interface JewelryValidation {
  readonly ok: boolean;
  /**
   * Archivo certificado para fabricación: sin errores, perfil físico y no provisional. Un diseño
   * conceptual (superficie completa sin pieza validada) nunca lo es.
   */
  readonly certified: boolean;
  readonly basis: ProfileBasis;
  readonly errors: readonly JewelryIssue[];
  readonly warnings: readonly JewelryIssue[];
  readonly rendererVersion: string;
  readonly profile: { readonly id: string; readonly version: number };
}
