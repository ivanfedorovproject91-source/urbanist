import * as THREE from 'three';
import { totalHeight } from '@/modules/buildings/building';
import type { CityModel } from '@/modules/city/model';
import type { BuildingObject } from '@/types/objects';

const INITIAL_CAPACITY = 256;

/**
 * Все здания — один InstancedMesh (один вызов отрисовки): единичный параллелепипед
 * масштабируется по (длина, ширина, высота) и поворачивается по объекту модели.
 * Высота = этажи × высота этажа, поэтому изменение этажности перестраивает здание сразу.
 * Обновляются только изменённые экземпляры; удаление — перенос последнего экземпляра на место удалённого.
 */
export class InstancedBuildings {
  readonly group = new THREE.Group();
  private geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5); // основание на z = 0
  private material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  private mesh: THREE.InstancedMesh;
  private capacity = INITIAL_CAPACITY;
  private ids: string[] = [];
  private slot = new Map<string, number>();
  private unsubscribe: () => void;
  private tmpM = new THREE.Matrix4();
  private tmpP = new THREE.Vector3();
  private tmpS = new THREE.Vector3();
  private tmpQ = new THREE.Quaternion();
  private tmpC = new THREE.Color();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  /** Здания, показанные подробными фасадами: их простой объём скрыт. */
  private hidden = new Set<string>();
  /** Вызывается после любого изменения экземпляров (для перерисовки по требованию). */
  onChange: () => void = () => {};

  constructor(private model: CityModel) {
    this.mesh = this.createMesh(this.capacity);
    this.group.add(this.mesh);
    this.rebuild();
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuild();
      else this.sync(e.ids);
      this.onChange();
    });
  }

  private createMesh(capacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }

  private grow(min: number): void {
    let cap = this.capacity;
    while (cap < min) cap *= 2;
    const next = this.createMesh(cap);
    (next.instanceMatrix.array as Float32Array).set(this.mesh.instanceMatrix.array as Float32Array);
    if (this.mesh.instanceColor) {
      next.setColorAt(0, this.tmpC.set(0xffffff));
      (next.instanceColor!.array as Float32Array).set(this.mesh.instanceColor.array as Float32Array);
    }
    next.count = this.mesh.count;
    this.group.remove(this.mesh);
    this.mesh.dispose();
    this.mesh = next;
    this.capacity = cap;
    this.group.add(next);
  }

  private write(i: number, o: BuildingObject): void {
    const h = totalHeight(o);
    this.tmpP.set(o.center.x, o.center.y, 0);
    this.tmpQ.setFromAxisAngle(this.zAxis, (o.rotation * Math.PI) / 180);
    if (this.hidden.has(o.id)) this.tmpS.set(0, 0, 0);
    else this.tmpS.set(o.length, o.width, h);
    this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS);
    this.mesh.setMatrixAt(i, this.tmpM);
    this.mesh.setColorAt(i, this.tmpC.set(o.facadeColor));
  }

  setHidden(id: string, hidden: boolean): void {
    if (hidden === this.hidden.has(id)) return;
    if (hidden) this.hidden.add(id); else this.hidden.delete(id);
    const i = this.slot.get(id);
    const o = this.model.getBuilding(id);
    if (i === undefined || !o) return;
    this.write(i, o);
    this.touch();
  }

  private touch(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private rebuild(): void {
    const all = this.model.visibleKind('building') as BuildingObject[];
    if (all.length > this.capacity) this.grow(all.length);
    this.ids = [];
    this.slot.clear();
    all.forEach((o, i) => { this.ids.push(o.id); this.slot.set(o.id, i); this.write(i, o); });
    this.mesh.count = all.length;
    this.touch();
  }

  private sync(changed: string[]): void {
    for (const id of changed) {
      const b = this.model.getBuilding(id);
      const o = b && this.model.isVisible(b) ? b : undefined;
      const i = this.slot.get(id);
      if (o) {
        if (i === undefined) {
          if (this.ids.length >= this.capacity) this.grow(this.ids.length + 1);
          const n = this.ids.length;
          this.ids.push(id);
          this.slot.set(id, n);
          this.write(n, o);
        } else {
          this.write(i, o);
        }
      } else if (i !== undefined) {
        const last = this.ids.length - 1;
        if (i !== last) {
          const moved = this.model.getBuilding(this.ids[last]);
          if (moved) this.write(i, moved);
          this.ids[i] = this.ids[last];
          this.slot.set(this.ids[i], i);
        }
        this.ids.pop();
        this.slot.delete(id);
      }
    }
    this.mesh.count = this.ids.length;
    this.touch();
  }

  destroy(): void {
    this.unsubscribe();
    this.group.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
