import { describe, expect, it } from 'vitest';
import { buildFeature } from '@/engine/rendering3d/features/build';
import { earClip, signedArea } from '@/engine/rendering3d/features/kit';
import { spansOf } from '@/engine/rendering3d/features/lines';
import { buildTreeModel, TREE_LOOKS } from '@/engine/rendering3d/features/treeGeometry';
import { planTriangles } from '@/engine/rendering/featurePlan';
import { createBuilding } from '@/modules/buildings/building';
import { CityModel } from '@/modules/city/model';
import { cloneObject, hasPoints, parseObject, rectOf } from '@/modules/city/objects';
import { FEATURE_PRESETS, FEATURE_SPECS, getFeaturePreset, TREE_SPECIES } from '@/modules/features/catalog';
import { createFeature, featureBounds, hitFeature, sanitizeFeaturePatch, shapeOf } from '@/modules/features/feature';
import { forestTrees, ForestTracker, treeRowSpots } from '@/modules/features/scatter';
import { getTemplate } from '@/modules/library/templates';

const AT = { x: 1000, y: -500 };
const pointsFor = (shape: string, k = 1) =>
  shape === 'point' ? [AT]
    : shape === 'line' ? [AT, { x: AT.x + 120 * k, y: AT.y }, { x: AT.x + 200 * k, y: AT.y + 60 * k }]
      : [AT, { x: AT.x + 140 * k, y: AT.y + 5 }, { x: AT.x + 150 * k, y: AT.y + 100 * k }, { x: AT.x - 10, y: AT.y + 90 * k }];

const make = (id: string, k = 1) => {
  const preset = getFeaturePreset(id)!;
  return createFeature({ projectId: 'p', preset, points: pointsFor(preset.shape, k), id: `obj-${id}` });
};

const vertices = (id: string, patch = {}, k = 1) => {
  const o = make(id, k);
  const s = buildFeature({ ...o, ...sanitizeFeaturePatch(o, patch) });
  return s.mesh.vertexCount + s.wires.length / 3 + s.trees.length;
};

describe('каталог объектов окружения', () => {
  it('идентификаторы позиций библиотеки не повторяются, параметры в пределах', () => {
    expect(new Set(FEATURE_PRESETS.map((p) => p.id)).size).toBe(FEATURE_PRESETS.length);
    for (const p of FEATURE_PRESETS) {
      for (const [key, field] of Object.entries(FEATURE_SPECS[p.type].fields)) {
        const v = p.params[key as 'height'];
        expect(v, `${p.id}.${key}`).toBeGreaterThanOrEqual(field!.min);
        expect(v, `${p.id}.${key}`).toBeLessThanOrEqual(field!.max);
      }
    }
  });

  it.each(FEATURE_PRESETS.map((p) => p.id))('%s: строится без ошибок, переживает сохранение и копирование', (id) => {
    const o = make(id);
    const scene = buildFeature(o);
    if (o.type !== 'forest') expect(scene.mesh.vertexCount + scene.wires.length + scene.trees.length).toBeGreaterThan(0);
    for (const b of scene.mesh.buckets.values()) {
      expect(b.pos.every(Number.isFinite)).toBe(true);
      expect(b.nor.every(Number.isFinite)).toBe(true);
      expect(b.uv.length / 2).toBe(b.pos.length / 3);
    }
    expect(scene.wires.every(Number.isFinite)).toBe(true);
    expect(scene.mesh.vertexCount).toBeLessThan(1_000_000);
    expect(parseObject(JSON.parse(JSON.stringify(o)), 'p')).toEqual(o);
    const copy = cloneObject(o, 10, 0, '2026-01-01T00:00:00.000Z', 'copy');
    expect(copy.kind === 'feature' && copy.points[0].x).toBe(o.points[0].x + 10);
    expect(planTriangles(scene).every((t) => t.pts.every(Number.isFinite))).toBe(true);
    const b = featureBounds(o);
    expect(b.maxX).toBeGreaterThan(b.minX);
  });

  it('при увеличении объект достраивается', () => {
    for (const id of ['ft:fence:po2', 'ft:fence:picket', 'ft:fence:rabitz', 'ft:powerLine:kv110', 'ft:utilityLine:wood', 'ft:pipeRack', 'ft:heatPipe', 'ft:lampLine:cobra']) {
      expect(vertices(id, {}, 5), id).toBeGreaterThan(vertices(id));
    }
    expect(vertices('ft:garageRow:brick', { length: 100 })).toBeGreaterThan(vertices('ft:garageRow:brick', { length: 14 }));
    expect(vertices('ft:playgroundSoviet', { length: 60, width: 40 })).toBeGreaterThan(vertices('ft:playgroundSoviet', { length: 10, width: 8 }));
    expect(vertices('ft:swing', { length: 12 })).toBeGreaterThan(vertices('ft:swing'));
  });

  it('высота мачты задаётся пользователем', () => {
    for (const h of [30, 215, 500]) {
      const o = make('ft:guyedMast:rc9');
      const s = buildFeature({ ...o, ...sanitizeFeaturePatch(o, { height: h }) });
      let top = 0;
      for (const b of s.mesh.buckets.values()) for (let i = 2; i < b.pos.length; i += 3) top = Math.max(top, b.pos[i]);
      expect(top).toBeGreaterThanOrEqual(h);
      expect(top).toBeLessThan(h * 1.06 + 3);
    }
    expect(make('ft:guyedMast:rc9').height).toBe(215);
  });

  it('изменения ограничиваются пределами; смена варианта подставляет его размеры', () => {
    const fence = make('ft:fence:po2');
    expect(sanitizeFeaturePatch(fence, { height: 99 }).height).toBe(6);
    expect(sanitizeFeaturePatch(fence, { variant: 'low' }).height).toBe(0.5);
    expect(sanitizeFeaturePatch(fence, { variant: 'нет такого' }).variant).toBeUndefined();
    expect(sanitizeFeaturePatch(fence, { color: 'red' }).color).toBeUndefined();
    const tree = make('ft:tree:birch');
    expect(sanitizeFeaturePatch(tree, { length: 12 })).toMatchObject({ length: 12, width: 12 });
    expect(sanitizeFeaturePatch(tree, { variant: 'spruce' })).toMatchObject({ height: 17, length: 6, width: 6 });
    const car = make('ft:car:sedan');
    expect(sanitizeFeaturePatch(car, { length: 50 }).length).toBeUndefined();
    expect(sanitizeFeaturePatch(car, { variant: 'bus' }).length).toBe(11);
  });

  it('повреждённые записи отклоняются', () => {
    const o = make('ft:river');
    expect(parseObject({ ...o, type: 'ракета-носитель' }, 'p')).toBeNull();
    expect(parseObject({ ...o, points: [AT] }, 'p')).toBeNull();
    expect(parseObject({ ...o, projectId: 'другой' }, 'p')).toBeNull();
  });

  it('выбор: точка по пятну, линия по полосе, площадь по всей поверхности', () => {
    expect(hitFeature(make('ft:bench'), AT, 0)).toBe(true);
    expect(hitFeature(make('ft:bench'), { x: AT.x + 20, y: AT.y }, 1)).toBe(false);
    expect(hitFeature(make('ft:river'), { x: AT.x + 60, y: AT.y + 15 }, 1)).toBe(true);
    expect(hitFeature(make('ft:lake'), { x: AT.x + 70, y: AT.y + 45 }, 1)).toBe(true);
    expect(rectOf(make('ft:bench'))).not.toBeNull();
    expect(rectOf(make('ft:river'))).toBeNull();
    expect(hasPoints(make('ft:bench'))).toBe(false);
    expect(hasPoints(make('ft:lake'))).toBe(true);
  });
});

describe('леса и деревья', () => {
  const load = (...objs: Parameters<CityModel['load']>[0]) => { const m = new CityModel(); m.load(objs); return m; };

  it('расстановка детерминирована, густота меняет число деревьев', () => {
    const f = make('ft:forest:mixed');
    const m = load(f);
    const a = forestTrees(m, f);
    expect(a.length).toBeGreaterThan(50);
    expect(forestTrees(m, f)).toEqual(a);
    expect(forestTrees(m, { ...f, density: 1 }).length).toBeGreaterThan(forestTrees(m, { ...f, density: 0.1 }).length * 2);
  });

  it('на здании, в воде и на дороге деревья не растут', () => {
    const f = { ...make('ft:forest:mixed'), curved: false };
    const house = createBuilding({ projectId: 'p', template: getTemplate('panel-9')!, center: { x: AT.x + 70, y: AT.y + 45 }, rotation: 0 });
    const m = load(f, house);
    const inside = forestTrees(m, f).filter((t) => Math.abs(t.x - house.center.x) < house.length / 2 && Math.abs(t.y - house.center.y) < house.width / 2);
    expect(inside).toHaveLength(0);
  });

  it('число деревьев в огромном лесу ограничено', () => {
    const f = { ...make('ft:forest:spruce', 60), curved: false, density: 1 };
    expect(forestTrees(load(f), f).length).toBeLessThanOrEqual(7000);
  });

  it('лес пересчитывается, когда рядом появляется или исчезает объект', () => {
    const f = make('ft:forest:mixed');
    const m = load(f);
    const tracker = new ForestTracker();
    tracker.reset(m);
    const bench = createFeature({ projectId: 'p', preset: getFeaturePreset('ft:bench')!, points: [{ x: AT.x + 50, y: AT.y + 50 }], id: 'b1' });
    m.add([bench]);
    expect(tracker.affected(m, ['b1']).has(f.id)).toBe(true);
    m.remove(['b1']);
    expect(tracker.affected(m, ['b1']).has(f.id)).toBe(true);
  });

  it('аллея удлиняется деревьями с заданным шагом', () => {
    const row = make('ft:treeRow:linden');
    expect(treeRowSpots({ ...row, spacing: 5 }).length).toBeGreaterThan(treeRowSpots({ ...row, spacing: 20 }).length * 3);
  });

  it('у каждой породы есть модель; дальняя заметно проще ближней', () => {
    for (const s of TREE_SPECIES) {
      expect(TREE_LOOKS[s.id], s.id).toBeDefined();
      const near = buildTreeModel(s.id, 0, 0); const far = buildTreeModel(s.id, 0, 1);
      expect(near.leaves.pos.every(Number.isFinite)).toBe(true);
      expect(near.leaves.pos.length + near.wood.pos.length).toBeGreaterThan((far.leaves.pos.length + far.wood.pos.length) * 2.5);
    }
  });
});

describe('геометрические помощники', () => {
  it('триангуляция вогнутого контура сохраняет площадь', () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 3 }, { x: 0, y: 10 }];
    const sum = earClip(pts).reduce((s, t) => s + Math.abs(signedArea(t.map((i) => pts[i]))), 0);
    expect(sum).toBeCloseTo(Math.abs(signedArea(pts)), 6);
  });
  it('опоры стоят на концах, в углах и с заданным шагом', () => {
    const { stations, spans } = spansOf([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }], 25);
    expect(stations).toHaveLength(7);
    expect(spans).toHaveLength(6);
    expect(stations[4]).toMatchObject({ x: 100, y: 0, deg: 45 });
  });
  it('форма объектов каталога соответствует описанию', () => {
    expect(shapeOf({ type: 'quarry' })).toBe('area');
    expect(shapeOf({ type: 'fence' })).toBe('line');
    expect(shapeOf({ type: 'rocket' })).toBe('point');
  });
});
