import type { Vec2 } from '@/types/project';
import type { Vec3 } from '@/engine/camera/orbit';

/** Здание как ориентированный параллелепипед: основание на земле (z = 0), высота вверх. */
export interface BoxGeom { center: Vec2; length: number; width: number; rotation: number; height: number }

/** Расстояние вдоль луча до параллелепипеда (метод плоскостей) или null. Если начало луча внутри — 0. */
export function rayBoxDistance(origin: Vec3, dir: Vec3, box: BoxGeom): number | null {
  const t = (box.rotation * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const ox = origin.x - box.center.x;
  const oy = origin.y - box.center.y;
  const o = [ox * c + oy * s, -ox * s + oy * c, origin.z];
  const d = [dir.x * c + dir.y * s, -dir.x * s + dir.y * c, dir.z];
  const min = [-box.length / 2, -box.width / 2, 0];
  const max = [box.length / 2, box.width / 2, box.height];
  let tMin = -Infinity;
  let tMax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (o[i] < min[i] || o[i] > max[i]) return null;
    } else {
      let t1 = (min[i] - o[i]) / d[i];
      let t2 = (max[i] - o[i]) / d[i];
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  if (tMax < 0) return null;
  return Math.max(tMin, 0);
}

/** Пересечение луча с плоскостью земли (z = 0). */
export function rayGround(origin: Vec3, dir: Vec3): Vec2 | null {
  if (dir.z >= -1e-12) return null;
  const t = -origin.z / dir.z;
  if (t < 0) return null;
  return { x: origin.x + t * dir.x, y: origin.y + t * dir.y };
}
