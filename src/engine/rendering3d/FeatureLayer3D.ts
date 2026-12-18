/**
 * Объекты окружения в 3D. Каждый объект — своя группа сеток (одинаковые предметы делят геометрию),
 * все деревья — общие инстансы, провода — тонкие линии, карьеры «прорезают» землю через трафарет.
 */
import * as THREE from 'three';
import type { CityModel } from '@/modules/city/model';
import { featureBounds, shapeOf } from '@/modules/features/feature';
import { specOf } from '@/modules/features/catalog';
import { nightPatch, nightReady } from './Atmosphere';
import { forestTreeBatches, ForestTracker } from '@/modules/features/scatter';
import type { FeatureObject } from '@/types/objects';
import { createFacadeMaterials, type FacadeMaterials } from './facade/textures';
import type { MaterialKey } from './facade/MeshBuilder';
import { buildFeature, originOf } from './features/build';
import { ccwRing, earClip, type FeatureScene, type LightSpec, type TreeInstance } from './features/kit';
import { quarryPlan } from './features/nature';
import { TreeInstances } from './features/TreeInstances';
import { buildSigns, type SignMeshes } from './signs';

/** Сколько миллисекунд за кадр можно тратить на построение геометрии. */
const BUDGET_MS = 12;
/** Значение трафарета: «здесь яма, землю не рисовать». */
export const HOLE_STENCIL = 1;

interface Shape { parts: Array<{ key: MaterialKey; geometry: THREE.BufferGeometry }>; wires: THREE.BufferGeometry | null; trees: TreeInstance[]; signs: SignMeshes | null; lights: LightSpec[]; users: number }
interface Item { lt?: { s: LightSpec[]; x: number; y: number; a: number }; key: string; group: THREE.Group; trees: TreeInstance[]; treeJob?: Generator<import('@/modules/features/scatter').TreeSpot[], void, unknown>; extra: THREE.BufferGeometry[]; x: number; y: number; radius: number; size: number }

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
      for (const l of t.s) out.push({ ...l, x: t.x + l.x * c - l.y * sn, y: t.y + l.x * sn + l.y * c });
    }
    return out; }
  private queue = new Set<string>();
  private tracker = new ForestTracker();
  private pendingForests = new Set<string>();
  private focus: Focus3D = { x: 0, y: 0, distance: 1000 };
  private treeFocus: Focus3D | null = null;
  private treesDirty = true;
  private unsubscribe: () => void;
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
        for (const id of e.ids) {
          const o = this.model.get(id);
          if (!o || o.kind !== 'feature' || !this.model.isVisible(o)) { this.remove(id); this.queue.delete(id); }
          else if (o.type !== 'forest') { if (this.items.has(id)) this.apply(o); else this.queue.add(id); }
        }
        // леса пересчитываются после окончания правки: во время перетаскивания соседей это лишняя работа
        const affected = this.tracker.affected(this.model, e.ids);
        for (const id of affected) {
          if (e.preview && !e.ids.includes(id)) this.pendingForests.add(id);
          else this.queue.add(id);
        }
        if (!e.preview) { for (const id of this.pendingForests) this.queue.add(id); this.pendingForests.clear(); }
      }
      this.onChange();
    });
  }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.queue.clear();
    this.pendingForests.clear();
    this.tracker.reset(this.model);
    for (const o of this.model.visibleKind('feature')) this.queue.add(o.id);
  }

  /** Строит очередную порцию объектов (ближние — первыми) и обновляет деревья. true — сцена изменилась. */
  step(): boolean {
    let changed = false;
    if (this.queue.size > 0) {
      const start = performance.now();
      const dist = (id: string): number => {
        const o = this.model.get(id);
        return o && o.kind === 'feature' ? Math.hypot(o.points[0].x - this.focus.x, o.points[0].y - this.focus.y) : 0;
      };
      const order = this.queue.size > 1 ? [...this.queue].sort((a, b) => dist(a) - dist(b)) : [...this.queue];
      for (const id of order) {
        if (performance.now() - start > BUDGET_MS) break;
        this.queue.delete(id);
        const o = this.model.get(id);
        if (o && o.kind === 'feature' && this.model.isVisible(o)) this.apply(o); else this.remove(id);
        changed = true;
      }
    }
    // Генерация каждого леса продолжается порциями. Даже очень большой полигон не занимает
    // главный поток одним синхронным циклом.
    const treeStart = performance.now();
    let treeBatches = 0;
    for (const it of this.items.values()) {
      if (!it.treeJob || treeBatches >= 2 || performance.now() - treeStart > BUDGET_MS) continue;
      const next = it.treeJob.next();
      treeBatches++;
      if (next.done) it.treeJob = undefined;
      else if (next.value.length > 0) {
        it.trees.push(...next.value);
        this.treesDirty = true;
      }
    }
    if (this.treesDirty) {
      this.treesDirty = false;
      this.treeFocus = { ...this.focus };
      const all: TreeInstance[] = [];
      for (const it of this.items.values()) for (const t of it.trees) all.push(t);
      this.trees.update(all, this.focus);
      changed = true;
    }
    return changed;
  }

  setFocus(f: Focus3D): void {
    this.focus = f;
    const p = this.treeFocus;
    if (!p || Math.hypot(p.x - f.x, p.y - f.y) > Math.max(25, f.distance * 0.1) || Math.abs(p.distance - f.distance) > p.distance * 0.12) this.treesDirty = true;
    this.cull();
  }

  /** Мелкие предметы вдали не видны и не рисуются. */
  private cull(): void {
    for (const it of this.items.values()) {
      const d = Math.max(0, Math.hypot(it.x - this.focus.x, it.y - this.focus.y) - it.radius) + this.focus.distance;
      it.group.visible = d < Math.max(1800, it.size * 300);
    }
  }

  private key(o: FeatureObject): string {
    const params = `${o.type}|${o.variant}|${o.length}|${o.width}|${o.height}|${o.color}|${o.accent}|${o.roof}|${o.blank}|${o.sign}|${o.adImage.length}:${o.adImage.slice(-24)}:${o.adZoom},${o.adX},${o.adY}|${o.signLight}|${o.signLightColor}|${o.density}|${o.tiers}|${o.seed % 12}`;
    // точечные предметы с одинаковыми параметрами делят геометрию
    return shapeOf(o) === 'point' && o.type !== 'tree' ? params : `${o.id}|${params}|${o.spacing}|${o.density}|${o.beach}|${o.tiers}|${o.curved}|${o.seed}|${o.points.map((p) => `${p.x},${p.y}`).join(';')}`;
  }

  private apply(o: FeatureObject): void {
    const isForest = o.type === 'forest';
    const origin = originOf(o);
    const key = isForest ? `forest|${o.id}` : this.key(o);
    let item = this.items.get(o.id);
    if (!item || item.key !== key || isForest) {
      if (item) this.remove(o.id);
      let shape = this.shapes.get(key);
      if (!shape) {
        shape = isForest ? { parts: [], wires: null, trees: [], signs: null, lights: [], users: 0 } : toShape(buildFeature(shapeOf(o) === 'point' ? { ...o, seed: o.type === 'tree' ? o.seed : o.seed % 12 } : o), this.anisotropy);
        this.shapes.set(key, shape);
      }
      shape.users++;
      const group = new THREE.Group();
      for (const p of shape.parts) {
        const baseMat = this.materials.get(p.key);
        const tab = specOf(o.type).tab as string;
        const dark = !(['residential', 'public', 'trade'].includes(tab)) || (o.type.startsWith('zone') && !o.variant.endsWith('-live'));
        const mesh = new THREE.Mesh(p.geometry, dark ? this.noGlow(baseMat) : baseMat);
        if (p.key === 'shadow') mesh.renderOrder = 1;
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
    item.group.position.set(origin.x, origin.y, 0);
    item.group.rotation.set(0, 0, point ? (o.rotation * Math.PI) / 180 : 0);
    if (shape.lights.length > 0 || item.lt) {
      item.lt = shape.lights.length > 0 ? { s: shape.lights, x: origin.x, y: origin.y, a: item.group.rotation.z } : undefined;
      this.lightsVersion++;
    }
    if (isForest) {
      // Не генерируем весь лес внутри apply(): генерация продолжится небольшими порциями в step().
      item.trees = [];
      item.treeJob = forestTreeBatches(this.model, o);
      this.treesDirty = true;
    } else {
      item.treeJob = undefined;
      const trees = shape.trees.map((t) => {
        // деревья внутри повёрнутого точечного объекта (участок) поворачиваются вместе с ним
        const a = o.type !== 'tree' && shapeOf(o) === 'point' ? (o.rotation * Math.PI) / 180 : 0;
        const c = Math.cos(a); const sn = Math.sin(a);
        return { ...t, x: origin.x + t.x * c - t.y * sn, y: origin.y + t.x * sn + t.y * c, rot: t.rot + (o.type === 'tree' ? (o.rotation * Math.PI) / 180 : 0) };
      });
      if (trees.length > 0 || item.trees.length > 0) this.treesDirty = true;
      item.trees = trees;
    }
    const b = featureBounds(o);
    item.x = (b.minX + b.maxX) / 2;
    item.y = (b.minY + b.maxY) / 2;
    item.radius = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2;
    item.size = Math.max(o.type === 'lake' || o.type === 'river' || o.type === 'quarry' || !point ? item.radius : Math.max(o.length, o.height), 4);
    this.cull();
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
    const it = this.items.get(id);
    if (!it) return;
    this.group.remove(it.group);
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

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.items.keys()]) this.remove(id);
    this.trees.destroy();
    this.materials.dispose();
    this.wireMaterial.dispose();
    this.holeMaterial.dispose();
  }
}
