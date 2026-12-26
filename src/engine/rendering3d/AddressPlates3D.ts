/**
 * Синие адресные таблички на обычных жилых домах: улица и номер дома. Строятся только рядом с камерой
 * (не дальше 280 м от центра вида) и не больше 700 штук, чтобы не нагружать город.
 */
import * as THREE from 'three';
import type { CityModel } from '@/modules/city/model';
import { plateSpot } from '@/modules/buildings/plates';
import type { BuildingObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import type { SignSpec } from './features/kit';
import { buildSigns, type SignMeshes } from './signs';

const RADIUS = 280; const MAX_PLATES = 700; const MOVE = 90;
const BLUE = '#1d4f9e'; const WHITE = '#e9ebec';

export class AddressPlates3D {
  readonly group = new THREE.Group();
  private built: SignMeshes | null = null;
  private center: Vec2 = { x: 1e9, y: 1e9 };
  private stale = true;
  private unsub: () => void;
  onChange: () => void = () => {};

  constructor(private readonly model: CityModel, private readonly anisotropy: number) {
    this.unsub = model.subscribe(() => { this.stale = true; });
  }

  /** Вызывается каждый кадр: пересобирает таблички, если дома изменились или камера заметно сдвинулась. */
  update(center: Vec2): void {
    const moved = Math.hypot(center.x - this.center.x, center.y - this.center.y) > MOVE;
    if (!this.stale && !moved) return;
    this.stale = false; this.center = { ...center };
    this.rebuild(center);
    this.onChange();
  }

  private rebuild(center: Vec2): void {
    if (this.built) { for (const m of this.built.meshes) this.group.remove(m); this.built.dispose(); this.built = null; }
    const specs: SignSpec[] = [];
    let n = 0;
    const near = this.model.query({ minX: center.x - RADIUS, maxX: center.x + RADIUS, minY: center.y - RADIUS, maxY: center.y + RADIUS });
    for (const o of near) {
      if (o.kind !== 'building' || !this.model.isVisible(o)) continue;
      const s = plateSpot(o as BuildingObject);
      if (!s) continue;
      if (++n > MAX_PLATES) break;
      const out: [number, number] = [Math.sin(s.angle), -Math.cos(s.angle)];
      const tang: [number, number] = [Math.cos(s.angle), Math.sin(s.angle)];
      const at = (d: number, shift: number): [number, number, number] => [s.x + out[0] * d + tang[0] * shift, s.y + out[1] * d + tang[1] * shift, s.z];
      const w = 1.05; const h = 0.42;
      specs.push({ text: '', pos: at(0.004, 0), angle: s.angle, w: w + 0.07, h: h + 0.07, color: '#fff', bg: WHITE, image: 'white' });
      specs.push({ text: s.street, pos: at(0.012, -w * 0.18), angle: s.angle, w: w * 0.58, h: h * 0.9, color: '#ffffff', bg: BLUE });
      specs.push({ text: s.no, pos: at(0.012, w * 0.31), angle: s.angle, w: w * 0.32, h: h * 0.9, color: '#ffffff', bg: BLUE });
    }
    if (specs.length === 0) return;
    this.built = buildSigns(specs, this.anisotropy);
    for (const m of this.built.meshes) this.group.add(m);
  }

  destroy(): void {
    this.unsub();
    if (this.built) this.built.dispose();
  }
}
