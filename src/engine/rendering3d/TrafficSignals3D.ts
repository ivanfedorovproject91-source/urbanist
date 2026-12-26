/**
 * Горящие огни светофоров: поверх неподвижного корпуса (features/roadgear) включаются и выключаются линзы
 * по циклу, заданному в modules/features/traffic. Состояние считается по часам, поэтому все светофоры
 * с одинаковыми настройками работают согласованно, а «сдвиг цикла» даёт зелёную волну.
 */
import * as THREE from 'three';
import type { CityModel } from '@/modules/city/model';
import { carState, isLit, pedState } from '@/modules/features/traffic';
import type { FeatureObject } from '@/types/objects';
import { lensSpots, type Lens } from './features/signalLayout';

const COLORS: Record<Lens['kind'], number> = { r: 0xff2a1a, y: 0xffc21a, g: 0x25e866, stop: 0xff2a1a, walk: 0x3dff8a };
const geom = new THREE.CircleGeometry(1, 14);

interface Lit { mesh: THREE.Mesh; halo: THREE.Mesh; lens: Lens; on: boolean }
interface Item { group: THREE.Group; lits: Lit[]; o: FeatureObject }

export class TrafficSignals3D {
  readonly group = new THREE.Group();
  private items = new Map<string, Item>();
  private mats = new Map<number, { core: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial }>();
  private unsub: () => void;
  onChange: () => void = () => {};

  constructor(private readonly model: CityModel) {
    this.rebuildAll();
    this.unsub = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuildAll();
      else for (const id of e.ids) this.rebuild(id);
    });
  }

  get count(): number { return this.items.size; }

  private material(color: number): { core: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial } {
    let m = this.mats.get(color);
    if (!m) {
      m = {
        core: new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }),
        halo: new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      };
      this.mats.set(color, m);
    }
    return m;
  }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.drop(id);
    for (const o of this.model.visibleKind('feature')) if (o.kind === 'feature' && o.type === 'trafficLight') this.make(o);
    this.onChange();
  }

  private rebuild(id: string): void {
    this.drop(id);
    const o = this.model.get(id);
    if (o && o.kind === 'feature' && o.type === 'trafficLight' && o.deletedAt === null && this.model.isVisible(o)) this.make(o);
    this.onChange();
  }

  private drop(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    this.group.remove(it.group);
    this.items.delete(id);
  }

  private make(o: FeatureObject): void {
    const group = new THREE.Group();
    group.position.set(o.points[0].x, o.points[0].y, 0);
    group.rotation.z = (o.rotation * Math.PI) / 180;
    const lits: Lit[] = [];
    const up = new THREE.Vector3(0, 0, 1);
    for (const lens of lensSpots(o).lenses) {
      const dir = new THREE.Vector3(Math.cos(lens.face), Math.sin(lens.face), 0);
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
      const mats = this.material(COLORS[lens.kind]);
      const mesh = new THREE.Mesh(geom, mats.core);
      mesh.scale.set(lens.r * 0.92, lens.r * 0.92, 1);
      mesh.position.set(lens.x + dir.x * 0.006, lens.y + dir.y * 0.006, lens.z);
      mesh.quaternion.copy(q);
      const halo = new THREE.Mesh(geom, mats.halo);
      halo.scale.set(lens.r * 2.6, lens.r * 2.6, 1);
      halo.position.set(lens.x + dir.x * 0.03, lens.y + dir.y * 0.03, lens.z);
      halo.quaternion.copy(q);
      mesh.visible = false; halo.visible = false;
      mesh.frustumCulled = false; halo.frustumCulled = false;
      group.add(mesh, halo);
      lits.push({ mesh, halo, lens, on: false });
    }
    this.group.add(group);
    this.items.set(o.id, { group, lits, o });
  }

  /** Обновляет огни по времени t (секунды). Возвращает true, если какой-то огонь переключился. */
  update(t: number): boolean {
    let changed = false;
    for (const it of this.items.values()) {
      const o = it.o;
      const car = [carState(o, 0, t), carState(o, 1, t)];
      const ped = [pedState(o, 0, t), pedState(o, 1, t)];
      for (const l of it.lits) {
        let on: boolean;
        if (l.lens.kind === 'stop') on = ped[l.lens.axis] === 'stop';
        else if (l.lens.kind === 'walk') on = ped[l.lens.axis] === 'walk';
        else on = isLit.car(car[l.lens.axis])[l.lens.kind];
        if (on !== l.on) { l.on = on; l.mesh.visible = on; l.halo.visible = on; changed = true; }
      }
    }
    return changed;
  }

  destroy(): void {
    this.unsub();
    for (const m of this.mats.values()) { m.core.dispose(); m.halo.dispose(); }
  }
}
