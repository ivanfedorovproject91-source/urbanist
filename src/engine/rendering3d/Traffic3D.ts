/** Поток машин в 3D: существующие модели каталога, по одному InstancedMesh на модель и цвет. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AtmoSettings } from './Atmosphere';
import { buildFeature } from './features/build';
import type { CityModel } from '@/modules/city/model';
import { parseFeature } from '@/modules/features/feature';
import { lifePace } from '@/modules/life/grandmas';
import { modelMeshes } from '@/modules/models';
import { CAR_MODELS } from '@/modules/traffic/models';
import { buildNetwork, project, rushFactor, type Network } from '@/modules/traffic/network';
import { lampLit } from './lampLight';
import { hull, place, release, spawnCar, stepCar, type Car, type World } from '@/modules/traffic/sim';
import { street } from '@/modules/traffic/shared';
import { isMobile, useLifeStore } from '@/stores/lifeStore';
import type { Vec2 } from '@/types/project';
import type { FeatureObject } from '@/types/objects';

const MAX = 90, MOBILE = 16, HIDE = 1600;

interface Batch { parts: Array<{ mesh: THREE.InstancedMesh; local: THREE.Matrix4; own: boolean; skin?: boolean }>; n: number }

const template = (type: string, variant: string, color: string): FeatureObject =>
  parseFeature({ kind: 'feature', id: 'traffic', projectId: 't', type, variant, color, sign: 'А123ВС78', points: [{ x: 0, y: 0 }] }, 't')!;

export class Traffic3D {
  readonly group = new THREE.Group();
  private cars: Car[] = [];
  private batches = new Map<string, Batch>();
  private material: THREE.MeshLambertMaterial | null = null;
  private world: World | null = null;
  private signature = '';
  private euler = new THREE.Euler(0, 0, 0, 'ZYX');
  private local: Array<{ i: number; a: Network['arcs'][number] }> = [];
  private localAt = 0;
  private parkedNear: Array<{ x: number; y: number; r: number }> = [];
  private parkedAt = 0;
  private parked: FeatureObject[] = [];
  private capacity = 0;
  private radius = 250;
  private glow: Array<THREE.InstancedMesh> = [];
  private soft: THREE.DataTexture | null = null;
  private stale = true;
  private last = 0;
  private spawnIn = 0;
  private matrix = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.unsubscribe = model.subscribe((e) => { if (e.type !== 'changed' || !e.preview) this.stale = true; });
  }

  update(now: number, focus: Vec2, distance: number, atmo: AtmoSettings, player: Vec2 | null): boolean {
    const s = useLifeStore.getState();
    if (!s.traffic) return this.clear();
    if (now - this.last < 33) return false;
    const dt = Math.min(0.1, (now - this.last) / 1000) * lifePace(atmo);
    this.last = now;
    if (distance >= HIDE) { const was = this.group.visible; this.group.visible = false; return was; }
    this.group.visible = true;
    if (this.stale) this.rebuild();
    const world = this.world!;
    const net = world.net;
    // поток зависит от режима, но не больше, чем вмещают дороги
    const want = Math.min(Math.round(s.carCount * s.intensity * (atmo.on ? rushFactor(atmo.hour) : 1)), this.capacity, isMobile() ? MOBILE : MAX);
    this.radius = Math.max(320, Math.min(500, distance));
    // убираем уехавших далеко, застрявших и лишних
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (i >= want || Math.hypot(c.x - focus.x, c.y - focus.y) > this.radius + 250 || c.stuck > 45 || (c.stuck > 20 && Math.hypot(c.x - focus.x, c.y - focus.y) > 70)) this.remove(i);
    }
    this.spawnIn -= dt;
    if (this.cars.length < want && this.spawnIn <= 0 && net.arcs.length) {
      this.spawnIn = 0.2;
      for (let n = 0; n < 3 && this.cars.length < want; n++) this.spawn(net, focus);
    }
    const body = (c: Car) => hull(c.x, c.y, c.yaw, c.model.length, c.model.width).map((o) => ({ ...o, z: c.z, car: c }));
    const others = this.cars.map(body);
    const extra = street.people.map((p) => ({ x: p.x, y: p.y, r: 0.35 }));
    if (player) extra.push({ x: player.x, y: player.y, r: 0.4 });
    // стоящие машины — только рядом и не каждый кадр
    if (now > this.parkedAt) {
      this.parkedAt = now + 500;
      this.parkedNear = this.parked.flatMap((o) => {
        const p = street.userCars.get(o.id);
        const x = p?.x ?? o.points[0].x, y = p?.y ?? o.points[0].y;
        return Math.hypot(x - focus.x, y - focus.y) > this.radius ? [] : hull(x, y, p?.yaw ?? (o.rotation * Math.PI) / 180, o.length, o.width);
      });
    }
    extra.push(...this.parkedNear);
    // переходящих пропускаем по всему их пути через дорогу
    for (const path of street.crossings) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1.2));
        for (let k = 0; k <= n; k++) extra.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, r: 0.8 });
      }
    }
    this.collide(others);
    const steps = Math.ceil(dt / 0.1);
    for (let k = 0; k < steps; k++) {
      for (let i = this.cars.length - 1; i >= 0; i--) {
        const c = this.cars[i];
        // только соседи — без лишних вычислений
        const obstacles = extra.slice();
        for (let j = 0; j < others.length; j++) if (j !== i && Math.abs(this.cars[j].x - c.x) < 70 && Math.abs(this.cars[j].y - c.y) < 70) obstacles.push(...others[j]);
        const prev = c.s;
        const overlap = (): number => others.reduce((worst, h, j) => (j === i || Math.abs(this.cars[j].z - c.z) > 2 ? worst : Math.max(worst, ...hull(c.x, c.y, c.yaw, c.model.length, c.model.width).flatMap((p) => h.map((q) => p.r + q.r - Math.hypot(p.x - q.x, p.y - q.y))))), 0);
        const near = others.some((_, j) => j !== i && Math.hypot(this.cars[j].x - c.x, this.cars[j].y - c.y) < (this.cars[j].model.length + c.model.length) / 2 + 1);
        const before = near ? overlap() : 0;
        const alive = stepCar(world, c, obstacles, dt / steps, now / 1000);
        // кузова не накладываются: если шаг въезжает в соседа — стоим
        if (alive && c.stuck < 15 && c.crash <= 0 && (near || others.length > 1) && overlap() > before + 0.02 && overlap() > 0.15) { c.s = prev; c.v = 0; place(c); }
        if (!alive) { this.remove(i); others.splice(i, 1); }
        else others[i] = body(c);
      }
    }
    street.cars = this.cars.map((c) => ({ x: c.x, y: c.y, yaw: c.yaw, v: c.v }));
    street.solids = this.cars.flatMap((c) => hull(c.x, c.y, c.yaw, c.model.length, c.model.width));
    this.draw(atmo.on && (atmo.hour >= 19 || atmo.hour < 7));
    return true;
  }

  /** Сеть пересобирается, только если менялись дороги, светофоры или остановки. */
  private rebuild(): void {
    this.stale = false;
    const features = this.model.visibleKind('feature') as FeatureObject[];
    this.parked = features.filter((o) => o.type === 'car' || o.type === 'modelCar');
    const net = buildNetwork([...this.model.visibleKind('road'), ...this.model.visibleKind('building'), ...features]);
    const signature = `${net.arcs.map((a) => `${a.pts[0].x | 0},${a.pts[0].y | 0},${a.len | 0},${a.lanes},${a.limit}`).join(';')}|${net.nodes.map((n) => n.light?.id ?? '').join('')}|${net.stops.map((p) => `${p.id},${p.x | 0},${p.y | 0}`).join()}`;
    if (this.world && signature === this.signature) return;
    this.signature = signature;
    this.capacity = Math.floor(net.arcs.reduce((sum, a) => sum + (a.yard ? a.len / 200 : (a.len * a.lanes) / 14), 0));
    this.cars = [];
    this.localAt = 0;
    this.world = { net, holds: new Map(), boarding: (id, x, y) => street.boarding.set(id, { x, y, until: performance.now() + 1500 }) };
  }

  /** Машина игрока ударяет машины потока: те отлетают и разворачиваются, своя теряет ход. */
  private collide(others: Array<Array<{ x: number; y: number; r: number }>>): void {
    const a = street.actor;
    if (!a?.car) return;
    const own = hull(a.x, a.y, a.yaw, 4.1, 1.65);
    this.cars.forEach((c, i) => {
      if (Math.abs(c.z - a.z) > 2) return;
      let deep = 0, nx = 0, ny = 0, side = 0;
      for (const p of own) for (const q of others[i]) {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, over = p.r + q.r - d;
        if (over > deep) { deep = over; nx = dx / d; ny = dy / d; side = (q.x - c.x) * ny - (q.y - c.y) * nx; }
      }
      if (!deep) return;
      const hit = Math.max(0, a.vx * nx + a.vy * ny);
      const mass = c.model.length > 6 ? 0.35 : 0.8;
      c.kx += nx * deep; c.ky += ny * deep;
      c.kvx += nx * hit * mass; c.kvy += ny * hit * mass;
      c.spin -= Math.max(-1.5, Math.min(1.5, side * hit * 0.15 * mass));
      if (hit > 1) { c.crash = 4; c.v = 0; }
      street.push = { x: -nx * deep * 0.6, y: -ny * deep * 0.6, damp: hit > 1 ? 0.55 : 0.95 };
    });
  }

  private spawn(net: Network, focus: Vec2): void {
    // чем важнее и длиннее дорога, тем вероятнее появление; во дворах машины не появляются
    if (performance.now() > this.localAt) {
      this.localAt = performance.now() + 1500;
      this.local = net.arcs.map((a, i) => ({ i, a })).filter(({ a }) => !a.yard && a.pts.some((p, k) => k > 0 && project(focus, a.pts[k - 1], p).d < this.radius));
    }
    const local = this.local;
    const total = local.reduce((sum, { a }) => sum + a.weight * a.len, 0);
    // хотя бы один-два «пазика», если в городе есть остановки
    const needBus = net.stops.length > 0 && this.cars.filter((c) => c.model.id === 'paz').length < (this.cars.length >= 40 ? 2 : 1);
    for (let attempt = 0; attempt < 10 && local.length; attempt++) {
      let r = Math.random() * total;
      const found = local.find(({ a }) => (r -= a.weight * a.len) <= 0) ?? local[0];
      const car = spawnCar(net, found.i, Math.random, needBus ? 'paz' : undefined);
      // появляются вдалеке и приезжают сами
      if (Math.hypot(car.x - focus.x, car.y - focus.y) < (attempt < 8 ? (street.actor?.car ? 150 : 110) : 50)) continue;
      if (this.cars.some((c) => Math.hypot(c.x - car.x, c.y - car.y) < 11)) continue;
      this.cars.push(car);
      return;
    }
  }

  private remove(i: number): void {
    release(this.world!, this.cars[i]);
    this.cars.splice(i, 1);
  }

  private batch(id: string, color: string): Batch | null {
    const key = `${id}|${color}`;
    const found = this.batches.get(key);
    if (found) return found;
    const m = CAR_MODELS.find((c) => c.id === id)!;
    const o = { ...template(m.type, m.variant, color), variant: m.variant, length: m.length, width: m.width, height: m.height };
    const parts: Batch['parts'] = [];
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], local: THREE.Matrix4, own: boolean): void => {
      const mesh = new THREE.InstancedMesh(geometry, material, MAX);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      parts.push({ mesh, local, own });
    };
    if (m.type === 'modelCar') {
      const meshes = modelMeshes(o);
      if (!meshes) return null; // файл модели ещё загружается
      for (const x of meshes) {
        x.updateMatrix();
        // своя копия материала: чтобы фонари освещали и эту модель
        add(x.geometry, lampLit((x.material as THREE.Material).clone()), new THREE.Matrix4().makeRotationZ(Math.PI).multiply(x.matrix), false);
        parts[parts.length - 1].skin = true;
      }
    } else {
      const pieces = [...buildFeature(o).mesh.buckets.values()].filter((b) => b.pos.length).map((b) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
        return g;
      });
      if (!this.material) {
        this.material = lampLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      }
      add(mergeGeometries(pieces), this.material, new THREE.Matrix4(), true);
      for (const g of pieces) g.dispose();
    }
    const batch = { parts, n: 0 };
    this.batches.set(key, batch);
    return batch;
  }

  /** Ночные огни: фары, задние фонари и пятно света на дороге. */
  private lamps(night: boolean): void {
    if (!night) { for (const m of this.glow) m.visible = false; return; }
    if (!this.glow.length) {
      const pair = (w: number): THREE.BufferGeometry => mergeGeometries([-1, 1].map((k) => new THREE.BoxGeometry(0.05, 0.22 * w, 0.12).translate(0, k * 0.33, 0)));
      const size = 64, data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / (size - 1), v = Math.abs((y / (size - 1)) * 2 - 1) / (0.25 + 0.75 * u);
        const k = v < 1 ? (1 - v * v) ** 2 * Math.min(1, u * 8) * (1 - u) ** 1.5 : 0;
        data.set([255 * k, 236 * k, 190 * k, 255], (y * size + x) * 4);
      }
      this.soft = new THREE.DataTexture(data, size, size);
      this.soft.magFilter = this.soft.minFilter = THREE.LinearFilter;
      this.soft.needsUpdate = true;
      const beam = mergeGeometries([-1, 1].map((k) => new THREE.PlaneGeometry(10, 3.4).translate(5, k * 0.6, 0)));
      const mats = [
        new THREE.MeshBasicMaterial({ color: 0xfff2c4, fog: false, toneMapped: false }),
        new THREE.MeshBasicMaterial({ color: 0xff2a1e, fog: false, toneMapped: false }),
        new THREE.MeshBasicMaterial({ map: this.soft, opacity: 0.3, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }),
      ];
      // без «снежного» шейдера города — иначе видны прямоугольники
      mats[2].onBeforeCompile = () => {};
      mats[2].customProgramCacheKey = () => 'urbanist-beam';
      this.glow = [pair(1), pair(0.8), beam].map((g, i) => {
        const mesh = new THREE.InstancedMesh(g, mats[i], MAX);
        mesh.frustumCulled = false;
        this.group.add(mesh);
        return mesh;
      });
    }
    this.cars.forEach((c, i) => {
      const at = [[c.model.length / 2 + 0.02, 0.68], [-c.model.length / 2 - 0.02, 0.72], [c.model.length / 2 + 0.1, 0.12]];
      this.glow.forEach((mesh, k) => {
        const tilt = k === 2 ? c.slope : c.pitch;
        this.matrix.makeRotationFromEuler(this.euler.set(0, -tilt, c.yaw, 'ZYX')).setPosition(c.x, c.y, c.z + (k === 2 && (c.z > 0.2 || c.slope) ? 0.22 : 0));
        mesh.setMatrixAt(i, this.matrix.multiply(this.tmp.makeTranslation(at[k][0], 0, at[k][1])));
      });
    });
    for (const m of this.glow) { m.visible = true; m.count = this.cars.length; m.instanceMatrix.needsUpdate = true; }
  }

  private draw(night: boolean): void {
    this.lamps(night);
    for (const b of this.batches.values()) b.n = 0;
    for (const c of this.cars) {
      const b = this.batch(c.model.id, c.color);
      if (!b) continue;
      this.matrix.makeRotationFromEuler(this.euler.set(0, -c.pitch, c.yaw, 'ZYX')).setPosition(c.x, c.y, c.z + 0.05);
      for (const p of b.parts) p.mesh.setMatrixAt(b.n, this.tmp.multiplyMatrices(this.matrix, p.local));
      b.n++;
    }
    for (const b of this.batches.values()) for (const p of b.parts) { p.mesh.count = b.n; p.mesh.instanceMatrix.needsUpdate = true; }
  }

  /** Убирает все машины и освобождает ресурсы; true — на экране что-то было. */
  private clear(): boolean {
    street.cars = []; street.solids = [];
    this.soft?.dispose();
    this.soft = null;
    const had = this.cars.length > 0;
    for (const b of this.batches.values()) for (const p of b.parts) { this.group.remove(p.mesh); if (p.own) p.mesh.geometry.dispose(); if (p.skin) (p.mesh.material as THREE.Material).dispose(); p.mesh.dispose(); }
    this.batches.clear();
    for (const m of this.glow) { this.group.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.glow = [];
    this.material?.dispose();
    this.material = null;
    this.cars = [];
    this.world = null;
    this.stale = true;
    return had;
  }

  destroy(): void {
    this.unsubscribe();
    this.clear();
    street.userCars.clear();
    street.boarding.clear();
  }
}
