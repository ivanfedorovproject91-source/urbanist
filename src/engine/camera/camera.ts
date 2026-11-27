import type { Vec2 } from '@/types/project';

/** Камера 2D: центр в метрах, масштаб в пикселях на метр. */
export interface Camera { center: Vec2; zoom: number }
export interface Viewport { width: number; height: number }
export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

export const MIN_ZOOM = 0.005; // 1 пкс = 200 м
export const MAX_ZOOM = 100; // 100 пкс = 1 м

export const clampZoom = (z: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Мир: Y вверх (север). Экран: Y вниз. */
export function worldToScreen(c: Camera, v: Viewport, p: Vec2): Vec2 {
  return {
    x: v.width / 2 + (p.x - c.center.x) * c.zoom,
    y: v.height / 2 - (p.y - c.center.y) * c.zoom,
  };
}

export function screenToWorld(c: Camera, v: Viewport, s: Vec2): Vec2 {
  return {
    x: c.center.x + (s.x - v.width / 2) / c.zoom,
    y: c.center.y - (s.y - v.height / 2) / c.zoom,
  };
}

/** Сдвиг карты на (dx, dy) пикселей экрана. */
export function panByScreen(c: Camera, dx: number, dy: number): Camera {
  return { zoom: c.zoom, center: { x: c.center.x - dx / c.zoom, y: c.center.y + dy / c.zoom } };
}

/** Масштабирование так, что точка под курсором остаётся на месте. */
export function zoomAt(c: Camera, v: Viewport, screenPoint: Vec2, factor: number): Camera {
  const zoom = clampZoom(c.zoom * factor);
  const before = screenToWorld(c, v, screenPoint);
  const after = screenToWorld({ center: c.center, zoom }, v, screenPoint);
  return { zoom, center: { x: c.center.x + (before.x - after.x), y: c.center.y + (before.y - after.y) } };
}

export function visibleBounds(c: Camera, v: Viewport): Bounds {
  const a = screenToWorld(c, v, { x: 0, y: 0 });
  const b = screenToWorld(c, v, { x: v.width, y: v.height });
  return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
}
