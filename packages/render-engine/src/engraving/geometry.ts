import type { Point } from './types.ts';

/** Geometría plana en mm para el motor de grabado (contención, distancias, recortes, aplanado de trazados). */

export function pointInPolygon(polygon: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (a === undefined || b === undefined) continue;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function distanceToSegment(x: number, y: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / len2));
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/** Distancia de un punto a una polilínea (cerrada si `closed`). */
export function distanceToPolyline(points: readonly Point[], x: number, y: number, closed: boolean): number {
  let best = Infinity;
  const count = points.length;
  if (count === 1) {
    const p = points[0];
    return p === undefined ? Infinity : Math.hypot(x - p.x, y - p.y);
  }
  const last = closed ? count : count - 1;
  for (let i = 0; i < last; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    if (a === undefined || b === undefined) continue;
    best = Math.min(best, distanceToSegment(x, y, a, b));
  }
  return best;
}

/** El punto está dentro del polígono y a por lo menos `inset` mm de su borde. */
export function insidePolygonWithin(polygon: readonly Point[], x: number, y: number, inset: number): boolean {
  return pointInPolygon(polygon, x, y) && (inset <= 0 || distanceToPolyline(polygon, x, y, true) >= inset);
}

export function polygonArea(points: readonly Point[]): number {
  let s = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    if (a === undefined || b === undefined) continue;
    s += (b.x + a.x) * (b.y - a.y);
  }
  return s / 2;
}

export function polylineLength(points: readonly Point[], closed = false): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a !== undefined && b !== undefined) total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (closed && points.length > 2) {
    const a = points.at(-1);
    const b = points[0];
    if (a !== undefined && b !== undefined) total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/**
 * Contorno contraído `inset` mm hacia adentro (polígono en sentido horario con y hacia abajo).
 * Desplaza cada vértice por su normal interior y descarta los que quedan más cerca del contorno
 * que el desplazamiento (los bucles de las esquinas convexas cerradas).
 */
export function insetPolygon(points: readonly Point[], inset: number): Point[] {
  if (inset === 0) return [...points];
  const count = points.length;
  const area = polygonArea(points);
  // Con y hacia abajo, un polígono horario en pantalla da área negativa con la fórmula de arriba.
  const sign = area <= 0 ? 1 : -1;
  const out: Point[] = [];
  points.forEach((p, i) => {
    const prev = points[(i - 1 + count) % count] ?? p;
    const next = points[(i + 1) % count] ?? p;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const q = { x: p.x - sign * (ty / len) * inset, y: p.y + sign * (tx / len) * inset };
    if (distanceToPolyline(points, q.x, q.y, true) >= inset * 0.97 && pointInPolygon(points, q.x, q.y)) out.push(q);
  });
  return out;
}

export function circlePolygon(cx: number, cy: number, r: number, count = 180): Point[] {
  const out: Point[] = [];
  // Sentido horario en pantalla (y hacia abajo): ángulo creciente.
  for (let i = 0; i < count; i += 1) {
    const a = -Math.PI / 2 + (i / count) * 2 * Math.PI;
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return out;
}

export function rectPolygon(x: number, y: number, width: number, height: number): Point[] {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

/**
 * Recorta una polilínea dejando solo los tramos donde `keep` es verdadero. Cada segmento se
 * muestrea cada `step` mm y los cortes se refinan por bisección (a 0,1 µm): los puntos que quedan
 * están siempre sobre la polilínea original (nada se desplaza), solo se acortan o parten tramos.
 */
export function clipPolyline(points: readonly Point[], keep: (x: number, y: number) => boolean, step = 0.05): Point[][] {
  const runs: Point[][] = [];
  let current: Point[] | null = null;
  const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const boundary = (a: Point, b: Point, t0: number, t1: number, insideAtT0: boolean): number => {
    let lo = t0;
    let hi = t1;
    for (let k = 0; k < 40; k += 1) {
      const mid = (lo + hi) / 2;
      const p = lerp(a, b, mid);
      if (keep(p.x, p.y) === insideAtT0) lo = mid;
      else hi = mid;
    }
    return insideAtT0 ? lo : hi;
  };
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (a === undefined || b === undefined) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const samples = Math.max(1, Math.ceil(len / step));
    let prevT = 0;
    let prevIn = keep(a.x, a.y);
    if (i === 0 && prevIn) current = [a];
    for (let k = 1; k <= samples; k += 1) {
      const t = k / samples;
      const p = lerp(a, b, t);
      const isIn = keep(p.x, p.y);
      if (isIn !== prevIn) {
        const tb = boundary(a, b, prevT, t, prevIn);
        const q = lerp(a, b, tb);
        if (prevIn) {
          if (current !== null) {
            current.push(q);
            runs.push(current);
          }
          current = null;
        } else {
          current = [q];
        }
      }
      prevT = t;
      prevIn = isIn;
    }
    if (prevIn && current !== null) current.push(b);
  }
  if (current !== null) runs.push(current);
  return runs.map(dedupe).filter((r) => r.length >= 2);
}

function dedupe(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out.at(-1);
    if (last === undefined || Math.hypot(p.x - last.x, p.y - last.y) > 1e-9) out.push(p);
  }
  return out;
}

/** Acorta una polilínea `gapStart` mm al principio y `gapEnd` al final; null si no queda nada. */
export function trimPolyline(points: readonly Point[], gapStart: number, gapEnd: number): Point[] | null {
  const lengths: number[] = [0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a === undefined || b === undefined) return null;
    lengths.push((lengths[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths.at(-1) ?? 0;
  const from = gapStart;
  const to = total - gapEnd;
  if (to <= from) return null;
  const at = (s: number): Point => {
    for (let i = 1; i < points.length; i += 1) {
      const l0 = lengths[i - 1] ?? 0;
      const l1 = lengths[i] ?? 0;
      if (s <= l1 || i === points.length - 1) {
        const a = points[i - 1];
        const b = points[i];
        if (a === undefined || b === undefined) break;
        const k = l1 === l0 ? 0 : (s - l0) / (l1 - l0);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
    }
    return points[0] ?? { x: 0, y: 0 };
  };
  const out: Point[] = [at(from)];
  for (let i = 1; i < points.length - 1; i += 1) {
    const l = lengths[i] ?? 0;
    const p = points[i];
    if (p !== undefined && l > from && l < to) out.push(p);
  }
  out.push(at(to));
  return out;
}

/** Distancia mínima entre dos segmentos (0 si se cruzan). */
export function segmentDistance(a0: Point, a1: Point, b0: Point, b1: Point): number {
  if (segmentsIntersect(a0, a1, b0, b1)) return 0;
  return Math.min(distanceToSegment(a0.x, a0.y, b0, b1), distanceToSegment(a1.x, a1.y, b0, b1), distanceToSegment(b0.x, b0.y, a0, a1), distanceToSegment(b1.x, b1.y, a0, a1));
}

export function segmentsIntersect(a0: Point, a1: Point, b0: Point, b1: Point): boolean {
  const cross = (o: Point, p: Point, q: Point): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(b0, b1, a0);
  const d2 = cross(b0, b1, a1);
  const d3 = cross(a0, a1, b0);
  const d4 = cross(a0, a1, b1);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Aplana un trazado con comandos absolutos M, L, H, V, C, Q, Z (el que producen las tipografías y
 * las formas del motor) en contornos. `tolerance`: error máximo de la cuerda, mm.
 */
export function flattenPath(d: string, tolerance = 0.005): Point[][] {
  const tokens = d.match(/[MLHVCQZmlhvcqz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const contours: Point[][] = [];
  let current: Point[] = [];
  let cursor: Point = { x: 0, y: 0 };
  let start: Point = cursor;
  let command = '';
  let i = 0;
  const num = (): number => {
    const t = tokens[i];
    i += 1;
    const v = t === undefined ? Number.NaN : Number(t);
    return v;
  };
  const isNumber = (t: string | undefined): boolean => t !== undefined && !/^[A-Za-z]$/.test(t);
  const pieces = (length: number): number => Math.max(2, Math.min(64, Math.ceil(Math.sqrt(length / (8 * tolerance)) + 1)));
  const close = (): void => {
    if (current.length > 1) contours.push(current);
    current = [];
  };
  while (i < tokens.length) {
    const t = tokens[i];
    if (t !== undefined && !isNumber(t)) {
      command = t;
      i += 1;
      if (command === 'Z' || command === 'z') {
        close();
        cursor = start;
        continue;
      }
    }
    switch (command) {
      case 'M': {
        close();
        cursor = { x: num(), y: num() };
        start = cursor;
        current = [cursor];
        command = 'L';
        break;
      }
      case 'L':
        cursor = { x: num(), y: num() };
        current.push(cursor);
        break;
      case 'H':
        cursor = { x: num(), y: cursor.y };
        current.push(cursor);
        break;
      case 'V':
        cursor = { x: cursor.x, y: num() };
        current.push(cursor);
        break;
      case 'C': {
        const p0 = cursor;
        const p1 = { x: num(), y: num() };
        const p2 = { x: num(), y: num() };
        const p3 = { x: num(), y: num() };
        const steps = pieces(Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p2.x - p1.x, p2.y - p1.y) + Math.hypot(p3.x - p2.x, p3.y - p2.y));
        for (let k = 1; k <= steps; k += 1) {
          const s = k / steps;
          const u = 1 - s;
          current.push({
            x: u * u * u * p0.x + 3 * u * u * s * p1.x + 3 * u * s * s * p2.x + s * s * s * p3.x,
            y: u * u * u * p0.y + 3 * u * u * s * p1.y + 3 * u * s * s * p2.y + s * s * s * p3.y,
          });
        }
        cursor = p3;
        break;
      }
      case 'Q': {
        const p0 = cursor;
        const p1 = { x: num(), y: num() };
        const p2 = { x: num(), y: num() };
        const steps = pieces(Math.hypot(p1.x - p0.x, p1.y - p0.y) + Math.hypot(p2.x - p1.x, p2.y - p1.y));
        for (let k = 1; k <= steps; k += 1) {
          const s = k / steps;
          const u = 1 - s;
          current.push({ x: u * u * p0.x + 2 * u * s * p1.x + s * s * p2.x, y: u * u * p0.y + 2 * u * s * p1.y + s * s * p2.y });
        }
        cursor = p2;
        break;
      }
      default:
        // Comando no soportado (relativo o arco): el trazado no es de los que produce el motor.
        throw new Error(`Comando de trazado no soportado: ${command}`);
    }
  }
  close();
  return contours.map((c) => {
    const first = c[0];
    const last = c.at(-1);
    return first !== undefined && last !== undefined && Math.hypot(first.x - last.x, first.y - last.y) < 1e-9 ? c.slice(0, -1) : c;
  });
}

export function boundsOf(points: readonly Point[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
}

/** Lado de la celda con la que se mide la densidad local, en mm. */
export const DENSITY_CELL_MM = 2;

/**
 * Reparte en celdas de 2 × 2 mm el área que marca un contorno relleno y devuelve el total. Lo usan
 * el validador y el compositor de texto, para que el segundo no proponga lo que el primero rechaza.
 */
export function depositFilledArea(d: string, cells: Map<string, number>): number {
  const contours = flattenPath(d, 0.01);
  const b = boundsOf(contours.flat());
  const step = 0.06;
  let covered = 0;
  for (let y = b.y0 + step / 2; y < b.y1; y += step) {
    for (let x = b.x0 + step / 2; x < b.x1; x += step) {
      let inside = false;
      for (const c of contours) if (pointInPolygon(c, x, y)) inside = !inside;
      if (!inside) continue;
      covered += step * step;
      const key = `${Math.floor(x / DENSITY_CELL_MM)}:${Math.floor(y / DENSITY_CELL_MM)}`;
      cells.set(key, (cells.get(key) ?? 0) + step * step);
    }
  }
  return covered;
}

/** Fracción marcada de la celda más cargada. */
export function densestCell(cells: ReadonlyMap<string, number>): number {
  return Math.max(0, ...cells.values()) / (DENSITY_CELL_MM * DENSITY_CELL_MM);
}
