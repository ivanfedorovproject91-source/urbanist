/** Действия игрока: прицел, сломать, поставить, открыть дверь. */
import { AIR, STATE, blockById, defOfValue, makeValue, blockIndex, stateOfValue, type BlockDef } from './blocks';
import type { CityColliders } from './city';
import { blockHitsPlayer, type Player } from './physics';
import { raycastVoxels, type VoxelHit } from './raycast';
import { collisionBoxes, linksAt, type V3 } from './shapes';
import { BEDROCK_Z } from './terrain';
import { MAX_EDITS, inBounds, type VoxelWorld } from './world';

export const REACH = 6;

export type Target =
  | { kind: 'block'; hit: VoxelHit }
  | { kind: 'city'; point: V3; normal: V3; distance: number };

/** Что находится под прицелом: ближайшее из кубиков, грунта и объектов города. */
export function pickTarget(world: VoxelWorld, city: CityColliders, origin: V3, dir: V3, reach = REACH): Target | null {
  const block = raycastVoxels((i, j, k) => world.get(i, j, k), origin, dir, reach);
  const solid = city.raycast(origin, dir, block ? block.distance : reach);
  if (solid && (!block || solid.distance < block.distance)) {
    const t = solid.distance;
    return { kind: 'city', normal: solid.normal, distance: t, point: [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t] };
  }
  return block ? { kind: 'block', hit: block } : null;
}

export interface ActionResult { ok: boolean; message?: string }
const OK: ActionResult = { ok: true };
const no = (message?: string): ActionResult => ({ ok: false, message });

export function breakBlock(world: VoxelWorld, city: CityColliders, target: Target | null): ActionResult {
  if (!target) return no();
  if (target.kind === 'city') return no('Это часть города — меняется только в конструкторе');
  const { i, j, k, value } = target.hit;
  const def = defOfValue(value);
  if (!def) return no();
  if (def.unbreakable) return no('Коренную породу не пробить');
  // копать естественный грунт под объектами города нельзя; свои блоки убрать можно везде
  if (k < 0 && !world.edited(i, j, k)) {
    const name = city.coveredBy(i, j);
    if (name) return no(`Здесь стоит «${name}» — копать под объектом города нельзя`);
  }
  const list = [{ i, j, k, value: AIR }];
  if (def.shape === 'door') {
    const other = stateOfValue(value) & STATE.upper ? k - 1 : k + 1;
    if (defOfValue(world.get(i, j, other)) === def) list.push({ i, j, k: other, value: AIR });
  }
  return world.setMany(list) ? OK : no(`Достигнут предел: ${MAX_EDITS} изменений`);
}

/** Направление взгляда по сторонам света: 0 — север, 1 — восток, 2 — юг, 3 — запад. */
export function facingFromYaw(yaw: number): number {
  return ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
}

const replaceable = (v: number): boolean => v === AIR || defOfValue(v)?.id === 'tall_grass';

const facingOfNormal = (n: V3): number | null => {
  if (Math.abs(n[2]) > 0.5) return null;
  if (Math.abs(n[0]) > Math.abs(n[1])) return n[0] > 0 ? 3 : 1;
  return n[1] > 0 ? 2 : 0;
};

export interface PlaceContext { yaw: number; player: Player }

/** Использовать то, на что смотрим (дверь), иначе поставить выбранный блок. */
export function useOrPlace(world: VoxelWorld, city: CityColliders, target: Target | null, blockId: string | null, ctx: PlaceContext): ActionResult {
  if (!target) return no();
  if (target.kind === 'block' && defOfValue(target.hit.value)?.shape === 'door') {
    return toggleDoor(world, target.hit.i, target.hit.j, target.hit.k, ctx.player);
  }
  const def = blockId ? blockById(blockId) : null;
  if (!def) return no();
  return placeBlock(world, city, target, def, ctx);
}

export function toggleDoor(world: VoxelWorld, i: number, j: number, k: number, player: Player): ActionResult {
  const value = world.get(i, j, k);
  const def = defOfValue(value);
  if (!def || def.shape !== 'door') return no();
  const other = stateOfValue(value) & STATE.upper ? k - 1 : k + 1;
  const list = [{ i, j, k, value: value ^ STATE.open }];
  const o = world.get(i, j, other);
  if (defOfValue(o) === def) list.push({ i, j, k: other, value: o ^ STATE.open });
  if (list.some((c) => blockHitsPlayer(player, c.i, c.j, c.k, collisionBoxes(c.value)))) return no('Отойдите от двери');
  return world.setMany(list) ? OK : no();
}

export function placeBlock(world: VoxelWorld, city: CityColliders, target: Target, def: BlockDef, ctx: PlaceContext): ActionResult {
  let i: number; let j: number; let k: number;
  let normal: V3;
  let point: V3;
  if (target.kind === 'city') {
    normal = target.normal;
    point = target.point;
    [i, j, k] = [0, 1, 2].map((a) => Math.floor(point[a] + normal[a] * 0.02));
  } else {
    const h = target.hit;
    normal = h.normal;
    point = h.point;
    const aimed = defOfValue(h.value)!;
    // две одинаковые плиты складываются в целую ячейку
    if (aimed === def && def.shape === 'slab') {
      const top = (stateOfValue(h.value) & STATE.flip) !== 0;
      if ((!top && normal[2] > 0) || (top && normal[2] < 0)) {
        const full = blockById(def.id.replace(/_slab$/, '_block')) ?? blockById(def.id.replace(/_slab$/, ''));
        if (full?.shape === 'cube') return commit(world, ctx.player, [{ i: h.i, j: h.j, k: h.k, value: makeValue(blockIndex(full.id)) }]);
      }
    }
    if (aimed.id === 'tall_grass') [i, j, k] = [h.i, h.j, h.k];
    else [i, j, k] = [h.i + normal[0], h.j + normal[1], h.k + normal[2]];
  }
  if (!inBounds(i, j, k)) return no('Здесь строить нельзя: граница мира');
  if (!replaceable(world.get(i, j, k))) return no();
  if (k <= BEDROCK_Z) return no();

  const look = facingFromYaw(ctx.yaw);
  const frac = point[2] - Math.floor(point[2]);
  // нижняя грань или верхняя половина боковой — блок ставится «вверх ногами»
  const upper = normal[2] < -0.5 || (Math.abs(normal[2]) < 0.5 && frac > 0.5);
  const wall = facingOfNormal(normal);
  let state = look;
  if (def.shape === 'slab' || def.shape === 'stairs' || def.shape === 'wedge' || def.shape === 'corner') state |= upper ? STATE.flip : 0;
  if (def.shape === 'pyramid' && normal[2] < -0.5) state |= STATE.flip;
  if (def.shape === 'torch') state = wall === null ? 0 : wall | STATE.flip;
  if (def.shape === 'ladder') state = wall ?? look;
  // дверь встаёт у ближней к игроку стороны ячейки
  if (def.shape === 'door') state = look;

  const value = makeValue(blockIndex(def.id), state);
  if (def.shape === 'door') {
    if (!replaceable(world.get(i, j, k + 1))) return no('Для двери нужно две свободные клетки по высоте');
    return commit(world, ctx.player, [{ i, j, k, value }, { i, j, k: k + 1, value: value | STATE.upper }]);
  }
  return commit(world, ctx.player, [{ i, j, k, value }]);
}

function commit(world: VoxelWorld, player: Player, list: Array<{ i: number; j: number; k: number; value: number }>): ActionResult {
  const get = (i: number, j: number, k: number): number => world.get(i, j, k);
  if (list.some((c) => blockHitsPlayer(player, c.i, c.j, c.k, collisionBoxes(c.value, linksAt(get, c.i, c.j, c.k, c.value))))) return no();
  return world.setMany(list) ? OK : no(`Достигнут предел: ${MAX_EDITS} изменений`);
}
