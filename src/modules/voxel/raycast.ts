/** Луч прицела: обход ячеек по порядку и проверка параллелепипедов формы. */
import { linksAt, targetBoxes, type Box, type V3 } from './shapes';

export interface BoxHit { distance: number; normal: V3 }

/** Пересечение луча с параллелепипедом (метод плоскостей) вместе с нормалью грани входа. */
export function rayBox(o: V3, d: V3, min: V3, max: V3): BoxHit | null {
  let tMin = -Infinity; let tMax = Infinity; let axis = 0; let sign = 0;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < min[a] || o[a] > max[a]) return null;
      continue;
    }
    let t1 = (min[a] - o[a]) / d[a]; let t2 = (max[a] - o[a]) / d[a];
    let s = -1;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; s = 1; }
    if (t1 > tMin) { tMin = t1; axis = a; sign = s; }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  if (tMax < 0 || tMin < 0) return null;
  const normal: V3 = [0, 0, 0];
  normal[axis] = sign;
  return { distance: tMin, normal };
}

export interface VoxelHit {
  i: number; j: number; k: number; value: number;
  distance: number;
  normal: V3;
  point: V3;
}

export function raycastVoxels(get: (i: number, j: number, k: number) => number, origin: V3, dir: V3, maxDistance: number): VoxelHit | null {
  const cell = [Math.floor(origin[0]), Math.floor(origin[1]), Math.floor(origin[2])];
  const step = dir.map((v) => (v > 0 ? 1 : -1));
  const delta = dir.map((v) => (v === 0 ? Infinity : Math.abs(1 / v)));
  const next = dir.map((v, a) => (v === 0 ? Infinity : (v > 0 ? cell[a] + 1 - origin[a] : origin[a] - cell[a]) * delta[a]));
  let travelled = 0;
  while (travelled <= maxDistance) {
    const [i, j, k] = cell;
    const value = get(i, j, k);
    if (value !== 0) {
      let best: BoxHit | null = null;
      for (const b of targetBoxes(value, linksAt(get, i, j, k, value)) as Box[]) {
        const hit = rayBox(origin, dir, [i + b[0], j + b[1], k + b[2]], [i + b[3], j + b[4], k + b[5]]);
        if (hit && (!best || hit.distance < best.distance)) best = hit;
      }
      if (best && best.distance <= maxDistance) {
        const t = best.distance;
        return { i, j, k, value, distance: t, normal: best.normal, point: [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t] };
      }
    }
    const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    travelled = next[a];
    next[a] += delta[a];
    cell[a] += step[a];
  }
  return null;
}
