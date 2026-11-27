import { localToWorld, type RectGeom } from '@/engine/geometry/rect';
import { worldToScreen, type Camera, type Viewport } from '@/engine/camera/camera';
import type { Vec2 } from '@/types/project';

export const HANDLE_SIZE = 10; // px
export const ROTATE_OFFSET = 28; // px от середины верхней стороны

export interface HandleLayout {
  /** Углы в экранных координатах (порядок как у rectCorners). */
  corners: Vec2[];
  /** Середина стороны, на которой стоит ручка поворота (экран). */
  rotateAnchor: Vec2;
  rotate: Vec2;
}

export function computeHandles(r: RectGeom, cam: Camera, vp: Viewport): HandleLayout {
  const hl = r.length / 2;
  const hw = r.width / 2;
  const toScreen = (l: Vec2): Vec2 => worldToScreen(cam, vp, localToWorld(r, l));
  const corners = [toScreen({ x: -hl, y: -hw }), toScreen({ x: hl, y: -hw }), toScreen({ x: hl, y: hw }), toScreen({ x: -hl, y: hw })];
  const rotateAnchor = toScreen({ x: 0, y: hw });
  const t = (r.rotation * Math.PI) / 180;
  // локальная ось +Y в мире: (−sin, cos); на экране ось Y перевёрнута
  const dir = { x: -Math.sin(t), y: -Math.cos(t) };
  return { corners, rotateAnchor, rotate: { x: rotateAnchor.x + dir.x * ROTATE_OFFSET, y: rotateAnchor.y + dir.y * ROTATE_OFFSET } };
}

export type HandleHit = { type: 'corner'; index: number } | { type: 'rotate' };

/** Попадание в ручку; радиус в экранных пикселях (для касаний больше). */
export function hitHandle(r: RectGeom, p: Vec2, cam: Camera, vp: Viewport, radius: number): HandleHit | null {
  const h = computeHandles(r, cam, vp);
  if (Math.hypot(p.x - h.rotate.x, p.y - h.rotate.y) <= radius) return { type: 'rotate' };
  let best = -1;
  let bestD = radius;
  h.corners.forEach((c, i) => {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d <= bestD) { bestD = d; best = i; }
  });
  return best >= 0 ? { type: 'corner', index: best } : null;
}

export interface LinearHandleLayout {
  /** Вершины в экранных координатах. */
  vertices: Vec2[];
  /** Середины отрезков (для добавления вершины); null — отрезок слишком короткий на экране. */
  mids: Array<Vec2 | null>;
}

export const MID_MIN_SEGMENT_PX = 28;

export function linearHandles(pts: Vec2[], closed: boolean, cam: Camera, vp: Viewport): LinearHandleLayout {
  const vertices = pts.map((p) => worldToScreen(cam, vp, p));
  const segs = closed ? vertices.length : vertices.length - 1;
  const mids: Array<Vec2 | null> = [];
  for (let i = 0; i < segs; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    mids.push(Math.hypot(a.x - b.x, a.y - b.y) >= MID_MIN_SEGMENT_PX ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null);
  }
  return { vertices, mids };
}

export type LinearHandleHit = { type: 'vertex'; index: number } | { type: 'mid'; index: number };

/** Попадание в ручку вершины (приоритет) или середины отрезка; index середины — номер отрезка. */
export function hitLinearHandle(pts: Vec2[], closed: boolean, p: Vec2, cam: Camera, vp: Viewport, radius: number): LinearHandleHit | null {
  const h = linearHandles(pts, closed, cam, vp);
  let best: LinearHandleHit | null = null;
  let bestD = radius;
  h.vertices.forEach((v, i) => {
    const d = Math.hypot(p.x - v.x, p.y - v.y);
    if (d <= bestD) { bestD = d; best = { type: 'vertex', index: i }; }
  });
  if (best) return best;
  h.mids.forEach((m, i) => {
    if (!m) return;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d <= bestD) { bestD = d; best = { type: 'mid', index: i }; }
  });
  return best;
}
