/** Рука от первого лица: рукав, запястье и кулак с пальцами. Видна только во время удара. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { street } from '@/modules/traffic/shared';

const DURATION = 320;

export class FistArm {
  readonly group = new THREE.Group();
  private offset = new THREE.Vector3();

  constructor() {
    const skin = new THREE.MeshLambertMaterial({ color: 0xc9976f });
    const cloth = new THREE.MeshLambertMaterial({ color: 0x34475e });
    skin.onBeforeCompile = cloth.onBeforeCompile = () => {};
    skin.customProgramCacheKey = cloth.customProgramCacheKey = () => 'urbanist-arm';
    // локальные оси камеры: вперёд −Z
    const tube = (r1: number, r2: number, len: number, z: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r1, r2, len, 14).rotateX(-Math.PI / 2).translate(0, 0, z);
    const finger = (x: number, y: number, z: number, r: number, len: number, across = false): THREE.BufferGeometry => {
      const g = new THREE.CapsuleGeometry(r, len, 4, 8);
      if (across) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2);
      return g.translate(x, y, z);
    };
    const hand = mergeGeometries([
      tube(0.043, 0.055, 0.2, 0.13),
      new THREE.SphereGeometry(0.062, 14, 10).scale(1.15, 0.85, 1).translate(0, 0, -0.01),
      // четыре согнутых пальца и большой поверх них
      ...[-0.047, -0.016, 0.016, 0.047].flatMap((x) => [finger(x, 0.022, -0.06, 0.017, 0.025), finger(x, -0.008, -0.083, 0.0165, 0.02)]),
      finger(-0.015, -0.038, -0.055, 0.019, 0.055, true),
    ]);
    this.group.add(new THREE.Mesh(hand, skin), new THREE.Mesh(mergeGeometries([tube(0.062, 0.085, 0.5, 0.46), tube(0.066, 0.066, 0.035, 0.22)]), cloth));
    this.group.visible = false;
  }

  /** true — кадр нужно перерисовать. */
  update(camera: THREE.Camera, active: boolean): boolean {
    const p = street.punch;
    const k = p && active ? (performance.now() - p.t) / DURATION : 2;
    if (k >= 1) { const was = this.group.visible; this.group.visible = false; return was; }
    // быстрый выброс и чуть более медленный возврат
    const e = k < 0.35 ? (k / 0.35) ** 0.6 : 1 - ((k - 0.35) / 0.65) ** 2;
    this.offset.set(0.34 - e * 0.27, -0.36 + e * 0.23, -0.72 - e * 0.42).applyQuaternion(camera.quaternion);
    this.group.visible = true;
    this.group.position.copy(camera.position).add(this.offset);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateY(0.28 * (1 - e)).rotateX(0.2 * (1 - e)).rotateZ(-e * 0.5);
    return true;
  }
}
