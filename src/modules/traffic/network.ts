/** Дорожная сеть для машин: перекрёстки, светофоры, остановки. Город только читается. */
import { pointInRect } from '@/engine/geometry/rect';
import { rectOf } from '@/modules/city/objects';
import { deckHeights, makeStations } from '@/modules/linear/roadGeometry';
import { featureAxis } from '@/modules/features/feature';
import { centerline, roadWidth } from '@/modules/linear/linear';
import type { CityObject, FeatureObject, RoadObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export type P = Vec2 & { z: number };
export interface Arc { from: number; to: number; edge: number; pts: P[]; lanes: number; laneWidth: number; inner: number; limit: number; weight: number; yard: boolean; len: number; stops: Array<{ id: string; x: number; y: number; qx: number; qy: number }> }
export interface Node { x: number; y: number; z?: number; out: number[]; half: number; degree: number; light?: FeatureObject }
export interface Network { nodes: Node[]; arcs: Arc[]; stops: Array<{ id: string; x: number; y: number }> }

const SPEED = { yard: 3.5, street: 12, collector: 14, arterial: 17, highway: 24 };
/** Насколько охотно машины выбирают дорогу. */
const WEIGHT = { yard: 0.03, street: 1, collector: 1.6, arterial: 2.6, highway: 2.6 };
const SOLID = new Set(['gate', 'barrierGate', 'blockWall', 'garageRow', 'garage', 'house16', 'modelHouse', 'izba', 'refBlock9', 'refStalin3', 'refStripe10', 'zoneHouse1', 'zoneSlab', 'zoneRuin', 'mall', 'shop']);
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Ближайшая точка отрезка: доля t и расстояние. */
export function project(p: Vec2, a: Vec2, b: Vec2): { t: number; d: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return { t, d: Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) };
}

function cross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number | null {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Убирает проезды сквозь здания и ворота, а также тупиковые дворовые подъезды. */
function prune(net: Network, objects: CityObject[]): void {
  const solid = objects.flatMap((o) => {
    if (o.kind === 'building') return [o];
    if (o.kind !== 'feature' || !SOLID.has(o.type)) return [];
    const r = rectOf(o);
    return r ? [r] : [];
  }).map((r) => ({ r, reach: Math.hypot(r.length, r.width) / 2 + 2 }));
  const fences = objects.flatMap((o) => (o.kind === 'feature' && o.type === 'fence' ? [featureAxis(o)] : []));
  const hits = (a: Arc): boolean => a.pts.some((v, i) => {
    if (!i) return false;
    const u = a.pts[i - 1] as P;
    if ((u.z ?? 0) > 3 || ((v as P).z ?? 0) > 3) return false; // над зданиями по мосту можно
    const margin = Math.max(0.8, Math.min(2.5, a.inner + 0.8));
    if (fences.some((f) => f.some((q, k) => k > 0 && cross(u, v, f[k - 1], q) !== null))) return true;
    const near = solid.filter((s) => project(s.r.center, u, v).d < s.reach);
    if (!near.length) return false;
    for (let d = 0, l = dist(u, v); d <= l; d += 1.5) {
      const q = { x: u.x + ((v.x - u.x) * d) / (l || 1), y: u.y + ((v.y - u.y) * d) / (l || 1) };
      if (near.some((s) => pointInRect(s.r, q, margin))) return true;
    }
    return false;
  });
  let live = net.arcs.filter((a) => !hits(a));
  for (;;) {
    const degree = net.nodes.map(() => new Set<number>());
    for (const a of live) { degree[a.from].add(a.edge); degree[a.to].add(a.edge); }
    const next = live.filter((a) => !(a.yard && (degree[a.from].size < 2 || degree[a.to].size < 2)));
    if (next.length === live.length) break;
    live = next;
  }
  net.arcs = live;
  for (const n of net.nodes) { n.out = []; n.degree = 0; }
  const seen = new Set<string>();
  live.forEach((a, i) => {
    net.nodes[a.from].out.push(i);
    for (const n of [a.from, a.to]) if (!seen.has(`${n}:${a.edge}`)) { seen.add(`${n}:${a.edge}`); net.nodes[n].degree++; }
  });
}

export function buildNetwork(objects: CityObject[]): Network {
  const roads = objects.filter((o): o is RoadObject => o.kind === 'road' && o.level !== 'tunnel');
  const features = objects.filter((o): o is FeatureObject => o.kind === 'feature');
  // мосты и эстакады получают высоту так же, как в ручном вождении
  const lines: P[][] = roads.map((r) => {
    if (r.level === 'bridge') {
      const st = makeStations(centerline(r), r.closed, 3);
      const h = deckHeights(st, r.closed, { top: r.deckHeight, rampStart: r.rampStart, rampEnd: r.rampEnd });
      const pts = st.map((s, i) => ({ x: s.x, y: s.y, z: h[i] }));
      return r.closed ? [...pts, pts[0]] : pts;
    }
    const c = centerline(r);
    return (r.closed ? [...c, c[0]] : c).map((p) => ({ x: p.x, y: p.y, z: 0 }));
  });
  const lights = features.filter((f) => f.type === 'trafficLight');
  const net: Network = { nodes: [], arcs: [], stops: features.filter((f) => f.type === 'busStop').map((f) => ({ id: f.id, ...f.points[0] })) };
  const nodeAt = (p: P): number => {
    const i = net.nodes.findIndex((n) => dist(n, p) < 4 && Math.abs((n.z ?? 0) - (p.z ?? 0)) < 1.5);
    return i >= 0 ? i : net.nodes.push({ x: p.x, y: p.y, z: p.z, out: [], half: 0, degree: 0 }) - 1;
  };
  let edge = 0;
  roads.forEach((road, ri) => {
    const line = lines[ri];
    let run: P[] = [line[0]];
    const flush = (): void => {
      const a = run[0], b = run[run.length - 1];
      const length = run.reduce((s, p, i) => (i ? s + dist(p, run[i - 1]) : 0), 0);
      if (length < 4) return;
      const from = nodeAt(a), to = nodeAt(b);
      const lanes = road.oneWay ? road.lanes : Math.max(1, Math.floor(road.lanes / 2));
      const inner = road.oneWay ? (-(road.lanes - 1) / 2) * road.laneWidth : road.median / 2 + road.laneWidth / 2;
      // узкие и однополосные проезды живут по дворовым правилам
      const narrow = road.category === 'yard' || (road.lanes < 2 && !road.oneWay) || roadWidth(road) < 5.5;
      const base = { edge: edge++, lanes, laneWidth: road.laneWidth, inner, limit: narrow ? Math.min(SPEED[road.category], 5) : SPEED[road.category], weight: narrow ? WEIGHT.yard : WEIGHT[road.category] * Math.min(2, lanes), yard: narrow, len: length, stops: [] };
      for (const n of [from, to]) { net.nodes[n].degree++; net.nodes[n].half = Math.max(net.nodes[n].half, roadWidth(road) / 2); }
      net.nodes[from].out.push(net.arcs.push({ from, to, pts: run, ...base }) - 1);
      if (!road.oneWay) net.nodes[to].out.push(net.arcs.push({ from: to, to: from, pts: [...run].reverse(), ...base }) - 1);
    };
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      const cuts: number[] = [];
      lines.forEach((other, oi) => {
        if (oi === ri) return;
        for (let j = 0; j + 1 < other.length; j++) {
          const t = cross(a, b, other[j], other[j + 1]);
          // дороги на разной высоте не образуют перекрёсток
          if (t !== null) {
            const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            const u = other[j], v = other[j + 1];
            if (Math.abs(a.z + (b.z - a.z) * t - (u.z + (v.z - u.z) * project(at, u, v).t)) < 1) cuts.push(t);
          }
        }
        // примыкание: конец другой дороги упирается в эту
        for (const end of [other[0], other[other.length - 1]]) {
          const h = project(end, a, b);
          if (h.d < roadWidth(road) / 2 + 3 && Math.abs(end.z - (a.z + (b.z - a.z) * h.t)) < 1.5) cuts.push(h.t);
        }
      });
      for (const l of lights) { const h = project(l.points[0], a, b); if (h.d < 12) cuts.push(h.t); }
      for (const t of cuts.sort((x, y) => x - y)) {
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
        if (dist(p, run[run.length - 1]) < 4) continue;
        run.push(p); flush(); run = [p];
      }
      if (dist(b, run[run.length - 1]) > 0.5) run.push(b);
    }
    flush();
  });
  prune(net, objects);
  for (const n of net.nodes) n.light = lights.filter((l) => dist(l.points[0], n) < n.half + 14 && (n.z ?? 0) < 2).sort((a, b) => dist(a.points[0], n) - dist(b.points[0], n))[0];
  // остановка принадлежит той полосе, справа от которой стоит
  for (const stop of net.stops) {
    let best: Arc | null = null, bd = 16, q = { x: 0, y: 0 };
    for (const a of net.arcs) {
      if (a.yard) continue;
      for (let i = 1; i < a.pts.length; i++) {
        const u = a.pts[i - 1], v = a.pts[i];
        const h = project(stop, u, v);
        const right = (v.x - u.x) * (stop.y - u.y) - (v.y - u.y) * (stop.x - u.x) < 0;
        if (right && h.d < bd) { best = a; bd = h.d; q = { x: u.x + (v.x - u.x) * h.t, y: u.y + (v.y - u.y) * h.t }; }
      }
    }
    best?.stops.push({ ...stop, qx: q.x, qy: q.y });
  }
  return net;
}

/** Загруженность по часам: утренний и вечерний пик, днём спокойнее, ночью пусто. */
export const rushFactor = (hour: number): number => (hour < 6 || hour >= 23 ? 0.2 : hour < 7 ? 0.6 : hour < 10 ? 1.4 : hour < 16 ? 0.75 : hour < 20 ? 1.3 : 0.6);
