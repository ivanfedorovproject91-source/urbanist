/** Вождение «Жигулей»: физика, столкновения, подвеска, камеры. Модель города только читается. */
import type { Renderer3D } from '@/engine/rendering3d/Renderer3D';
import { localToWorld, worldToLocal } from '@/engine/geometry/rect';
import { distanceToPolyline } from '@/engine/geometry/polyline';
import { makeStations } from '@/modules/linear/roadGeometry';
import { deckHeights, pierStations, lampSpots, type LampSpot } from '@/modules/linear/roadGeometry';
import { centerline, roadWidth } from '@/modules/linear/linear';
import type { CityObject } from '@/types/objects';
import { cleanCars } from '@/modules/voxel/carTuning';
import { callRating } from '@/modules/rating/api';
import { trafficHeads } from '@/modules/features/traffic';
import { cityModel } from '@/modules/city/model';
import { hitTestObject } from '@/modules/city/objects';
import type { CityColliders } from '@/modules/voxel/city';
import type { VoxelWorld } from '@/modules/voxel/world';
import type { FeatureObject } from '@/types/objects';

export let CAR_TUNING = cleanCars(null);
/** Настройки из админки; без связи или со старым скриптом остаются значения по умолчанию. */
export const loadCarTuning = (): void => { void callRating<{ cars: unknown }>('cars').then((r) => { CAR_TUNING = cleanCars(r.cars); }).catch(() => undefined); };
/** Личные настройки игрока (множители), живут в этом браузере. */
export const PREFS = { turnSpeed: 1, turnRadius: 1, brake: 1, camera: 1 };
try { Object.assign(PREFS, JSON.parse(localStorage.getItem('urbanist.drive') ?? '{}')); } catch { /* без хранилища — стандартные */ }
export const CAMERAS = ['Сзади', 'С капота', 'Кино', 'Сверху'];

const lampCache = new WeakMap<CityObject, LampSpot[]>();
/** Столбы дорожных фонарей рядом; на чужой проезжей части (перекрёсток) их нет. */
function roadPosts(near: CityObject[]): Array<{ x: number; y: number; r: number }> {
  const out: Array<{ x: number; y: number; r: number }> = [];
  for (const o of near) {
    if (o.kind !== 'road' || o.lamps === 'none') continue;
    let spots = lampCache.get(o);
    if (!spots) { spots = lampSpots(o, makeStations(centerline(o), o.closed, 3), []); lampCache.set(o, spots); }
    for (const s of spots) if (!near.some((r) => r !== o && r.kind === 'road' && r.level === o.level && distanceToPolyline(s, centerline(r), r.closed) < roadWidth(r) / 2)) out.push({ x: s.x, y: s.y, r: 0.2 });
  }
  return out;
}

const pierCache = new WeakMap<CityObject, Array<{ x: number; y: number; z: number }>>();
/** Опоры эстакад (кроме тех, что встали бы на проезжую часть под мостом). */
function piersNear(near: CityObject[], z: number): Array<{ x: number; y: number; r: number }> {
  const out: Array<{ x: number; y: number; r: number }> = [];
  for (const o of near) {
    if (o.kind !== 'road' || o.level !== 'bridge') continue;
    let list = pierCache.get(o);
    if (!list) {
      const st = makeStations(centerline(o), o.closed, 3);
      const h = deckHeights(st, o.closed, { top: o.deckHeight, rampStart: o.rampStart, rampEnd: o.rampEnd });
      const hw = roadWidth(o) / 2 + 0.55;
      list = pierStations(st, h).flatMap((i) => (hw > 6 ? [-0.32, 0.32] : [0]).map((f) => ({ x: st[i].x + st[i].nx * hw * 2 * f, y: st[i].y + st[i].ny * hw * 2 * f, z: h[i] })));
      pierCache.set(o, list);
    }
    for (const s of list) if (z < s.z - 1.5 && !near.some((r) => r.kind === 'road' && r.level === 'ground' && distanceToPolyline(s, centerline(r), r.closed) < roadWidth(r) / 2 - 1)) out.push({ x: s.x, y: s.y, r: Math.max(0.6, Math.min(1, roadWidth(o) * 0.08)) });
  }
  return out;
}

/** Стойки светофоров. */
function signalPosts(near: CityObject[]): Array<{ x: number; y: number; r: number }> {
  return near.flatMap((o) => {
    if (o.kind !== 'feature' || o.type !== 'trafficLight') return [];
    const a = (o.rotation * Math.PI) / 180;
    return trafficHeads(o).map((h) => ({ x: o.points[0].x + h.x * Math.cos(a) - h.y * Math.sin(a), y: o.points[0].y + h.x * Math.sin(a) + h.y * Math.cos(a), r: 0.2 }));
  });
}

/** Высота покрытия под колесом: эстакада, тротуар за бордюром, лежачий полицейский. */
function groundAt(q: { x: number; y: number }, z: number, near: CityObject[], city: CityColliders): number {
  const deck = city.floorAt(q.x, q.y);
  if (deck !== null && deck - z < 1.2) return deck + 0.09;
  let h = 0, onRoad = false, onWalk = false;
  for (const o of near) {
    if (o.kind === 'road' && o.level === 'ground') {
      const d = distanceToPolyline(q, centerline(o), o.closed), half = roadWidth(o) / 2;
      if (d <= half) onRoad = true; else if (o.curb && o.sidewalk > 0 && d <= half + o.sidewalk) onWalk = true;
    } else if (o.kind === 'feature' && (o.type === 'speedBump' || (o.type === 'crosswalk' && o.variant === 'raised'))) {
      const a = (o.rotation * Math.PI) / 180, dx = q.x - o.points[0].x, dy = q.y - o.points[0].y;
      const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = dy * Math.cos(a) - dx * Math.sin(a);
      const half = o.width / 2 + 0.2;
      if (Math.abs(lx) <= o.length / 2 && Math.abs(ly) < half) h = Math.max(h, 0.12 * Math.cos((ly / half) * (Math.PI / 2)));
    }
  }
  return onRoad ? Math.max(h, 0.09) : onWalk ? 0.15 : h;
}

const deck = (env: { city: CityColliders }, p: Pose): number | null => env.city.floorAt(p.x, p.y);

export const findCar = (x: number, y: number, parked: Map<string, Pose>): FeatureObject | null => {
  for (const o of cityModel.visibleKind('feature')) {
    if (o.kind !== 'feature' || o.type !== 'modelCar' || !(o.variant in CAR_TUNING)) continue;
    const p = parked.get(o.id) ?? o.points[0];
    if (Math.hypot(p.x - x, p.y - y) < 4.5) return o;
  }
  return null;
};
export interface Pose { x: number; y: number; z: number; h: number }
const clamp = (v: number, m: number): number => Math.max(-m, Math.min(m, v));

export class Drive {
  camera = 0;
  back = false;
  private sink = 0; private safe: Pose | null = null; private prev: Pose | null = null;
  lights = false;
  private braking = false; private hb = 0; private burn = 0; private boost = 0; private rear = 0; private wheelAim = 0;
  speed = 0;
  private p: Pose;
  private odo = 0;
  private vx = 0; private vy = 0; private steer = 0; private reversing = false;
  private pitch = 0; private vp = 0; private roll = 0; private vr = 0; private t = 0;
  private w = 0; private slope = 0; private ox = 0; private oy = -0.22;
  private camYaw: number; private cine = { x: 0, y: 0 };

  constructor(readonly car: FeatureObject, parked: Map<string, Pose>) {
    // нос модели смотрит в -x: курс (от севера по часовой) = 270° − поворот объекта
    this.p = { ...(parked.get(car.id) ?? { ...car.points[0], z: 0, h: ((270 - car.rotation) * Math.PI) / 180 }) };
    this.camYaw = this.p.h;
    // одно состояние фар со свойствами машины
    this.lights = car.signLight === 'backlight' || car.signLight === 'neon';
  }
  get pose(): Pose { return this.p; }

  get velocity(): { x: number; y: number } { return { x: this.vx, y: this.vy }; }
  /** Толчок от столкновения. */
  impact(dx: number, dy: number, damp: number): void { this.p.x += dx; this.p.y += dy; this.vx *= damp; this.vy *= damp; }

  look(dx: number, dy: number): void {
    this.ox += dx;
    this.oy = Math.max(-1.3, Math.min(0.15, this.oy - dy));
  }

  step(dt: number, gas: number, brake: number, turn: number, hand: boolean, env: { r: Renderer3D; city: CityColliders; world: VoxelWorld }): void {
    // малые шаги, чтобы на скорости не проскакивать сквозь столбы и стены
    this.wheelAim += clamp(turn * 0.55 - this.wheelAim, 3 * dt);
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 0.35));
    for (let i = 0; i < n; i++) this.advance(dt / n, gas, brake, turn, hand, env);
  }

  private advance(dt: number, gas: number, brake: number, turn: number, hand: boolean, env: { r: Renderer3D; city: CityColliders; world: VoxelWorld }): void {
    const c = { ...CAR_TUNING[this.car.variant as keyof typeof CAR_TUNING] };
    c.steer *= PREFS.turnRadius;
    const p = this.p;
    let fx = Math.sin(p.h), fy = Math.cos(p.h);
    let vf = this.vx * fx + this.vy * fy;
    let vl = this.vx * fy - this.vy * fx;
    const near = cityModel.query({ minX: p.x - 12, maxX: p.x + 12, minY: p.y - 12, maxY: p.y + 12 }).filter((o) => cityModel.isVisible(o));
    const road = near.some((o) => (o.kind === 'road' || (o.kind === 'feature' && (o.type === 'surface' || o.type === 'path') && /asphalt|cobble|tile|parking/.test(o.variant))) && hitTestObject(o, p, 0.3));
    const water = !road && near.some((o) => o.kind === 'feature' && (o.type === 'lake' || o.type === 'river') && hitTestObject(o, p, 0));
    const winter = env.r.atmo.winter;
    const grip = c.grip * (winter ? 0.92 : 1) * (road ? 1 : c.offGrip);

    // газ и тормоз; тормоз на месте включает задний ход
    if (Math.abs(vf) < 0.4) { if (brake && !gas) this.reversing = true; if (gas) this.reversing = false; }
    const drive = this.reversing ? brake : gas;
    const stop = this.reversing ? gas : brake;
    const top = this.reversing ? c.reverse : c.max * (road ? 1 : c.offSpeed);
    let a = 0;
    if (drive && Math.abs(vf) < top) a = (this.reversing ? -1 : 1) * Math.min(c.accel, grip) * (1 - (0.8 * Math.abs(vf)) / c.max);
    const drag = 0.15 + 0.0012 * vf * vf + (road ? 0 : 0.6) + (water ? 6 : 0) + (stop ? Math.min(c.brake, grip * 1.2) * PREFS.brake ** 2 : 0);
    // газ с ручником на месте — пробуксовка; отпустили ручник — резкий старт
    const spinning = brake > 0 && !hand && gas > 0 && !this.reversing && Math.abs(vf) < 2.5;
    if (spinning) { a = 0; vf -= clamp(vf, c.brake * dt); this.burn = Math.min(2, this.burn + dt); this.vp += Math.sin(this.burn * 70) * dt; this.vr += Math.sin(this.burn * 53) * dt; }
    else if (this.burn > 0) { if (!hand && !brake && gas && this.burn > 0.25) this.boost = 0.8 + this.burn * 0.4; this.burn = 0; }
    if (this.boost > 0 && gas) { this.boost -= dt; a *= 1.7; }
    this.braking = stop > 0 || (brake > 0 && !this.reversing);
    const locked = hand && gas > 0 && Math.abs(vf) < 2.5;
    this.rear -= ((spinning ? 6 : locked ? 0 : vf) * dt) / 0.31;
    if (hand && !gas && Math.abs(vf) > 5) this.w += this.steer * 1.2 * dt;
    if (locked) { a = 0; vf -= clamp(vf, c.brake * dt); }
    const before = vf;
    vf += (a - 7.8 * Math.sin(this.slope)) * dt;
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), drag * dt);

    // руль: на скорости угол меньше; ручник и газ в повороте срывают заднюю ось
    this.steer += clamp((turn * c.steer) / (1 + Math.abs(vf) / 20) - this.steer, 3.2 * PREFS.turnSpeed * dt);
    const slide = hand ? c.handGrip : gas && turn && Math.abs(vf) > 15 ? 1.05 : 1.4;
    let yaw = (vf / c.base) * Math.tan(this.steer);
    yaw = clamp(yaw, ((hand ? 2 : 1.25) * grip) / Math.max(4, Math.abs(vf)));
    this.w *= Math.exp(-2.5 * dt);
    p.h += (yaw + this.w) * dt;
    this.vx = fx * vf + fy * vl; this.vy = fy * vf - fx * vl;
    fx = Math.sin(p.h); fy = Math.cos(p.h);
    vf = this.vx * fx + this.vy * fy; vl = this.vx * fy - this.vy * fx;
    vl -= clamp(vl * Math.min(1, (road ? 9 : 5) * dt), grip * slide * dt);
    this.vx = fx * vf + fy * vl; this.vy = fy * vf - fx * vl;
    // ручник гасит всю скорость, а не только продольную: в заносе машина не скользит бесконечно
    const v = Math.hypot(this.vx, this.vy);
    this.hb = hand ? Math.min(1, this.hb + 3 * dt) : 0;
    if (hand && !spinning && v > 0) {
      const k = Math.max(0, v - Math.min(c.brake * 0.75, grip * 0.85) * this.hb * dt) / v;
      this.vx *= k; this.vy *= k;
    }
    // остановка на ручнике: кузов чуть качается по инерции
    if (hand && v > 0.6 && Math.hypot(this.vx, this.vy) <= 0.6) this.vp += 0.22;
    p.x += this.vx * dt; p.y += this.vy * dt;
    if (spinning && turn) {
      const half = c.base / 2, ax = p.x + fx * half, ay = p.y + fy * half;
      p.h += turn * 0.55 * dt;
      fx = Math.sin(p.h); fy = Math.cos(p.h);
      p.x = ax - fx * half; p.y = ay - fy * half;
    }
    this.collide(env, near, fx, fy);
    this.speed = Math.abs(vf) * 3.6;
    this.odo += vf * dt;

    // подвеска: пружина с демпфером по крену и тангажу, неровности вне дороги
    const s = c.softness;
    this.t += Math.abs(vf) * dt;
    const bump = road ? 0 : Math.sin(this.t * 4.1) * Math.sin(this.t * 1.7) * Math.min(1, Math.abs(vf) / 8) * 0.02;
    this.vp += ((clamp((vf - before) / Math.max(dt, 0.001), 9) * 0.004 * s + bump - this.pitch) * 60 - this.vp * 8) * dt;
    this.vr += ((clamp(yaw * vf, 8) * 0.004 * s + bump - this.roll) * 50 - this.vr * 7) * dt;
    this.pitch = clamp(this.pitch + this.vp * dt, 0.035); this.roll = clamp(this.roll + this.vr * dt, 0.035);
    const half = c.base / 2;
    const zf = groundAt({ x: p.x + fx * half, y: p.y + fy * half }, p.z, near, env.city);
    const zr = groundAt({ x: p.x - fx * half, y: p.y - fy * half }, p.z, near, env.city);
    const z = Math.max((zf + zr) / 2, groundAt(p, p.z, near, env.city));
    if (Math.abs(z - p.z) > 0.03 && Math.abs(z - p.z) < 0.2 && z < 0.2 && Math.abs(this.slope) < 0.02) this.vp += (z - p.z) * Math.min(6, Math.abs(vf)) * 0.12;
    p.z = z > p.z ? z : p.z + (z - p.z) * Math.min(1, 25 * dt);
    this.slope += (Math.atan2(zf - zr, c.base) - this.slope) * Math.min(1, 30 * dt);
    // вода: машина плавно тонет и возвращается на берег
    if (water && deck(env, p) === null) {
      this.sink += 0.6 * dt; this.vx *= Math.exp(-1.5 * dt); this.vy *= Math.exp(-1.5 * dt);
      p.z = -this.sink;
      if (this.sink > 1.6) { Object.assign(p, this.prev ?? this.safe ?? { x: p.x - fx * 8, y: p.y - fy * 8 }, { z: 0 }); this.vx = this.vy = this.sink = 0; }
    } else {
      this.sink = 0;
      if (!water && (!this.safe || Math.hypot(p.x - this.safe.x, p.y - this.safe.y) > 4)) { this.prev = this.safe; this.safe = { ...p }; }
    }
    env.city.moved.set(this.car.id, { center: { x: p.x, y: p.y }, length: this.car.length, width: this.car.width, rotation: 270 - (p.h * 180) / Math.PI, height: this.car.height, name: this.car.name });
  }

  /** Машина — три окружности вдоль кузова; препятствия — прямоугольники, стволы, опоры и кубики. */
  private collide(env: { r: Renderer3D; city: CityColliders; world: VoxelWorld }, near: ReturnType<typeof cityModel.query>, fx: number, fy: number): void {
    const p = this.p, R = 0.8;
    const solids = env.city.solidsNear(p.x, p.y, 8, this.car.id);
    const posts = [...signalPosts(near), ...piersNear(near, p.z), ...(p.z < 3 ? env.r.treesNear(p.x, p.y, 8) : []), ...roadPosts(near)];
    for (const o of near) {
      if (o.kind !== 'feature' || (o.type !== 'lampLine' && o.type !== 'utilityLine')) continue;
      for (let i = 0; i + 1 < o.points.length; i++) {
        const a = o.points[i], b = o.points[i + 1];
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(5, o.spacing)));
        for (let k = 0; k <= n; k++) posts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, r: 0.2 });
      }
    }
    for (const o of near) {
      if (o.kind !== 'road' || o.level !== 'bridge') continue;
      const line = centerline(o), half = roadWidth(o) / 2;
      for (let i = 0; i + 1 < line.length; i++) {
        const a = line[i], b = line[i + 1], dx = b.x - a.x, dy = b.y - a.y;
        const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
        if (t < 0 || t > 1) continue;
        const cx = a.x + dx * t, cy = a.y + dy * t, d = Math.hypot(p.x - cx, p.y - cy) || 0.001;
        const deck = env.city.floorAt(cx, cy) ?? 0, nx = (p.x - cx) / d, ny = (p.y - cy) / d;
        let shift = 0;
        // наверху не даём выехать за ограждение, снизу не даём въехать в бок пролёта
        if (p.z > 0.6 && Math.abs(deck - p.z) < 1.2 && d > half - 0.8 && d < half + 1.5) shift = half - 0.8 - d;
        else if (deck - p.z > 0.7 && deck - p.z < 2.4 && d < half + 0.9) shift = half + 0.9 - d;
        if (!shift) continue;
        p.x += nx * shift; p.y += ny * shift;
        const into = (this.vx * nx + this.vy * ny) * Math.sign(shift);
        if (into < 0) { this.vx -= 1.2 * into * nx * Math.sign(shift); this.vy -= 1.2 * into * ny * Math.sign(shift); }
      }
    }
    for (const o of near) {
      if (o.kind !== 'road' || o.level === 'tunnel' || (o.guardrail === 'none' && !o.medianGuard)) continue;
      const line = centerline(o), d0 = roadWidth(o) / 2 + Math.max(o.sidewalk, o.shoulder) + 0.5;
      const rails = [...(o.guardrail === 'both' ? [d0, -d0] : o.guardrail === 'one' ? [-d0] : []), ...(o.medianGuard ? [0] : [])];
      for (const s of makeStations(line, o.closed, 3)) {
        const rx = p.x - s.x, ry = p.y - s.y;
        if (Math.abs(rx * s.ny - ry * s.nx) > 1.6) continue;
        const off = rx * s.nx + ry * s.ny;
        const rail = rails.find((r) => Math.abs(off - r) < 0.9);
        if (rail === undefined) continue;
        const side = Math.sign(off - rail) || 1, depth = 0.9 - Math.abs(off - rail);
        p.x += s.nx * side * depth; p.y += s.ny * side * depth;
        const into = (this.vx * s.nx + this.vy * s.ny) * side;
        if (into < 0) { this.vx -= 1.3 * into * s.nx * side; this.vy -= 1.3 * into * s.ny * side; this.w *= 0.5; }
        break;
      }
    }
    for (const off of [1.3, 0, -1.3]) {
      const q = { x: p.x + fx * off, y: p.y + fy * off };
      const push = (nx: number, ny: number, depth: number): void => {
        p.x += nx * depth; p.y += ny * depth; q.x += nx * depth; q.y += ny * depth;
        const into = this.vx * nx + this.vy * ny;
        if (into >= 0) return;
        // отскок по скорости; удар в нос или корму ещё и разворачивает кузов
        const j = -1.3 * into;
        this.vx += j * nx; this.vy += j * ny;
        this.w += clamp((off * (nx * fy - ny * fx) * j) / 6, 2.5);
        this.vp += into * 0.03; this.vr -= (nx * fy - ny * fx) * into * 0.01;
      };
      const circle = (x: number, y: number, r: number): void => {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d > 0.001 && d < R + r) push((q.x - x) / d, (q.y - y) / d, R + r - d);
      };
      for (const t of posts) circle(t.x, t.y, t.r);
      for (const s of solids) {
        if (p.z > 2 && s.height < p.z - 0.5) continue;
        if (s.pole) { circle(s.center.x, s.center.y, 0.25); continue; }
        const l = worldToLocal(s, q);
        const w = localToWorld(s, { x: clamp(l.x, s.length / 2), y: clamp(l.y, s.width / 2) });
        const d = Math.hypot(q.x - w.x, q.y - w.y);
        if (d > 0.001) circle(w.x, w.y, 0);
        else { const out = Math.hypot(q.x - s.center.x, q.y - s.center.y) || 1; push((q.x - s.center.x) / out, (q.y - s.center.y) / out, 0.2); }
      }
      const k = Math.floor(p.z + 0.5);
      for (let i = Math.floor(q.x - R); i <= q.x + R; i++) for (let j = Math.floor(q.y - R); j <= q.y + R; j++) {
        if (env.world.get(i, j, k)) circle(Math.max(i, Math.min(i + 1, q.x)), Math.max(j, Math.min(j + 1, q.y)), 0);
      }
    }
  }

  view(dt: number): { x: number; y: number; z: number; yaw: number; pitch: number } {
    const p = this.p;
    this.camYaw += Math.atan2(Math.sin(p.h - this.camYaw), Math.cos(p.h - this.camYaw)) * Math.min(1, 4 * dt);
    const at = (base: number, back: number, z: number, pitch: number, yaw = base + (this.back ? Math.PI : 0)) => ({ x: p.x - Math.sin(yaw) * back, y: p.y - Math.cos(yaw) * back, z: Math.max(0, p.z) + z, yaw, pitch });
    const k = PREFS.camera;
    const tilt = this.oy + 0.22;
    if (this.camera === 1) return at(p.h + this.ox, -0.7, 1.25, this.slope + this.pitch + tilt);
    if (this.camera === 3) return at(this.camYaw + this.ox, 7 * k, 18 * k, -1.15);
    if (this.camera === 2) {
      if (Math.hypot(this.cine.x - p.x, this.cine.y - p.y) > 35) this.cine = { x: p.x + Math.sin(p.h) * 22 + Math.cos(p.h) * 6, y: p.y + Math.cos(p.h) * 22 - Math.sin(p.h) * 6 };
      const d = Math.hypot(p.x - this.cine.x, p.y - this.cine.y);
      return { ...this.cine, z: p.z + 2.2, yaw: Math.atan2(p.x - this.cine.x, p.y - this.cine.y), pitch: -Math.atan2(1.4, d) };
    }
    return at(this.camYaw + this.ox, 7 * k * Math.cos(this.oy), Math.max(0.5, 1.2 - 7 * k * Math.sin(this.oy)), this.oy);
  }

  /** Ставит сетку машины в позу; кузов качается отдельно от колёс (объект города не меняется). */
  show(r: Renderer3D): void {
    const id = this.car.id;
    r.poseCar(id, this.p, -Math.PI / 2 - this.p.h, this.slope, 0);
    r.turnCar(id, -this.odo / 0.31, this.rear, this.wheelAim, this.pitch, this.roll);
    r.carLamps(id, this.lights, this.braking);
  }
}
