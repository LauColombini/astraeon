import { radialDistance, type MilkyWaySample, type ProjectionKind } from '@astraeon/astro-engine';
import { n } from '../path.ts';

/**
 * Convierte las muestras de la Vía Láctea en isofotas suaves: para cada nivel de brillo se
 * arma un campo de densidad sobre una grilla (núcleo compacto por muestra), se extrae el
 * contorno con marching squares y se suaviza. El resultado son polígonos vectoriales
 * limpios, sin el aspecto "burbujeado" de unir discos.
 */

const GRID = 168;
/** Separación angular media entre muestras de la espiral de Fibonacci de 60 000 puntos, grados. */
const SAMPLE_SPACING_DEG = 0.83;
const KERNEL = 1.75;
const THRESHOLD = 1.25;

interface Projected {
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly level: number;
}

type Edge = 'T' | 'R' | 'B' | 'L';
const EDGE_MID: Record<Edge, readonly [number, number]> = { T: [0.5, 0], R: [1, 0.5], B: [0.5, 1], L: [0, 0.5] };
const CORNERS: readonly (readonly [number, number])[] = [
  [0, 0], // tl -> bit 8
  [1, 0], // tr -> bit 4
  [1, 1], // br -> bit 2
  [0, 1], // bl -> bit 1
];

/** Segmentos orientados (interior a la izquierda) por cada caso de marching squares. */
const CASES: readonly (readonly (readonly [Edge, Edge])[])[] = (() => {
  const orient = (a: Edge, b: Edge, inside: readonly (readonly [number, number])[]): readonly [Edge, Edge] => {
    const [ax, ay] = EDGE_MID[a];
    const [bx, by] = EDGE_MID[b];
    const cx = inside.reduce((s, c) => s + c[0], 0) / inside.length;
    const cy = inside.reduce((s, c) => s + c[1], 0) / inside.length;
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    // En coordenadas de pantalla (y hacia abajo), cross < 0 significa que el punto queda a la izquierda.
    return cross < 0 ? [a, b] : [b, a];
  };
  const table: (readonly (readonly [Edge, Edge])[])[] = [];
  for (let index = 0; index < 16; index += 1) {
    const bits = [(index & 8) !== 0, (index & 4) !== 0, (index & 2) !== 0, (index & 1) !== 0];
    const insideCorners = CORNERS.filter((_, i) => bits[i] === true);
    if (index === 0 || index === 15) {
      table.push([]);
    } else if (index === 10) {
      table.push([orient('T', 'L', [[0, 0]]), orient('R', 'B', [[1, 1]])]);
    } else if (index === 5) {
      table.push([orient('T', 'R', [[1, 0]]), orient('B', 'L', [[0, 1]])]);
    } else {
      const crossed: Edge[] = [];
      if (bits[0] !== bits[1]) crossed.push('T');
      if (bits[1] !== bits[2]) crossed.push('R');
      if (bits[2] !== bits[3]) crossed.push('B');
      if (bits[3] !== bits[0]) crossed.push('L');
      const [a, b] = crossed as [Edge, Edge];
      table.push([orient(a, b, insideCorners)]);
    }
  }
  return table;
})();

export interface MilkyWayGeometry {
  /** Un trazado (varios contornos cerrados, regla par-impar) por nivel de brillo 1..5. */
  readonly levels: readonly string[];
}

export function milkyWayContours(
  samples: readonly MilkyWaySample[],
  project: (sample: MilkyWaySample) => { x: number; y: number },
  kind: ProjectionKind,
  cx: number,
  cy: number,
  R: number,
): MilkyWayGeometry {
  const extent = R * 1.06;
  const cell = (2 * extent) / GRID;
  const x0 = cx - extent;
  const y0 = cy - extent;
  const size = GRID + 1;

  const projected: Projected[] = samples.map((s) => {
    const z = ((90 - s.altitude) * Math.PI) / 180;
    const eps = 1e-3;
    const mmPerDeg = (R * (radialDistance(kind, z + eps) - radialDistance(kind, z))) / eps * (Math.PI / 180);
    const p = project(s);
    return { x: p.x, y: p.y, h: SAMPLE_SPACING_DEG * mmPerDeg, level: s.level };
  });

  const levels: string[] = [];
  for (let level = 1; level <= 5; level += 1) {
    const field = new Float32Array(size * size);
    for (const p of projected) {
      if (p.level < level) continue;
      const radius = KERNEL * p.h;
      const gx = (p.x - x0) / cell;
      const gy = (p.y - y0) / cell;
      const span = radius / cell;
      const iMin = Math.max(1, Math.ceil(gx - span));
      const iMax = Math.min(GRID - 1, Math.floor(gx + span));
      const jMin = Math.max(1, Math.ceil(gy - span));
      const jMax = Math.min(GRID - 1, Math.floor(gy + span));
      for (let j = jMin; j <= jMax; j += 1) {
        for (let i = iMin; i <= iMax; i += 1) {
          const d2 = ((i - gx) ** 2 + (j - gy) ** 2) / (span * span);
          if (d2 < 1) field[j * size + i] = (field[j * size + i] ?? 0) + (1 - d2) ** 2;
        }
      }
    }
    levels.push(traceContours(field, size, x0, y0, cell));
  }
  return { levels };
}

function traceContours(field: Float32Array, size: number, x0: number, y0: number, cell: number): string {
  const value = (i: number, j: number): number => field[j * size + i] ?? 0;
  // Cada arista de la grilla tiene un id; el contorno la cruza a lo sumo una vez.
  const edgeId = (i: number, j: number, edge: Edge): number => {
    switch (edge) {
      case 'T':
        return 2 * (j * size + i);
      case 'B':
        return 2 * ((j + 1) * size + i);
      case 'L':
        return 2 * (j * size + i) + 1;
      case 'R':
        return 2 * (j * size + i + 1) + 1;
    }
  };
  const edgePoint = (id: number): [number, number] => {
    const node = Math.floor(id / 2);
    const i = node % size;
    const j = Math.floor(node / size);
    const horizontal = id % 2 === 0;
    const a = value(i, j);
    const b = horizontal ? value(i + 1, j) : value(i, j + 1);
    const t = Math.min(1, Math.max(0, (THRESHOLD - a) / (b - a || 1)));
    return horizontal ? [x0 + (i + t) * cell, y0 + j * cell] : [x0 + i * cell, y0 + (j + t) * cell];
  };

  const next = new Map<number, number>();
  for (let j = 0; j < size - 1; j += 1) {
    for (let i = 0; i < size - 1; i += 1) {
      const index =
        (value(i, j) >= THRESHOLD ? 8 : 0) |
        (value(i + 1, j) >= THRESHOLD ? 4 : 0) |
        (value(i + 1, j + 1) >= THRESHOLD ? 2 : 0) |
        (value(i, j + 1) >= THRESHOLD ? 1 : 0);
      for (const [from, to] of CASES[index] ?? []) next.set(edgeId(i, j, from), edgeId(i, j, to));
    }
  }

  let d = '';
  const visited = new Set<number>();
  for (const start of next.keys()) {
    if (visited.has(start)) continue;
    let loop: [number, number][] = [];
    let current: number | undefined = start;
    while (current !== undefined && !visited.has(current)) {
      visited.add(current);
      loop.push(edgePoint(current));
      current = next.get(current);
    }
    if (current !== start || loop.length < 6) continue;
    loop = chaikin(chaikin(loop));
    d += `${loop.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${n(x)} ${n(y)}`).join('')}Z`;
  }
  return d;
}

/** Suavizado de Chaikin (corte de esquinas) sobre un polígono cerrado. */
function chaikin(points: readonly [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < points.length; k += 1) {
    const a = points[k];
    const b = points[(k + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  return out;
}
