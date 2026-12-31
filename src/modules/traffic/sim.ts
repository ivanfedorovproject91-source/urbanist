/** Движение машин: полосы, плавные повороты, светофоры, очереди, уступание, остановки. Без Three.js. */
import { carState } from '@/modules/features/traffic';
import { CAR_MODELS, type CarModel } from './models';
import { project, type Arc, type Network, type P } from './network';
import type { Vec2 } from '@/types/project';

interface Pt extends Vec2 { z: number; s: number; lim: number }
/** Стоп-линия перед узлом; exit — где манёвр закончен. */
interface Mark { at: number; exit: number; node: number; edge: number; dx: number; dy: number; left: boolean; held: boolean }
export interface Car {
  model: CarModel; color: string; lane: number;
  x: number; y: number; z: number; pitch: number; slope: number; yaw: number; s: number; v: number;
  path: Pt[]; marks: Mark[]; stops: Array<{ at: number; id: string; x: number; y: number }>;
  arc: number; wait: number; stuck: number;
  /** Характер водителя и уже пройденные автобусом остановки. */
  pace: number; visited: string[];
  /** Отброс после удара: смещение, скорость, разворот, сколько ещё стоять. */
  kx: number; ky: number; kvx: number; kvy: number; kyaw: number; spin: number; crash: number;
}
export interface Obstacle { x: number; y: number; r: number; z?: number; car?: Car }
export interface World { net: Network; holds: Map<number, Map<Car, Mark>>; queue?: Map<number, Map<Car, Mark>>; boarding: (id: string, x: number, y: number) => void }

type Rnd = () => number;

export function pickModel(rnd: Rnd = Math.random): CarModel {
  let r = rnd() * CAR_MODELS.reduce((s, m) => s + m.weight, 0);
  return CAR_MODELS.find((m) => (r -= m.weight) <= 0) ?? CAR_MODELS[0];
}

/** Полоса дуги: ось, смещённая вправо по ходу движения. */
function lanePoints(a: Arc, lane: number): P[] {
  const off = a.inner + Math.min(lane, a.lanes - 1) * a.laneWidth;
  return a.pts.map((p, i) => {
    const q = a.pts[Math.max(0, i - 1)], r = a.pts[Math.min(a.pts.length - 1, i + 1)];
    const l = Math.hypot(r.x - q.x, r.y - q.y) || 1;
    return { x: p.x + ((r.y - q.y) / l) * off, y: p.y - ((r.x - q.x) / l) * off, z: p.z };
  });
}

/** Обрезает ломаную на head от начала и tail от конца. */
function trim(pts: P[], head: number, tail: number): P[] {
  const cut = (list: P[], n: number): P[] => {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l > n) return [{ x: a.x + ((b.x - a.x) * n) / l, y: a.y + ((b.y - a.y) * n) / l, z: a.z + ((b.z - a.z) * n) / l }, ...list.slice(i)];
      n -= l;
    }
    return list.slice(-1);
  };
  return cut(cut(pts, head).reverse(), tail).reverse();
}

const dirOf = (a: Vec2, b: Vec2): Vec2 => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
const setback = (net: Network, node: number, arc: Arc): number => {
  const n = net.nodes[node];
  const len = arc.pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - arc.pts[i - 1].x, p.y - arc.pts[i - 1].y) : 0), 0);
  return Math.min(len * 0.4, n.light ? n.half + 3.5 : n.degree > 2 ? n.half + 2 : n.degree === 1 ? 9 : 3);
};
const push = (car: Car, p: P, lim: number): void => {
  const last = car.path[car.path.length - 1];
  const d = last ? Math.hypot(p.x - last.x, p.y - last.y) : 0;
  if (!last || d > 0.05) car.path.push({ x: p.x, y: p.y, z: p.z, s: last ? last.s + d : 0, lim });
};

/** Первый шаг кратчайшего пути автобуса к ближайшей ещё не посещённой остановке. */
function towardStop(net: Network, car: Car): number | null {
  const start = net.arcs[car.arc];
  const queue = net.nodes[start.to].out.filter((i) => net.arcs[i].edge !== start.edge && !net.arcs[i].yard).map((i) => ({ arc: i, first: i, d: 0 }));
  const seen = new Set<number>();
  while (queue.length && seen.size < 150) {
    queue.sort((a, b) => a.d - b.d);
    const q = queue.shift()!;
    if (seen.has(q.arc)) continue;
    seen.add(q.arc);
    const a = net.arcs[q.arc];
    if (a.stops.some((s) => !car.visited.includes(s.id))) return q.first;
    for (const i of net.nodes[a.to].out) if (net.arcs[i].edge !== a.edge && !net.arcs[i].yard) queue.push({ arc: i, first: q.first, d: q.d + a.len });
  }
  car.visited = []; // круг пройден — начинаем заново
  return null;
}

/** Выбор улицы по «весу»: магистрали чаще, дворы изредка; тяжёлые машины во дворы не заезжают. */
function choose(net: Network, car: Car, list: number[], rnd: Rnd): number {
  const heavy = car.model.length > 5;
  const w = list.map((i) => net.arcs[i].weight * (heavy && net.arcs[i].yard ? 0.01 : 1));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  return list[w.findIndex((v) => (r -= v) <= 0)] ?? list[0];
}

/** Остановки дуги переносятся на только что добавленный участок маршрута. */
function addStops(car: Car, arc: Arc, from: number): void {
  if (!car.model.bus) return;
  for (const stop of arc.stops) {
    let best = Infinity, at = 0;
    for (let i = Math.max(1, from); i < car.path.length; i++) {
      const a = car.path[i - 1], b = car.path[i];
      const h = project({ x: stop.qx, y: stop.qy }, a, b);
      if (h.d < best) { best = h.d; at = a.s + (b.s - a.s) * h.t; }
    }
    if (best < 12) { car.stops.push({ at, id: stop.id, x: stop.x, y: stop.y }); car.visited.push(stop.id); }
  }
}

/** Дописывает в маршрут поворот на следующую улицу и саму улицу. */
function extend(net: Network, car: Car, rnd: Rnd): void {
  const cur = net.arcs[car.arc];
  const all = net.nodes[cur.to].out;
  const onward = all.filter((i) => net.arcs[i].edge !== cur.edge);
  const list = onward.length ? onward : all;
  if (!list.length) return;
  const next = (car.model.bus ? towardStop(net, car) : null) ?? choose(net, car, list, rnd);
  const arc = net.arcs[next];
  const p0 = car.path[car.path.length - 1];
  const d0 = dirOf(car.path[car.path.length - 2] ?? p0, p0);
  const lane = trim(lanePoints(arc, car.lane), setback(net, cur.to, arc), setback(net, arc.to, arc));
  const p1 = lane[0], d1 = dirOf(p1, lane[1] ?? { x: p1.x + d0.x, y: p1.y + d0.y });
  const turn = d0.x * d1.y - d0.y * d1.x, straight = d0.x * d1.x + d0.y * d1.y;
  const lim = straight > 0.85 ? Math.min(cur.limit, arc.limit) : straight < -0.8 ? 3 : 5.5;
  // контрольные точки кубической кривой: по касательным въезда и выезда
  const k = straight < -0.8 ? 6 : Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.4;
  const c0 = { x: p0.x + d0.x * k, y: p0.y + d0.y * k }, c1 = { x: p1.x - d1.x * k, y: p1.y - d1.y * k };
  const at = p0.s;
  for (let i = 1; i <= 10; i++) {
    const t = i / 10, u = 1 - t;
    const f = (a: number, b: number, c: number, d: number): number => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    push(car, { x: f(p0.x, c0.x, c1.x, p1.x), y: f(p0.y, c0.y, c1.y, p1.y), z: p0.z + (p1.z - p0.z) * t }, lim);
  }
  const node = net.nodes[cur.to];
  if (node.degree > 2 || node.light) car.marks.push({ at, exit: car.path[car.path.length - 1].s, node: cur.to, edge: cur.edge, dx: d0.x, dy: d0.y, left: turn > 0.4, held: false });
  const from = car.path.length;
  for (const p of lane.slice(1)) push(car, p, arc.limit);
  addStops(car, arc, from);
  car.arc = next;
}

function sample(path: Pt[], s: number): P {
  let i = 1;
  while (i < path.length - 1 && path[i].s < s) i++;
  const a = path[i - 1], b = path[i] ?? a;
  const t = b.s > a.s ? Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s))) : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

export function place(car: Car): void {
  // кузов смотрит по хорде между осями — поворот получается плавным
  const half = car.model.length * 0.32;
  const front = sample(car.path, car.s + half), back = sample(car.path, car.s - half);
  car.x = (front.x + back.x) / 2 + car.kx; car.y = (front.y + back.y) / 2 + car.ky;
  car.z = (front.z + back.z) / 2;
  car.pitch = Math.atan2(front.z - back.z, half * 2);
  // наклон дороги впереди — чтобы свет фар не уходил под настил моста
  const nose = car.s + car.model.length / 2;
  car.slope = Math.atan2(sample(car.path, nose + 9).z - sample(car.path, nose).z, 9);
  if (Math.hypot(front.x - back.x, front.y - back.y) > 0.3) car.yaw = Math.atan2(front.y - back.y, front.x - back.x) + car.kyaw;
}

export function spawnCar(net: Network, arc: number, rnd: Rnd = Math.random, id?: string): Car {
  const model = CAR_MODELS.find((m) => m.id === id) ?? pickModel(rnd), a = net.arcs[arc];
  const car: Car = { model, color: model.colors[Math.floor(rnd() * model.colors.length)], lane: model.bus ? a.lanes - 1 : Math.floor(rnd() * a.lanes), x: 0, y: 0, z: 0, pitch: 0, slope: 0, yaw: 0, s: 0, v: 0, path: [], marks: [], stops: [], arc, wait: 0, stuck: 0, pace: 0.9 + rnd() * 0.2, visited: [], kx: 0, ky: 0, kvx: 0, kvy: 0, kyaw: 0, spin: 0, crash: 0 };
  for (const p of trim(lanePoints(a, car.lane), setback(net, a.from, a), setback(net, a.to, a))) push(car, p, a.limit);
  addStops(car, a, 1);
  extend(net, car, rnd);
  car.stops = car.stops.filter((st) => st.at > 12);
  car.s = Math.min(rnd() * 20, car.path[car.path.length - 1].s / 3);
  place(car);
  return car;
}

export function release(w: World, car: Car): void {
  for (const m of car.marks) { w.queue?.get(m.node)?.delete(car); if (m.held) w.holds.get(m.node)?.delete(car); }
}

const clash = (a: Mark, b: Mark): boolean => a.edge !== b.edge && !(a.dx * b.dx + a.dy * b.dy < -0.8 && !a.left && !b.left);

/** Въезд на перекрёсток по очереди: кто раньше подъехал, тот раньше и едет. */
function acquire(w: World, car: Car, m: Mark): boolean {
  let set = w.holds.get(m.node);
  if (!set) w.holds.set(m.node, (set = new Map()));
  const queues = (w.queue ??= new Map<number, Map<Car, Mark>>());
  let q = queues.get(m.node);
  if (!q) queues.set(m.node, (q = new Map()));
  q.set(car, m);
  for (const [other, o] of set) if (other !== car && clash(m, o)) return false;
  /** Ждёт у самой стоп-линии, а не стоит в хвосте за кем-то. */
  const atLine = (c: Car): boolean => { const n = c.marks[0]; return !!n && n.at - c.s - c.model.length / 2 < 7; };
  for (const [other, o] of q) {
    if (other === car) break;
    if (!atLine(other)) continue;
    if (clash(m, o)) return false; // пропускаем тех, кто ждёт дольше
  }
  // помеха справа: уступаем тому, кто подъезжает справа (долго ждущий проезжает)
  if (car.stuck < 2) for (const [other, o] of q) if (other !== car && atLine(other) && clash(m, o) && other.v < 6 && o.dx * m.dy - o.dy * m.dx < -0.5) return false;
  q.delete(car);
  set.set(car, m);
  return (m.held = true);
}

/** Шаг машины. obstacles — другие машины, люди, машина игрока. Возвращает false, если маршрут кончился. */
export function stepCar(w: World, car: Car, obstacles: Obstacle[], dt: number, time: number, rnd: Rnd = Math.random): boolean {
  while (car.path[car.path.length - 1].s - car.s < 90) {
    const before = car.path.length;
    extend(w.net, car, rnd);
    if (car.path.length === before) break;
  }
  const half = car.model.length / 2;
  let target = 30;
  /** Ограничение скорости, чтобы плавно остановиться через d метров. */
  const stopIn = (d: number): void => { target = Math.min(target, d <= 0.2 ? 0 : Math.sqrt(5 * d)); };
  for (const p of car.path) {
    const d = p.s - car.s;
    if (d > 40) break;
    if (d > -half) {
      const lim = p.lim * car.pace * (car.model.length > 6 ? 0.85 : 1);
      target = Math.min(target, Math.sqrt(lim * lim + 4 * Math.max(0, d)));
    }
  }
  let signal = false;
  const m = car.marks[0];
  if (m) {
    const d = m.at - car.s - half;
    const node = w.net.nodes[m.node];
    if (d > -0.5 && node.light) {
      // ось светофора по направлению подъезда; встречные и поперечные сигналы не учитываются
      const a = (node.light.rotation * Math.PI) / 180;
      const axis = node.light.variant === 'ped' || Math.abs(m.dx * Math.cos(a) + m.dy * Math.sin(a)) > 0.7 ? 0 : 1;
      const c = carState(node.light, axis, time);
      if (c === 'red' || c === 'redYellow' || c === 'yellow') signal = d > (car.v * car.v) / (c === 'yellow' ? 7 : 14) - 0.5;
    }
    if (signal) { stopIn(d); w.queue?.get(m.node)?.delete(car); if (m.held) { w.holds.get(m.node)?.delete(car); m.held = false; } }
    else if (!m.held && d < 7 + (car.v * car.v) / 5) {
      // не выезжаем на перекрёсток, если за ним нет места
      const out = sample(car.path, m.exit + half + 1.5);
      const jam = obstacles.some((o) => o.car && o.car.v < 0.5 && Math.cos(o.car.yaw - car.yaw) > 0.5 && Math.hypot(o.x - out.x, o.y - out.y) < 2);
      if (jam) w.queue?.get(m.node)?.delete(car);
      if (jam || !acquire(w, car, m)) stopIn(d);
    }
    if (car.s - half > m.exit) { if (m.held) w.holds.get(m.node)?.delete(car); car.marks.shift(); }
  }
  const stop = car.stops[0];
  if (stop) {
    const d = stop.at - car.s;
    if (d < -3) car.stops.shift();
    else {
      stopIn(d);
      if (d < 1.2 && car.v < 0.3) {
        car.wait += dt;
        w.boarding(stop.id, car.x, car.y);
        if (car.wait > 7) { car.stops.shift(); car.wait = 0; }
      }
    }
  }
  if (car.wait) target = 0;
  // помехи на своей полосе впереди
  const look = half + 8 + (car.v * car.v) / 4;
  const near = obstacles.filter((o) => {
    if (Math.abs((o.z ?? 0) - car.z) > 2.5) return false;
    const other = o.car;
    if (other && m?.held) {
      // выехав на перекрёсток, не ждём тех, кто стоит на своих стоп-линиях
      const om = other.marks[0];
      if (om && !om.held && om.node === m.node && other.v < 0.4) return false;
    }
    // затор крест-накрест разъезжается сам
    if (other && car.stuck > 15 && Math.cos(other.yaw - car.yaw) < 0.5) return false;
    return Math.abs(o.x - car.x) < look + 4 && Math.abs(o.y - car.y) < look + 4;
  });
  if (near.length) {
    for (let d = half * 0.8; d < look; d += 1.2) {
      const p = sample(car.path, car.s + d);
      const hit = near.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + car.model.width / 2 + 0.15);
      if (hit) { stopIn(d - half - 2); break; }
    }
  }
  if (car.crash > 0) { car.crash -= dt; target = 0; }
  car.kx += car.kvx * dt; car.ky += car.kvy * dt; car.kyaw += car.spin * dt;
  const slow = Math.exp(-3 * dt);
  car.kvx *= slow; car.kvy *= slow; car.spin *= slow;
  if (car.crash <= 0) {
    // после аварии плавно возвращается на свою полосу
    const back = Math.exp(-0.9 * dt);
    car.kx *= back; car.ky *= back; car.kyaw *= back;
  }
  car.v += Math.max(-8 * dt, Math.min((car.model.length > 6 ? 1.4 : 2.2) * dt, target - car.v));
  car.s += car.v * dt;
  car.stuck = car.v < 0.2 && !signal && !car.wait && car.crash <= 0 ? car.stuck + dt : 0;
  if (m?.held && car.stuck > 5 && m.at > car.s + half) { w.holds.get(m.node)?.delete(car); m.held = false; }
  while (car.path.length > 2 && car.path[1].s < car.s - 15) car.path.shift();
  place(car);
  return car.s < car.path[car.path.length - 1].s - 0.5;
}

/** Три точки вдоль кузова — так машину видят остальные. */
export function hull(x: number, y: number, yaw: number, length: number, width: number): Obstacle[] {
  const r = width / 2, k = length / 2 - r;
  return [-k, 0, k].map((d) => ({ x: x + Math.cos(yaw) * d, y: y + Math.sin(yaw) * d, r }));
}
