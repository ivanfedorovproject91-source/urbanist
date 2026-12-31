/** Сеть пешеходных путей: тротуары, обочины улиц, дорожки, переходы и площади. Только читает город. */
import { localToWorld, pointInRect, type RectGeom } from '@/engine/geometry/rect';
import { distanceToPolyline } from '@/engine/geometry/polyline';
import { pointInPolygon } from '@/engine/geometry/polygon';
import { rectOf } from '@/modules/city/objects';
import { featureAxis, shapeOf } from '@/modules/features/feature';
import { centerline, roadWidth } from '@/modules/linear/linear';
import type { CityObject, FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export interface WalkNode { x: number; y: number; next: number[]; yard?: boolean;
  /** На проезжей части; signal — светофор, которого ждут; urban — рядом здания. */
  road?: boolean; urban?: boolean; signal?: { light: FeatureObject; axis: 0 | 1 } }
export interface WalkGraph { nodes: WalkNode[]; free: (x: number, y: number) => boolean }

const STEP = 3, LINK = 4.5, CELL = 32, MAX_NODES = 10000;
/** Плоские предметы и те, чей габарит не является сплошным препятствием. */
const PASSABLE = new Set(['crosswalk', 'parkingMark', 'speedBump', 'manhole', 'trafficLight', 'gate', 'barrierGate', 'roadSign', 'townSign', 'roadBoard']);
const key = (x: number, y: number, c: number): string => `${Math.floor(x / c)}:${Math.floor(y / c)}`;

export function buildWalkGraph(objects: CityObject[], center: Vec2, radius: number, blocked?: (x: number, y: number) => boolean): WalkGraph {
  const rects = new Map<string, RectGeom[]>();
  const areas: Vec2[][] = [];
  const lines: Vec2[][] = [];
  const yards = new Set<number>(); // номера линий, идущих по дворам
  const streets: Array<{ line: Vec2[]; half: number }> = [];
  const lights = objects.filter((o): o is FeatureObject => o.kind === 'feature' && o.type === 'trafficLight');
  const loop = (r: RectGeom, off: number): void => {
    const x = r.length / 2 + off, y = r.width / 2 + off;
    yards.add(lines.push([[-x, -y], [x, -y], [x, y], [-x, y], [-x, -y]].map(([u, v]) => localToWorld(r, { x: u, y: v }))) - 1);
  };
  const zebras = new Set<number>();
  const zebraAt: Vec2[] = [];
  const addRect = (r: RectGeom): void => {
    const h = Math.hypot(r.length, r.width) / 2 + 1;
    for (let x = Math.floor((r.center.x - h) / CELL); x <= Math.floor((r.center.x + h) / CELL); x++)
      for (let y = Math.floor((r.center.y - h) / CELL); y <= Math.floor((r.center.y + h) / CELL); y++) {
        const k = `${x}:${y}`;
        const l = rects.get(k);
        if (l) l.push(r); else rects.set(k, [r]);
      }
  };
  const addWall = (pts: Vec2[], width: number): void => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      addRect({ center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, length: Math.hypot(b.x - a.x, b.y - a.y), width, rotation: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });
    }
  };

  for (const o of objects) {
    if (o.kind === 'building') {
      addRect(o);
      if (o.category === 'residential') loop(o, 4.5);
    }
    else if (o.kind === 'road') {
      if (o.level !== 'ground' || (o.category === 'highway' && o.sidewalk <= 0)) continue;
      const c = centerline(o);
      const pts = o.closed && c.length > 2 ? [...c, c[0]] : c;
      if (o.category !== 'yard') streets.push({ line: pts, half: roadWidth(o) / 2 + 0.3 });
      const off = roadWidth(o) / 2 + (o.sidewalk > 0 ? o.sidewalk / 2 : 1);
      for (const side of [-off, off]) {
        const n = lines.push(pts.map((p, i) => {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
          const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          return { x: p.x - ((b.y - a.y) / len) * side, y: p.y + ((b.x - a.x) / len) * side };
        }));
        if (o.category === 'yard') yards.add(n - 1);
      }
    } else if (o.kind === 'feature') {
      if (o.type === 'path') yards.add(lines.length);
      if (o.type === 'path') lines.push(featureAxis(o));
      else if (o.type === 'fence' || o.type === 'river') addWall(featureAxis(o), o.width + 0.4);
      else if (o.type === 'lake' || o.type === 'quarry') areas.push(featureAxis(o));
      else if (o.type === 'surface') {
        yards.add(lines.length);
        const pts = featureAxis(o);
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const inner = pts.map((p) => ({ x: cx + (p.x - cx) * 0.8, y: cy + (p.y - cy) * 0.8 }));
        lines.push([...inner, inner[0]]);
      } else if (shapeOf(o) === 'point') {
        const r = rectOf(o);
        if (!r) continue;
        if (o.type === 'crosswalk') { zebraAt.push(o.points[0]); zebras.add(lines.length); }
        if (o.type === 'crosswalk') lines.push([localToWorld(r, { x: -r.length / 2 - 1.5, y: 0 }), localToWorld(r, { x: r.length / 2 + 1.5, y: 0 })]);
        else if (!PASSABLE.has(o.type) && Math.max(r.length, r.width) >= 1.5) {
          addRect(r);
          const home = o.type === 'house16' || o.type === 'modelHouse' || o.type === 'izba' || (o.type.startsWith('ref') && o.variant.endsWith('-live'));
          if (home) loop(r, 4.5);
          else if (o.type.startsWith('playground')) loop(r, 1.5);
        }
      }
    }
  }

  const free = (x: number, y: number): boolean =>
    !rects.get(key(x, y, CELL))?.some((r) => pointInRect(r, { x, y }, 0.35))
    && !areas.some((a) => pointInPolygon({ x, y }, a))
    && !blocked?.(x, y);
  const clear = (a: Vec2, b: Vec2): boolean => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    for (let i = 1; i < n; i++) if (!free(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
    return true;
  };

  // отрезки проезжей части по клеткам — чтобы не перебирать все дороги города
  type Seg = { u: Vec2; v: Vec2; half: number };
  const segs = new Map<string, Seg[]>();
  for (const r of streets) for (let i = 1; i < r.line.length; i++) {
    const u = r.line[i - 1], v = r.line[i], pad = r.half + 1;
    for (let x = Math.floor((Math.min(u.x, v.x) - pad) / CELL); x <= Math.floor((Math.max(u.x, v.x) + pad) / CELL); x++)
      for (let y = Math.floor((Math.min(u.y, v.y) - pad) / CELL); y <= Math.floor((Math.max(u.y, v.y) + pad) / CELL); y++) {
        const k = `${x}:${y}`;
        const l = segs.get(k);
        if (l) l.push({ u, v, half: r.half }); else segs.set(k, [{ u, v, half: r.half }]);
      }
  }
  const roadAt = (x: number, y: number, inset = 0): Seg | undefined => segs.get(key(x, y, CELL))?.find((s) => distanceToPolyline({ x, y }, [s.u, s.v], false) < s.half - inset);
  const side = (p: Vec2, q: Vec2, t: Vec2): number => (q.x - p.x) * (t.y - p.y) - (q.y - p.y) * (t.x - p.x);
  // связи между разными дорожками не должны вести через проезжую часть
  const jaywalk = (a: Vec2, b: Vec2): boolean => [key(a.x, a.y, CELL), key(b.x, b.y, CELL)].some((k) => segs.get(k)?.some(({ u, v }) => side(a, b, u) * side(a, b, v) < 0 && side(u, v, a) * side(u, v, b) < 0));

  const nodes: WalkNode[] = [];
  const owner: number[] = [];
  const near = new Map<string, number[]>();
  const link = (a: number, b: number): void => {
    if (!nodes[a].next.includes(b)) { nodes[a].next.push(b); nodes[b].next.push(a); }
  };
  lines.forEach((line, li) => {
    let prev = -1;
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n, y = a.y + ((b.y - a.y) * k) / n;
        if (nodes.length >= MAX_NODES || Math.hypot(x - center.x, y - center.y) > radius || !free(x, y)
          // рядом есть зебра — в другом месте дорогу не переходят
          || (!zebras.has(li) && zebraAt.some((z) => Math.hypot(z.x - x, z.y - y) < 45) && roadAt(x, y))
          // дворовые дорожки не выходят на проезжую часть
          || (yards.has(li) && roadAt(x, y))) { prev = -1; continue; }
        const id = nodes.push({ x, y, next: [], yard: yards.has(li) }) - 1;
        owner.push(li);
        if (prev >= 0 && clear(nodes[prev], nodes[id])) link(prev, id);
        prev = id;
        const k2 = key(x, y, LINK);
        const cell = near.get(k2);
        if (cell) cell.push(id); else near.set(k2, [id]);
      }
    }
  });
  nodes.forEach((p, i) => {
    const cx = Math.floor(p.x / LINK), cy = Math.floor(p.y / LINK);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of near.get(`${cx + dx}:${cy + dy}`) ?? []) {
      if (j > i && owner[j] !== owner[i] && Math.hypot(nodes[j].x - p.x, nodes[j].y - p.y) <= LINK && clear(p, nodes[j]) && !jaywalk(p, nodes[j])) link(i, j);
    }
  });
  // выходы из дворов к соседним дорожкам: по одному на линию из каждой четвёртой точки
  nodes.forEach((p, i) => {
    if (!p.yard || i % 4) return;
    const best = new Map<number, [number, number]>();
    const cx = Math.floor(p.x / LINK), cy = Math.floor(p.y / LINK);
    for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) for (const j of near.get(`${cx + dx}:${cy + dy}`) ?? []) {
      const d = Math.hypot(nodes[j].x - p.x, nodes[j].y - p.y);
      if (owner[j] !== owner[i] && d <= 14 && d < (best.get(owner[j])?.[1] ?? Infinity)) best.set(owner[j], [j, d]);
    }
    for (const [j] of best.values()) if (clear(p, nodes[j]) && !jaywalk(p, nodes[j])) link(i, j);
  });
  for (const n of nodes) {
    n.urban = n.yard || [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => rects.has(key(n.x + dx * CELL, n.y + dy * CELL, CELL))));
    const hit = roadAt(n.x, n.y, 0.3);
    if (!hit) continue;
    n.road = true;
    const light = lights.find((l) => Math.hypot(l.points[0].x - n.x, l.points[0].y - n.y) < hit.half + 16);
    if (light) {
      const a = (light.rotation * Math.PI) / 180, dx = hit.v.x - hit.u.x, dy = hit.v.y - hit.u.y;
      n.signal = { light, axis: light.variant === 'ped' || Math.abs((dx * Math.cos(a) + dy * Math.sin(a)) / (Math.hypot(dx, dy) || 1)) > 0.7 ? 0 : 1 };
    }
  }
  return { nodes, free };
}
