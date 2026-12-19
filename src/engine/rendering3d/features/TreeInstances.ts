/**
 * Все деревья сцены рисуются инстансами: по паре сеток (ствол и крона) на породу, вариант формы и уровень
 * подробности. Ближние деревья — подробные, дальние — упрощённые, самые дальние не рисуются.
 */
import { leafSeasonPatch, nightReady, registerWinter } from '../Atmosphere';
import * as THREE from 'three';
import type { TreeInstance } from './kit';
import { leafAtlasTexture } from './leafAtlas';
import { buildTreeModel, SHAPE_VARIANTS, type Arrays } from './treeGeometry';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Матрица «поворот вокруг Z на angle, масштаб (sx, sy, sz), сдвиг» в столбцовом порядке three.js, прямо в буфер. */
function putZ(a: Float32Array, o: number, angle: number, sx: number, sy: number, sz: number, x: number, y: number, z: number): void {
  const c = Math.cos(angle); const s = Math.sin(angle);
  a[o] = c * sx; a[o + 1] = s * sx; a[o + 2] = 0; a[o + 3] = 0;
  a[o + 4] = -s * sy; a[o + 5] = c * sy; a[o + 6] = 0; a[o + 7] = 0;
  a[o + 8] = 0; a[o + 9] = 0; a[o + 10] = sz; a[o + 11] = 0;
  a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
}
/** Неправильный сугроб: три слитых бугра, смятая поверхность, не идеальный полушар. */
function driftGeometry(): THREE.BufferGeometry {
  const parts = ([[0, 0, 1.3, 1, 1], [0.7, 0.25, 0.9, 0.8, 0.7], [-0.65, -0.3, 0.8, 0.7, 0.55]] as Array<[number, number, number, number, number]>).map(([x, y, sx, sy, sz]) => {
    const g = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
    g.scale(sx, sy, sz); g.translate(x, y, 0); return g;
  });
  const g = mergeGeometries(parts) ?? parts[0];
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 3.1 + 1.7) * Math.cos(y * 2.7 + 0.4) * 0.5 + Math.sin(x * 7.3 + y * 5.9) * 0.25;
    p.setXYZ(i, x * (1 + 0.18 * n), y * (1 + 0.18 * n), Math.max(0, z * (1 + 0.45 * n)));
  }
  g.computeVertexNormals();
  return g;
}

const DESKTOP = { near: 2200, far: 36000 };
const TOUCH = { near: 650, far: 9000 };
const limits = (): typeof DESKTOP =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? TOUCH : DESKTOP;

/** Дерево рисуется простейшей моделью, когда расстояние до камеры больше crown × LOD2_RANGE (крона занимает на экране около 14 пикселей). */
const LOD2_RANGE = 90;

/** Расстояния отбора деревьев по высоте камеры: ближе nearRadius — подробные, дальше farRadius — не рисуются. */
export function treeRadii(distance: number): { near: number; far: number } {
  const d = Number.isFinite(distance) && distance > 0 ? distance : 1000;
  return { near: Math.min(600, 130 + d * 0.9), far: Math.max(2500, d * 7) };
}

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
  private leafMats = new Map<number, THREE.MeshLambertMaterial>();
  /** Сугробы у основания деревьев и кустов: видны только зимой. */
  private moundGeometry = driftGeometry();
  private moundMaterial = (() => { const m = new THREE.MeshLambertMaterial({ color: 0xe9eff4 }); registerWinter(m); return m; })();
  /** Материал листвы своего класса (0 лиственные, 1 хвойные, 2 кусты): сезонный шейдер знает, что вечнозелёное, а что нет. */
  private leafMat(cls: number): THREE.MeshLambertMaterial {
    let m = this.leafMats.get(cls);
    if (!m) {
      const mat = this.leafMaterial.clone(); const base = this.leafMaterial.onBeforeCompile;
      mat.customProgramCacheKey = () => (nightReady() ? `leaf-s${cls}` : 'leaf-0');
      mat.onBeforeCompile = (shader, r) => { base.call(mat, shader, r); if (nightReady()) leafSeasonPatch(shader, cls); };
      this.leafMats.set(cls, mat); m = mat;
    }
    return m;
  }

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

  private model(species: string, variant: number, lod: 0 | 1 | 2): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
    const key = `${species}:${variant}:${lod}`;
    let m = this.geometries.get(key);
    if (!m) {
      const data = buildTreeModel(species, variant, lod);
      m = { wood: geometry(data.wood), leaves: geometry(data.leaves) };
      this.geometries.set(key, m);
    }
    return m;
  }

  private pool(key: string, species: string, variant: number, lod: 0 | 1 | 2, need: number): Pool {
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
    const cls = species === 'spruce' || species === 'pine' ? 1 : species === 'bush' ? 2 : 0;
    const leaves = make(m.leaves, this.leafMat(cls));
    leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    const hasWood = m.wood.getAttribute('position').count > 0;
    p = { capacity, count: 0, leaves, wood: hasWood ? make(m.wood, this.woodMaterial) : null, shadow: lod === 0 ? make(this.shadowGeometry, this.shadowMaterial) : null };
    if (p.shadow) { const mound = new THREE.InstancedMesh(this.moundGeometry, this.moundMaterial, capacity); mound.frustumCulled = false; p.shadow.add(mound); }
    this.pools.set(key, p);
    return p;
  }

  private dropPool(p: Pool): void {
    for (const mesh of [p.leaves, p.wood, p.shadow]) if (mesh) {
      // сугробы — вложенная сетка тени: без явного освобождения её буфер оставался в видеопамяти
      for (const child of [...mesh.children]) if (child instanceof THREE.InstancedMesh) { mesh.remove(child); child.dispose(); }
      this.group.remove(mesh); mesh.dispose();
    }
  }

  private scratchD = new Float64Array(0);
  private scratchI = new Int32Array(0);
  private speciesIds = new Map<string, number>();

  /**
   * Расставляет деревья. trees — в мировых координатах; focus — центр обзора и расстояние камеры:
   * по ним выбираются подробные, упрощённые и совсем простые модели. Расчёт без полной сортировки и без строк на каждое дерево:
   * на карте с десятками тысяч деревьев это главное, что выполняется при каждом сдвиге камеры.
   */
  update(trees: TreeInstance[], focus: { x: number; y: number; distance: number }): void {
    const { near: nearRadius, far: farRadius } = treeRadii(focus.distance);
    const n = trees.length;
    if (this.scratchD.length < n) { const size = Math.ceil(n * 1.25) + 16; this.scratchD = new Float64Array(size); this.scratchI = new Int32Array(size); }
    const D = this.scratchD; const I = this.scratchI;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const t = trees[i];
      const d = Math.hypot(t.x - focus.x, t.y - focus.y);
      if (d <= farRadius) { D[m] = d; I[m] = i; m++; }
    }
    // подробные: ближайшие nearCap деревьев в пределах nearRadius
    const nearCap = focus.distance > 1400 ? 0 : this.limit.near;
    const lod0 = new Uint8Array(m);
    let nLod0 = 0;
    if (nearCap > 0) {
      const cand: number[] = [];
      for (let k = 0; k < m; k++) if (D[k] <= nearRadius) cand.push(k);
      if (cand.length > nearCap) cand.sort((a, b) => D[a] - D[b]);
      const take = Math.min(nearCap, cand.length);
      for (let q = 0; q < take; q++) lod0[cand[q]] = 1;
      nLod0 = take;
    }
    // остальные рисуются не дальше предела по числу: самые дальние отбрасываются
    let cutoff = Infinity;
    const rest = m - nLod0;
    if (rest > this.limit.far) {
      const ds = new Float64Array(rest); let q = 0;
      for (let k = 0; k < m; k++) if (!lod0[k]) ds[q++] = D[k];
      ds.sort();
      cutoff = ds[this.limit.far - 1];
    }
    type Bucket = { key: string; species: string; variant: number; lod: 0 | 1 | 2; items: TreeInstance[] };
    const buckets = new Map<number, Bucket>();
    const camD = focus.distance;
    for (let k = 0; k < m; k++) {
      const t = trees[I[k]];
      let lod: 0 | 1 | 2 = 0;
      if (!lod0[k]) {
        if (D[k] > cutoff) continue;
        // дерево с крохотным изображением на экране рисуется простейшей моделью
        lod = Math.hypot(D[k], camD) > t.crown * LOD2_RANGE ? 2 : 1;
      }
      const variant = Math.floor((t.rot * 1000) % SHAPE_VARIANTS);
      let sid = this.speciesIds.get(t.species);
      if (sid === undefined) { sid = this.speciesIds.size; this.speciesIds.set(t.species, sid); }
      const id = (sid * SHAPE_VARIANTS + variant) * 3 + lod;
      let b = buckets.get(id);
      if (!b) { b = { key: `${t.species}:${variant}:${lod}`, species: t.species, variant, lod, items: [] }; buckets.set(id, b); }
      b.items.push(t);
    }
    const active = new Set<string>();
    for (const b of buckets.values()) active.add(b.key);
    for (const [key, p] of this.pools) if (!active.has(key)) { p.leaves.count = 0; if (p.wood) p.wood.count = 0; if (p.shadow) p.shadow.count = 0; const mound = p.shadow?.children[0] as THREE.InstancedMesh | undefined; if (mound) mound.count = 0; }

    for (const b of buckets.values()) {
      const p = this.pool(b.key, b.species, b.variant, b.lod, b.items.length);
      const la = p.leaves.instanceMatrix.array as Float32Array;
      const wa = p.wood ? (p.wood.instanceMatrix.array as Float32Array) : null;
      const sa = p.shadow ? (p.shadow.instanceMatrix.array as Float32Array) : null;
      const mound = p.shadow?.children[0] as THREE.InstancedMesh | undefined;
      const ma = mound ? (mound.instanceMatrix.array as Float32Array) : null;
      const ca = p.leaves.instanceColor!.array as Float32Array;
      const items = b.items;
      // матрицы и цвета записываются прямо в буферы: без объектов Matrix4, Quaternion и Color на каждое дерево
      for (let i = 0; i < items.length; i++) {
        const t = items[i];
        const o = i * 16;
        putZ(la, o, t.rot, t.crown, t.crown, t.height, t.x, t.y, t.z);
        if (wa) for (let q = 0; q < 16; q++) wa[o + q] = la[o + q];
        // каждое дерево немного отличается оттенком
        const k = 0.86 + t.tone * 0.26;
        ca[i * 3] = k * (0.95 + ((t.tone * 7) % 1) * 0.14); ca[i * 3 + 1] = k; ca[i * 3 + 2] = k * 0.94;
        if (sa) putZ(sa, o, 0, t.crown * 1.05, t.crown * 1.05, 1, t.x + t.crown * 0.1, t.y + t.crown * 0.14, t.z + 0.07);
        if (ma) {
          const r = Math.min(2.4, 0.3 * t.crown + 0.35);
          const hv = Math.abs(Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % 1;
          const hw = Math.abs(Math.sin(t.y * 39.3468 + t.x * 11.135) * 24634.6345) % 1;
          putZ(ma, o, hv * 6.283, r * (0.8 + 0.9 * hv), r * (0.65 + 0.5 * hw), r * 0.28 * (0.7 + 0.6 * hw), t.x, t.y, t.z);
        }
      }
      for (const mesh of [p.leaves, p.wood, p.shadow]) if (mesh) { mesh.count = items.length; mesh.instanceMatrix.needsUpdate = true; }
      if (mound) { mound.count = items.length; mound.instanceMatrix.needsUpdate = true; }
      p.leaves.instanceColor!.needsUpdate = true;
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
    this.moundMaterial.dispose(); this.moundGeometry.dispose();
    this.shadowGeometry.dispose();
    for (const t of this.textures) t.dispose();
  }
}
