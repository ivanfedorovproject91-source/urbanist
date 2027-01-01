/**
 * Объекты окружения в 3D. Каждый объект — своя группа сеток (одинаковые предметы делят геометрию),
 * все деревья — общие инстансы, провода — тонкие линии, карьеры «прорезают» землю через трафарет.
 */
import * as THREE from 'three';
import type { CityModel } from '@/modules/city/model';
import { featureBounds, shapeOf } from '@/modules/features/feature';
import { isModelType, modelLoaded, modelMeshes, onModelsChanged } from '@/modules/models';
import { specOf } from '@/modules/features/catalog';
import { nightPatch, nightReady } from './Atmosphere';
import { forestTreesJob, ForestTracker, type TreeSpot } from '@/modules/features/scatter';
import type { FeatureObject } from '@/types/objects';
import { createFacadeMaterials, type FacadeMaterials } from './facade/textures';
import type { MaterialKey } from './facade/MeshBuilder';
import { buildFeature, originOf } from './features/build';
import { ccwRing, earClip, type FeatureScene, type LightSpec, type TreeInstance } from './features/kit';
import { quarryPlan } from './features/nature';
import { TreeInstances, treeRadii } from './features/TreeInstances';
import { buildSigns, type SignMeshes } from './signs';

/** Сколько миллисекунд за кадр можно тратить на построение геометрии. */
const BUDGET_MS = 12;
/** Значение трафарета: «здесь яма, землю не рисовать». */
export const HOLE_STENCIL = 1;

interface Shape { parts: Array<{ key: MaterialKey; geometry: THREE.BufferGeometry }>; wires: THREE.BufferGeometry | null; trees: TreeInstance[]; signs: SignMeshes | null; lights: LightSpec[]; users: number }
interface Item { lt?: { s: LightSpec[]; x: number; y: number; a: number; dz?: number }; key: string; group: THREE.Group | null; trees: TreeInstance[]; extra: THREE.BufferGeometry[]; x: number; y: number; radius: number; size: number }

export interface Focus3D { x: number; y: number; distance: number }

function toShape(scene: FeatureScene, anisotropy: number): Shape {
  const parts: Shape['parts'] = [];
  for (const [key, b] of scene.mesh.buckets) {
    if (b.pos.length === 0) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeBoundingSphere();
    parts.push({ key, geometry: g });
  }
  let wires: THREE.BufferGeometry | null = null;
  if (scene.wires.length > 0) {
    wires = new THREE.BufferGeometry();
    wires.setAttribute('position', new THREE.Float32BufferAttribute(scene.wires, 3));
    wires.computeBoundingSphere();
  }
  return { parts, wires, trees: scene.trees, signs: scene.signs.length > 0 ? buildSigns(scene.signs, anisotropy) : null, lights: scene.lights, users: 0 };
}

export class FeatureLayer3D {
  readonly group = new THREE.Group();
  private materials: FacadeMaterials;
  private wireMaterial = new THREE.LineBasicMaterial({ color: 0x2b2f33, transparent: true, opacity: 0.85 });
  private holeMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  private trees: TreeInstances;
  private items = new Map<string, Item>();
  /** Разметка стоянки рисуется поверх любого покрытия после дорог, но без сильного сдвига глубины, чтобы не проступать сквозь машину. */
  private markMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private noGlowCache = new Map<THREE.Material, THREE.Material>();
  /** Копия материала без ночного свечения окон: заброшки, ЧАЭС, промзона. */
  private noGlow(m: THREE.Material): THREE.Material {
    if (!(m instanceof THREE.MeshLambertMaterial)) return m;
    let c = this.noGlowCache.get(m);
    if (!c) {
      c = m.clone(); c.customProgramCacheKey = () => 'noglow';
      c.onBeforeCompile = (sh) => { if (nightReady()) nightPatch(sh, true); };
      this.noGlowCache.set(m, c);
    }
    return c;
  }
  private shapes = new Map<string, Shape>();
  lightsVersion = 0;
  allLights(): LightSpec[] { const out: LightSpec[] = []; for (const it of this.items.values()) {
      const t = it.lt; if (!t) continue; const c = Math.cos(t.a); const sn = Math.sin(t.a);
      for (const l of t.s) out.push({ ...l, x: t.x + l.x * c - l.y * sn, y: t.y + l.x * sn + l.y * c, z: l.z + (t.dz ?? 0), pz: (l.pz ?? 0.09) + (t.dz ?? 0) });
    }
    return out; }
  private queue = new Set<string>();
  /** Очередь, упорядоченная по расстоянию до камеры: сортируется при изменении очереди, а не в каждом кадре. */
  private sorted: string[] = [];
  private sortedPos = 0;
  private queueVersion = 0;
  private sortedVersion = -1;
  private sortedFocus: Focus3D = { x: 0, y: 0, distance: 1000 };
  private cullDirty = false;
  private lastTreeUpdate = 0;
  private enqueue(id: string): void { if (!this.queue.has(id)) { this.queue.add(id); this.queueVersion++; } }
  private tracker = new ForestTracker();
  private pendingForests = new Set<string>();
  /** Леса за пределом видимости деревьев: расчёт откладывается, пока камера не приблизится. */
  private deferred = new Map<string, { x: number; y: number; radius: number }>();
  private failures = 0;
  /** Расчёты лесов, идущие порциями по кадрам. */
  private jobs = new Map<string, Generator<void, TreeSpot[]>>();
  private focus: Focus3D = { x: 0, y: 0, distance: 1000 };
  private treeFocus: Focus3D | null = null;
  private treesDirty = true;
  private unsubscribe: () => void;
  /** Высота эстакад: точечные предметы (машины, знаки, фонари) встают на полотно моста. */
  decks: import('@/modules/linear/elevation').DeckIndex | null = null;
  onChange: () => void = () => {};

  constructor(private model: CityModel, private anisotropy: number) {
    this.materials = createFacadeMaterials(anisotropy);
    this.holeMaterial.stencilWrite = true;
    this.holeMaterial.stencilRef = HOLE_STENCIL;
    this.holeMaterial.stencilFunc = THREE.AlwaysStencilFunc;
    this.holeMaterial.stencilZPass = THREE.ReplaceStencilOp;
    this.holeMaterial.stencilZFail = THREE.ReplaceStencilOp;
    this.trees = new TreeInstances(anisotropy);
    this.group.add(this.trees.group);
    this.rebuildAll();
    this.unsubscribe = model.subscribe((e) => {
      if (e.type !== 'changed') this.rebuildAll();
      else {
        // изменилась дорога — предметы на мосту поднимаются или опускаются вместе с полотном
        if (this.decks && e.ids.some((id) => this.model.get(id)?.kind === 'road')) this.relift();
        for (const id of e.ids) {
          const o = this.model.get(id);
          if (!o || o.kind !== 'feature' || !this.model.isVisible(o)) { this.remove(id); this.queue.delete(id); }
          else if (o.type !== 'forest') { if (this.items.has(id)) this.apply(o); else this.enqueue(id); }
        }
        // леса пересчитываются после окончания правки: во время перетаскивания соседей это лишняя работа
        const affected = this.tracker.affected(this.model, e.ids);
        for (const id of affected) {
          if (e.preview && !e.ids.includes(id)) this.pendingForests.add(id);
          else this.enqueue(id);
        }
        if (!e.preview) { for (const id of this.pendingForests) this.enqueue(id); this.pendingForests.clear(); }
      }
      this.onChange();
    });
    // модель загрузилась — объекты с ней строятся заново вместо временного объёма
    const off = onModelsChanged(() => {
      for (const o of this.model.visibleKind('feature')) if (o.kind === 'feature' && isModelType(o.type)) this.enqueue(o.id);
      this.onChange();
    });
    const unsubscribe = this.unsubscribe;
    this.unsubscribe = () => { off(); unsubscribe(); };
  }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.queue.clear();
    this.pendingForests.clear();
    this.deferred.clear();
    this.jobs.clear();
    this.tracker.reset(this.model);
    for (const o of this.model.visibleKind('feature')) this.enqueue(o.id);
  }

  /** Лес за пределом видимости деревьев: его расчёт можно отложить. */
  private farForest(o: FeatureObject): { x: number; y: number; radius: number } | null {
    if (o.type !== 'forest') return null;
    const bb = featureBounds(o);
    const x = (bb.minX + bb.maxX) / 2; const y = (bb.minY + bb.maxY) / 2; const radius = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) / 2;
    const far = treeRadii(this.focus.distance).far;
    return Math.hypot(x - this.focus.x, y - this.focus.y) - radius > far * 1.6 ? { x, y, radius } : null;
  }

  /** Строит очередную порцию объектов (ближние — первыми) и обновляет деревья. true — сцена изменилась. */
  step(): boolean {
    let changed = false;
    if (this.queue.size > 0) {
      const start = performance.now();
      const f = this.focus;
      const moved = Math.hypot(this.sortedFocus.x - f.x, this.sortedFocus.y - f.y) > Math.max(200, f.distance * 0.5);
      if (this.sortedVersion !== this.queueVersion || this.sortedPos >= this.sorted.length || moved) {
        // порядок «ближние первыми» считается один раз на изменение очереди, а не в каждом кадре
        const dist = (id: string): number => {
          const o = this.model.get(id);
          return o && o.kind === 'feature' ? Math.hypot(o.points[0].x - f.x, o.points[0].y - f.y) : 0;
        };
        const ids = [...this.queue];
        if (ids.length > 1) {
          const d = new Map<string, number>(); for (const id of ids) d.set(id, dist(id));
          ids.sort((x, y) => d.get(x)! - d.get(y)!);
        }
        this.sorted = ids; this.sortedPos = 0; this.sortedVersion = this.queueVersion; this.sortedFocus = { ...f };
      }
      let n = 0;
      while (this.sortedPos < this.sorted.length) {
        if ((++n & 15) === 0 && performance.now() - start > BUDGET_MS) break;
        const id = this.sorted[this.sortedPos++];
        if (!this.queue.has(id)) continue;
        this.queue.delete(id);
        try {
          const o = this.model.get(id);
          if (o && o.kind === 'feature' && this.model.isVisible(o)) {
            const far = this.farForest(o);
            if (far) { this.deferred.set(id, far); continue; }
            this.deferred.delete(id);
            this.apply(o);
          } else { this.deferred.delete(id); this.remove(id); }
        } catch (e) {
          // один сбойный объект не должен останавливать остальные и отрисовку
          this.report('apply', e);
          this.deferred.delete(id);
          this.remove(id);
        }
        changed = true;
      }
    }
    if (this.cullDirty) { this.cullDirty = false; this.cull(); }
    if (this.jobs.size > 0) {
      // леса считаются порциями: по кадру тратится не больше нескольких миллисекунд
      const start = performance.now();
      for (const [id, job] of this.jobs) {
        if (performance.now() - start > 5) break;
        try {
          const r = job.next();
          if (r.done) {
            this.jobs.delete(id);
            const it = this.items.get(id);
            if (it) { it.trees = r.value; this.treesDirty = true; }
          }
        } catch (e) { this.report('forest', e); this.jobs.delete(id); }
      }
      changed = true;
    }
    // пока очередь строится, деревья обновляются не чаще четырёх раз в секунду: иначе каждый кадр пересчитывались бы все деревья
    const now = performance.now();
    if (this.treesDirty && ((this.queue.size === 0 && this.jobs.size === 0) || now - this.lastTreeUpdate > 250)) {
      this.lastTreeUpdate = now;
      this.treesDirty = false;
      this.treeFocus = { ...this.focus };
      // леса, к которым подошла камера, достраиваются
      const near = treeRadii(this.focus.distance).far * 1.6;
      for (const [id, d] of this.deferred) if (Math.hypot(d.x - this.focus.x, d.y - this.focus.y) - d.radius <= near) { this.deferred.delete(id); this.enqueue(id); }
      try {
        // деревья объектов за пределом видимости в расстановку не передаются
        const far = treeRadii(this.focus.distance).far;
        const all: TreeInstance[] = [];
        for (const it of this.items.values()) {
          if (it.trees.length === 0) continue;
          if (Math.hypot(it.x - this.focus.x, it.y - this.focus.y) - it.radius > far) continue;
          for (const t of it.trees) all.push(t);
        }
        this.trees.update(all, this.focus);
      } catch (e) {
        this.report('trees', e);
      }
      changed = true;
    }
    return changed;
  }

  private report(where: string, e: unknown): void {
    if (this.failures++ < 5) console.error(`URBANIST: ошибка при построении деревьев и объектов (${where})`, e);
  }

  groupOf(id: string): THREE.Group | null { return this.items.get(id)?.group ?? null; }
  /** Возвращает машины на места из конструктора. */
  resetCars(): void {
    for (const o of this.model.visibleKind('feature')) if (o.kind === 'feature' && o.type === 'modelCar') this.apply(o);
  }
  /** Стволы деревьев рядом (кусты проезжаются насквозь). */
  treesNear(x: number, y: number, r: number): Array<{ x: number; y: number; r: number }> {
    const out: Array<{ x: number; y: number; r: number }> = [];
    for (const it of this.items.values()) {
      if (it.trees.length === 0 || Math.hypot(it.x - x, it.y - y) > it.radius + r + 5) continue;
      for (const t of it.trees) if (t.species !== 'bush' && Math.abs(t.x - x) < r && Math.abs(t.y - y) < r) out.push({ x: t.x, y: t.y, r: Math.min(0.45, 0.1 + t.height * 0.012) });
    }
    return out;
  }

  setFocus(f: Focus3D): void {
    if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || !Number.isFinite(f.distance)) return;
    this.focus = f;
    const p = this.treeFocus;
    if (!p || Math.hypot(p.x - f.x, p.y - f.y) > Math.max(25, f.distance * 0.1) || Math.abs(p.distance - f.distance) > p.distance * 0.12) this.treesDirty = true;
    this.cull();
  }

  photo = false;

  /** Мелкие предметы вдали не видны и не рисуются. */
  private cull(): void {
    for (const it of this.items.values()) {
      if (!it.group) continue;
      const d = Math.max(0, Math.hypot(it.x - this.focus.x, it.y - this.focus.y) - it.radius) + this.focus.distance;
      it.group.visible = this.photo || d < Math.max(2600, it.size * 450);
    }
  }

  private key(o: FeatureObject): string {
    const params = `${o.type}|${o.variant}|${o.length}|${o.width}|${o.height}|${o.color}|${o.accent}|${o.roof}|${o.blank}|${o.sign}|${o.adImage.length}:${o.adImage.slice(-24)}:${o.adZoom},${o.adX},${o.adY}|${[o.adImage2, o.adImage3, o.adImage4].map((s) => `${s.length}:${s.slice(-16)}`).join(',')}|${o.adFits}|${o.caption}|${o.welcome}|${o.bye}|${o.menu}|${o.street}|${o.houseNo}|${o.plate}|${o.banner}|${o.spacing}|${o.beach}|${o.signLight}|${o.signLightColor}|${o.density}|${o.tiers}|${o.seed % 12}`;
    // точечные предметы с одинаковыми параметрами делят геометрию
    return shapeOf(o) === 'point' && o.type !== 'tree' ? params : `${o.id}|${params}|${o.spacing}|${o.density}|${o.beach}|${o.tiers}|${o.curved}|${o.seed}|${o.points.map((p) => `${p.x},${p.y}`).join(';')}`;
  }

  /** Одиночное дерево: без группы, геометрии и подписей, просто запись для общих инстансов. */
  private applyTree(o: FeatureObject): void {
    if (this.items.has(o.id)) this.remove(o.id);
    const p = o.points[0];
    const tree: TreeInstance = { species: o.variant, x: p.x, y: p.y, z: 0, height: o.height, crown: o.length, rot: (o.seed % 628) / 100 + (o.rotation * Math.PI) / 180, tone: ((o.seed >> 8) % 100) / 100 };
    this.items.set(o.id, { key: '\u0000tree', group: null, trees: [tree], extra: [], x: p.x, y: p.y, radius: o.length / 2, size: 1 });
    this.treesDirty = true;
  }

  private apply(o: FeatureObject): void {
    if ((o.type as string) === 'tree') { this.applyTree(o); return; }
    const isForest = o.type === 'forest';
    const origin = originOf(o);
    const key = isForest ? `forest|${o.id}` : this.key(o) + (isModelType(o.type) && modelLoaded(o.variant) ? '|model' : '');
    let item = this.items.get(o.id);
    // пересчитываемый лес сохраняет прежние деревья, пока не готов новый расчёт: без мигания
    const keep = isForest && item ? item.trees : [];
    if (!item || item.key !== key || isForest) {
      if (item) this.remove(o.id);
      let shape = this.shapes.get(key);
      if (!shape) {
        shape = isForest ? { parts: [], wires: null, trees: [], signs: null, lights: [], users: 0 } : toShape(buildFeature(shapeOf(o) === 'point' ? { ...o, seed: o.type === 'tree' ? o.seed : o.seed % 12 } : o), this.anisotropy);
        this.shapes.set(key, shape);
      }
      shape.users++;
      const group = new THREE.Group();
      const models = isModelType(o.type) ? modelMeshes(o) : null;
      if (models) group.add(...models);
      for (const p of models ? [] : shape.parts) {
        const baseMat = this.materials.get(p.key);
        const tab = specOf(o.type).tab as string;
        const dark = !(['residential', 'public', 'trade'].includes(tab)) || (/^(zone|ref)/.test(o.type) && o.type !== 'refSeries' && !o.variant.endsWith('-live'));
        const mesh = new THREE.Mesh(p.geometry, dark ? this.noGlow(baseMat) : baseMat);
        if (p.key === 'shadow') mesh.renderOrder = 1;
        if (o.type === 'parkingMark') { mesh.material = this.markMaterial; mesh.renderOrder = 40; }
        group.add(mesh);
      }
      if (shape.wires) group.add(new THREE.LineSegments(shape.wires, this.wireMaterial));
      // сетки надписей общие у одинаковых объектов, поэтому для каждого создаётся своя копия-ссылка
      if (shape.signs) for (const m of shape.signs.meshes) group.add(m.clone());
      const extra: THREE.BufferGeometry[] = [];
      if (o.type === 'quarry') {
        const hole = this.holeGeometry(o);
        extra.push(hole);
        const mask = new THREE.Mesh(hole, this.holeMaterial);
        mask.renderOrder = -20;
        group.add(mask);
      }
      this.group.add(group);
      item = { key, group, trees: [], extra, x: 0, y: 0, radius: 0, size: 1 };
      this.items.set(o.id, item);
    }
    const shape = this.shapes.get(key)!;
    const point = shapeOf(o) === 'point';
    item.group!.position.set(origin.x, origin.y, point ? (this.decks?.at(origin.x, origin.y) ?? 0) + (o.type === 'modelCar' ? 0.07 : 0) : 0);
    item.group!.rotation.set(0, 0, point ? (o.rotation * Math.PI) / 180 : 0);
    if (shape.lights.length > 0 || item.lt) {
      item.lt = shape.lights.length > 0 ? { s: shape.lights, x: origin.x, y: origin.y, a: item.group!.rotation.z, dz: item.group!.position.z } : undefined;
      this.lightsVersion++;
    }
    if (isForest) this.jobs.set(o.id, forestTreesJob(this.model, o));
    const trees = isForest
      ? keep
      : shape.trees.map((t) => {
        // деревья внутри повёрнутого точечного объекта (участок) поворачиваются вместе с ним
        const a = o.type !== 'tree' && shapeOf(o) === 'point' ? (o.rotation * Math.PI) / 180 : 0;
        const c = Math.cos(a); const sn = Math.sin(a);
        return { ...t, x: origin.x + t.x * c - t.y * sn, y: origin.y + t.x * sn + t.y * c, rot: t.rot + (o.type === 'tree' ? (o.rotation * Math.PI) / 180 : 0) };
      });
    if (trees.length > 0 || item.trees.length > 0) this.treesDirty = true;
    item.trees = trees;
    const b = featureBounds(o);
    item.x = (b.minX + b.maxX) / 2;
    item.y = (b.minY + b.maxY) / 2;
    item.radius = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2;
    item.size = Math.max(o.type === 'lake' || o.type === 'river' || o.type === 'quarry' || !point ? item.radius : Math.max(o.length, o.height), 4);
    this.cullDirty = true;
  }

  private holeGeometry(o: FeatureObject): THREE.BufferGeometry {
    const origin = originOf(o);
    const ring = ccwRing(quarryPlan(o).rim).map((p) => ({ x: p.x - origin.x, y: p.y - origin.y }));
    const pos: number[] = [];
    for (const tri of earClip(ring)) for (const i of tri) pos.push(ring[i].x, ring[i].y, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    return g;
  }

  private remove(id: string): void {
    this.deferred.delete(id);
    this.jobs.delete(id);
    const it = this.items.get(id);
    if (!it) return;
    if (it.group) this.group.remove(it.group);
    if (it.lt) this.lightsVersion++;
    for (const g of it.extra) g.dispose();
    if (it.trees.length > 0) this.treesDirty = true;
    this.items.delete(id);
    const shape = this.shapes.get(it.key);
    if (shape && --shape.users <= 0) {
      for (const p of shape.parts) p.geometry.dispose();
      shape.wires?.dispose();
      shape.signs?.dispose();
      this.shapes.delete(it.key);
    }
  }

  /** Пересчитывает высоту точечных предметов после правки дорог. */
  private relift(): void {
    if (!this.decks) return;
    for (const [id, it] of this.items) {
      const o = this.model.get(id);
      if (!o || o.kind !== 'feature' || shapeOf(o) !== 'point' || !it.group) continue;
      const z = this.decks.at(o.points[0].x, o.points[0].y) ?? 0;
      if (it.group.position.z !== z && !it.group.userData.wheels) { it.group.position.z = z; if (it.lt) it.lt.dz = z; this.lightsVersion++; }
    }
  }

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.items.keys()]) this.remove(id);
    this.trees.destroy();
    this.materials.dispose();
    this.wireMaterial.dispose();
    this.holeMaterial.dispose();
  }
}
