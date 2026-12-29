/** 3D-модели из файлов. Данные лежат в отдельных частях сборки и загружаются, только когда модель стоит на карте. */
import { plates } from './plate';
import * as THREE from 'three';
import { windowGlow } from '@/engine/rendering3d/windowGlow';
import type { FeatureObject } from '@/types/objects';

interface RawGroup { color: string; opacity: number; p: string; uv?: string; tex?: string; glow?: string; lamp?: string }
interface Raw { size: number[]; groups: RawGroup[] }
interface Part { geometry: THREE.BufferGeometry; material: THREE.MeshLambertMaterial; paint: boolean; glow?: THREE.Texture; lamp?: 'front' | 'rear' }

const FILES: Record<string, () => Promise<{ default: Raw }>> = {
  panel70: () => import('./data/panel70.json'),
  vaz2103: () => import('./data/vaz2103.json'),
};
/**
 * Разрезка дома на повторяющиеся части (доли модели). Вдоль каждой оси: начало, один «этаж» или «секция», конец.
 * size — исходные размеры, м; n — сколько раз средняя часть повторена в исходной модели.
 */
interface Axis { from: number; to: number; n: number; min: number }
const HOUSES: Record<string, { size: [number, number, number]; axes: [Axis, Axis, Axis] }> = {
  panel70: { size: [112, 15, 16], axes: [{ from: 0.13, to: 0.2535, n: 6, min: 0 }, { from: 0.235, to: 0.42, n: 1, min: 0 }, { from: 0.244, to: 0.3995, n: 4, min: 1 }] },
};
/** Первый «этаж» в разрезке по высоте — тот, что остаётся внизу (цоколь и первый этаж). */
const unit = (a: Axis): number => a.to - a.from;

/** Сколько раз повторить среднюю часть по каждой оси, чтобы получить нужные размеры. */
export function houseRepeats(variant: string, dims: [number, number, number]): [number, number, number] {
  const h = HOUSES[variant];
  return h.axes.map((a, i) => Math.max(a.min, a.n + Math.round((dims[i] / h.size[i] - 1) / unit(a)))) as [number, number, number];
}

/** Отрезает от многоугольника всё, что по одну сторону плоскости. Вершина: x, y, z, u, v. */
function clip(poly: number[][], k: number, limit: number, keepAbove: boolean): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length];
    const ia = keepAbove ? a[k] >= limit : a[k] <= limit; const ib = keepAbove ? b[k] >= limit : b[k] <= limit;
    if (ia) out.push(a);
    if (ia !== ib) { const t = (limit - a[k]) / (b[k] - a[k]); out.push(a.map((v, j) => v + (b[j] - v) * t)); }
  }
  return out;
}

/** Переставляет части вдоль оси k: начало, count копий средней части, конец. Ничего не растягивается. */
function repeat(tris: number[][][], k: number, a: Axis, count: number): number[][][] {
  const u = unit(a);
  const slabs: Array<[number, number, number]> = [[-9, a.from, 0]];
  for (let i = 0; i < count; i++) slabs.push([a.from, a.to, i * u]);
  slabs.push([a.from + a.n * u, 9, (count - a.n) * u]);
  const out: number[][][] = [];
  for (const t of tris) {
    const lo = Math.min(t[0][k], t[1][k], t[2][k]); const hi = Math.max(t[0][k], t[1][k], t[2][k]);
    for (const [from, to, shift] of slabs) {
      // плоский треугольник на границе частей берётся только один раз
      if (hi < from || lo >= to || (hi === from && lo < from)) continue;
      const p = clip(clip(t, k, from, true), k, to, false);
      for (let i = 1; i + 1 < p.length; i++) out.push([p[0], p[i], p[i + 1]].map((v) => { const c = v.slice(); c[k] += shift; return c; }));
    }
  }
  return out;
}

/** Группы модели: стены (только они перекрашиваются) и кровля. */
const WALLS = 0;
const ROOF = 5;

/**
 * Растягивает крышу вслед за стенами: свесы на торцах сохраняют форму, середина удлиняется,
 * двускатный профиль расширяется равномерно, по высоте крыша поднимается вместе с этажами.
 */
function stretchRoof(tris: number[][][], axes: [Axis, Axis, Axis], n: [number, number, number]): number[][][] {
  const add = axes.map((a, k) => (n[k] - a.n) * unit(a));
  const range = [0, 1].map((k) => {
    const all = tris.flatMap((t) => t.map((v) => v[k]));
    return [Math.min(...all), Math.max(...all)];
  });
  const EDGE = 0.06;
  const move = (x: number, k: number): number => {
    const [lo, hi] = range[k];
    const edge = k === 0 ? EDGE : 0;
    return x + add[k] * Math.min(1, Math.max(0, (x - lo - edge) / (hi - lo - 2 * edge)));
  };
  return tris.map((t) => t.map((v) => [move(v[0], 0), move(v[1], 1), v[2] + add[2], v[3], v[4]]));
}

const built = new Map<string, THREE.BufferGeometry>();
function houseGeometry(variant: string, index: number, source: THREE.BufferGeometry, n: [number, number, number]): THREE.BufferGeometry {
  const key = `${variant}|${index}|${n.join(',')}`;
  let g = built.get(key);
  if (g) return g;
  const h = HOUSES[variant];
  const pos = source.getAttribute('position'); const uv = source.getAttribute('uv');
  let tris: number[][][] = [];
  for (let i = 0; i < pos.count; i += 3) tris.push([0, 1, 2].map((j) => [pos.getX(i + j) + 0.5, pos.getY(i + j) + 0.5, pos.getZ(i + j), uv ? uv.getX(i + j) : 0, uv ? uv.getY(i + j) : 0]));
  // крыша (верхние треугольники кровли) не нарезается на секции, а тянется целиком
  const roof = index === ROOF ? tris.filter((t) => t.every((v) => v[2] > 0.85)) : [];
  if (roof.length) tris = tris.filter((t) => !t.every((v) => v[2] > 0.85));
  h.axes.forEach((a, k) => { tris = repeat(tris, k, a, n[k]); });
  if (roof.length) tris = tris.concat(stretchRoof(roof, h.axes, n));
  const total = h.axes.map((a, k) => 1 + (n[k] - a.n) * unit(a));
  const p: number[] = []; const t: number[] = [];
  for (const tri of tris) for (const v of tri) {
    p.push((v[0] - total[0] / 2) * h.size[0], (v[1] - total[1] / 2) * h.size[1], v[2] * h.size[2]);
    t.push(v[3], v[4]);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  built.set(key, g);
  return g;
}

/** Ночные окна: та же доля горящих окон по часам суток, что и у остальных домов. */
function addGlow(m: THREE.MeshLambertMaterial, mask: THREE.Texture, variant: string): void {
  const h = HOUSES[variant];
  const floor = unit(h.axes[2]) * h.size[2];
  m.emissiveMap = mask;
  m.emissive.set(0xffc978);
  windowGlow(m, floor, h.axes[2].from * h.size[2] - floor);
}

const ready = new Map<string, Part[]>();
const loading = new Set<string>();
const tinted = new Map<string, THREE.MeshLambertMaterial>();

export const isModelType = (type: string): boolean => type === 'modelHouse' || type === 'modelCar';

const bytes = (s: string): ArrayBuffer => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

function toPart(g: RawGroup): Part {
  const q = new Int16Array(bytes(g.p));
  const pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = q[i] / (i % 3 === 2 ? 32500 : 65000);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (g.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bytes(g.uv)), 2));
  const material = new THREE.MeshLambertMaterial({ color: g.tex ? 0xffffff : new THREE.Color(g.color), side: THREE.DoubleSide, flatShading: true, transparent: g.opacity < 1, opacity: g.opacity });
  if (g.tex) {
    const t = new THREE.TextureLoader().load(g.tex, () => listeners.forEach((f) => f()));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    material.map = t;
    if (g.tex.startsWith('data:image/png')) material.alphaTest = 0.4;
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  let glow: THREE.Texture | undefined;
  if (g.glow) {
    glow = new THREE.TextureLoader().load(g.glow, () => listeners.forEach((f) => f()));
    glow.wrapS = glow.wrapT = THREE.RepeatWrapping;
  }
  return { geometry, material, paint: false, glow, lamp: g.lamp as Part['lamp'] };
}

const listeners = new Set<() => void>();
/** Подписка на загрузку моделей и текстур: сцене нужно перерисоваться. */
export function onModelsChanged(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }

/**
 * Фары машины. Хранятся в поле signLight, которое уже есть у объектов (формат сохранений не меняется):
 * backlight — все, neon — только передние, letters — только задние.
 */
export const LAMP_MODES = [
  { id: '', name: 'Выключены' },
  { id: 'backlight', name: 'Передние и задние' },
  { id: 'neon', name: 'Только передние' },
  { id: 'letters', name: 'Только задние' },
] as const;

const lit = new Map<string, THREE.MeshLambertMaterial>();
function lampMaterial(part: Part, mode: string): THREE.MeshLambertMaterial | null {
  const on = mode === 'backlight' || (mode === 'neon' && part.lamp === 'front') || (mode === 'letters' && part.lamp === 'rear');
  if (!part.lamp || !on) return null;
  let m = lit.get(part.material.uuid);
  if (!m) {
    m = part.material.clone();
    m.transparent = false;
    m.opacity = 1;
    m.emissive.set(part.lamp === 'front' ? 0xfff1c4 : 0xff2a14);
    lit.set(part.material.uuid, m);
  }
  return m;
}

/** Сетки модели по размерам объекта; null — модель ещё загружается. */
export function modelMeshes(o: FeatureObject): THREE.Mesh[] | null {
  const id = o.variant;
  const parts = ready.get(id);
  if (!parts) {
    const file = FILES[id];
    if (file && !loading.has(id)) {
      loading.add(id);
      file().then((m) => {
        const list = m.default.groups.map((g) => ({ ...toPart(g), paint: false }));
        list.forEach((part, i) => { part.paint = id === 'vaz2103' ? m.default.groups[i].color === '#00a0d5' : i === WALLS; });
        for (const part of list) if (part.glow) addGlow(part.material, part.glow, id);
        ready.set(id, list);
        listeners.forEach((f) => f());
      }).catch((e) => console.error('URBANIST: не удалось загрузить модель', id, e)).finally(() => loading.delete(id));
    }
    return null;
  }
  const n = HOUSES[id] ? houseRepeats(id, [o.length, o.width, o.height]) : null;
  const meshes = parts.map((part, index) => {
    let material = part.material;
    if (o.color && part.paint) {
      const key = `${part.material.uuid}|${o.color}`;
      let m = tinted.get(key);
      if (!m) { m = part.material.clone(); m.color.set(o.color); if (part.glow) addGlow(m, part.glow, id); tinted.set(key, m); }
      material = m;
    }
    material = lampMaterial(part, o.signLight) ?? material;
    const mesh = new THREE.Mesh(n ? houseGeometry(id, index, part.geometry, n) : part.geometry, material);
    mesh.userData.lamp = part.lamp;
    if (!n) mesh.scale.set(o.length, o.width, o.height);
    return mesh;
  });
  return id === 'vaz2103' ? [...meshes, ...plates(o.sign)] : meshes;
}

export const modelLoaded = (variant: string): boolean => ready.has(variant);
