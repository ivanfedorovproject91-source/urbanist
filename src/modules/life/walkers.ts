/** Поведение пешеходов: маршрут по сети, паузы, расхождение при встрече. Без Three.js. */
import { street, type Point } from '@/modules/traffic/shared';
import { carState } from '@/modules/features/traffic';
import type { WalkGraph } from './walkGraph';

export interface Walker {
  x: number; y: number; yaw: number;
  /** Отрезок сети, по которому идёт, и пройденная по нему длина. */
  from: number; to: number; s: number; route: number[];
  speed: number; cur: number; pause: number; phase: number;
  /** Житель двора: гуляет только по дворовым дорожкам. */
  yard: boolean;
  /** Ждёт автобус на остановке (не ходит). */
  stop?: { id: string; x: number; y: number };
  /** Танцор или зритель вокруг него. */
  act?: 'dance' | 'watch' | 'jacks' | 'guitar' | 'robot';
  gone: number;
  /** Переход дороги: точки до другой стороны и сколько уже ждёт. */
  crossing?: Point[]; intent?: Point[]; hold?: number;
  /** Отлетел после удара; дерётся или танцует после того, как задели. */
  fly?: { vx: number; vy: number; vz: number; z: number; t: number; dead?: boolean };
  flee?: { x: number; y: number; until: number }; hurt?: number; hp?: number; kick?: { x: number; y: number };
  mad?: number; jig?: number; calm?: number;
}

type Rnd = () => number;

/** Успеют ли затормозить машины, идущие по пути перехода. */
function safe(path: Point[]): boolean {
  return !street.cars.some((c) => c.v > 0.5 && path.some((p, i) => {
    const q = path[i + 1] ?? p;
    return [0, 0.33, 0.66].some((t) => {
      const dx = p.x + (q.x - p.x) * t - c.x, dy = p.y + (q.y - p.y) * t - c.y;
      const ahead = dx * Math.cos(c.yaw) + dy * Math.sin(c.yaw), side = Math.abs(dy * Math.cos(c.yaw) - dx * Math.sin(c.yaw));
      return ahead > -2 && side < 2.6 && ahead < 5 + (c.v * c.v) / 7;
    });
  }));
}

/** Случайная цель в пределах обхода сети в ширину и путь к ней. */
export function planRoute(g: WalkGraph, start: number, rnd: Rnd = Math.random): number[] {
  const parent = new Map<number, number>([[start, -1]]);
  const queue = [start];
  const yard = g.nodes[start].yard;
  // обычно гуляют по своей стороне; дорогу переходят, только если действительно нужно
  const cross = rnd() < 0.15 || !!g.nodes[start].road;
  for (let h = 0; h < queue.length && queue.length < 300; h++)
    for (const n of g.nodes[queue[h]].next) if (!parent.has(n) && (!yard || g.nodes[n].yard) && (cross || !g.nodes[n].road)) { parent.set(n, queue[h]); queue.push(n); }
  // цель — из дальней половины найденного
  let n = queue[Math.floor(queue.length * (0.5 + rnd() * 0.5))] ?? start;
  const path: number[] = [];
  while (n !== start && n >= 0) { path.unshift(n); n = parent.get(n)!; }
  // посреди дороги не останавливаются
  while (path.length && g.nodes[path[path.length - 1]].road) path.pop();
  return path;
}

export function spawnWalker(g: WalkGraph, node: number, rnd: Rnd = Math.random): Walker {
  const p = g.nodes[node];
  return { x: p.x, y: p.y, yaw: rnd() * Math.PI * 2, from: node, to: node, s: 0, route: planRoute(g, node, rnd), speed: 0.9 + rnd() * 0.6, cur: 0, pause: rnd() * 3, phase: rnd() * 6, yard: !!p.yard, gone: 0 };
}

export function stepWalker(g: WalkGraph, w: Walker, others: Walker[], dt: number, rnd: Rnd = Math.random, time = 0): void {
  let side = 0.35; // держатся правой стороны — встречные расходятся сами
  let limit = w.speed;
  const fx = Math.cos(w.yaw), fy = Math.sin(w.yaw);
  for (const o of others) {
    if (o === w) continue;
    const dx = o.x - w.x, dy = o.y - w.y, d = Math.hypot(dx, dy);
    if (d < 1.4 && dx * fx + dy * fy > 0) {
      side = 0.85;
      if (d < 0.8 && Math.cos(o.yaw - w.yaw) > 0.5) limit = Math.min(limit, o.cur * 0.8);
    }
  }
  if (w.pause > 0) { w.pause -= dt; limit = 0; }
  // плавный разгон и остановка
  if (g.nodes[w.to].road && w.pause <= 0) limit *= 1.35; // дорогу переходят быстрее
  w.cur += Math.max(-2.5 * dt, Math.min(1.5 * dt, limit - w.cur));
  w.s += w.cur * dt;
  let a = g.nodes[w.from], b = g.nodes[w.to];
  let len = Math.hypot(b.x - a.x, b.y - a.y);
  while (w.s >= len) {
    const head = w.route[0];
    const sig = head === undefined ? undefined : g.nodes[head].signal;
    if (head !== undefined && g.nodes[head].road && !g.nodes[w.to].road) {
      if (!w.crossing) {
        const path: Point[] = [g.nodes[w.to]];
        for (const i of w.route) { path.push(g.nodes[i]); if (!g.nodes[i].road) break; }
        const red = !sig || (carState(sig.light, sig.axis, time) === 'red' && carState(sig.light, sig.axis, time + 5) === 'red');
        w.hold = (w.hold ?? 0) + dt;
        // постоял у края — машины видят и останавливаются
        if (red && !sig && w.hold > 1) w.intent = path; else w.intent = undefined;
        if (!red || !safe(path)) { w.s = len; w.cur = 0; break; }
        w.crossing = path;
        w.intent = undefined;
        w.hold = 0;
      }
    }
    const next = w.route.shift();
    if (next === undefined) {
      w.s = len;
      w.from = w.to;
      w.s = 0;
      w.route = planRoute(g, w.to, rnd);
      w.pause = 1 + rnd() * 6;
      a = b; len = 0;
      break;
    }
    w.s -= len;
    w.from = w.to; w.to = next;
    a = g.nodes[w.from]; b = g.nodes[w.to];
    len = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
    if (!g.nodes[w.to].road && rnd() < 0.015) w.pause = 2 + rnd() * 5;
  }
  if (w.crossing && !g.nodes[w.from].road && !g.nodes[w.to].road) w.crossing = undefined;
  const t = len > 0 ? Math.min(1, w.s / len) : 0;
  let tx = a.x + (b.x - a.x) * t, ty = a.y + (b.y - a.y) * t;
  if (len > 0) {
    const ox = tx + ((b.y - a.y) / len) * side, oy = ty - ((b.x - a.x) / len) * side;
    if (g.free(ox, oy)) { tx = ox; ty = oy; }
  } else { tx = w.x; ty = w.y; }
  const k = Math.min(1, dt * 5);
  const nx = w.x + (tx - w.x) * k, ny = w.y + (ty - w.y) * k;
  if (w.cur > 0.15 && Math.hypot(nx - w.x, ny - w.y) > 0.002) {
    const want = Math.atan2(ny - w.y, nx - w.x);
    w.yaw += Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw)) * Math.min(1, dt * 7);
  }
  w.x = nx; w.y = ny;
  w.phase += w.cur * dt * 4.4;
}
