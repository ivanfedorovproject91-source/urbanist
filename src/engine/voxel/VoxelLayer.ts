/** Слой кубиков в сцене: куски мира со своими сетками, один материал с массивом текстур и маска отверстий в земле. */
import * as THREE from 'three';
import { buildChunkMesh } from '@/modules/voxel/mesher';
import { CHUNK, chunkId, chunkOf, type VoxelWorld, type WorldChange } from '@/modules/voxel/world';
import { HOLE_STENCIL } from '@/engine/rendering3d/FeatureLayer3D';
import { paintTexture, TEX, TEXTURE_NAMES, textureLayer } from './textures';

const BUDGET_MS = 8;
const LIGHT_RANGE = 15;

const VERT = /* glsl */ `
attribute vec3 uvw;
attribute vec3 lightA;
varying vec3 vUvw;
varying vec3 vLight;
#include <fog_pars_vertex>
void main() {
  vUvw = uvw;
  vLight = lightA;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray map;
uniform float daylight;
varying vec3 vUvw;
varying vec3 vLight;
#include <fog_pars_fragment>
void main() {
  vec4 c = texture(map, vUvw);
  if (c.a < 0.08) discard;
  float l = max(vLight.x * daylight, vLight.y);
  float b = 0.05 + 0.95 * pow(l, 1.5);
  gl_FragColor = vec4(c.rgb * b * vLight.z, c.a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

function textureArray(anisotropy: number): THREE.DataArrayTexture {
  const n = TEXTURE_NAMES.length;
  const data = new Uint8Array(TEX * TEX * 4 * n);
  TEXTURE_NAMES.forEach((name, layer) => {
    const px = paintTexture(name).getContext('2d')!.getImageData(0, 0, TEX, TEX).data;
    // v растёт вверх, а в изображении строки идут сверху вниз
    for (let y = 0; y < TEX; y++) data.set(px.subarray(y * TEX * 4, (y + 1) * TEX * 4), layer * TEX * TEX * 4 + (TEX - 1 - y) * TEX * 4);
  });
  const t = new THREE.DataArrayTexture(data, TEX, TEX, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

export class VoxelLayer {
  readonly group = new THREE.Group();
  private texture: THREE.DataArrayTexture;
  private material: THREE.ShaderMaterial;
  private meshes = new Map<string, THREE.Mesh>();
  private queue = new Set<string>();
  private urgent = new Set<string>();
  private maskDirty = true;
  private maskGeometry = new THREE.BufferGeometry();
  private maskMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  private unsubscribe: () => void;
  onChange: () => void = () => {};

  constructor(private world: VoxelWorld, anisotropy: number) {
    this.texture = textureArray(anisotropy);
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: this.texture }, daylight: { value: 1 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: true,
      transparent: true,
    });
    this.maskMaterial.stencilWrite = true;
    this.maskMaterial.stencilRef = HOLE_STENCIL;
    this.maskMaterial.stencilFunc = THREE.AlwaysStencilFunc;
    this.maskMaterial.stencilZPass = THREE.ReplaceStencilOp;
    this.maskMaterial.stencilZFail = THREE.ReplaceStencilOp;
    const mask = new THREE.Mesh(this.maskGeometry, this.maskMaterial);
    mask.renderOrder = -20;
    mask.frustumCulled = false;
    this.group.add(mask);
    this.rebuildAll();
    this.unsubscribe = world.subscribe((c) => { this.onWorldChange(c); this.onChange(); });
  }

  get pending(): boolean { return this.queue.size > 0 || this.urgent.size > 0 || this.maskDirty; }

  private rebuildAll(): void {
    for (const id of [...this.meshes.keys()]) this.drop(id);
    this.queue.clear();
    this.urgent.clear();
    for (const id of this.world.chunks.keys()) this.queue.add(id);
    this.maskDirty = true;
  }

  private onWorldChange(c: WorldChange): void {
    if (c.reset) { this.rebuildAll(); return; }
    for (const { i, j, k } of c.cells) {
      this.urgent.add(chunkId(chunkOf(i), chunkOf(j), chunkOf(k)));
      // свет расходится на 15 ячеек: соседние куски пересчитываются по очереди
      for (let a = chunkOf(i - LIGHT_RANGE); a <= chunkOf(i + LIGHT_RANGE); a++) {
        for (let b = chunkOf(j - LIGHT_RANGE); b <= chunkOf(j + LIGHT_RANGE); b++) {
          for (let d = chunkOf(k - LIGHT_RANGE); d <= chunkOf(k + LIGHT_RANGE); d++) {
            const id = chunkId(a, b, d);
            if (this.world.chunks.has(id) || this.meshes.has(id)) this.queue.add(id);
          }
        }
      }
      if (k === -1) this.maskDirty = true;
    }
  }

  private drop(id: string): void {
    const m = this.meshes.get(id);
    if (!m) return;
    this.group.remove(m);
    m.geometry.dispose();
    this.meshes.delete(id);
  }

  private build(id: string): void {
    const [ci, cj, ck] = id.split(',').map(Number);
    const mesh = buildChunkMesh(this.world, ci, cj, ck, (name) => textureLayer(name));
    if (mesh.pos.length === 0) { this.drop(id); return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.pos, 3));
    g.setAttribute('uvw', new THREE.Float32BufferAttribute(mesh.uv, 3));
    g.setAttribute('lightA', new THREE.Float32BufferAttribute(mesh.light, 3));
    g.computeBoundingSphere();
    let m = this.meshes.get(id);
    if (m) { m.geometry.dispose(); m.geometry = g; } else {
      m = new THREE.Mesh(g, this.material);
      m.position.set(ci * CHUNK, cj * CHUNK, ck * CHUNK);
      this.meshes.set(id, m);
      this.group.add(m);
    }
  }

  private rebuildMask(): void {
    const pos: number[] = [];
    for (const c of this.world.surface.values()) {
      const x0 = c.i; const y0 = c.j; const x1 = c.i + 1; const y1 = c.j + 1; const z = 0.002;
      pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
    }
    this.maskGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.maskGeometry.computeBoundingSphere();
  }

  /** Строит очередную порцию. true — сцена изменилась. */
  step(): boolean {
    let changed = false;
    if (this.maskDirty) { this.maskDirty = false; this.rebuildMask(); changed = true; }
    for (const id of this.urgent) { this.queue.delete(id); this.build(id); changed = true; }
    this.urgent.clear();
    const start = performance.now();
    for (const id of this.queue) {
      if (performance.now() - start > BUDGET_MS) break;
      this.queue.delete(id);
      this.build(id);
      changed = true;
    }
    return changed;
  }

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.meshes.keys()]) this.drop(id);
    this.maskGeometry.dispose();
    this.maskMaterial.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
