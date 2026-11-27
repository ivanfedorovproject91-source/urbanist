import type { Vec2 } from '@/types/project';
import type { Bounds } from '@/engine/camera/camera';

/** Геометрия ломаных линий (оси дорог и путей), метры. Не зависит от React, Pixi и Three. */

const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Убирает подряд идущие совпадающие точки. */
export function dedupePoints(pts: Vec2[], eps = 1e-6): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    if (out.length === 0 || dist(out[out.length - 1], p) > eps) out.push({ x: p.x, y: p.y });
  }
  return out;
}

/** Кольцо без повтора первой точки в конце. */
function ring(pts: Vec2[]): Vec2[] {
  const p = dedupePoints(pts);
  if (p.length > 1 && dist(p[0], p[p.length - 1]) <= 1e-6) p.pop();
  return p;
}

export function polylineLength(pts: Vec2[], closed = false): number {
  let len = 0;
  for (let i = 0; i + 1 < pts.length; i++) len += dist(pts[i], pts[i + 1]);
  if (closed && pts.length > 2) len += dist(pts[pts.length - 1], pts[0]);
  return len;
}

/**
 * Параллельная линия на расстоянии d (d > 0 — слева по ходу). Углы соединяются «острым» соединением
 * (miter); на очень острых углах длина среза ограничена miterLimit.
 */
export function offsetPolyline(pts: Vec2[], d: number, closed = false, miterLimit = 3): Vec2[] {
  const p = closed ? ring(pts) : dedupePoints(pts);
  const n = p.length;
  if (n < 2) return p;
  const segCount = closed ? n : n - 1;
  const dirs: Vec2[] = [];
  for (let i = 0; i < segCount; i++) {
    const a = p[i];
    const b = p[(i + 1) % n];
    const l = dist(a, b) || 1;
    dirs.push({ x: (b.x - a.x) / l, y: (b.y - a.y) / l });
  }
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const d0 = closed ? dirs[(i - 1 + n) % n] : i > 0 ? dirs[i - 1] : null;
    const d1 = closed ? dirs[i] : i < n - 1 ? dirs[i] : null;
    if (!d0 || !d1) {
      const dir = (d0 ?? d1)!;
      out.push({ x: p[i].x - dir.y * d, y: p[i].y + dir.x * d });
      continue;
    }
    const n0 = { x: -d0.y, y: d0.x };
    const n1 = { x: -d1.y, y: d1.x };
    const dot = n0.x * n1.x + n0.y * n1.y;
    const denom = 1 + dot;
    let mx: number;
    let my: number;
    if (denom < 1e-6) { mx = n0.x; my = n0.y; } else { mx = (n0.x + n1.x) / denom; my = (n0.y + n1.y) / denom; }
    const len = Math.hypot(mx, my);
    if (len > miterLimit) { mx = (mx / len) * miterLimit; my = (my / len) * miterLimit; }
    out.push({ x: p[i].x + mx * d, y: p[i].y + my * d });
  }
  return out;
}

/** Плавная кривая через все точки (сплайн Катмулла — Рома), perSpan отрезков на участок. */
export function smoothPolyline(pts: Vec2[], closed = false, perSpan = 8): Vec2[] {
  const p = closed ? ring(pts) : dedupePoints(pts);
  const n = p.length;
  if (n < 3) return p;
  const at = (i: number): Vec2 => (closed ? p[((i % n) + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const spans = closed ? n : n - 1;
  const out: Vec2[] = [];
  for (let s = 0; s < spans; s++) {
    const p0 = at(s - 1);
    const p1 = at(s);
    const p2 = at(s + 1);
    const p3 = at(s + 2);
    for (let k = 0; k < perSpan; k++) {
      const t = k / perSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  if (!closed) out.push({ x: p[n - 1].x, y: p[n - 1].y });
  return out;
}

/** Точки через равные интервалы вдоль линии (шпалы, опоры) с направлением касательной. */
export function samplePolyline(pts: Vec2[], step: number, closed = false): Array<{ p: Vec2; tangent: Vec2 }> {
  const p = closed ? ring(pts) : dedupePoints(pts);
  const out: Array<{ p: Vec2; tangent: Vec2 }> = [];
  if (p.length < 2 || !(step > 0)) return out;
  const segs = closed ? p.length : p.length - 1;
  let acc = 0;
  let next = 0;
  for (let i = 0; i < segs; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const l = dist(a, b);
    if (l < 1e-9) continue;
    const tangent = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
    while (next <= acc + l + 1e-9) {
      const t = Math.min(1, Math.max(0, (next - acc) / l));
      out.push({ p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, tangent });
      next += step;
    }
    acc += l;
  }
  return out;
}

/** Штрихи пунктирной линии: массив коротких ломаных. */
export function dashPolyline(pts: Vec2[], dash: number, gap: number, closed = false): Vec2[][] {
  const p = closed ? [...ring(pts), ring(pts)[0]] : dedupePoints(pts);
  const out: Vec2[][] = [];
  if (p.length < 2 || !(dash > 0)) return out;
  let cur: Vec2[] | null = [{ ...p[0] }];
  let on = true;
  let left = dash;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i];
    const b = p[i + 1];
    const l = dist(a, b);
    if (l < 1e-9) continue;
    let t0 = 0;
    while (l - t0 > 1e-9) {
      const step = Math.min(left, l - t0);
      t0 += step;
      left -= step;
      const pt = { x: a.x + ((b.x - a.x) * t0) / l, y: a.y + ((b.y - a.y) * t0) / l };
      if (on && cur) cur.push(pt);
      if (left <= 1e-9) {
        if (on) { if (cur && cur.length > 1) out.push(cur); cur = null; on = false; left = Math.max(gap, 1e-6); }
        else { on = true; cur = [pt]; left = dash; }
      }
    }
  }
  if (on && cur && cur.length > 1) out.push(cur);
  return out;
}

function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceToPolyline(p: Vec2, pts: Vec2[], closed = false): number {
  if (pts.length === 0) return Infinity;
  if (pts.length === 1) return dist(p, pts[0]);
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) best = Math.min(best, pointSegmentDistance(p, pts[i], pts[i + 1]));
  if (closed && pts.length > 2) best = Math.min(best, pointSegmentDistance(p, pts[pts.length - 1], pts[0]));
  return best;
}

export function polylineBounds(pts: Vec2[], pad = 0): Bounds {
  if (pts.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

/** Наименьший радиус кривизны по описанным окружностям троек соседних вершин; null — меньше трёх точек или прямая. */
export function minCurveRadius(pts: Vec2[], closed = false): number | null {
  const p = closed ? ring(pts) : dedupePoints(pts);
  const n = p.length;
  if (n < 3) return null;
  let best = Infinity;
  const from = closed ? 0 : 1;
  const to = closed ? n : n - 1;
  for (let i = from; i < to; i++) {
    const a = p[(i - 1 + n) % n];
    const b = p[i];
    const c = p[(i + 1) % n];
    const cross = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    if (cross < 1e-9) continue;
    best = Math.min(best, (dist(a, b) * dist(b, c) * dist(c, a)) / (2 * cross));
  }
  return Number.isFinite(best) ? best : null;
}

export function translatePoints(pts: Vec2[], dx: number, dy: number): Vec2[] {
  return pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

export interface BandShapes { quads: Vec2[][]; circles: Array<{ c: Vec2; r: number }> }

/**
 * Полоса заданной ширины вдоль линии как объединение прямоугольников по отрезкам и кругов в вершинах
 * (скруглённые стыки и концы). Из таких простых выпуклых фигур одного цвета без прозрачности получается
 * чистое покрытие без самопересечений, в том числе на крутых поворотах и в замкнутых кольцах.
 */
export function bandShapes(pts: Vec2[], width: number, closed = false): BandShapes {
  const p = closed ? ring(pts) : dedupePoints(pts);
  const hw = width / 2;
  const quads: Vec2[][] = [];
  const circles: Array<{ c: Vec2; r: number }> = [];
  if (p.length === 0) return { quads, circles };
  const segs = p.length < 2 ? 0 : closed ? p.length : p.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const l = dist(a, b);
    if (l < 1e-9) continue;
    const nx = (-(b.y - a.y) / l) * hw;
    const ny = ((b.x - a.x) / l) * hw;
    quads.push([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }]);
  }
  for (const c of p) circles.push({ c, r: hw });
  return { quads, circles };
}

/** Треугольники полосы (x, y попарно) для 3D: два на отрезок и веер на каждую вершину. */
export function bandTriangles(pts: Vec2[], width: number, closed = false, fanSegments = 10): number[] {
  const { quads, circles } = bandShapes(pts, width, closed);
  const t: number[] = [];
  for (const q of quads) {
    t.push(q[0].x, q[0].y, q[1].x, q[1].y, q[2].x, q[2].y, q[0].x, q[0].y, q[2].x, q[2].y, q[3].x, q[3].y);
  }
  for (const { c, r } of circles) {
    for (let k = 0; k < fanSegments; k++) {
      const a0 = (k / fanSegments) * Math.PI * 2;
      const a1 = ((k + 1) / fanSegments) * Math.PI * 2;
      t.push(c.x, c.y, c.x + Math.cos(a0) * r, c.y + Math.sin(a0) * r, c.x + Math.cos(a1) * r, c.y + Math.sin(a1) * r);
    }
  }
  return t;
}
