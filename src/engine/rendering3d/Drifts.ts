import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centerline, roadWidth } from '@/modules/linear/linear';
import type { BuildingObject, CityObject, RoadObject } from '@/types/objects';

const MAX = 5000;
const Z = new THREE.Vector3(0, 0, 1);

/** Невысокий неровный намёт: два слитых бугра с помятой поверхностью. Лёгкая сетка, чтобы тысячи штук не тормозили. */
function lumpGeometry(): THREE.BufferGeometry {
  const make = (sx: number, sy: number, sz: number, x: number, y: number): THREE.BufferGeometry => {
    const g = new THREE.SphereGeometry(1, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
    g.scale(sx, sy, sz); g.translate(x, y, 0); return g;
  };
  const g = mergeGeometries([make(1.4, 1, 1, 0, 0), make(0.9, 0.8, 0.7, 1.0, 0.25)]);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 3.1 + 1.7) * Math.cos(y * 2.7 + 0.4) * 0.5 + Math.sin(x * 7.3 + y * 5.9) * 0.25;
    p.setXYZ(i, x * (1 + 0.16 * n), y * (1 + 0.16 * n), Math.max(0, z * (1 + 0.4 * n)));
  }
  g.computeVertexNormals();
  return g;
}

const hashId = (id: string): number => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; };
const rng = (seed: number): (() => number) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

/** Зимние намёты вдоль дорог и у стен зданий. Расставляются по данным модели, видны только зимой. */
export class Drifts {
  readonly mesh: THREE.InstancedMesh;
  dirty = true; last = 0;
  constructor() {
    this.mesh = new THREE.InstancedMesh(lumpGeometry(), new THREE.MeshLambertMaterial({ color: 0xe9eff4 }), MAX);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }

  rebuild(objects: CityObject[], cap: number): void {
    this.dirty = false; this.last = performance.now();
    const roads = objects.filter((o): o is RoadObject => o.kind === 'road');
    const buildings = objects.filter((o): o is BuildingObject => o.kind === 'building');
    const max = Math.min(cap, MAX);
    const keep = Math.min(1, max / Math.max(1, roads.length * 40 + buildings.length * 6));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    let n = 0;
    const put = (x: number, y: number, rot: number, s: number, r: () => number): void => {
      if (n >= max) return;
      m.compose(p.set(x, y, 0), q.setFromAxisAngle(Z, rot), sc.set(s * (1.1 + r() * 1.3), s * (0.55 + r() * 0.5), 0.3 + r() * 0.3));
      this.mesh.setMatrixAt(n++, m);
    };
    for (const o of roads) {
      const r = rng(hashId(o.id)); const pts = centerline(o); const half = roadWidth(o) / 2;
      for (let i = 0; i + 1 < pts.length && n < max; i++) {
        const a = pts[i], b = pts[i + 1]; const dx = b.x - a.x, dy = b.y - a.y; const len = Math.hypot(dx, dy); if (len < 0.5) continue;
        const ux = dx / len, uy = dy / len; const ang = Math.atan2(dy, dx);
        for (let t = r() * 3; t < len; t += 3.5 + r() * 3.5) for (const side of [-1, 1]) {
          if (r() > 0.6 * keep) continue;
          const off = half + 0.9 + r() * 1.3;
          put(a.x + ux * t - uy * side * off, a.y + uy * t + ux * side * off, ang + (r() - 0.5) * 0.4, 0.8 + r() * 0.8, r);
        }
      }
    }
    for (const o of buildings) {
      if (n >= max) break;
      const r = rng(hashId(o.id)); const rot = (o.rotation * Math.PI) / 180; const c = Math.cos(rot), s = Math.sin(rot);
      const hl = o.length / 2, hw = o.width / 2;
      const sides: Array<[number, number, number, number, number, number]> = [[-hl, -hw, hl, -hw, 0, -1], [hl, -hw, hl, hw, 1, 0], [hl, hw, -hl, hw, 0, 1], [-hl, hw, -hl, -hw, -1, 0]];
      for (const [ax, ay, bx, by, nx, ny] of sides) {
        const len = Math.hypot(bx - ax, by - ay); const ux = (bx - ax) / len, uy = (by - ay) / len;
        for (let t = r() * 2; t < len; t += 4 + r() * 4) {
          if (r() > 0.55 * keep) continue;
          const off = 0.9 + r() * 0.9;
          const lx = ax + ux * t + nx * off, ly = ay + uy * t + ny * off;
          put(o.center.x + lx * c - ly * s, o.center.y + lx * s + ly * c, rot + Math.atan2(uy, ux) + (r() - 0.5) * 0.3, 0.7 + r() * 0.7, r);
        }
      }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
