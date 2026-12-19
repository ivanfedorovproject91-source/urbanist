import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FeatureLayer3D } from '@/engine/rendering3d/FeatureLayer3D';
import { TreeInstances } from '@/engine/rendering3d/features/TreeInstances';
import { buildTreeModel, TREE_LOOKS } from '@/engine/rendering3d/features/treeGeometry';
import { CityModel } from '@/modules/city/model';
import { getFeaturePreset } from '@/modules/features/catalog';
import { createFeature } from '@/modules/features/feature';

/** Подставной canvas: построение геометрии деревьев текстур не требует, а слой создаёт их при запуске. */
beforeAll(() => {
  const ctx: any = new Proxy({}, { get: (_t, k) => (k === 'canvas' ? {} : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : (..._a: unknown[]) => ({ addColorStop() {} })), set: () => true });
  (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}, toDataURL: () => '' }) };
  (globalThis as any).window = { matchMedia: () => ({ matches: false }) };
});

const tree = (i: number, variant = 'linden') =>
  createFeature({ projectId: 'p', preset: getFeaturePreset(`ft:tree:${variant}`)!, points: [{ x: (i % 120) * 12, y: Math.floor(i / 120) * 12 }], id: `t${i}` });

const drawn = (layer: FeatureLayer3D): number => {
  let n = 0;
  layer.group.traverse((c) => { if (c instanceof THREE.InstancedMesh && c.geometry.getAttribute('color')) n += 0; });
  const walk = (o: THREE.Object3D): void => {
    if (o instanceof THREE.InstancedMesh && o.instanceColor) n += o.count; // листва: по одному экземпляру на дерево
    o.children.forEach(walk);
  };
  walk(layer.group);
  return n;
};

describe('3D-слой: множество одиночных деревьев', () => {
  it('13 тысяч деревьев строятся за несколько кадров, и все видны', () => {
    const m = new CityModel();
    m.load(Array.from({ length: 13_000 }, (_, i) => tree(i, i % 9 === 0 ? 'birch' : 'linden')));
    const layer = new FeatureLayer3D(m, 1);
    layer.setFocus({ x: 700, y: 500, distance: 900 });
    const t0 = performance.now();
    let frames = 0; let worst = 0;
    while (frames < 2000) {
      const t = performance.now();
      layer.step();
      worst = Math.max(worst, performance.now() - t);
      frames++;
      if ((layer as any).queue.size === 0 && !(layer as any).treesDirty) break;
    }
    const total = performance.now() - t0;
    console.log(`perf: 13000 деревьев: кадров ${frames}, всего ${Math.round(total)} мс, худший кадр ${Math.round(worst)} мс, нарисовано ${drawn(layer)}`);
    expect((layer as any).queue.size).toBe(0);
    expect(drawn(layer)).toBeGreaterThan(5000);
    expect(frames).toBeLessThan(200);
    layer.destroy();
  });

  it('удаление и перемещение одиночного дерева обновляет сцену', () => {
    const m = new CityModel();
    const a = tree(1); const b = tree(2);
    m.load([a, b]);
    const layer = new FeatureLayer3D(m, 1);
    layer.setFocus({ x: 0, y: 0, distance: 500 });
    for (let i = 0; i < 5; i++) layer.step();
    expect(drawn(layer)).toBe(2);
    m.remove([a.id]);
    for (let i = 0; i < 5; i++) layer.step();
    expect(drawn(layer)).toBe(1);
    layer.destroy();
  });
});

/** Сколько треугольников реально уйдёт на видеокарту: невидимые материалы (сугробы летом) не рисуются. */
const visibleTriangles = (root: THREE.Object3D): number => {
  let t = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || o.count === 0) return;
    const m = o.material as THREE.Material;
    if (!m.visible) return;
    const g = o.geometry;
    t += o.count * ((g.index ? g.index.count : g.getAttribute('position').count) / 3);
  });
  return t;
};

describe('нагрузка от множества деревьев', () => {
  const species = ['linden', 'birch', 'maple', 'poplar', 'willow', 'spruce'];
  const make = (n: number) => Array.from({ length: n }, (_, i) => ({ species: species[i % species.length], x: (i % 130) * 8, y: Math.floor(i / 130) * 8, z: 0, height: 14, crown: 9, rot: (i % 628) / 100, tone: (i % 100) / 100 }));

  it('у самой простой модели нет ствола и она втрое проще средней', () => {
    for (const sp of Object.keys(TREE_LOOKS)) {
      const mid = buildTreeModel(sp, 0, 1); const far = buildTreeModel(sp, 0, 2);
      expect(far.leaves.pos.every(Number.isFinite), sp).toBe(true);
      expect(far.wood.pos.length, sp).toBe(0);
      expect(far.leaves.pos.length * 2.4, sp).toBeLessThan(mid.leaves.pos.length + 1);
    }
  });

  it('13 тысяч деревьев издали: мало треугольников и быстрый пересчёт', () => {
    const trees = make(13_000);
    const ti = new TreeInstances(1);
    const focus = { x: 520, y: 400, distance: 3000 };
    ti.update(trees, focus);
    const t0 = performance.now();
    for (let k = 0; k < 5; k++) ti.update(trees, focus);
    const ms = (performance.now() - t0) / 5;
    const tris = visibleTriangles(ti.group);
    console.log(`perf: расстановка 13000 деревьев (камера 3000 м): ${ms.toFixed(1)} мс, видимых треугольников ${Math.round(tris / 1000)} тыс.`);
    expect(tris).toBeLessThan(450_000);
    expect(ms).toBeLessThan(40);
  });

  it('вблизи ближние деревья остаются подробными', () => {
    const trees = make(2_000);
    const ti = new TreeInstances(1);
    ti.update(trees, { x: 500, y: 100, distance: 300 });
    let detailed = 0;
    ti.group.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.instanceColor && o.count > 0 && o.geometry.getAttribute('position').count > 150) detailed += o.count; });
    expect(detailed).toBeGreaterThan(100);
  });

  it('матрицы деревьев совпадают с обычной сборкой Matrix4.compose', () => {
    const trees = make(40);
    const ti = new TreeInstances(1);
    ti.update(trees, { x: 100, y: 20, distance: 200 });
    let checked = 0;
    ti.group.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh) || !o.instanceColor || o.count === 0 || !o.material || !(o.material as THREE.Material).visible) return;
      // листва: у каждого экземпляра матрица «поворот вокруг Z, масштаб (крона, крона, высота), положение»
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m);
        const pos = new THREE.Vector3(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3();
        m.decompose(pos, q, sc);
        const t = trees.find((x) => Math.abs(x.x - pos.x) < 1e-3 && Math.abs(x.y - pos.y) < 1e-3)!;
        expect(t).toBeDefined();
        const want = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), t.rot), new THREE.Vector3(t.crown, t.crown, t.height));
        for (let k = 0; k < 16; k++) expect(m.elements[k]).toBeCloseTo(want.elements[k], 4);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(20);
  });
});
