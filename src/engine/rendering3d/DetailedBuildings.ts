import * as THREE from 'three';
import { variantOf } from '@/modules/buildings/facade';
import type { CityModel } from '@/modules/city/model';
import type { BuildingObject } from '@/types/objects';
import { buildGeometry, geometryKey } from './facade/buildGeometry';
import { createFacadeMaterials, type FacadeMaterials } from './facade/textures';
import type { MaterialKey } from './facade/MeshBuilder';

/** Предел подробных зданий и вершин: остальные здания остаются простыми объёмами. */
const DESKTOP_LIMITS = { buildings: 600, vertices: 6_000_000 };
/** На телефонах и планшетах (в том числе в Telegram) пределы ниже. */
const TOUCH_LIMITS = { buildings: 200, vertices: 2_000_000 };
const limits = (): typeof DESKTOP_LIMITS =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? TOUCH_LIMITS : DESKTOP_LIMITS;
/** Дальше этого расстояния камеры окна неразличимы — подробности не строятся. */
export const DETAIL_DISTANCE = 3500;
/** Сколько миллисекунд за кадр можно тратить на построение геометрии. */
const BUDGET_MS = 10;

interface Shape { parts: Array<{ key: MaterialKey; geometry: THREE.BufferGeometry }>; vertices: number; users: number }
interface Entry { key: string; group: THREE.Group }

export interface Focus { x: number; y: number; distance: number }

/**
 * Подробные фасады ближних зданий. Геометрия общая для одинаковых зданий, строится порциями по кадрам,
 * поэтому большой город не «замораживает» интерфейс.
 */
export class DetailedBuildings {
  readonly group = new THREE.Group();
  private materials: FacadeMaterials;
  private shapes = new Map<string, Shape>();
  private entries = new Map<string, Entry>();
  private queue: string[] = [];
  private wanted: string[] = [];
  private focus: Focus | null = null;
  private readonly limit = limits();

  constructor(private model: CityModel, anisotropy: number, private onVisibility: (id: string, detailed: boolean) => void) {
    this.materials = createFacadeMaterials(anisotropy);
  }

  private photo = false;
  /** Фоторежим: подробные фасады и на дальних домах. */
  setPhoto(on: boolean): void { this.photo = on; this.focus = null; }

  get pending(): boolean { return this.queue.length > 0; }

  /** Пересчитывает набор подробных зданий, если камера заметно сместилась. */
  setFocus(f: Focus): void {
    const p = this.focus;
    if (p && Math.hypot(p.x - f.x, p.y - f.y) < f.distance * 0.08 && Math.abs(p.distance - f.distance) < p.distance * 0.12) return;
    this.focus = f;
    this.select();
  }

  private select(): void {
    const f = this.focus;
    if (!f) return;
    const wanted: Array<[number, string]> = [];
    if (f.distance <= DETAIL_DISTANCE) {
      const radius = this.photo ? Infinity : Math.max(600, f.distance * 3.5);
      for (const o of this.model.visibleKind('building') as BuildingObject[]) {
        const d = Math.hypot(o.center.x - f.x, o.center.y - f.y) - Math.max(o.length, o.width) / 2;
        if (d <= radius) wanted.push([d, o.id]);
      }
      wanted.sort((a, b) => a[0] - b[0]);
    }
    this.wanted = wanted.slice(0, this.limit.buildings * (this.photo ? 4 : 1)).map((w) => w[1]);
    const keep = new Set(this.wanted);
    for (const id of [...this.entries.keys()]) if (!keep.has(id)) this.remove(id);
    this.queue = this.wanted.filter((id) => !this.entries.has(id));
  }

  /** Все здания заменены (загрузка проекта, слои, временная шкала). */
  reset(): void {
    for (const id of [...this.entries.keys()]) this.remove(id);
    this.queue = [];
    this.select();
  }

  /** Изменённые здания перестраиваются сразу, чтобы правка была видна без мигания. */
  sync(ids: string[]): void {
    let added = false;
    for (const id of ids) {
      const o = this.model.getBuilding(id);
      if (!o || !this.model.isVisible(o)) { this.remove(id); continue; }
      if (this.entries.has(id)) this.apply(o);
      else added = true;
    }
    if (added) this.select();
  }

  /** Строит очередную порцию. true — сцена изменилась. */
  step(): boolean {
    if (this.queue.length === 0) return false;
    const start = performance.now();
    let changed = false;
    let vertices = this.totalVertices();
    while (this.queue.length > 0 && performance.now() - start < BUDGET_MS) {
      if (vertices >= this.limit.vertices * (this.photo ? 2.5 : 1)) { this.queue = []; break; }
      const id = this.queue.shift()!;
      const o = this.model.getBuilding(id);
      if (!o || !this.model.isVisible(o) || this.entries.has(id)) continue;
      vertices += this.apply(o);
      changed = true;
    }
    return changed;
  }

  private totalVertices(): number {
    let n = 0;
    for (const e of this.entries.values()) n += this.shapes.get(e.key)?.vertices ?? 0;
    return n;
  }

  private shape(o: BuildingObject, key: string, variant: number): Shape {
    let s = this.shapes.get(key);
    if (s) return s;
    const mesh = buildGeometry(o, variant);
    const parts: Shape['parts'] = [];
    for (const [k, b] of mesh.buckets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.computeBoundingSphere();
      parts.push({ key: k, geometry: g });
    }
    s = { parts, vertices: mesh.vertexCount, users: 0 };
    this.shapes.set(key, s);
    return s;
  }

  /** Создаёт или обновляет подробное здание; возвращает число добавленных вершин. */
  private apply(o: BuildingObject): number {
    const variant = variantOf(o.id);
    const key = geometryKey(o, variant);
    let e = this.entries.get(o.id);
    let added = 0;
    if (!e || e.key !== key) {
      const shape = this.shape(o, key, variant);
      shape.users++;
      added = shape.vertices;
      const group = e?.group ?? new THREE.Group();
      if (e) { group.clear(); this.release(e.key); }
      for (const p of shape.parts) {
        const m = new THREE.Mesh(p.geometry, this.materials.get(p.key));
        if (p.key === 'shadow') m.renderOrder = 1;
        group.add(m);
      }
      if (!e) this.group.add(group);
      e = { key, group };
      this.entries.set(o.id, e);
    }
    e.group.position.set(o.center.x, o.center.y, 0);
    e.group.rotation.set(0, 0, (o.rotation * Math.PI) / 180);
    this.onVisibility(o.id, true);
    return added;
  }

  private release(key: string): void {
    const s = this.shapes.get(key);
    if (!s || --s.users > 0) return;
    for (const p of s.parts) p.geometry.dispose();
    this.shapes.delete(key);
  }

  private remove(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.group.remove(e.group);
    this.entries.delete(id);
    this.release(e.key);
    this.onVisibility(id, false);
  }

  destroy(): void {
    for (const id of [...this.entries.keys()]) this.remove(id);
    this.materials.dispose();
  }
}
