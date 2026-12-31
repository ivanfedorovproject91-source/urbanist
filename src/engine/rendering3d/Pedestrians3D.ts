/** Пешеходы: составные фигуры из общих деталей (InstancedMesh), ноги и руки качаются при ходьбе. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AtmoSettings } from './Atmosphere';
import { crowdShare, lifePace, placeGrandmas, type Bench, type Seat } from '@/modules/life/grandmas';
import type { CityModel } from '@/modules/city/model';
import { buildWalkGraph, type WalkGraph } from '@/modules/life/walkGraph';
import { spawnWalker, stepWalker, type Walker } from '@/modules/life/walkers';
import { street } from '@/modules/traffic/shared';
import { lampLit } from './lampLight';
import { voxelWorld } from '@/modules/voxel/session';
import { isMobile, MOBILE_MAX, useLifeStore } from '@/stores/lifeStore';
import type { Vec2 } from '@/types/project';

const RADIUS = isMobile() ? 220 : 300; // сеть строится только вокруг камеры
const HIDE_DISTANCE = 900; // выше этого люди меньше точки — не считаем и не рисуем

const SHIRTS = [0xb23a3a, 0x2f5f9e, 0x3f7d4c, 0xd8b04a, 0xe8e4da, 0x33363b, 0x8a4f8f, 0xd9772f, 0x5aa0a8];
const PANTS = [0x26324a, 0x2e2e30, 0x5b5348, 0x6d7886, 0x403026];
const SKIN = [0xf0c8a0, 0xd9a577, 0xb57e55, 0x8a5a3c];
const HAIR = [0x1c1612, 0x4a3020, 0x8a5a2a, 0xc9a45a, 0x9a9a98];
const pick = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

interface Look { woman: boolean; skirt: boolean; bag: boolean; scale: number; umbrella: boolean; kid: boolean; hat: boolean }

/** Детали: имя и число на одного человека. */
const PARTS = { coat: 1, beanie: 1, cap: 1, torso: 1, shoulders: 1, pelvis: 1, skirt: 1, neck: 1, head: 1, eyes: 1, brows: 1, lips: 1, hair: 1, mane: 1, scarf: 1, bag: 1, umbrella: 1, thigh: 2, shin: 2, shoe: 2, arm: 2, fore: 2, hand: 2 } as const;
type Part = keyof typeof PARTS;
const PART_NAMES = Object.keys(PARTS) as Part[];
/** Тонкая деталь лица, лежащая на поверхности головы (ничего не выпирает). */
function patch(y: number, z: number, w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1, 10);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const py = y + p.getX(i) * w, pz = z + p.getY(i) * h;
    p.setXYZ(i, 0.0062 + 0.11 * Math.sqrt(Math.max(0, 1 - (py / 0.1023) ** 2 - ((pz - 1.64) / 0.121) ** 2)), py, pz);
  }
  g.computeVertexNormals();
  return g;
}

const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

function geometry(part: Part): THREE.BufferGeometry {
  // человек смотрит вдоль +X, вверх — Z; у конечностей начало координат в суставе
  const tube = (top: number, bottom: number, h: number, z: number, seg = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, h, seg).rotateX(Math.PI / 2).translate(0, 0, z);
  const ball = (r: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 12, 9).translate(x, y, z);
  const box = (x: number, y: number, z: number, px: number, py: number, pz: number): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z).translate(px, py, pz);
  const cap = (r: number, part2: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * part2).rotateX(Math.PI / 2);
  switch (part) {
    case 'coat': return tube(0.165, 0.185, 0.36, 0.88, 12).scale(0.8, 1, 1);
    case 'beanie': return mergeGeometries([cap(0.128, 0.46).translate(0, 0, 1.675), ball(0.035, -0.01, 0, 1.81)]);
    case 'cap': return mergeGeometries([cap(0.126, 0.42).translate(0, 0, 1.675), box(0.09, 0.14, 0.014, 0.13, 0, 1.71)]);
    case 'torso': return tube(0.175, 0.135, 0.46, 1.17, 10).scale(0.68, 1, 1);
    case 'shoulders': return ball(0.175, 0, 0, 0).scale(0.66, 1.14, 0.48).translate(0, 0, 1.39);
    case 'pelvis': return tube(0.137, 0.12, 0.17, 0.89, 10).scale(0.72, 1, 1);
    case 'skirt': return tube(0.14, 0.225, 0.46, 0.75, 12).scale(0.92, 1, 1);
    case 'neck': return tube(0.043, 0.05, 0.14, 1.49);
    case 'head': return mergeGeometries([
      ball(0.11, 0, 0, 0).scale(1, 0.93, 1.1).translate(0.005, 0, 1.64),
      ball(0.012, 0, 0, 0).scale(0.9, 0.85, 1.6).translate(0.111, 0, 1.628), // нос
      ...[-1, 1].map((k) => ball(0.022, 0, 0, 0).scale(0.7, 0.35, 1.1).translate(0, k * 0.102, 1.64)), // уши
    ]);
    case 'eyes': return mergeGeometries([patch(-0.035, 1.657, 0.009, 0.0042), patch(0.035, 1.657, 0.009, 0.0042)]);
    case 'brows': return mergeGeometries([patch(-0.036, 1.674, 0.017, 0.0028), patch(0.036, 1.674, 0.017, 0.0028)]);
    case 'lips': return patch(0, 1.595, 0.019, 0.0045);
    case 'hair': return cap(0.122, 0.52).rotateY(-0.45).translate(-0.006, 0, 1.66);
    case 'mane': return ball(0.1, 0, 0, 0).scale(0.6, 1.05, 1.35).translate(-0.065, 0, 1.59);
    case 'scarf': return cap(0.133, 0.58).rotateY(-0.6).translate(-0.008, 0, 1.65);
    case 'bag': return mergeGeometries([box(0.24, 0.09, 0.2, 0, 0, -0.45), box(0.02, 0.02, 0.1, 0, 0, -0.33)]);
    // начало координат — рукоять в ладони, купол наверху
    case 'umbrella': return mergeGeometries([
      new THREE.ConeGeometry(0.55, 0.19, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.86),
      tube(0.009, 0.009, 1.0, 0.45, 6), tube(0.018, 0.018, 0.13, 0, 8),
    ]);
    case 'thigh': return tube(0.078, 0.06, 0.45, -0.215);
    case 'shin': return tube(0.059, 0.04, 0.43, -0.205);
    case 'shoe': return mergeGeometries([box(0.17, 0.095, 0.075, 0.025, 0, -0.412), ball(0.048, 0.11, 0, -0.42).scale(1, 1, 0.8).translate(0, 0, -0.084)]);
    case 'arm': return mergeGeometries([ball(0.06, 0, 0, -0.015), tube(0.053, 0.04, 0.29, -0.145)]);
    case 'fore': return mergeGeometries([ball(0.04, 0, 0, 0), tube(0.04, 0.028, 0.27, -0.135)]);
    case 'hand': return ball(0.036, 0, 0, 0).scale(0.85, 0.7, 1.2).translate(0, 0, -0.3);
  }
}

/** Лавка у подъезда, если своей там нет: сиденье, спинка и опоры. */
function benchGeometry(): THREE.BufferGeometry {
  const box = (x: number, y: number, z: number, px: number, py: number, pz: number): THREE.BufferGeometry => new THREE.BoxGeometry(x, y, z).translate(px, py, pz);
  return mergeGeometries([box(1.75, 0.46, 0.06, 0, 0, 0.45), box(1.75, 0.05, 0.3, 0, 0.27, 0.76), box(0.1, 0.44, 0.42, -0.72, 0, 0.21), box(0.1, 0.44, 0.42, 0.72, 0, 0.21), box(0.08, 0.05, 0.4, -0.72, 0.24, 0.62), box(0.08, 0.05, 0.4, 0.72, 0.24, 0.62)]);
}

export class Pedestrians3D {
  readonly group = new THREE.Group();
  private meshes: Record<Part, THREE.InstancedMesh> | null = null;
  private material: THREE.MeshLambertMaterial | null = null;
  private walkers: Walker[] = [];
  private looks: Look[] = [];
  private graph: WalkGraph | null = null;
  private center: Vec2 = { x: 0, y: 0 };
  private staleAt = 0;
  private last = 0;
  private unsubscribe: Array<() => void>;
  private seats: Seat[] = [];
  private seatHit = new Map<number, number>();
  private winter = false;
  private showAt = 0;
  private showUntil = 0;
  private benchList: Bench[] = [];
  private benches: THREE.InstancedMesh | null = null;
  private grandmaCount = 0;
  private street = 0;
  private stops: Array<{ id: string; x: number; y: number }> = [];
  private yardNodes: number[] = [];
  private hand = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private handle = new THREE.Matrix4();
  private active = 0;
  private sitting = 0;
  private raining = false;
  private clockS = 0;
  private turn = new THREE.Matrix4();
  private base = new THREE.Matrix4();
  private limb = new THREE.Matrix4();
  private lower = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private size = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 0, 1);

  constructor(private model: CityModel) {
    const stale = (): void => { this.staleAt = performance.now() + 700; };
    this.unsubscribe = [
      model.subscribe((e) => { if (e.type !== 'changed' || !e.preview) stale(); }),
      voxelWorld.subscribe(stale),
    ];
  }

  /** true — кадр изменился и его нужно перерисовать. */
  update(now: number, focus: Vec2, distance: number, atmo: AtmoSettings): boolean {
    const s = useLifeStore.getState();
    if (!s.pedestrians) { street.people = []; street.crossings = []; return this.clear(); }
    if (now - this.last < (isMobile() ? 50 : 33)) return false; // 30 обновлений в секунду достаточно
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (distance > HIDE_DISTANCE) {
      const was = this.group.visible && !!this.meshes;
      this.group.visible = false;
      street.people = [];
      return was;
    }
    this.group.visible = true;
    const moved = Math.hypot(focus.x - this.center.x, focus.y - this.center.y) > RADIUS * (street.actor?.car ? 1 : 0.5);
    if (!this.graph || moved || (this.staleAt && now >= this.staleAt)) this.rebuild(focus);
    const g = this.graph!;
    const winter = atmo.on && atmo.season === 'winter';
    if (winter !== this.winter) {
      // переодеваемся, оставаясь на своих местах
      this.winter = winter;
      const keep = this.walkers;
      this.clear();
      this.walkers = keep;
    }
    const count = g.nodes.length < 2 ? 0 : Math.min(s.count, isMobile() ? 20 : 50, Math.ceil(g.nodes.length / 2));
    const wanted = this.seats.length;
    // жители дворов добавляются сверх выбранного числа прохожих
    // большинство гуляет во дворах и по дорожкам, у дорог — около трети
    const total = count + Math.ceil(count / 2);
    const extra = Math.min(Math.ceil(total * 0.7), Math.ceil(this.yardNodes.length / 3));
    const roadside = total - extra;
    if (roadside + extra + this.stops.length * 2 + this.showSize(count) !== this.walkers.length || roadside !== this.street || wanted !== this.grandmaCount || (!this.meshes && count + extra + wanted > 0)) this.populate(g, roadside, extra, wanted, focus);
    if (!this.meshes) return false;
    const step = dt * lifePace(atmo);
    this.clockS += step;
    this.raining = atmo.on && atmo.weather === 'rain' && atmo.season !== 'winter';
    this.active = atmo.on ? crowdShare(atmo.hour) : 1;
    // бабушки сидят днём и в сухую погоду
    this.sitting = !atmo.on || (atmo.hour >= 8 && atmo.hour < 21 && atmo.weather !== 'rain') ? wanted : 0;
    this.schedule(g, now);
    this.punch(now);
    for (const w of this.walkers) {
      // сбить можно любого, в том числе ждущих и выступающих
      if (this.react(g, w, now, dt)) continue;
      if (w.stop) this.wait(w, now, step);
      else stepWalker(g, w, this.walkers, step, Math.random, now / 1000);
    }
    const extraShare = this.walkers.length - this.street - this.walkers.filter((w) => w.stop).length;
    street.people = this.walkers.filter((w, i) => !w.stop && !w.fly && (i < this.street ? i < Math.ceil(this.street * this.active) : i - this.street < Math.ceil(extraShare * this.active)));
    street.crossings = this.walkers.flatMap((w) => {
      const path = w.crossing ?? w.intent;
      // только оставшаяся часть пути
      if (!path || w.fly) return [];
      // только оставшаяся часть пути через дорогу
      const end = path[path.length - 1], left = Math.hypot(end.x - w.x, end.y - w.y) + 0.5;
      return [[{ x: w.x, y: w.y }, ...path.filter((p) => Math.hypot(end.x - p.x, end.y - p.y) < left)]];
    });
    this.draw();
    return true;
  }

  /** Реакция на игрока: удар, наезд, драка, паника. true — обычная ходьба не нужна. */
  private react(g: WalkGraph, w: Walker, now: number, dt: number): boolean {
    const a = street.actor;
    const d = a ? Math.hypot(a.x - w.x, a.y - w.y) : Infinity;
    // наезд: сбивает и стоящего, и лежащего
    if (a?.car && d < 2.1) {
      const v = Math.hypot(a.vx, a.vy);
      if (v > 2 && (!w.fly || w.fly.t > 0.5)) {
        this.knock(w, a.vx * 0.9 + (w.x - a.x) * 2, a.vy * 0.9 + (w.y - a.y) * 2, 3 + Math.min(5, v * 0.3), true);
        this.scare(w.x, w.y, now);
        return true;
      }
    }
    if (w.fly) {
      const f = w.fly;
      f.t += dt;
      if (f.z > 0 || f.vz > 0) {
        f.vz -= 14 * dt; f.z = Math.max(0, f.z + f.vz * dt);
        const x = w.x + f.vx * dt, y = w.y + f.vy * dt;
        if (g.free(x, y)) { w.x = x; w.y = y; }
      } else if (f.dead) {
        // сбитый машиной лежит, пока игрок не уедет далеко
        if (d > 130) { w.fly = undefined; this.rejoin(g, w); }
      } else if (f.t > 3.5) {
        w.fly = undefined;
        if (Math.random() < 0.4) w.mad = now + 15000; else w.flee = { x: a?.x ?? w.x, y: a?.y ?? w.y, until: now + 7000 };
      }
      return true;
    }
    if (w.kick) {
      const x = w.x + w.kick.x * dt, y = w.y + w.kick.y * dt;
      if (g.free(x, y)) { w.x = x; w.y = y; }
      w.kick.x *= Math.exp(-8 * dt); w.kick.y *= Math.exp(-8 * dt);
      if (Math.hypot(w.kick.x, w.kick.y) < 0.2) w.kick = undefined;
    }
    if (w.hurt && w.hurt > now) { w.cur = 0; return true; }
    if (w.flee) {
      const f = w.flee;
      if (f.until < now) { w.flee = undefined; this.rejoin(g, w); return false; }
      const away = Math.atan2(w.y - f.y, w.x - f.x);
      for (const turn of [0, 0.8, -0.8, 1.7, -1.7, 3.1]) {
        const x = w.x + Math.cos(away + turn) * 3.8 * dt, y = w.y + Math.sin(away + turn) * 3.8 * dt;
        if (!g.free(x, y)) continue;
        w.x = x; w.y = y; w.yaw = away + turn;
        break;
      }
      w.cur = 3.8; w.phase += dt * 14;
      return true;
    }
    if (w.jig) {
      if (w.jig > now) { w.cur = 0; return true; }
      w.jig = undefined;
    }
    if (w.mad) {
      if (w.mad < now || !a || a.car || d > 30) { w.mad = undefined; this.rejoin(g, w); return false; }
      w.yaw = Math.atan2(a.y - w.y, a.x - w.x);
      w.cur = d > 1.1 ? 3.2 : 0;
      const x = w.x + Math.cos(w.yaw) * w.cur * dt, y = w.y + Math.sin(w.yaw) * w.cur * dt;
      if (g.free(x, y)) { w.x = x; w.y = y; }
      w.phase += w.cur * dt * 4;
      if (d < 1.3 && Math.random() < dt * 1.2) street.push = { x: Math.cos(w.yaw) * 0.22, y: Math.sin(w.yaw) * 0.22, damp: 1 };
      return true;
    }
    return false;
  }

  /** Угол бедра: в юбке ноги не выходят за подол. */
  private legs(angle: number, sitting: boolean, skirt: boolean): number {
    return !sitting && skirt ? Math.max(-0.22, Math.min(0.22, angle)) : angle;
  }

  private knock(w: Walker, vx: number, vy: number, vz: number, dead: boolean): void {
    w.fly = { vx, vy, vz, z: Math.max(0.01, w.fly?.z ?? 0), t: 0, dead: dead || w.fly?.dead };
    w.mad = w.jig = w.flee = w.crossing = w.intent = undefined;
  }

  /** Свидетели разбегаются. */
  private scare(x: number, y: number, now: number): void {
    for (const o of this.walkers) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (!o.fly && d > 0.5 && d < 16) { o.flee = { x, y, until: now + 7000 + Math.random() * 3000 }; o.mad = o.jig = o.crossing = o.intent = undefined; }
    }
  }

  /** Удар кулаком: ближайший перед игроком, реакция у всех разная. */
  private punch(now: number): void {
    const p = street.punch;
    if (!p || p.done || now - p.t < 90) return;
    p.done = true;
    const fx = Math.sin(p.yaw), fy = Math.cos(p.yaw);
    const reach = (x: number, y: number): number => {
      const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
      return d < 2 && dx * fx + dy * fy > d * 0.6 ? d : Infinity;
    };
    let best: Walker | null = null, bd = Infinity;
    for (const w of this.walkers) { const d = reach(w.x, w.y); if (d < bd && !w.fly) { best = w; bd = d; } }
    const seat = this.seats.findIndex((s, i) => i < this.sitting && reach(s.x, s.y) < bd);
    if (seat >= 0) { this.seatHit.set(seat, now); return; }
    if (!best) return;
    const w = best;
    w.act = undefined;
    w.jig = undefined;
    w.kick = { x: fx * 3, y: fy * 3 };
    if (w.mad) {
      // в драке держит несколько ударов
      w.hp = (w.hp ?? 3) - 1;
      w.hurt = now + 350;
      if (w.hp <= 0) { w.hp = undefined; this.knock(w, fx * 2.5, fy * 2.5, 2.5, false); }
      return;
    }
    const roll = Math.random();
    if (roll < 0.2) this.knock(w, fx * 2, fy * 2, 2.2, false);
    else if (roll < 0.35) this.knock(w, fx * 7, fy * 7, 4.5, false);
    else if (roll < 0.55) { w.hurt = now + 500; w.flee = { x: p.x, y: p.y, until: now + 8000 }; }
    else if (roll < 0.7) { w.hurt = now + 900; w.pause = 0; w.speed = 1.9; }
    else { w.hurt = now + 300; w.mad = now + 20000; w.flee = undefined; }
  }

  /** Возвращает на ближайшую дорожку. */
  private rejoin(g: WalkGraph, w: Walker): void {
    let best = 0, bd = Infinity;
    g.nodes.forEach((n, i) => { const d = Math.hypot(n.x - w.x, n.y - w.y); if (d < bd && n.next.length && !n.road) { best = i; bd = d; } });
    // выступавший остаётся стоять там, где оказался
    if (w.stop?.id === 'show') w.stop = { id: 'show', x: w.x, y: w.y };
    else if (w.stop) w.gone = performance.now() + 60000;
    Object.assign(w, { from: best, to: best, s: 0, route: [], cur: 0, pause: 1, yard: !!g.nodes[best].yard });
  }

  private showSize(count: number): number {
    return count >= 10 && this.yardNodes.length ? 3 : 0;
  }

  /** Редкое уличное представление: танцор и зрители вокруг. */
  private show(g: WalkGraph, size: number, focus: Vec2): Walker[] {
    if (!size || !this.yardNodes.some((i) => !g.nodes[i].road)) return [];
    const spots = this.yardNodes.map((i) => g.nodes[i]).filter((n) => !n.road).sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y));
    const c = spots.find((p) => [0, 1, 2, 3, 4, 5].every((k) => g.free(p.x + Math.cos(k) * 2, p.y + Math.sin(k) * 2))) ?? spots[0];
    // появятся позже и там, где игрок этого не увидит
    this.showAt = performance.now() + 8000;
    this.showUntil = 0;
    return Array.from({ length: size }, () => ({ x: c.x, y: c.y, yaw: 0, from: 0, to: 0, s: 0, route: [], speed: 1, cur: 0, pause: 0, phase: 0, yard: false, gone: Infinity, stop: { id: 'show', x: c.x, y: c.y } }) as Walker);
  }

  private seen(p: Vec2): boolean {
    const v = street.view;
    const dx = p.x - v.x, dy = p.y - v.y, d = Math.hypot(dx, dy);
    if (!v.play) return d < Math.max(70, v.distance);
    return d < 15 || (d < 130 && (dx * v.fx + dy * v.fy) / d > 0.3);
  }

  /** Танец, зарядка, робот или гитара: ненадолго, потом перерыв и новое место. */
  private schedule(g: WalkGraph, now: number): void {
    const cast = this.walkers.filter((w) => w.stop?.id === 'show');
    if (!cast.length) return;
    if (this.showUntil) {
      if (now < this.showUntil || cast.some((w) => w.gone < now && this.seen(w))) return;
      for (const w of cast) w.gone = Infinity;
      this.showUntil = 0;
      this.showAt = now + 90000 + Math.random() * 150000;
      return;
    }
    if (now < this.showAt) return;
    const spot = g.nodes[pick(this.yardNodes)];
    if (!spot || spot.road || this.seen(spot) || Math.hypot(spot.x - street.view.x, spot.y - street.view.y) > 200) return;
    const roll = Math.random();
    const act = roll < 0.25 ? 'dance' : roll < 0.5 ? 'jacks' : roll < 0.75 ? 'robot' : 'guitar';
    cast.forEach((w, i) => {
      if (i && act !== 'dance') return;
      const a = i * 2.2;
      const x = i ? spot.x + Math.cos(a) * 2 : spot.x, y = i ? spot.y + Math.sin(a) * 2 : spot.y;
      Object.assign(w, { x, y, yaw: a + Math.PI, gone: 0, act: i ? 'watch' : act, stop: { id: 'show', x, y }, mad: undefined, flee: undefined, fly: undefined });
    });
    this.showUntil = now + 60000 + Math.random() * 60000;
  }

  private wait(w: Walker, now: number, dt: number): void {
    const stop = w.stop!;
    const bus = street.boarding.get(stop.id);
    if (w.gone > now) return;
    if (bus && bus.until > now) {
      const d = Math.hypot(bus.x - w.x, bus.y - w.y);
      if (d < 1.4) { w.gone = now + 30000; w.x = stop.x; w.y = stop.y; w.cur = 0; return; }
      w.yaw = Math.atan2(bus.y - w.y, bus.x - w.x);
      w.cur = 1.4;
      w.x += Math.cos(w.yaw) * w.cur * dt; w.y += Math.sin(w.yaw) * w.cur * dt;
      w.phase += w.cur * dt * 4.4;
    } else { w.cur = 0; w.x = stop.x; w.y = stop.y; }
  }

  private rebuild(focus: Vec2): void {
    this.center = { x: focus.x, y: focus.y };
    this.staleAt = 0;
    const objects = this.model.query({ minX: focus.x - RADIUS, maxX: focus.x + RADIUS, minY: focus.y - RADIUS, maxY: focus.y + RADIUS }).filter((o) => this.model.isVisible(o));
    // кубики Minecraft: поставленный блок или выкопанная яма — препятствие
    this.graph = buildWalkGraph(objects, focus, RADIUS, (x, y) => {
      const i = Math.floor(x), j = Math.floor(y);
      return !!voxelWorld.edited(i, j, 0)?.value || !!voxelWorld.edited(i, j, 1)?.value || voxelWorld.edited(i, j, -1)?.value === 0;
    });
    const nodes = this.graph.nodes;
    this.yardNodes = nodes.map((_, i) => i).filter((i) => nodes[i].yard && nodes[i].next.some((j) => nodes[j].yard));
    const grandmas = placeGrandmas(objects, focus, isMobile() ? 6 : 12, this.graph.free);
    this.seats = grandmas.seats;
    this.benchList = grandmas.benches;
    // люди остаются на своих местах: переносим на ближайшую точку новой сети, если она рядом
    const g = this.graph;
    this.walkers = this.walkers.filter((w) => !w.stop); // ждущие на остановках расставляются заново
    const moved = this.walkers.map((w) => {
      let best = -1, bestD = 8;
      g.nodes.forEach((n, i) => { const d = Math.hypot(n.x - w.x, n.y - w.y); if (d < bestD && n.next.length && !!n.yard === w.yard) { best = i; bestD = d; } });
      return best < 0 ? null : { ...spawnWalker(g, best), x: w.x, y: w.y, yaw: w.yaw, speed: w.speed, cur: w.cur, phase: w.phase, pause: 0 };
    });
    this.clear();
    this.walkers = moved.every((w) => w !== null) ? (moved as Walker[]) : [];
    this.stops = objects.filter((o) => o.kind === 'feature' && o.type === 'busStop')
      .map((o) => ({ id: o.id, ...(o as { points: Vec2[] }).points[0] }))
      .sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y)).slice(0, isMobile() ? 3 : 6);
  }

  private populate(g: WalkGraph, street_: number, extra: number, grandmas: number, focus: Vec2): void {
    const count = street_ + extra;
    let walkers = this.walkers.filter((w) => !w.stop).length === count && this.street === street_ ? this.walkers.filter((w) => !w.stop) : [];
    this.clear();
    if (count && !walkers.length) {
      // чаще появляются рядом с тем местом, куда смотрит игрок
      const close = (i: number): number => Math.hypot(g.nodes[i].x - focus.x, g.nodes[i].y - focus.y);
      const linked = g.nodes.map((_, i) => i).filter((i) => g.nodes[i].next.length > 0);
      const choose = (list: number[], n: number): number[] => {
        const nearby = list.filter((i) => close(i) < 160);
        return nearby.length >= n ? nearby : list;
      };
      const all = linked.filter((i) => !g.nodes[i].yard && !g.nodes[i].road);
      const urban = all.filter((i) => g.nodes[i].urban);
      const roads = urban.length >= 5 ? urban : all;
      const main = choose(roads.length ? roads : linked, street_);
      const yard = choose(this.yardNodes, extra);
      if (linked.length) walkers = Array.from({ length: count }, (_, i) => spawnWalker(g, pick(i < street_ || !yard.length ? main : yard)));
    }
    if (walkers.length === count) {
      const waiting = this.stops.flatMap((stop) => [-0.6, 0.6].map((dx) => {
        const at = { id: stop.id, x: stop.x + dx, y: stop.y };
        return { x: at.x, y: at.y, yaw: Math.random() * 6, from: 0, to: 0, s: 0, route: [], speed: 1, cur: 0, pause: 0, phase: 0, yard: false, stop: at, gone: 0 } as Walker;
      }));
      walkers = [...walkers, ...waiting, ...this.show(g, this.showSize(Math.round((street_ + extra) / 1.5)), focus)];
    }
    this.walkers = walkers;
    this.street = street_;
    this.grandmaCount = grandmas;
    const total = walkers.length + grandmas;
    this.walkers = walkers;
    if (!total) return;
    // собственный материал без сезонной «побелки» города: одежда зимой не меняется
    this.material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    lampLit(this.material);
    const meshes = {} as Record<Part, THREE.InstancedMesh>;
    for (const part of PART_NAMES) {
      const m = new THREE.InstancedMesh(geometry(part), this.material, total * PARTS[part]);
      m.frustumCulled = false;
      for (let i = 0; i < m.count; i++) m.setMatrixAt(i, NONE);
      meshes[part] = m;
      this.group.add(m);
    }
    const color = new THREE.Color();
    this.looks = Array.from({ length: total }, (_, i) => {
      const old = i >= walkers.length;
      const kid = !old && i >= street_ && (i - street_) % 4 === 3;
      const woman = old || Math.random() < 0.5;
      const skirt = old || (!this.winter && woman && Math.random() < 0.5);
      const shirt = pick(old ? [0x6e5a72, 0x7a4a45, 0x4f6660, 0x6b6257] : this.winter ? [0x23272f, 0x3b2f2a, 0x2f3f55, 0x5a2a2e, 0x3d4a38, 0x55565c] : SHIRTS), pants = pick(PANTS), skin = pick(SKIN);
      const hair = old ? 0xbdbab3 : pick(HAIR), shoe = pick([0x1b1b1d, 0x4a3426, old ? 0x3a3432 : 0xd8d8d8]);
      const under = pick(old ? [0x3d3540, 0x45403a, 0x3a4550] : [...PANTS, ...SHIRTS]);
      const legs = skirt && !old ? skin : old ? under : pants;
      const paint: Record<Part, number> = { coat: shirt, beanie: pick([0x2b2f38, 0x6e2f36, 0x33503f, 0x8a8f96]), cap: 0, torso: shirt, shoulders: shirt, pelvis: skirt ? under : pants, skirt: under, neck: skin, head: skin, eyes: 0x4b3a33, brows: color.setHex(hair).lerp(new THREE.Color(skin), 0.3).getHex(), lips: color.setHex(skin).lerp(new THREE.Color(0xa0504c), 0.4).getHex(), hair, mane: hair, scarf: pick([0xb5483c, 0x3f6fa0, 0xc9b27a, 0x5d7d52, 0xd9d2c5]), bag: pick([0x5a3a28, 0x222226, 0x7a2e3a, 0x35546b]), umbrella: pick([0x15171a, 0x1c2233, 0x2a1f22, 0x1f2a25]), fore: shirt, thigh: legs, shin: old ? 0x8a7464 : skirt ? skin : pants, shoe, arm: shirt, hand: skin };
      for (const part of PART_NAMES)
        for (let k = 0; k < PARTS[part]; k++) meshes[part].setColorAt(i * PARTS[part] + k, color.setHex(paint[part]));
      for (let k = 0; k < PARTS.cap; k++) meshes.cap.setColorAt(i, color.setHex(pick([0x23262c, 0x7a2e2e, 0x2f4f7a, 0x4b5a3a])));
      return { hat: !woman && Math.random() < 0.35, woman, skirt, bag: Math.random() < 0.3, umbrella: Math.random() < 0.6, kid, scale: kid ? 0.66 + Math.random() * 0.1 : (woman ? 0.95 : 1.02) * (old ? 0.95 : 0.95 + Math.random() * 0.1) };
    });
    this.meshes = meshes;
    if (grandmas && this.benchList.length) {
      const bench = new THREE.InstancedMesh(benchGeometry(), this.material, this.benchList.length);
      bench.frustumCulled = false;
      this.benchList.forEach((b, i) => {
        bench.setMatrixAt(i, this.base.compose(this.pos.set(b.x, b.y, 0), this.quat.setFromAxisAngle(this.up, (b.rotation * Math.PI) / 180), this.size.setScalar(1)));
        bench.setColorAt(i, color.setHex(0x8a6a48));
      });
      this.benches = bench;
      this.group.add(bench);
    }
  }

  private draw(): void {
    const m = this.meshes;
    if (!m) return;
    const count = this.walkers.length;
    const extra = count - this.street - this.walkers.filter((w) => w.stop).length;
    const night = this.active < 1;
    this.looks.forEach((look, i) => {
      const old = i >= count;
      const seat = old ? this.seats[i - count] : null;
      const w = old ? null : this.walkers[i];
      if (old ? i - count >= this.sitting : !w || (w.act && (night || this.raining)) || (w.stop ? w.gone > performance.now() : i < this.street ? i >= Math.ceil(this.street * this.active) : i - this.street >= Math.ceil(extra * this.active)) || (look.kid && night)) {
        for (const part of PART_NAMES) for (let k = 0; k < PARTS[part]; k++) m[part].setMatrixAt(i * PARTS[part] + k, NONE);
        return;
      }
      const t = this.clockS + i * 1.7;
      const amp = w ? Math.min(1, w.cur / 1.1) : 0;
      const phase = w ? w.phase : 0;
      const bob = Math.abs(Math.sin(phase)) * 0.03 * amp;
      const p = w ?? seat!;
      this.base.compose(this.pos.set(p.x, p.y, bob), this.quat.setFromAxisAngle(this.up, p.yaw), this.size.setScalar(look.scale));
      // корпус сидящих опущен к сиденью; они поворачиваются к соседке и жестикулируют
      const act = w?.act;
      const now = performance.now();
      const calm = !w?.mad && !w?.flee && !w?.fly;
      const dancing = calm && (act === 'dance' || (w?.jig ?? 0) > now);
      const stagger = w?.hurt && w.hurt > now ? Math.min(1, (w.hurt - now) / 350) : 0;
      const angry = !!w?.mad;
      const guard = angry && w!.cur < 0.1;
      const jab = guard && Math.sin(t * 7) > 0.6 ? (Math.floor((t * 7) / (Math.PI * 2)) % 2) : -1;
      const fleeing = !!w?.flee;
      const robot = Math.round(Math.sin(t * 2) * 2) / 2;
      const jack = act === 'jacks' ? (Math.sin(t * 6) + 1) / 2 : 0;
      if (stagger) this.base.multiply(this.tmp.makeRotationY(-0.3 * stagger));
      const gran = seat ? this.seatHit.get(i - count) : undefined;
      if (gran !== undefined) {
        // бабушку сбили с лавки; через несколько секунд садится обратно
        const k = (now - gran) / 1000;
        if (k > 6) this.seatHit.delete(i - count);
        else this.base.multiply(this.tmp.makeTranslation(-Math.min(1, k * 2), 0, Math.max(0, Math.sin(k * 5) * (k < 0.6 ? 0.5 : 0)))).multiply(this.tmp.makeTranslation(0, 0, 0.3)).multiply(this.tmp.makeRotationY(-Math.min(1.4, k * 5))).multiply(this.tmp.makeTranslation(0, 0, -0.3));
      }
      if (w?.fly) {
        // от машины летит кувырком; от кулака заваливается на спину и встаёт
        const f = w.fly;
        const air = f.z > 0;
        const up = f.dead ? 1 : Math.min(1, Math.max(0, (3.5 - f.t) / 0.7));
        const angle = air && f.dead ? f.t * 9 : -Math.min(1, f.t * 4) * (Math.PI / 2) * up;
        this.base.multiply(this.tmp.makeTranslation(0, 0, air ? 0.9 + f.z : 0.9 - 0.75 * Math.min(1, f.t * 4) * up))
          .multiply(this.tmp.makeRotationY(angle)).multiply(this.tmp.makeTranslation(0, 0, -0.9));
      }
      const body = this.limb.copy(this.base);
      if (old) body.multiply(this.tmp.makeTranslation(-0.03, 0, -0.34));
      const narrow = look.woman ? 0.88 : 1;
      const slim = this.lower.copy(body).multiply(this.tmp.makeScale(1, narrow, 1));
      m.torso.setMatrixAt(i, slim);
      m.shoulders.setMatrixAt(i, slim);
      m.pelvis.setMatrixAt(i, slim);
      m.neck.setMatrixAt(i, body);
      const talking = old && Math.sin(t * 0.45) > 0.2;
      this.turn.copy(body);
      if (old) this.turn.multiply(this.tmp.makeRotationZ(talking ? ((i - count) % 2 ? -0.7 : 0.7) + Math.sin(t * 3) * 0.06 : Math.sin(t * 0.3) * 0.25));
      m.cap.setMatrixAt(i, look.hat && !old && !this.winter ? this.turn : NONE);
      m.beanie.setMatrixAt(i, this.winter && !old ? this.turn : NONE);
      m.coat.setMatrixAt(i, this.winter && !old ? slim : NONE);
      // голова откидывается от удара
      if (stagger) this.turn.multiply(this.tmp.makeTranslation(0, 0, 1.5)).multiply(this.tmp.makeRotationY(-0.6 * stagger)).multiply(this.tmp.makeTranslation(0, 0, -1.5));
      m.head.setMatrixAt(i, this.turn);
      m.eyes.setMatrixAt(i, this.turn);
      m.brows.setMatrixAt(i, this.turn);
      m.lips.setMatrixAt(i, this.turn);
      m.hair.setMatrixAt(i, this.turn);
      m.mane.setMatrixAt(i, look.woman && !old ? this.turn : NONE);
      m.scarf.setMatrixAt(i, old ? this.turn : NONE);
      m.skirt.setMatrixAt(i, look.skirt && !old ? this.base : NONE);
      const rain = !old && !look.kid && this.raining && look.umbrella;
      if (!rain) m.umbrella.setMatrixAt(i, NONE);
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        const swing = dancing ? Math.sin(t * 6 + k * 2) * 2 : Math.sin(phase + (k ? Math.PI : 0));
        // в юбке шаг короче, чтобы ноги оставались внутри подола
        this.limb.copy(this.base).multiply(this.tmp.makeTranslation(0, side * 0.085, old ? 0.56 : 0.88)).multiply(this.tmp.makeRotationX(look.skirt ? 0 : side * jack * 0.35)).multiply(this.tmp.makeRotationY(this.legs(old ? -Math.PI / 2 : guard ? (k ? 0.25 : -0.3) : dancing ? swing * 0.6 : swing * (look.skirt ? 0.22 : 0.45) * amp, old, look.skirt)));
        m.thigh.setMatrixAt(i * 2 + k, this.lower.copy(this.limb).multiply(this.tmp.makeScale(old ? 1.3 : 1, old ? 1.3 : 1, 1)));
        const knee = old ? Math.PI / 2 : guard ? 0.3 : Math.max(0, -Math.cos(phase + (k ? Math.PI : 0))) * 0.8 * amp;
        this.lower.copy(this.limb).multiply(this.tmp.makeTranslation(0, 0, -0.43)).multiply(this.tmp.makeRotationY(knee));
        if (old) this.lower.multiply(this.tmp.makeScale(1, 1, 1.22));
        m.shin.setMatrixAt(i * 2 + k, this.lower);
        m.shoe.setMatrixAt(i * 2 + k, this.lower);
        const holds = rain && k === 1;
        const gesture = talking && k === (i - count) % 2 ? 0.6 + Math.sin(t * 4) * 0.2 : 0;
        const clap = w?.act === 'watch' && Math.sin(t * 0.8) > 0.4;
        const upper = old ? -0.25 : stagger ? -1.2 * stagger + k * 0.4 : act === 'robot' ? (k ? robot : -robot) * 1.5 - 0.7 : act === 'guitar' ? (k ? -0.5 : -1.25) : jab === k ? -1.55 : guard ? -0.75 : fleeing ? -2.6 + Math.sin(t * 14 + k * 3) * 0.4 : dancing ? swing * 1.3 - 1 : clap ? -0.8 : holds ? -0.35 : -swing * 0.32 * amp;
        const elbow = old ? -1 - gesture : act === 'robot' ? -1.57 : act === 'guitar' ? (k ? -1.3 + Math.sin(t * 22) * 0.35 : -0.8) : jab === k ? -0.1 : guard ? -2.15 : fleeing ? -0.5 : dancing ? -1 - Math.sin(t * 7 + k) : clap ? -1.2 - Math.abs(Math.sin(t * 9)) * 0.4 : holds ? -1.9 : -0.18 - Math.max(0, -swing) * 0.3 * amp;
        // плечо врезано в корпус, рука чуть отведена, чтобы кисть не задевала одежду
        const out = old ? 0 : act === 'jacks' ? side * (0.15 + jack * 2.5) : dancing ? side * (1.2 + Math.sin(t * 3 + k * 3)) : clap ? -side * 0.15 : side * (look.skirt ? 0.1 : 0.075);
        this.limb.copy(this.base).multiply(this.tmp.makeTranslation(old ? -0.03 : 0, side * 0.188 * narrow, old ? 1.04 : 1.385)).multiply(this.tmp.makeRotationX(out)).multiply(this.tmp.makeRotationY(upper));
        m.arm.setMatrixAt(i * 2 + k, this.winter ? this.tmp.copy(this.limb).scale(this.size.set(1.3, 1.3, 1)) : this.limb);
        this.lower.copy(this.limb).multiply(this.tmp.makeTranslation(0, 0, -0.29)).multiply(this.tmp.makeRotationY(elbow));
        m.fore.setMatrixAt(i * 2 + k, this.winter ? this.tmp.copy(this.lower).scale(this.size.set(1.3, 1.3, 1)) : this.lower);
        m.hand.setMatrixAt(i * 2 + k, this.lower);
        if (k === 0) m.bag.setMatrixAt(i, look.bag && !old && !look.kid ? this.lower : NONE);
        if (holds) {
          // зонт начинается в ладони и наклонён так, чтобы купол был над головой
          this.hand.set(0, 0, -0.3).applyMatrix4(this.lower);
          this.dir.set(p.x, p.y, 2.1 * look.scale).sub(this.hand);
          const reach = this.dir.length();
          this.handle.compose(this.hand, this.quat.setFromUnitVectors(this.up, this.dir.normalize()), this.size.set(look.scale, look.scale, reach / 0.86));
          m.umbrella.setMatrixAt(i, this.handle);
        }
      }
    });
    for (const mesh of Object.values(m)) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Освобождает ресурсы; true — на экране что-то было. */
  private clear(): boolean {
    if (!this.meshes) return false;
    for (const mesh of [...Object.values(this.meshes), ...(this.benches ? [this.benches] : [])]) { this.group.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
    this.benches = null;
    this.grandmaCount = 0;
    this.material?.dispose();
    this.meshes = null;
    this.material = null;
    this.walkers = [];
    return true;
  }

  destroy(): void {
    for (const u of this.unsubscribe) u();
    this.clear();
    this.graph = null;
  }
}
