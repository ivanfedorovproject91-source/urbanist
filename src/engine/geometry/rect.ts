import type { Vec2 } from '@/types/project';
import type { Bounds } from '@/engine/camera/camera';

/** Прямоугольник в метрах. Поворот — градусы против часовой стрелки (мир: Y на север). */
export interface RectGeom { center: Vec2; length: number; width: number; rotation: number }

const rad = (deg: number): number => (deg * Math.PI) / 180;

export const roundTo = (v: number, digits: number): number => {
  const k = Math.pow(10, digits);
  const r = Math.round(v * k) / k;
  return Object.is(r, -0) ? 0 : r;
};

/** Привязка к сетке: ближайшее кратное step (step ≤ 0 — без привязки). */
export function snapValue(v: number, step: number): number {
  if (!(step > 0)) return v;
  return roundTo(Math.round(v / step) * step, 6);
}

export function normalizeAngle(deg: number): number {
  const a = ((deg % 360) + 360) % 360;
  return a >= 360 ? 0 : a;
}

export function localToWorld(r: RectGeom, l: Vec2): Vec2 {
  const t = rad(r.rotation);
  const c = Math.cos(t);
  const s = Math.sin(t);
  return { x: r.center.x + l.x * c - l.y * s, y: r.center.y + l.x * s + l.y * c };
}

export function worldToLocal(r: RectGeom, p: Vec2): Vec2 {
  const t = rad(r.rotation);
  const c = Math.cos(t);
  const s = Math.sin(t);
  const dx = p.x - r.center.x;
  const dy = p.y - r.center.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** Углы против часовой: (−L/2,−W/2), (L/2,−W/2), (L/2,W/2), (−L/2,W/2) в локальных осях. */
export function rectCorners(r: RectGeom): Vec2[] {
  const hl = r.length / 2;
  const hw = r.width / 2;
  return [
    localToWorld(r, { x: -hl, y: -hw }),
    localToWorld(r, { x: hl, y: -hw }),
    localToWorld(r, { x: hl, y: hw }),
    localToWorld(r, { x: -hl, y: hw }),
  ];
}

export function rectBounds(r: RectGeom): Bounds {
  const pts = rectCorners(r);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

export function pointInRect(r: RectGeom, p: Vec2, tolerance = 0): boolean {
  const l = worldToLocal(r, p);
  return Math.abs(l.x) <= r.length / 2 + tolerance && Math.abs(l.y) <= r.width / 2 + tolerance;
}

export const rectArea = (r: Pick<RectGeom, 'length' | 'width'>): number => r.length * r.width;

const clampSize = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/**
 * Изменение размеров перетаскиванием угла: противоположный угол (anchor) неподвижен, поворот сохраняется.
 * Размеры по локальным осям привязываются к шагу step, поэтому длина и ширина получаются «круглыми»
 * и у повёрнутого здания.
 */
export function resizeFromCorner(
  r: RectGeom,
  anchor: Vec2,
  pointer: Vec2,
  opts: { step: number; min: number; max: number },
): RectGeom {
  const t = rad(r.rotation);
  const c = Math.cos(t);
  const s = Math.sin(t);
  const toLocal = (p: Vec2): Vec2 => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c });
  const la = toLocal(anchor);
  const lb = toLocal(pointer);
  const dx = lb.x - la.x;
  const dy = lb.y - la.y;
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  const length = clampSize(snapValue(Math.abs(dx), opts.step), opts.min, opts.max);
  const width = clampSize(snapValue(Math.abs(dy), opts.step), opts.min, opts.max);
  const mx = la.x + (sx * length) / 2;
  const my = la.y + (sy * width) / 2;
  return {
    center: { x: roundTo(mx * c - my * s, 6), y: roundTo(mx * s + my * c, 6) },
    length: roundTo(length, 6),
    width: roundTo(width, 6),
    rotation: r.rotation,
  };
}

/** Поворот по положению указателя: ручка находится на стороне локальной оси +Y (угол ручки = поворот + 90°). */
export function rotationFromPointer(center: Vec2, pointer: Vec2, stepDeg: number): number {
  const angle = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI - 90;
  return normalizeAngle(snapValue(angle, stepDeg));
}
