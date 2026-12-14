/**
 * Modelo de escena del póster: la única representación que comparten el preview del
 * configurador y los archivos finales. Unidades: milímetros, origen en la esquina superior
 * izquierda del área de corte, eje y hacia abajo.
 *
 * Subconjunto deliberadamente chico (rect, circle, path, group con recorte circular o por
 * trazado y gradientes radiales): cada backend (SVG, PDF) lo implementa completo, sin texto vivo ni
 * filtros, para que no haya diferencias de tipografía ni rasterizaciones ocultas.
 */

export interface GradientStop {
  /** Posición en [0, 1]. */
  readonly offset: number;
  readonly color: string;
  readonly opacity: number;
}

/** Gradiente radial en coordenadas absolutas de la escena (mm). */
export interface RadialGradient {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly stops: readonly GradientStop[];
}

/** Color sólido (`#rrggbb`) o referencia a un gradiente de la escena. */
export type Fill = string | { readonly gradient: string };

export interface RectNode {
  readonly type: 'rect';
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: Fill;
}

export interface CircleNode {
  readonly type: 'circle';
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly fill?: Fill;
  readonly fillOpacity?: number;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly strokeOpacity?: number;
}

export interface PathNode {
  readonly type: 'path';
  /** Datos de trazado SVG (comandos absolutos M, L, C, Q, A, Z). */
  readonly d: string;
  readonly fill?: Fill;
  readonly fillOpacity?: number;
  readonly fillRule?: 'nonzero' | 'evenodd';
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly strokeOpacity?: number;
  readonly lineCap?: 'butt' | 'round';
  readonly lineJoin?: 'miter' | 'round';
  readonly dash?: readonly number[];
}

export interface GroupNode {
  readonly type: 'group';
  /** Identificador semántico de la capa (p. ej. `stars`, `constellations`). */
  readonly id?: string;
  readonly clipCircle?: { readonly cx: number; readonly cy: number; readonly r: number };
  /**
   * Recorte por un trazado (comandos absolutos). Se combina con `clipCircle` si están los dos.
   * Sirve para las geometrías que no son un círculo (corazón) y para ocultar la parte de un cielo
   * que queda debajo de otro (regla `evenodd` con un agujero).
   */
  readonly clipPath?: { readonly d: string; readonly rule?: 'nonzero' | 'evenodd' };
  /**
   * Traslación del grupo: sus hijos, recortes y gradientes se expresan en coordenadas locales.
   * La usa el preview de joyería para ubicar la pieza sin reescribir su geometría; los pósters no.
   */
  readonly translate?: { readonly x: number; readonly y: number };
  readonly children: readonly SceneNode[];
}

export type SceneNode = RectNode | CircleNode | PathNode | GroupNode;

export interface Scene {
  /** Ancho del área de corte, mm. */
  readonly width: number;
  /** Alto del área de corte, mm. */
  readonly height: number;
  /** Sangrado disponible alrededor del área de corte, mm. El fondo lo cubre. */
  readonly bleed: number;
  readonly background: string;
  readonly gradients: readonly RadialGradient[];
  readonly nodes: readonly SceneNode[];
  /** Descripción accesible del contenido. */
  readonly title: string;
  readonly description: string;
}

/** Recorre la escena en profundidad. */
export function walkScene(nodes: readonly SceneNode[], visit: (node: SceneNode) => void): void {
  for (const node of nodes) {
    visit(node);
    if (node.type === 'group') walkScene(node.children, visit);
  }
}
