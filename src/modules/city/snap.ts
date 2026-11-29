import { snapValue } from '@/engine/geometry/rect';
import type { CityModel } from '@/modules/city/model';
import { hasPoints } from '@/modules/city/objects';
import type { Vec2 } from '@/types/project';

/** Ближайшая вершина дороги или пути в радиусе (метры); excludeId исключает редактируемый объект. */
export function findSnapVertex(model: CityModel, p: Vec2, radius: number, excludeId?: string): Vec2 | null {
  let best: Vec2 | null = null;
  let bestD = radius;
  for (const o of model.query({ minX: p.x - radius, maxX: p.x + radius, minY: p.y - radius, maxY: p.y + radius })) {
    if (!hasPoints(o) || o.id === excludeId) continue;
    for (const v of o.points) {
      const d = Math.hypot(v.x - p.x, v.y - p.y);
      if (d <= bestD) { bestD = d; best = v; }
    }
  }
  return best;
}

export interface SnapResult { point: Vec2; kind: 'vertex' | 'grid' | 'none' }

/** Привязка точки: к вершине другой линии (приоритет), затем к сетке. */
export function snapPoint(model: CityModel, p: Vec2, opts: { step: number; radius: number; excludeId?: string }): SnapResult {
  const v = findSnapVertex(model, p, opts.radius, opts.excludeId);
  if (v) return { point: { x: v.x, y: v.y }, kind: 'vertex' };
  if (opts.step > 0) return { point: { x: snapValue(p.x, opts.step), y: snapValue(p.y, opts.step) }, kind: 'grid' };
  return { point: { x: p.x, y: p.y }, kind: 'none' };
}
