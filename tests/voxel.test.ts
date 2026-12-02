import { describe, expect, it } from 'vitest';
import { STATE, blockById, blockIndex, makeValue, valueOf, BLOCKS, defOfValue } from '@/modules/voxel/blocks';
import { VoxelWorld, parseVoxelData } from '@/modules/voxel/world';
import { naturalValue } from '@/modules/voxel/terrain';
import { raycastVoxels } from '@/modules/voxel/raycast';
import { buildChunkMesh } from '@/modules/voxel/mesher';
import { findSpawn, newPlayer, stepPlayer, type PhysicsWorld, type MoveInput } from '@/modules/voxel/physics';
import { CityColliders, physicsFor } from '@/modules/voxel/city';
import { breakBlock, pickTarget, placeBlock, useOrPlace } from '@/modules/voxel/actions';
import { CityModel } from '@/modules/city/model';
import { createBuilding } from '@/modules/buildings/building';
import { getTemplate } from '@/modules/library/templates';
import { buildExport, parseImport, serializeExport } from '@/modules/save/exchange';
import { createProject } from '@/modules/city/createProject';

const idle: MoveInput = { dx: 0, dy: 0, jump: false, down: false, run: false };
const setup = () => {
  const world = new VoxelWorld();
  const model = new CityModel();
  const city = new CityColliders(model);
  return { world, model, city, phys: physicsFor(world, city) };
};
const run = (phys: PhysicsWorld, p: ReturnType<typeof newPlayer>, input: Partial<MoveInput>, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepPlayer(phys, p, { ...idle, ...input }, 1 / 60);
};

describe('каталог блоков', () => {
  it('идентификаторы уникальны', () => {
    expect(new Set(BLOCKS.map((b) => b.id)).size).toBe(BLOCKS.length);
  });
  it('есть кирпич, бетон, дерево, окна, двери, ступени, скаты, фонари', () => {
    for (const id of ['brick', 'concrete', 'planks', 'glass_pane', 'door_wood', 'brick_stairs', 'roof_red_wedge', 'torch', 'lantern']) expect(blockById(id)).not.toBeNull();
  });
});

describe('мир', () => {
  it('грунт: трава сверху, камень глубоко, коренная порода внизу, воздух над землёй', () => {
    expect(defOfValue(naturalValue(0, 0, -1))!.id).toBe('grass');
    expect(defOfValue(naturalValue(0, 0, -3))!.id).toBe('dirt');
    expect(naturalValue(5, 5, 0)).toBe(0);
    expect(defOfValue(naturalValue(3, 3, -32))!.id).toBe('bedrock');
  });

  it('хранит только отличия и возвращает ячейку в естественное состояние без записи', () => {
    const { world } = setup();
    const brick = valueOf('brick');
    world.set(1, 1, 0, brick);
    expect(world.get(1, 1, 0)).toBe(brick);
    expect(world.size).toBe(1);
    world.set(1, 1, 0, 0);
    expect(world.size).toBe(0);
    world.set(1, 1, -2, 0); // выкопано
    expect(world.get(1, 1, -2)).toBe(0);
    expect(world.size).toBe(1);
  });

  it('сохраняет и загружает, проверяет чужие данные', () => {
    const { world } = setup();
    world.setMany([{ i: 0, j: 0, k: 0, value: valueOf('brick') }, { i: 2, j: 0, k: -3, value: 0 }, { i: 3, j: 1, k: 0, value: valueOf('brick_stairs', 2 | STATE.flip) }]);
    const data = JSON.parse(JSON.stringify(world.serialize()));
    const copy = new VoxelWorld();
    expect(copy.load(parseVoxelData(data))).toBe(0);
    expect(copy.get(0, 0, 0)).toBe(world.get(0, 0, 0));
    expect(copy.get(2, 0, -3)).toBe(0);
    expect(copy.get(3, 1, 0)).toBe(valueOf('brick_stairs', 2 | STATE.flip));
    expect(parseVoxelData({ v: 2 })).toBeNull();
    expect(parseVoxelData({ v: 1, palette: ['x'], cells: [1, 2, 3] })).toBeNull();
    const evil = new VoxelWorld();
    expect(evil.load({ v: 1, palette: ['brick', 'нет_такого'], cells: [0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 9e9, 0, 0, 0, 0, 5, 5, 5, 7, 0] })).toBe(3);
    expect(evil.size).toBe(1);
  });

  it('неизвестные блоки из будущих версий пропускаются, а не ломают загрузку', () => {
    const w = new VoxelWorld();
    expect(w.load({ v: 1, palette: ['block_from_future'], cells: [0, 0, 0, 0, 0] })).toBe(1);
  });
});

describe('прицел', () => {
  it('попадает в блок и выдаёт нормаль грани', () => {
    const { world } = setup();
    world.set(5, 0, 0, valueOf('brick'));
    const hit = raycastVoxels((i, j, k) => world.get(i, j, k), [0.5, 0.5, 0.5], [1, 0, 0], 10)!;
    expect([hit.i, hit.j, hit.k]).toEqual([5, 0, 0]);
    expect(hit.normal).toEqual([-1, 0, 0]);
    expect(hit.distance).toBeCloseTo(4.5);
  });
  it('смотрит вниз в землю: попадает в верхнюю грань травы', () => {
    const { world } = setup();
    const hit = raycastVoxels((i, j, k) => world.get(i, j, k), [0.5, 0.5, 1.6], [0, 0, -1], 6)!;
    expect(hit.k).toBe(-1);
    expect(hit.normal).toEqual([0, 0, 1]);
  });
  it('проходит мимо нижней плиты над её верхом', () => {
    const { world } = setup();
    world.set(2, 0, 0, valueOf('brick_slab'));
    expect(raycastVoxels((i, j, k) => world.get(i, j, k), [0.5, 0.5, 0.8], [1, 0, 0], 6)).toBeNull();
  });
});

describe('строительство и копание', () => {
  it('ставит блок на землю, ломает его, дверь занимает две клетки', () => {
    const { world, city } = setup();
    const player = newPlayer(10, 10, 0);
    const down = pickTarget(world, city, [0.5, 0.5, 1.6], [0, 0, -1])!;
    expect(placeBlock(world, city, down, blockById('brick')!, { yaw: 0, player }).ok).toBe(true);
    expect(world.get(0, 0, 0)).toBe(valueOf('brick'));
    const top = pickTarget(world, city, [0.5, 0.5, 2.6], [0, 0, -1])!;
    expect(breakBlock(world, city, top).ok).toBe(true);
    expect(world.get(0, 0, 0)).toBe(0);

    const t2 = pickTarget(world, city, [3.5, 0.5, 1.6], [0, 0, -1])!;
    expect(placeBlock(world, city, t2, blockById('door_wood')!, { yaw: 0, player }).ok).toBe(true);
    expect(defOfValue(world.get(3, 0, 0))!.id).toBe('door_wood');
    expect(world.get(3, 0, 1) & STATE.upper).toBeTruthy();
    // клик по двери открывает её
    const door = pickTarget(world, city, [3.5, -3, 1.0], [0, 1, 0])!;
    expect(useOrPlace(world, city, door, 'brick', { yaw: 0, player }).ok).toBe(true);
    expect(world.get(3, 0, 0) & STATE.open).toBeTruthy();
    // ломается обе половины
    const door2 = pickTarget(world, city, [3.1, -3, 1.5], [0, 1, 0])!;
    expect(breakBlock(world, city, door2).ok).toBe(true);
    expect(world.get(3, 0, 0)).toBe(0);
    expect(world.get(3, 0, 1)).toBe(0);
  });

  it('копает вниз траншею, коренную породу не пробивает', () => {
    const { world, city } = setup();
    for (let k = -1; k > -32; k--) {
      const t = pickTarget(world, city, [0.5, 0.5, 2], [0, 0, -1], 40)!;
      expect(t.kind).toBe('block');
      const r = breakBlock(world, city, t);
      if (k === -31) expect(r.ok).toBe(true);
    }
    const t = pickTarget(world, city, [0.5, 0.5, 2], [0, 0, -1], 60)!;
    expect(breakBlock(world, city, t).ok).toBe(false);
  });

  it('нельзя копать под зданием, но свои блоки рядом убрать можно', () => {
    const { world, city, model } = setup();
    const tpl = getTemplate('panel-5')!;
    model.add([createBuilding({ projectId: 'p', template: tpl, center: { x: 0, y: 0 } })]);
    // сверху луч попадает в крышу здания — это часть города, её не сломать
    const roof = pickTarget(world, city, [0.5, 0.5, 60], [0, 0, -1], 80);
    expect(roof?.kind).toBe('city');
    expect(breakBlock(world, city, roof).ok).toBe(false);
    // грунт под зданием защищён
    const ground = pickTarget(world, city, [0.5, 0.5, 1.5], [0, 0, -1], 5)!;
    expect(ground.kind).toBe('block');
    const r = breakBlock(world, city, ground);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('копать');
  });
});

describe('физика', () => {
  it('падает на землю и стоит на ней', () => {
    const { phys } = setup();
    const p = newPlayer(0.5, 0.5, 5);
    run(phys, p, {}, 2);
    expect(p.z).toBeCloseTo(0, 2);
    expect(p.onGround).toBe(true);
  });

  it('прыгает примерно на метр с четвертью и не пролезает в блок высотой в два', () => {
    const { phys, world } = setup();
    const p = newPlayer(0.5, 0.5, 0);
    run(phys, p, {}, 0.2);
    let max = 0;
    for (let t = 0; t < 1; t += 1 / 60) { stepPlayer(phys, p, { ...idle, jump: t < 0.05 }, 1 / 60); max = Math.max(max, p.z); }
    expect(max).toBeGreaterThan(1.1);
    expect(max).toBeLessThan(1.5);
    world.setMany([{ i: 3, j: 0, k: 0, value: valueOf('brick') }, { i: 3, j: 0, k: 1, value: valueOf('brick') }]);
    const q = newPlayer(0.5, 0.5, 0);
    run(phys, q, { dx: 1 }, 2);
    expect(q.x).toBeLessThan(3 - 0.29);
  });

  it('поднимается по ступеням и скату без прыжка, но не на целый блок', () => {
    const { phys, world } = setup();
    for (let i = 0; i < 4; i++) world.set(2 + i, 0, 0, valueOf('brick_slab'));
    const p = newPlayer(0.5, 0.5, 0);
    run(phys, p, { dx: 1 }, 1.2);
    expect(p.z).toBeCloseTo(0.5, 1);

    const stairs = setup();
    // ступени «лицом» на восток: высокая сторона у восточного края
    stairs.world.setMany([0, 1, 2, 3].map((n) => ({ i: 2 + n, j: 0, k: n === 0 ? 0 : 0, value: valueOf('brick_stairs', 1) })));
    const q = newPlayer(0.5, 0.5, 0);
    run(stairs.phys, q, { dx: 1 }, 1.0);
    expect(q.z).toBeGreaterThanOrEqual(0.5 - 1e-6);

    const wall = setup();
    wall.world.set(2, 0, 0, valueOf('brick'));
    const r = newPlayer(0.5, 0.5, 0);
    run(wall.phys, r, { dx: 1 }, 1.5);
    expect(r.z).toBe(0);
    expect(r.x).toBeLessThan(2);
  });

  it('падает в вырытую яму и вылезает по лестнице', () => {
    const { phys, world } = setup();
    world.setMany([-1, -2, -3].map((k) => ({ i: 0, j: 0, k, value: 0 })));
    const p = newPlayer(0.5, 0.5, 1);
    run(phys, p, {}, 1.5);
    expect(p.z).toBeCloseTo(-3, 1);
    world.setMany([-3, -2, -1, 0].map((k) => ({ i: 0, j: 0, k, value: valueOf('ladder', 0) })));
    run(phys, p, { jump: true }, 2);
    expect(p.z).toBeGreaterThan(-0.5);
  });

  it('летает и садится', () => {
    const { phys } = setup();
    const p = newPlayer(0.5, 0.5, 0);
    p.flying = true;
    run(phys, p, { jump: true }, 1);
    expect(p.z).toBeGreaterThan(5);
    run(phys, p, { down: true }, 4);
    expect(p.flying).toBe(false);
    expect(p.z).toBeCloseTo(0, 1);
  });

  it('здание города твёрдое, на крыше можно стоять, появление не внутри стены', () => {
    const { phys, model } = setup();
    model.add([createBuilding({ projectId: 'p', template: getTemplate('panel-5')!, center: { x: 0, y: 0 } })]);
    const b = model.list()[0];
    const p = findSpawn(phys, 0, 0, 0);
    expect(p.z).toBeGreaterThan(5);
    const q = newPlayer(-60, 0, 0);
    run(phys, q, { dx: 1 }, 6);
    expect(q.x).toBeLessThan(-(b.kind === 'building' ? b.length / 2 : 0) + 0.01);
  });
});

describe('построение сетки', () => {
  it('куб рисует 6 граней, соседние кубы скрывают внутренние', () => {
    const { world } = setup();
    world.set(1, 1, 0, valueOf('brick'));
    expect(buildChunkMesh(world, 0, 0, 0, () => 0).pos.length / 3).toBe(30); // низ скрыт землёй
    world.set(2, 1, 0, valueOf('brick'));
    expect(buildChunkMesh(world, 0, 0, 0, () => 0).pos.length / 3).toBe(48);
  });

  it('все формы строятся и дают освещение в диапазоне 0–1', () => {
    const { world } = setup();
    let x = 0;
    for (const b of BLOCKS) { world.set(x % 16, Math.floor(x / 16), 0, valueOf(b.id, 1)); x++; }
    const mesh = buildChunkMesh(world, 0, 0, 0, () => 0);
    expect(mesh.pos.length).toBeGreaterThan(0);
    expect(mesh.pos.length / 3).toBe(mesh.light.length / 3);
    expect(mesh.pos.every(Number.isFinite)).toBe(true);
    expect(mesh.light.every((v) => v >= 0 && v <= 1.0001)).toBe(true);
  });

  it('под землёй темно, факел освещает', () => {
    const { world } = setup();
    // комната в земле: выкопаны ячейки (3..5, 3, -3)
    world.setMany([3, 4, 5].map((i) => ({ i, j: 3, k: -3, value: 0 })));
    const dark = buildChunkMesh(world, 0, 0, -1, () => 0);
    expect(dark.pos.length).toBeGreaterThan(0);
    const maxOf = (m: { light: number[] }, c: number) => Math.max(...m.light.filter((_, n) => n % 3 === c));
    expect(maxOf(dark, 0)).toBe(0);
    expect(maxOf(dark, 1)).toBe(0);
    world.set(4, 3, -3, valueOf('torch'));
    const lit = buildChunkMesh(world, 0, 0, -1, () => 0);
    expect(maxOf(lit, 1)).toBeGreaterThan(0.5);
  });

  it('вырытый верхний слой пропускает небесный свет', () => {
    const { world } = setup();
    world.setMany([{ i: 4, j: 4, k: -1, value: 0 }, { i: 4, j: 4, k: -2, value: 0 }]);
    const m = buildChunkMesh(world, 0, 0, -1, () => 0);
    expect(Math.max(...m.light.filter((_, n) => n % 3 === 0))).toBe(1);
  });
});

describe('файл проекта', () => {
  const project = () => createProject({ name: 'T', region: '', country: '', foundedYear: null, kind: 'city', history: '', initialPopulation: null, description: '' });
  it('кубики попадают в экспорт и возвращаются при импорте; старые файлы читаются', () => {
    const world = new VoxelWorld();
    world.set(0, 0, 0, valueOf('brick'));
    const p = project();
    const file = buildExport(p, [], [], new Date(), world.serialize());
    const res = parseImport(serializeExport(file));
    expect(res.blocks?.cells.length).toBe(5);
    const old = buildExport(p, [], []);
    expect('blocks' in old).toBe(false);
    expect(parseImport(serializeExport(old)).blocks).toBeNull();
    const broken = JSON.parse(serializeExport(file));
    broken.blocks = { v: 7 };
    const r = parseImport(JSON.stringify(broken));
    expect(r.blocks).toBeNull();
    expect(r.warnings.length).toBe(1);
  });
  it('индекс блока стабилен по идентификатору', () => {
    expect(blockIndex('brick')).toBeGreaterThan(0);
    expect(makeValue(blockIndex('brick'), 3) >> 8).toBe(blockIndex('brick'));
  });
});
