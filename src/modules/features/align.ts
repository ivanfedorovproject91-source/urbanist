/** Привязка к дороге: объект разворачивается передней стороной к проезжей части (или к путям) и встаёт к краю. */
import { normalizeAngle, roundTo } from '@/engine/geometry/rect';
import { centerline, halfExtent } from '@/modules/linear/linear';
import type { CityObject, FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { specOf } from './catalog';

/** На каком расстоянии от края дороги объект «притягивается», м (сверх половины своей глубины). */
export const ALIGN_REACH = 14;

export function closestOnPolyline(p: Vec2, line: Vec2[]): { point: Vec2; distance: number; dir: Vec2 } | null {
  let best: { point: Vec2; distance: number; dir: Vec2 } | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]; const b = line[i + 1];
    const dx = b.x - a.x; const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const point = { x: a.x + dx * t, y: a.y + dy * t };
    const distance = Math.hypot(p.x - point.x, p.y - point.y);
    if (!best || distance < best.distance) best = { point, distance, dir: { x: dx / Math.sqrt(len2), y: dy / Math.sqrt(len2) } };
  }
  return best;
}

/** Зазор между краем дороги или балласта и передней стороной объекта, м. */
const gapOf = (o: FeatureObject): number => (o.type === 'railStation' ? 0.1 : o.type === 'gasStation' ? 0 : o.type === 'busStop' ? 0.3 : 1.5);

export function alignToLine(o: FeatureObject, objects: CityObject[]): { points: Vec2[]; rotation: number } | null {
  const kind = specOf(o.type).align;
  if (!kind) return null;
  const at = o.points[0];
  const reach = ALIGN_REACH + o.width / 2;
  let best: { point: Vec2; distance: number; dir: Vec2; half: number; edge: number } | null = null;
  for (const line of objects) {
    if (line.kind !== (kind === 'road' ? 'road' : 'railway')) continue;
    if (line.kind !== 'road' && line.kind !== 'railway') continue;
    const hit = closestOnPolyline(at, centerline(line));
    if (!hit) continue;
    const half = halfExtent(line);
    const edge = hit.distance - half;
    if (edge <= reach && (!best || edge < best.edge)) best = { ...hit, half, edge };
  }
  if (!best) return null;
  // направление «от дороги к объекту»: перпендикуляр к оси в ту сторону, куда щёлкнули
  let nx = -best.dir.y; let ny = best.dir.x;
  if ((at.x - best.point.x) * nx + (at.y - best.point.y) * ny < 0) { nx = -nx; ny = -ny; }
  const offset = best.half + gapOf(o) + o.width / 2;
  // передняя сторона (−Y объекта) смотрит на дорогу
  const rotation = (Math.atan2(-nx, ny) * 180) / Math.PI;
  return {
    points: [{ x: roundTo(best.point.x + nx * offset, 3), y: roundTo(best.point.y + ny * offset, 3) }],
    rotation: roundTo(normalizeAngle(rotation), 3),
  };
}
