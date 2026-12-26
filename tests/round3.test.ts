import { describe, expect, it } from 'vitest';
import { DeckIndex } from '@/modules/linear/elevation';
import { createRoad } from '@/modules/linear/linear';
import { ROAD_PRESETS } from '@/modules/library/linearPresets';
import { defaultHouseNo, plateSpot } from '@/modules/buildings/plates';
import { newPlayer, stepPlayer, type PhysicsWorld } from '@/modules/voxel/physics';

const st = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
describe('эстакады: высота под точкой', () => {
  const bridge = createRoad({ projectId: 'p', points: [{ x: 0, y: 0 }, { x: 400, y: 0 }], preset: { ...st, level: 'bridge' } });
  const idx = new DeckIndex(() => [bridge]);
  it('на съезде низко, в середине — на полной высоте, вне полотна — нет', () => {
    expect(idx.at(2, 0)!).toBeLessThan(0.3);
    expect(idx.at(200, 0)!).toBeCloseTo(6, 0);
    expect(idx.at(200, 40)).toBeNull();
  });
  it('луч от камеры попадает в полотно, а не в землю под ним', () => {
    const hit = idx.pickAlong({ x: 200, y: -60, z: 40 }, (() => { const l = Math.hypot(0, 60, -34); return { x: 0, y: 60 / l, z: -34 / l }; })(), null);
    expect(hit && Math.abs(hit.z - 6) < 0.5).toBe(true);
  });
});

describe('адресные таблички на обычных домах', () => {
  const b = { id: 'b1', category: 'residential', center: { x: 10, y: 20 }, rotation: 0, length: 40, width: 12, floors: 5, floorHeight: 2.8 } as never;
  it('по умолчанию на фасаде; «без таблички» убирает; номер стабилен', () => {
    expect(plateSpot(b)).not.toBeNull();
    expect(plateSpot({ ...(b as object), plate: 'none' } as never)).toBeNull();
    expect(defaultHouseNo('b1')).toBe(defaultHouseNo('b1'));
  });
  it('нежилые дома без таблички', () => {
    expect(plateSpot({ ...(b as object), category: 'industrial' } as never)).toBeNull();
  });
});

describe('Minecraft: эстакада и заборы', () => {
  const noInput = { dx: 0, dy: 0, jump: false, down: false, sprint: false, fly: false } as never;
  it('игрок встаёт на полотно эстакады и стоит на нём, не проваливаясь', () => {
    const world = { get: () => 0, solids: () => [], lid: () => false, floor: () => 6 } as unknown as PhysicsWorld;
    const p = newPlayer(0, 0, 6.2);
    for (let i = 0; i < 60; i++) stepPlayer(world, p, noInput, 1 / 60);
    expect(p.z).toBeCloseTo(6, 1);
    expect(p.onGround).toBe(true);
  });
  it('под эстакадой игрок остаётся на земле', () => {
    const world = { get: () => 0, solids: () => [], lid: () => false, floor: () => 6 } as unknown as PhysicsWorld;
    const p = newPlayer(0, 0, 0);
    for (let i = 0; i < 60; i++) stepPlayer(world, p, noInput, 1 / 60);
    expect(p.z).toBeLessThan(0.5);
  });
});

import { CityModel } from '@/modules/city/model';
import { CityColliders } from '@/modules/voxel/city';
import { FEATURE_PRESETS } from '@/modules/features/catalog';
import { createFeature, parseFeature } from '@/modules/features/feature';

describe('Minecraft: забор — твёрдый', () => {
  it('забор даёт стенки по звеньям, скамейка и дом с надписью — твёрдые', () => {
    const model = new CityModel();
    const fence = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.type === 'fence')!, points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }] });
    const bench = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.type === 'bench')!, points: [{ x: 5, y: 5 }] });
    const house = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.id === 'ft:refBlock9:live')!, points: [{ x: 40, y: 40 }] });
    model.load([fence, bench, house]);
    const c = new CityColliders(model);
    expect(c.solidsNear(10, 0, 5).length).toBeGreaterThanOrEqual(1);
    expect(c.solidsNear(20, 8, 4).length).toBeGreaterThanOrEqual(1);
    expect(c.solidsNear(5, 5, 3).length).toBeGreaterThanOrEqual(1);
    expect(c.solidsNear(40, 40, 3).length).toBeGreaterThanOrEqual(1);
    c.destroy();
  });
});

import { emittersFromPositions } from '@/modules/features/fx';
import { buildFeature } from '@/engine/rendering3d/features/build';
describe('итерация 5: подсветка, палатка, АЗС', () => {
  it('огни подсветки стоят на самой геометрии башни, а не в воздухе', () => {
    for (const id of ['ft:ostankino', 'ft:moscowCity:federation']) {
      const preset = FEATURE_PRESETS.find((p) => p.id === id)!;
      const o = createFeature({ projectId: 'p', preset, points: [{ x: 0, y: 0 }] });
      const bucketPos = [...buildFeature(o).mesh.buckets.values()].map((b) => b.pos);
      const em = emittersFromPositions(bucketPos, o.height);
      expect(em.length, id).toBeGreaterThan(4);
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity; let maxZ = 0;
      for (const pos of bucketPos) for (let i = 0; i < pos.length; i += 3) { minX = Math.min(minX, pos[i]); maxX = Math.max(maxX, pos[i]); minY = Math.min(minY, pos[i + 1]); maxY = Math.max(maxY, pos[i + 1]); maxZ = Math.max(maxZ, pos[i + 2]); }
      for (const e of em) { expect(e.x).toBeGreaterThan(minX - 1.2); expect(e.x).toBeLessThan(maxX + 1.2); expect(e.y).toBeGreaterThan(minY - 1.2); expect(e.y).toBeLessThan(maxY + 1.2); expect(e.z).toBeLessThanOrEqual(maxZ + 1); }
    }
  });
  it('палатка с шаурмой: меню, картинки на четырёх сторонах, пределы', () => {
    const preset = FEATURE_PRESETS.find((p) => p.id === 'ft:shawarmaTent')!;
    const o = createFeature({ projectId: 'p', preset, points: [{ x: 0, y: 0 }] });
    const jpeg = `data:image/jpeg;base64,${'A'.repeat(200)}`;
    const full = { ...o, adImage: jpeg, adImage2: jpeg, adImage3: jpeg, adImage4: jpeg, adFits: '1.2,0.1,0;1,0,0;0.8,0,0.1', menu: 'Шаурма — 220\nЧай — 30', sign: 'МОЯ ШАВЕРМА' };
    const scene = buildFeature(full);
    expect(scene.signs.filter((s) => s.image).length).toBe(5); // торцы ×2, задняя стенка, две нижние панели фасада
    expect(scene.signs.some((s) => s.text === 'МОЯ ШАВЕРМА')).toBe(true);
    expect(scene.signs.some((s) => s.text === '220')).toBe(true);
    const back = parseFeature(JSON.parse(JSON.stringify(full)), 'p')!;
    expect(back.adImage4).toBe(jpeg);
    expect(back.menu.split('\n').length).toBe(2);
    expect(back.adFits).toBe('1.2,0.1,0;1,0,0;0.8,0,0.1');
    expect(buildFeature(o).signs.length).toBeGreaterThan(8); // и без картинок вывеска, меню и надписи на месте
  });
  it('новая АЗС строится без машин и с ценовой стелой', () => {
    const o = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.id === 'ft:gasStationPro:modern')!, points: [{ x: 0, y: 0 }] });
    const scene = buildFeature(o);
    expect(scene.signs.some((s) => s.text === 'АИ-95')).toBe(true);
    expect(scene.trees.length).toBe(0);
  });
});
