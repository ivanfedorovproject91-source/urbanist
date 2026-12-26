/** Привязка к дороге: объект разворачивается передней стороной к проезжей части (или к путям) и встаёт к краю. */
import { normalizeAngle, roundTo } from '@/engine/geometry/rect';
import { centerline, halfExtent, roadWidth } from '@/modules/linear/linear';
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

export interface Aligned { points: Vec2[]; rotation: number; length?: number; width?: number }

type Seg = { a: Vec2; b: Vec2 };
function segIntersect(p: Seg, q: Seg): Vec2 | null {
  const rx = p.b.x - p.a.x; const ry = p.b.y - p.a.y; const sx = q.b.x - q.a.x; const sy = q.b.y - q.a.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.a.x - p.a.x) * sy - (q.a.y - p.a.y) * sx) / den;
  const u = ((q.a.x - p.a.x) * ry - (q.a.y - p.a.y) * rx) / den;
  if (t < -0.02 || t > 1.02 || u < -0.02 || u > 1.02) return null;
  return { x: p.a.x + rx * t, y: p.a.y + ry * t };
}

/** Светофор у перекрёстка: центр — точка пересечения осей двух дорог (или примыкания), поворот — по первой дороге. */
function alignJunction(o: FeatureObject, objects: CityObject[]): Aligned | null {
  if (o.variant !== 'cross4') return null;
  const at = o.points[0];
  const roads = objects.filter((r) => r.kind === 'road' && r.level !== 'tunnel');
  let best: { p: Vec2; d: number; a: (typeof roads)[number]; b: (typeof roads)[number]; dir: Vec2 } | null = null;
  for (let i = 0; i < roads.length; i++) for (let j = i + 1; j < roads.length; j++) {
    const A = roads[i]; const B = roads[j];
    if (A.kind !== 'road' || B.kind !== 'road' || A.level !== B.level) continue;
    const la = centerline(A); const lb = centerline(B);
    for (let s = 0; s + 1 < la.length; s++) for (let u = 0; u + 1 < lb.length; u++) {
      const hit = segIntersect({ a: la[s], b: la[s + 1] }, { a: lb[u], b: lb[u + 1] });
      if (!hit) continue;
      const d = Math.hypot(hit.x - at.x, hit.y - at.y);
      if (d <= 40 && (!best || d < best.d)) {
        const dx = la[s + 1].x - la[s].x; const dy = la[s + 1].y - la[s].y; const l = Math.hypot(dx, dy) || 1;
        best = { p: hit, d, a: A, b: B, dir: { x: dx / l, y: dy / l } };
      }
    }
  }
  if (!best || best.a.kind !== 'road' || best.b.kind !== 'road') return null;
  const clampTo = (v: number): number => Math.min(60, Math.max(6, roundTo(v, 1)));
  return {
    points: [{ x: roundTo(best.p.x, 3), y: roundTo(best.p.y, 3) }],
    rotation: roundTo(normalizeAngle((Math.atan2(best.dir.y, best.dir.x) * 180) / Math.PI), 3),
    length: clampTo(roadWidth(best.b) + 3),
    width: clampTo(roadWidth(best.a) + 3),
  };
}

export function alignToLine(o: FeatureObject, objects: CityObject[]): Aligned | null {
  const kind = specOf(o.type).align;
  if (!kind) return null;
  const at = o.points[0];
  if (kind === 'junction') return alignJunction(o, objects);
  if (kind === 'onRoad' || kind === 'roadFacing') {
    let near: { point: Vec2; distance: number; dir: Vec2; w: number } | null = null;
    for (const r of objects) {
      if (r.kind !== 'road' || r.level === 'tunnel') continue;
      const hit = closestOnPolyline(at, centerline(r));
      if (hit && hit.distance <= roadWidth(r) / 2 + (kind === 'onRoad' ? 3 : ALIGN_REACH) && (!near || hit.distance < near.distance)) near = { ...hit, w: roadWidth(r) };
    }
    if (!near) return null;
    const deg = (rad: number): number => roundTo(normalizeAngle((rad * 180) / Math.PI), 3);
    if (kind === 'onRoad') {
      // длина вдоль X объекта идёт поперёк дороги
      const rotation = deg(Math.atan2(near.dir.y, near.dir.x) + Math.PI / 2);
      const len = Math.min(specOf(o.type).fields.length?.max ?? 40, Math.max(specOf(o.type).fields.length?.min ?? 2, roundTo(near.w, 1)));
      return { points: [{ x: roundTo(near.point.x, 3), y: roundTo(near.point.y, 3) }], rotation, length: len };
    }
    // знак или указатель: справа от дороги, лицом к едущим навстречу (передняя сторона — −Y объекта)
    const nx = -near.dir.y; const ny = near.dir.x;
    const side = (at.x - near.point.x) * nx + (at.y - near.point.y) * ny >= 0 ? 1 : -1; // 1 — слева от направления оси
    // справа от направления движения знак виден едущим «по оси»; слева — едущим «против оси»
    const fx = side < 0 ? -near.dir.x : near.dir.x; const fy = side < 0 ? -near.dir.y : near.dir.y;
    const off = near.w / 2 + 2.2;
    return {
      points: [{ x: roundTo(near.point.x + nx * side * off, 3), y: roundTo(near.point.y + ny * side * off, 3) }],
      rotation: deg(Math.atan2(fx, -fy)),
    };
  }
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
