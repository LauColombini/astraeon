import type { FontKey } from '../fonts.ts';
import type { DetailLevel, JewelryFinish, ManufacturingProfile, PieceShape } from './types.ts';

/**
 * Versión del motor de grabado. Va en cada archivo exportado y en cada diseño: un diseño guardado
 * conserva esta versión y la del perfil, y no se regenera en silencio con otras. Subirla cuando cambie
 * cualquier resultado geométrico (selección de estrellas, tamaños, layout del reverso, formato).
 *
 * 2.0.0 (mayor, ADR 0020): el cielo ocupa toda la superficie artística, centrado en la pieza; las
 * perforaciones y zonas son una máscara física que recorta sin mover. Cambia la escala y el centro
 * de TODA carta compuesta con 1.x (las posiciones de las estrellas en mm no se pueden reproducir).
 */
export const JEWELRY_RENDERER_VERSION = '2.0.0';

const NOTE_V1 =
  'Valores PROVISIONALES de desarrollo, tomados de docs/research/LASER_MANUFACTURING_RESEARCH.md (sección 7): spot estimado ' +
  'de 30-45 µm y la regla de unos 3 spots por detalle. Ninguno salió de una prueba física; se recalibran con los patrones ' +
  'de calibración en la máquina y las piezas reales (docs/iteration-4/MANUFACTURING_PROFILES.md).';

const NOTE =
  'PERFIL CONCEPTUAL de superficie completa (ADR 0020): todavía no hay pieza física elegida, así que no se supone argolla, ' +
  'perforación ni zona reservada; el cielo ocupa todo el contorno, centrado, con un margen estético. Los diseños con este ' +
  'perfil NO son archivos certificados para fabricación. Tolerancias PROVISIONALES de docs/research/LASER_MANUFACTURING_RESEARCH.md ' +
  '(sección 7), sin prueba física; se recalibran con los patrones de calibración (docs/iteration-5/MANUFACTURING_PROFILES.md).';

/**
 * Margen estético del cielo, mm. Coincide con el margen al borde de la investigación (1,0 mm), así
 * que el borde grabado del cielo queda justo dentro del área grabable sin otra reserva.
 */
const ART_MARGIN = 1.0;

/** Solo sans de trazo uniforme y mono: las serif finas y los pesos light caen bajo la línea mínima en tamaños chicos. */
const TEXT_FONTS: readonly FontKey[] = ['sans-500', 'sans-600', 'mono-400'];

interface FinishSpec {
  readonly finish: JewelryFinish;
  readonly code: string;
  readonly label: string;
  readonly effect: 'dark-mark' | 'coating-removal';
  readonly minDotDiameter: number;
  readonly minLineWidth: number;
  readonly minSpacing: number;
  readonly minTextHeight: number;
  readonly maxCoverage: number;
}

// Tabla 7.1 de la investigación. En acero pulido se usa la altura de texto recomendada (1,0 mm), no la mínima (0,8).
const FINISHES: readonly FinishSpec[] = [
  { finish: 'polished', code: 'steel-polished', label: 'acero inoxidable pulido (tono plateado)', effect: 'dark-mark', minDotDiameter: 0.15, minLineWidth: 0.08, minSpacing: 0.12, minTextHeight: 1.0, maxCoverage: 0.25 },
  { finish: 'gold-tone-coating', code: 'steel-gold', label: 'acero inoxidable con recubrimiento dorado', effect: 'coating-removal', minDotDiameter: 0.2, minLineWidth: 0.1, minSpacing: 0.15, minTextHeight: 1.0, maxCoverage: 0.35 },
  { finish: 'black-coating', code: 'steel-black', label: 'acero inoxidable con recubrimiento negro', effect: 'coating-removal', minDotDiameter: 0.15, minLineWidth: 0.08, minSpacing: 0.15, minTextHeight: 0.9, maxCoverage: 0.35 },
];

interface SizeSpec {
  readonly shape: PieceShape;
  readonly size: number;
  readonly hole: { readonly diameter: number; readonly edgeDistance: number };
  readonly maxDot: number;
  readonly levels: readonly DetailLevel[];
  readonly backSky: boolean;
}

// Atlas no se habilita en ningún perfil inicial: la investigación lo deja sujeto a pruebas (7.3).
// `hole`: solo lo usan la v1 (reemplazada) y el perfil de ejemplo perforado.
const SIZES: readonly SizeSpec[] = [
  { shape: 'circle', size: 20, hole: { diameter: 1.4, edgeDistance: 0.9 }, maxDot: 0.5, levels: ['minimal', 'constellation'], backSky: false },
  { shape: 'circle', size: 25, hole: { diameter: 1.6, edgeDistance: 1.0 }, maxDot: 0.5, levels: ['minimal', 'constellation', 'celestial'], backSky: true },
  { shape: 'circle', size: 30, hole: { diameter: 1.8, edgeDistance: 1.1 }, maxDot: 0.6, levels: ['minimal', 'constellation', 'celestial'], backSky: true },
  { shape: 'heart', size: 20, hole: { diameter: 1.4, edgeDistance: 1.0 }, maxDot: 0.5, levels: ['minimal', 'constellation'], backSky: false },
  { shape: 'heart', size: 25, hole: { diameter: 1.6, edgeDistance: 1.0 }, maxDot: 0.5, levels: ['minimal', 'constellation', 'celestial'], backSky: false },
];

/**
 * v1 (renderer 1.x): suponía un agujero de argolla arriba, que desplazaba y achicaba el cielo.
 * v2 (renderer 2.x): conceptual de superficie completa, sin argolla ni zonas.
 */
function makeProfile(size: SizeSpec, finish: FinishSpec, version: 1 | 2): ManufacturingProfile {
  const shapeName = size.shape === 'circle' ? 'Dije circular' : 'Dije corazón';
  return {
    id: `pendant-${size.shape}-${size.size}-${finish.code}`,
    version,
    provisional: true,
    basis: 'conceptual',
    commercial: version === 2,
    notes: version === 2 ? NOTE : `REEMPLAZADO por la versión 2 (ADR 0020). ${NOTE_V1}`,
    name: `${shapeName} ${size.size} mm · ${finish.label}`,
    product: 'pendant',
    material: 'stainless-steel',
    finish: finish.finish,
    engraveEffect: finish.effect,
    geometry: {
      shape: size.shape,
      size: size.size,
      bail: version === 2 ? { kind: 'none' } : { kind: 'hole', diameter: size.hole.diameter, edgeDistance: size.hole.edgeDistance },
      extraZones: [],
    },
    composition: { margin: ART_MARGIN },
    engraving: {
      safetyMargin: 1.0,
      // Alrededor de una perforación, si un perfil físico la define: Ø del agujero + 1 mm por lado (investigación 7.2).
      holeClearance: 1.0,
      minDotDiameter: finish.minDotDiameter,
      maxDotDiameter: size.maxDot,
      dotSteps: 4,
      minLineWidth: finish.minLineWidth,
      minSpacing: finish.minSpacing,
      minSegmentLength: 0.5,
      minTextHeight: finish.minTextHeight,
      maxCoverage: finish.maxCoverage,
      maxLocalCoverage: 0.5,
      maxFeaturesPerCm2: 60,
    },
    faces: { front: true, back: true, backSky: size.backSky },
    textFonts: TEXT_FONTS,
    formats: ['svg', 'pdf', 'png'],
    detailLevels: size.levels,
  };
}

/**
 * Perfiles comerciales: 5 geometrías × 3 acabados, todos de acero inoxidable, provisionales y
 * CONCEPTUALES de superficie completa (versión 2). Plata 925 queda bloqueada hasta una prueba
 * física (investigación 7.1): no hay perfil.
 */
export const DEFAULT_MANUFACTURING_PROFILES: readonly ManufacturingProfile[] = SIZES.flatMap((size) => FINISHES.map((finish) => makeProfile(size, finish, 2)));

/**
 * Versiones reemplazadas (v1, con el agujero de argolla supuesto). No se ofrecen: quedan para
 * consultar los pedidos que las referencian. Con el renderer 2.x su agujero se aplica como máscara.
 */
export const SUPERSEDED_MANUFACTURING_PROFILES: readonly ManufacturingProfile[] = SIZES.flatMap((size) => FINISHES.map((finish) => makeProfile(size, finish, 1)));

/**
 * Perfil físico de EJEMPLO, no comercial: un disco de 25 mm con una perforación de 1,6 mm a 1,0 mm
 * del borde. No corresponde a una pieza real: muestra (y prueba) cómo una perforación se aplica como
 * máscara física sobre la composición de superficie completa, sin moverla ni achicarla.
 */
export const EXAMPLE_DRILLED_PROFILE: ManufacturingProfile = (() => {
  const [circle25] = SIZES.filter((s) => s.shape === 'circle' && s.size === 25);
  const [polished] = FINISHES;
  if (circle25 === undefined || polished === undefined) throw new Error('Faltan las medidas base del perfil de ejemplo');
  const base = makeProfile(circle25, polished, 2);
  return {
    ...base,
    id: 'example-drilled-25',
    version: 1,
    basis: 'physical',
    commercial: false,
    name: 'EJEMPLO (no comercial) · disco 25 mm con perforación',
    notes:
      'PERFIL DE EJEMPLO, no corresponde a una pieza real ni se ofrece en la tienda. Muestra cómo un perfil físico aplica una ' +
      'perforación como máscara sobre la composición de superficie completa (ADR 0020): se omite o recorta solo lo que cae en ' +
      'material inexistente o en la zona no grabable alrededor del agujero, sin mover ni reescalar nada.',
    geometry: { ...base.geometry, bail: { kind: 'hole', diameter: circle25.hole.diameter, edgeDistance: circle25.hole.edgeDistance } },
  };
})();

export const EXAMPLE_MANUFACTURING_PROFILES: readonly ManufacturingProfile[] = [EXAMPLE_DRILLED_PROFILE];

/** Todos los perfiles conocidos: comerciales, reemplazados y de ejemplo (para resolver referencias). */
export const KNOWN_MANUFACTURING_PROFILES: readonly ManufacturingProfile[] = [...DEFAULT_MANUFACTURING_PROFILES, ...SUPERSEDED_MANUFACTURING_PROFILES, ...EXAMPLE_MANUFACTURING_PROFILES];

/**
 * Busca un perfil por id (y versión, si se indica) en una lista; por defecto, en todos los conocidos
 * (comerciales, reemplazados y de ejemplo). Sin versión, la más alta.
 */
export function findManufacturingProfile(
  id: string,
  version?: number,
  profiles: readonly ManufacturingProfile[] = KNOWN_MANUFACTURING_PROFILES,
): ManufacturingProfile | undefined {
  const matching = profiles.filter((p) => p.id === id && (version === undefined || p.version === version));
  return [...matching].sort((a, b) => b.version - a.version)[0];
}

/** Clave estable `id@version` para referenciar un perfil desde un diseño guardado. */
export function profileKey(profile: Pick<ManufacturingProfile, 'id' | 'version'>): string {
  return `${profile.id}@${profile.version}`;
}
