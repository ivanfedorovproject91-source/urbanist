/** Вращение и поворот колёс модели и следы шин на снегу. */
import * as THREE from 'three';
import { NIGHT } from '@/engine/rendering3d/Atmosphere';

const R = 0.31;
const WHEEL = new Set(['111111', 'd9d9d9', '666666', '90908e', 'fbffff', 'c8c8c6']);
const cache = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry[]>>();

/** Делит сетку на кузов (0) и четыре колеса (1–4); координаты колёс — относительно ступицы. */
function split(src: THREE.BufferGeometry, s: THREE.Vector3, rubber: boolean): THREE.BufferGeometry[] {
  const key = s.toArray().join() + rubber;
  let bySize = cache.get(src);
  if (!bySize) cache.set(src, (bySize = new Map()));
  const hit = bySize.get(key);
  if (hit) return hit;
  const pos = src.getAttribute('position'), uv = src.getAttribute('uv');
  const out = [0, 1, 2, 3, 4].map(() => ({ p: [] as number[], u: [] as number[] }));
  for (let t = 0; t < pos.count; t += 3) {
    let part = 0;
    for (let w = 0; w < 4 && !part; w++) {
      const ax = w < 2 ? -0.35 : 0.25, side = w % 2 ? 1 : -1;
      if ([0, 1, 2].every((i) => pos.getY(t + i) * side > (rubber ? 0.32 : 0.4) && Math.hypot((pos.getX(t + i) - ax) * s.x, pos.getZ(t + i) * s.z - R) < (rubber ? R + 0.012 : 0.2))) part = w + 1;
    }
    const w = part - 1;
    for (let i = t; i < t + 3; i++) {
      out[part].p.push(pos.getX(i) - (part ? (w < 2 ? -0.35 : 0.25) : 0), pos.getY(i) - (part ? (w % 2 ? 0.41 : -0.41) : 0), pos.getZ(i) - (part ? R / s.z : 0));
      if (uv) out[part].u.push(uv.getX(i), uv.getY(i));
    }
  }
  const res = out.map((o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    g.computeVertexNormals();
    return g;
  });
  bySize.set(key, res);
  return res;
}

export function turnWheels(group: THREE.Group, spin: number, rear: number, steer: number, pitch: number, roll: number): void {
  let pivots = group.userData.wheels as THREE.Group[] | undefined;
  if (!pivots) {
    const meshes = group.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);
    if (meshes.length < 2) return; // модель ещё загружается
    const s = meshes[0].scale;
    const body = new THREE.Group();
    body.rotation.order = 'ZYX';
    group.add(body);
    group.userData.body = body;
    pivots = [0, 1, 2, 3].map((w) => {
      const p = new THREE.Group();
      p.position.set((w < 2 ? -0.35 : 0.25) * s.x, (w % 2 ? 0.41 : -0.41) * s.y, R);
      p.rotation.order = 'ZYX';
      group.add(p);
      return p;
    });
    for (const m of meshes) {
      body.add(m);
      if (m.userData.plate) continue;
      const color = (m.material as THREE.MeshLambertMaterial).color?.getHexString();
      const parts = split(m.geometry, m.scale, WHEEL.has(color));
      m.geometry = parts[0];
      for (let w = 0; w < 4; w++) {
        if (!parts[w + 1].getAttribute('position').count) continue;
        const wheel = new THREE.Mesh(parts[w + 1], m.material);
        wheel.scale.copy(m.scale);
        pivots[w].add(wheel);
      }
    }
    group.userData.wheels = pivots;
  }
  (group.userData.body as THREE.Group).rotation.set(roll, pitch, 0);
  pivots.forEach((p, w) => p.rotation.set(0, w < 2 ? spin : rear, w < 2 ? -steer : 0));
}

/** Мягкое пятно света двух фар без резких краёв: u — вдаль, v — поперёк. */
function beamTexture(): THREE.DataTexture {
  const W = 64, H = 64, d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / (W - 1), y = (j / (H - 1) - 0.5) * 8, w = 0.45 + 1.6 * u;
    const side = Math.exp(-(((y - 0.6) / w) ** 2)) + Math.exp(-(((y + 0.6) / w) ** 2));
    const a = Math.min(1, u / 0.25) * (1 - u) ** 1.6 * side * Math.max(0, 1 - (y / 4) ** 2);
    d.set([255, 232, 180, Math.min(255, a * 210)], (j * W + i) * 4);
  }
  const t = new THREE.DataTexture(d, W, H);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const beamGeo = new THREE.PlaneGeometry(13, 8).rotateZ(Math.PI);
const beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
const tailMat = new THREE.MeshBasicMaterial({ color: 0x9a140e });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0 }), stopMat = new THREE.MeshBasicMaterial({ color: 0xff2418 });

/** Светятся сами фонари модели; перед машиной — пятно света на дороге. */
export function carLamps(group: THREE.Group, head: boolean, stop: boolean): void {
  group.traverse((o) => {
    const lamp = o.userData.lamp as 'front' | 'rear' | undefined;
    if (!lamp || !(o instanceof THREE.Mesh)) return;
    if (!o.userData.off) {
      const dark = (o.material as THREE.MeshLambertMaterial).clone();
      dark.emissive?.setHex(0);
      o.userData.off = dark;
    }
    const off = o.userData.off as THREE.Material;
    o.material = lamp === 'front' ? (head ? headMat : off) : stop ? stopMat : head ? tailMat : off;
  });
  let beam = group.userData.beam as THREE.Mesh | undefined;
  if (!beam) {
    if (!head) return;
    beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(-8.5, 0, 0.05);
    group.add(beam);
    group.userData.beam = beam;
  }
  beam.visible = head;
  beamMat.opacity = 0.07 + 0.45 * NIGHT.value; // днём едва заметно, ночью ярче
}
