/** Разбивка линии на пролёты: опоры стоят в углах и равномерно между ними. */
import { dedupePoints } from '@/engine/geometry/polyline';
import type { Vec2 } from '@/types/project';

export interface Station { x: number; y: number; /** направление линии, градусы (в углу — биссектриса) */ deg: number }
export interface Span { a: Station; b: Station; /** направление самого пролёта */ deg: number; length: number; segment: number }

export const MAX_STATIONS = 600;

const dirDeg = (a: Vec2, b: Vec2): number => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

function bisector(a: number, b: number): number {
  const d = ((b - a + 540) % 360) - 180;
  return a + d / 2;
}

export function spansOf(axis: Vec2[], spacing: number, closed = false): { stations: Station[]; spans: Span[] } {
  const base = dedupePoints(axis, 1e-4);
  const pts = closed && base.length > 2 ? [...base, base[0]] : base;
  const stations: Station[] = [];
  const spans: Span[] = [];
  if (pts.length < 2) return { stations, spans };
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  // на очень длинных линиях шаг растёт, чтобы число опор оставалось разумным
  const step = Math.max(spacing, total / MAX_STATIONS, 0.1);
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]; const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const deg = dirDeg(a, b);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const sdeg = k === 0 && i > 0 ? bisector(dirDeg(pts[i - 1], a), deg) : deg;
      stations.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, deg: sdeg });
    }
  }
  const last = pts[pts.length - 1];
  const lastDeg = dirDeg(pts[pts.length - 2], last);
  stations.push({ x: last.x, y: last.y, deg: lastDeg });
  let index = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++, index++) {
      spans.push({ a: stations[index], b: stations[index + 1], deg: dirDeg(pts[i], pts[i + 1]), length: len / n, segment: i });
    }
  }
  return { stations, spans };
}
