/**
 * Все деревья сцены рисуются инстансами: по паре сеток (ствол и крона) на породу, вариант формы и уровень
 * подробности. Ближние деревья — подробные, дальние — упрощённые, самые дальние не рисуются.
 */
import * as THREE from 'three';
import type { TreeInstance } from './kit';
import { leafAtlasTexture } from './leafAtlas';
import { buildTreeModel, SHAPE_VARIANTS, type Arrays } from './treeGeometry';

const DESKTOP = { near: 2200, far: 36000 };
const TOUCH = { near: 650, far: 9000 };
const limits = (): typeof DESKTOP =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? TOUCH : DESKTOP;

interface Pool { capacity: number; count: number; wood: THREE.InstancedMesh | null; leaves: THREE.InstancedMesh; shadow: THREE.InstancedMesh | null }

function geometry(a: Arrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3));
  return g;
}

function shadowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class TreeInstances {
  readonly group = new THREE.Group();
  private pools = new Map<string, Pool>();
  private geometries = new Map<string, { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry }>();
  private leafMaterial: THREE.MeshLambertMaterial;
  private woodMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  private shadowGeometry = new THREE.PlaneGeometry(1, 1);
  private shadowMaterial: THREE.MeshBasicMaterial;
  private textures: THREE.Texture[];
  private readonly limit = limits();

  constructor(anisotropy: number) {
    const atlas = leafAtlasTexture(anisotropy);
    const shade = shadowTexture();
    this.textures = [atlas, shade];
    this.leafMaterial = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide, emissive: 0x10150a });
    // нормали кроны направлены наружу и не должны переворачиваться на обратной стороне карточки
    this.leafMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    this.shadowMaterial = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  }

  private model(species: string, variant: number, lod: 0 | 1): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
    const key = `${species}:${variant}:${lod}`;
    let m = this.geometries.get(key);
    if (!m) {
      const data = buildTreeModel(species, variant, lod);
      m = { wood: geometry(data.wood), leaves: geometry(data.leaves) };
      this.geometries.set(key, m);
    }
    return m;
  }

  private pool(key: string, species: string, variant: number, lod: 0 | 1, need: number): Pool {
    let p = this.pools.get(key);
    if (p && p.capacity >= need) return p;
    if (p) this.dropPool(p);
    const capacity = Math.max(16, Math.ceil(need * 1.4));
    const m = this.model(species, variant, lod);
    const make = (g: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(g, mat, capacity);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    const leaves = make(m.leaves, this.leafMaterial);
    leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    const hasWood = m.wood.getAttribute('position').count > 0;
    p = { capacity, count: 0, leaves, wood: hasWood ? make(m.wood, this.woodMaterial) : null, shadow: lod === 0 ? make(this.shadowGeometry, this.shadowMaterial) : null };
    this.pools.set(key, p);
    return p;
  }

  private dropPool(p: Pool): void {
    for (const mesh of [p.leaves, p.wood, p.shadow]) if (mesh) { this.group.remove(mesh); mesh.dispose(); }
  }

  /**
   * Расставляет деревья. trees — в мировых координатах; focus — центр обзора и расстояние камеры:
   * по ним выбираются подробные и упрощённые модели.
   */
  update(trees: TreeInstance[], focus: { x: number; y: number; distance: number }): void {
    const nearRadius = Math.min(600, 130 + focus.distance * 0.9);
    const farRadius = Math.max(2500, focus.distance * 7);
    const order: Array<[number, number]> = [];
    for (let i = 0; i < trees.length; i++) {
      const d = Math.hypot(trees[i].x - focus.x, trees[i].y - focus.y);
      if (d <= farRadius) order.push([d, i]);
    }
    order.sort((a, b) => a[0] - b[0]);
    const nearCap = focus.distance > 1400 ? 0 : this.limit.near;
    const buckets = new Map<string, { species: string; variant: number; lod: 0 | 1; items: TreeInstance[] }>();
    let near = 0; let far = 0;
    for (const [d, i] of order) {
      const t = trees[i];
      const lod: 0 | 1 = near < nearCap && d <= nearRadius ? 0 : 1;
      if (lod === 0) near++; else if (++far > this.limit.far) break;
      const variant = Math.floor((t.rot * 1000) % SHAPE_VARIANTS);
      const key = `${t.species}:${variant}:${lod}`;
      let b = buckets.get(key);
      if (!b) { b = { species: t.species, variant, lod, items: [] }; buckets.set(key, b); }
      b.items.push(t);
    }
    for (const [key, p] of this.pools) if (!buckets.has(key)) { p.leaves.count = 0; if (p.wood) p.wood.count = 0; if (p.shadow) p.shadow.count = 0; }

    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 0, 1);
    const color = new THREE.Color();
    for (const [key, b] of buckets) {
      const p = this.pool(key, b.species, b.variant, b.lod, b.items.length);
      b.items.forEach((t, i) => {
        quat.setFromAxisAngle(up, t.rot);
        matrix.compose(pos.set(t.x, t.y, t.z), quat, scale.set(t.crown, t.crown, t.height));
        p.leaves.setMatrixAt(i, matrix);
        p.wood?.setMatrixAt(i, matrix);
        // каждое дерево немного отличается оттенком
        const k = 0.86 + t.tone * 0.26;
        p.leaves.setColorAt(i, color.setRGB(k * (0.95 + ((t.tone * 7) % 1) * 0.14), k, k * 0.94));
        if (p.shadow) {
          matrix.compose(pos.set(t.x + t.crown * 0.1, t.y + t.crown * 0.14, t.z + 0.07), quat.identity(), scale.set(t.crown * 1.05, t.crown * 1.05, 1));
          p.shadow.setMatrixAt(i, matrix);
        }
      });
      for (const mesh of [p.leaves, p.wood, p.shadow]) if (mesh) { mesh.count = b.items.length; mesh.instanceMatrix.needsUpdate = true; }
      if (p.leaves.instanceColor) p.leaves.instanceColor.needsUpdate = true;
    }
  }

  destroy(): void {
    for (const p of this.pools.values()) this.dropPool(p);
    this.pools.clear();
    for (const m of this.geometries.values()) { m.wood.dispose(); m.leaves.dispose(); }
    this.geometries.clear();
    this.leafMaterial.dispose();
    this.woodMaterial.dispose();
    this.shadowMaterial.dispose();
    this.shadowGeometry.dispose();
    for (const t of this.textures) t.dispose();
  }
}
