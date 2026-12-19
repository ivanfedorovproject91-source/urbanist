import { describe, expect, it } from 'vitest';
import { treeRadii } from '@/engine/rendering3d/features/TreeInstances';
import { createBuilding } from '@/modules/buildings/building';
import { CityModel } from '@/modules/city/model';
import { getFeaturePreset } from '@/modules/features/catalog';
import { createFeature } from '@/modules/features/feature';
import { forestTrees, MAX_TREES_PER_FOREST } from '@/modules/features/scatter';
import { getTemplate } from '@/modules/library/templates';

const forest = (points: Array<{ x: number; y: number }>, over = {}) =>
  ({ ...createFeature({ projectId: 'p', preset: getFeaturePreset('ft:forest:mixed')!, points, id: 'f1' }), ...over });

describe('леса на больших картах', () => {
  it('длинный тонкий лес по диагонали считается быстро и не превышает предел', () => {
    // раньше перебирался весь описанный прямоугольник: миллионы клеток и копирование контура на каждую
    const pts = [{ x: 0, y: 0 }, { x: 18000, y: 17900 }, { x: 18000, y: 17960 }, { x: 0, y: 60 }];
    const f = forest(pts, { curved: false });
    const m = new CityModel(); m.load([f]);
    const t0 = performance.now();
    const trees = forestTrees(m, f);
    const ms = performance.now() - t0;
    console.log(`perf: тонкий лес 18 км: ${Math.round(ms)} мс, деревьев ${trees.length}`);
    expect(trees.length).toBeGreaterThan(0);
    expect(trees.length).toBeLessThanOrEqual(MAX_TREES_PER_FOREST);
    expect(ms).toBeLessThan(3000);
  });

  it('лес с кривой границей и сотнями зданий внутри считается быстро и обходит дома', () => {
    const pts = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; const r = 500 + 80 * Math.sin(i * 3); return { x: Math.cos(a) * r, y: Math.sin(a) * r }; });
    const f = forest(pts, { curved: true, density: 1 });
    const houses = Array.from({ length: 400 }, (_, i) => createBuilding({ projectId: 'p', template: getTemplate('panel-5')!, center: { x: (i % 20) * 30 - 300, y: Math.floor(i / 20) * 30 - 300 }, rotation: 0 }));
    const m = new CityModel(); m.load([f, ...houses]);
    const t0 = performance.now();
    const trees = forestTrees(m, f);
    const ms = performance.now() - t0;
    console.log(`perf: лес с 400 домами: ${Math.round(ms)} мс, деревьев ${trees.length}`);
    expect(trees.length).toBeGreaterThan(100);
    expect(ms).toBeLessThan(3000);
    for (const h of houses.slice(0, 50)) {
      const bad = trees.filter((t) => Math.abs(t.x - h.center.x) < h.length / 2 && Math.abs(t.y - h.center.y) < h.width / 2);
      expect(bad).toHaveLength(0);
    }
  });

  it('расстановка осталась детерминированной', () => {
    const f = forest([{ x: 0, y: 0 }, { x: 300, y: 10 }, { x: 320, y: 260 }, { x: -10, y: 240 }]);
    const m = new CityModel(); m.load([f]);
    expect(forestTrees(m, f)).toEqual(forestTrees(m, f));
  });

  it('радиусы отбора деревьев устойчивы к некорректной высоте камеры', () => {
    expect(treeRadii(NaN).far).toBeGreaterThanOrEqual(2500);
    expect(treeRadii(-5).near).toBeGreaterThan(0);
    expect(treeRadii(10000).far).toBe(70000);
  });
});

describe('расчёт леса порциями', () => {
  it('порциями получается тот же результат, что и сразу, и расчёт действительно делится на шаги', async () => {
    const { forestTreesJob } = await import('@/modules/features/scatter');
    const f = forest([{ x: 0, y: 0 }, { x: 600, y: 10 }, { x: 640, y: 520 }, { x: -10, y: 480 }], { density: 1 });
    const m = new CityModel(); m.load([f]);
    const job = forestTreesJob(m, f, MAX_TREES_PER_FOREST, 0);
    let steps = 0; let r = job.next();
    while (!r.done) { steps++; r = job.next(); }
    expect(steps).toBeGreaterThan(3);
    expect(r.value).toEqual(forestTrees(m, f));
  });
});
