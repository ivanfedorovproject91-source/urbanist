import type { Bounds } from '@/engine/camera/camera';
import { dedupePoints } from '@/engine/geometry/polyline';
import type { Vec2 } from '@/types/project';

/** Геометрия многоугольников (районы, территории предприятий), метры. */

function ring(pts: Vec2[]): Vec2[] {
  const p = dedupePoints(pts);
  if (p.length > 1 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) <= 1e-6) p.pop();
  return p;
}

/** Площадь по формуле Гаусса, м² (всегда неотрицательная). */
export function polygonArea(pts: Vec2[]): number {
  const p = ring(pts);
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Центр масс многоугольника; для вырожденного — среднее вершин. */
export function polygonCentroid(pts: Vec2[]): Vec2 {
  const p = ring(pts);
  if (p.length === 0) return { x: 0, y: 0 };
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const u = p[i];
    const v = p[(i + 1) % p.length];
    const cross = u.x * v.y - v.x * u.y;
    a += cross;
    cx += (u.x + v.x) * cross;
    cy += (u.y + v.y) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Попадание точки в многоугольник (чётно-нечётное правило; точки на границе считаются внутри не гарантированно). */
export function pointInPolygon(pt: Vec2, pts: Vec2[]): boolean {
  const p = ring(pts);
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i];
    const b = p[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Контур без повторяющихся точек и замыкающей копии первой: готовится один раз для множества проверок. */
export function cleanRing(pts: Vec2[]): Vec2[] { return ring(pts); }

/** То же, что pointInPolygon, но для уже подготовленного контура (cleanRing): без копирования точек на каждый вызов. */
export function pointInRing(x: number, y: number, p: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i];
    const b = p[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function polygonBounds(pts: Vec2[], pad = 0): Bounds {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const q of pts) {
    if (q.x < minX) minX = q.x;
    if (q.x > maxX) maxX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.y > maxY) maxY = q.y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

const orient = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Пересечение отрезков ab и cd (касание концами тоже считается). */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  const on = (p: Vec2, q: Vec2, r: Vec2): boolean => Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) && Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y);
  if (o1 === 0 && on(a, b, c)) return true;
  if (o2 === 0 && on(a, b, d)) return true;
  if (o3 === 0 && on(c, d, a)) return true;
  if (o4 === 0 && on(c, d, b)) return true;
  return false;
}

/** Ломаная заходит в многоугольник: вершина внутри или пересечение с границей. */
export function polylineTouchesPolygon(line: Vec2[], poly: Vec2[]): boolean {
  const p = ring(poly);
  if (p.length < 3 || line.length === 0) return false;
  if (line.some((v) => pointInPolygon(v, p))) return true;
  for (let i = 0; i + 1 < line.length; i++) {
    for (let j = 0; j < p.length; j++) {
      if (segmentsIntersect(line[i], line[i + 1], p[j], p[(j + 1) % p.length])) return true;
    }
  }
  return false;
}
