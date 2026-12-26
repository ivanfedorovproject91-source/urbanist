/**
 * Перекрёстки и примыкания дорог одного уровня: где они сходятся, какие «рукава» отходят от точки пересечения
 * и как скруглить внутренние углы (радиус бордюра). Всё в метрах; без графики, проверяется тестами.
 */
import type { RoadCategory, RoadObject, RoadSurface } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { centerline, roadWidth } from './linear';

export const RANK: Record<RoadCategory, number> = { yard: 0, street: 1, collector: 2, arterial: 3, highway: 4 };

export interface Arm {
  roadId: string;
  /** Единичное направление от центра перекрёстка вдоль рукава. */
  d: Vec2;
  half: number; sidewalk: number; curb: boolean; curbStyle: 'plain' | 'striped';
  rank: number; surface: RoadSurface; median: number; oneWay: boolean; lanes: number;
  /** Радиус скругления для этого рукава (из настроек дороги) и признак, что рукав — конец дороги (примыкание). */
  radius: number; endArm: boolean;
  /** Движение по оси идёт в сторону центра (для односторонних дорог); null — двустороннее. */
  incoming: boolean | null;
}
export interface Junction { x: Vec2; arms: Arm[] }

const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: Vec2): number => Math.hypot(a.x, a.y);
const unit = (a: Vec2): Vec2 => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };

interface Hit { point: Vec2; distance: number; dir: Vec2; seg: number }
function closest(p: Vec2, line: Vec2[]): Hit | null {
  let best: Hit | null = null;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]; const b = line[i + 1];
    const dx = b.x - a.x; const dy = b.y - a.y; const l2 = dx * dx + dy * dy;
    if (l2 < 1e-12) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (!best || d < best.distance) best = { point: q, distance: d, dir: unit({ x: dx, y: dy }), seg: i };
  }
  return best;
}

function segIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const rx = b.x - a.x; const ry = b.y - a.y; const sx = d.x - c.x; const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (t < -0.01 || t > 1.01 || u < -0.01 || u > 1.01) return null;
  return { x: a.x + rx * t, y: a.y + ry * t };
}

function armsAt(r: RoadObject, x: Vec2, line: Vec2[], oneEnd: boolean): Arm[] {
  const hit = closest(x, line);
  if (!hit) return [];
  const base = { roadId: r.id, half: roadWidth(r) / 2, sidewalk: r.sidewalk, curb: r.curb, curbStyle: r.curbStyle, rank: RANK[r.category], surface: r.surface, median: r.median, oneWay: r.oneWay, lanes: r.lanes };
  const fwd = hit.dir; const back = { x: -hit.dir.x, y: -hit.dir.y };
  const atStart = !r.closed && Math.hypot(x.x - line[0].x, x.y - line[0].y) < 2.5;
  const atEnd = !r.closed && Math.hypot(x.x - line[line.length - 1].x, x.y - line[line.length - 1].y) < 2.5;
  const arm = (d: Vec2, radius: number, endArm: boolean): Arm => ({ ...base, d, radius, endArm, incoming: r.oneWay ? d.x * fwd.x + d.y * fwd.y < 0 : null });
  const rs = r.cornerStart ?? r.cornerRadius; const re = r.cornerEnd ?? r.cornerRadius;
  if (oneEnd || atStart) return atEnd ? [arm(back, re, true)] : [arm(fwd, rs, true)];
  if (atEnd) return [arm(back, re, true)];
  return [arm(fwd, r.cornerRadius, false), arm(back, r.cornerRadius, false)];
}

const near = (a: Vec2, b: Vec2, d: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) < d;
const sameDir = (a: Vec2, b: Vec2): boolean => a.x * b.x + a.y * b.y > 0.94;

/** Все перекрёстки и примыкания среди наземных дорог. */
export function findJunctions(roads: RoadObject[]): Junction[] {
  const rs = roads.filter((r) => r.kind === 'road' && r.level === 'ground' && r.deletedAt === null);
  const lines = new Map(rs.map((r) => [r.id, centerline(r)]));
  const out: Junction[] = [];
  const add = (x: Vec2, arms: Arm[]): void => {
    const found = out.find((j) => near(j.x, x, 6));
    if (!found) { out.push({ x, arms: [...arms] }); return; }
    for (const a of arms) if (!found.arms.some((b) => b.roadId === a.roadId && sameDir(b.d, a.d))) found.arms.push(a);
  };
  const bb = (l: Vec2[]): [number, number, number, number] => { let a = Infinity; let b = Infinity; let c = -Infinity; let d = -Infinity; for (const p of l) { if (p.x < a) a = p.x; if (p.y < b) b = p.y; if (p.x > c) c = p.x; if (p.y > d) d = p.y; } return [a, b, c, d]; };
  const boxes = new Map(rs.map((r) => [r.id, bb(lines.get(r.id)!)]));
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const A = rs[i]; const B = rs[j];
    const la = lines.get(A.id)!; const lb = lines.get(B.id)!;
    const pad = Math.max(roadWidth(A), roadWidth(B)) + 4;
    const ba = boxes.get(A.id)!; const bbb = boxes.get(B.id)!;
    if (ba[2] + pad < bbb[0] || bbb[2] + pad < ba[0] || ba[3] + pad < bbb[1] || bbb[3] + pad < ba[1]) continue;
    let x: Vec2 | null = null;
    for (let s = 0; s + 1 < la.length && !x; s++) for (let u = 0; u + 1 < lb.length && !x; u++) x = segIntersect(la[s], la[s + 1], lb[u], lb[u + 1]);
    if (x) { add(x, [...armsAt(A, x, la, false), ...armsAt(B, x, lb, false)]); continue; }
    // примыкание: конец одной дороги лежит на проезжей части другой
    const touch = (E: RoadObject, le: Vec2[], T: RoadObject, lt: Vec2[]): boolean => {
      if (E.closed) return false;
      for (const end of [le[0], le[le.length - 1]]) {
        const hit = closest(end, lt);
        if (hit && hit.distance < roadWidth(T) / 2 + 0.8) {
          const arms = [...armsAt(T, hit.point, lt, false)];
          const inward = unit(sub(end === le[0] ? le[1] : le[le.length - 2], end));
          arms.push({ roadId: E.id, d: inward, half: roadWidth(E) / 2, sidewalk: E.sidewalk, curb: E.curb, curbStyle: E.curbStyle, rank: RANK[E.category], surface: E.surface, median: E.median, oneWay: E.oneWay, lanes: E.lanes, radius: end === le[0] ? (E.cornerStart ?? E.cornerRadius) : (E.cornerEnd ?? E.cornerRadius), endArm: true, incoming: E.oneWay ? (end === le[0] ? false : true) : null });
          add(hit.point, arms);
          return true;
        }
      }
      return false;
    };
    if (!touch(B, lb, A, la)) touch(A, la, B, lb);
  }
  return out.filter((j) => new Set(j.arms.map((a) => a.roadId)).size >= 2);
}

export interface Fillet { /** Длина прямого участка от угла до начала дуги. */ t: number; c: Vec2; t1: Vec2; t2: Vec2; o: Vec2; R: number; a1: number; a2: number; arm1: Arm; arm2: Arm }

/** Скругления внутренних углов между соседними рукавами перекрёстка. */
export function fillets(j: Junction): Fillet[] {
  const arms = [...j.arms].sort((a, b) => Math.atan2(a.d.y, a.d.x) - Math.atan2(b.d.y, b.d.x));
  const out: Fillet[] = [];
  for (let i = 0; i < arms.length; i++) {
    const a1 = arms[i]; const a2 = arms[(i + 1) % arms.length];
    if (a1.roadId === a2.roadId) continue;
    let phi = Math.atan2(a2.d.y, a2.d.x) - Math.atan2(a1.d.y, a1.d.x);
    if (phi <= 0) phi += Math.PI * 2;
    if (phi < (25 * Math.PI) / 180 || phi > (165 * Math.PI) / 180) continue;
    const s = Math.sin(phi);
    const c = { x: j.x.x + a1.d.x * (a2.half / s) + a2.d.x * (a1.half / s), y: j.x.y + a1.d.y * (a2.half / s) + a2.d.y * (a1.half / s) };
    // радиус задаёт примыкающая дорога (её начало или конец); если оба рукава проходные — берётся меньший
    const R = a1.endArm && !a2.endArm ? a1.radius : a2.endArm && !a1.endArm ? a2.radius : Math.min(a1.radius, a2.radius);
    if (R < 0.25) continue; // «угловатое» примыкание: без скругления
    const r = Math.min(R, 0.4 * 30 * Math.tan(phi / 2));
    const t = r / Math.tan(phi / 2);
    const t1 = { x: c.x + a1.d.x * t, y: c.y + a1.d.y * t };
    const t2 = { x: c.x + a2.d.x * t, y: c.y + a2.d.y * t };
    const bis = unit({ x: a1.d.x + a2.d.x, y: a1.d.y + a2.d.y });
    const o = { x: c.x + bis.x * (r / Math.sin(phi / 2)), y: c.y + bis.y * (r / Math.sin(phi / 2)) };
    out.push({ t, c, t1, t2, o, R: r, a1: Math.atan2(t1.y - o.y, t1.x - o.x), a2: Math.atan2(t2.y - o.y, t2.x - o.x), arm1: a1, arm2: a2 });
  }
  return out;
}

/** Дуга скругления от t1 к t2 по короткой стороне (точки на радиусе R − inset от центра дуги). */
export function arcPoints(f: Fillet, steps = 8, inset = 0): Vec2[] {
  let d = f.a2 - f.a1;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const rr = Math.max(0.05, f.R - inset);
  const out: Vec2[] = [];
  for (let k = 0; k <= steps; k++) { const a = f.a1 + (d * k) / steps; out.push({ x: f.o.x + Math.cos(a) * rr, y: f.o.y + Math.sin(a) * rr }); }
  return out;
}

/** Подпись перекрёстков дороги: меняется, когда она получает или теряет соседей, — нужна, чтобы пересобрать её сетки. */
export function junctionSignature(roadId: string, js: Junction[]): string {
  return js.filter((j) => j.arms.some((a) => a.roadId === roadId)).map((j) => `${Math.round(j.x.x)},${Math.round(j.x.y)}:${j.arms.map((a) => a.roadId).sort().join('+')}`).sort().join('|');
}
