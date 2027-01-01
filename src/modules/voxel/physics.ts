/** Движение игрока: ходьба, прыжок, подъём на полублок, лестницы, полёт и столкновения с кубиками и городом. */
import { localToWorld, worldToLocal } from '@/engine/geometry/rect';
import { defOfValue } from './blocks';
import type { CitySolid } from './city';
import { collisionBoxes, linksAt, type Box } from './shapes';
import { BEDROCK_Z } from './terrain';

export const PLAYER = { half: 0.3, height: 1.8, eye: 1.62, sneakEye: 1.32 } as const;
export const SPEED = { walk: 4.3, run: 7, sneak: 1.5, fly: 11, flyRun: 24, climb: 3 } as const;
const GRAVITY = 28;
const JUMP_VELOCITY = 8.6; // высота прыжка ≈ 1,25 блока
const TERMINAL = 40;
const STEP_HEIGHT = 0.6;

export interface Player {
  /** Центр ступней. */
  x: number; y: number; z: number;
  vz: number;
  onGround: boolean;
  flying: boolean;
  climbing: boolean;
}

export interface MoveInput {
  /** Желаемое направление в мировых осях, длина не больше 1. */
  dx: number; dy: number;
  jump: boolean;
  /** Присесть; в полёте — снижаться. */
  down: boolean;
  run: boolean;
}

export interface PhysicsWorld {
  get(i: number, j: number, k: number): number;
  solids(x: number, y: number, radius: number): CitySolid[];
  /** true — столбец накрыт объектом города: верхний слой земли держит игрока, даже если под ним вырыто. */
  lid(i: number, j: number): boolean;
  /** Высота полотна эстакады под точкой (по ней можно ходить) или null. */
  floor?(x: number, y: number): number | null;
}

export const newPlayer = (x: number, y: number, z: number): Player => ({ x, y, z, vz: 0, onGround: false, flying: false, climbing: false });

type Aabb = [number, number, number, number, number, number];
const EPS = 1e-4;

const playerBox = (x: number, y: number, z: number): Aabb =>
  [x - PLAYER.half, y - PLAYER.half, z, x + PLAYER.half, y + PLAYER.half, z + PLAYER.height];

const overlap = (a: Aabb, b: Aabb): boolean =>
  a[0] < b[3] - EPS && a[3] > b[0] + EPS && a[1] < b[4] - EPS && a[4] > b[1] + EPS && a[2] < b[5] - EPS && a[5] > b[2] + EPS;

/** Параллелепипеды блоков, пересекающие область. */
function blockBoxes(w: PhysicsWorld, area: Aabb): Aabb[] {
  const out: Aabb[] = [];
  const get = (i: number, j: number, k: number): number => w.get(i, j, k);
  for (let i = Math.floor(area[0]); i <= Math.floor(area[3]); i++) {
    for (let j = Math.floor(area[1]); j <= Math.floor(area[4]); j++) {
      // на ряд ниже: забор выше своей ячейки
      for (let k = Math.max(BEDROCK_Z, Math.floor(area[2]) - 1); k <= Math.floor(area[5]); k++) {
        const v = w.get(i, j, k);
        let boxes: Box[] = v === 0 ? [] : collisionBoxes(v, linksAt(get, i, j, k, v));
        if (k === -1 && w.lid(i, j)) boxes = [[0, 0, 0.9, 1, 1, 1], ...boxes];
        for (const b of boxes) {
          const bb: Aabb = [i + b[0], j + b[1], k + b[2], i + b[3], j + b[4], k + b[5]];
          if (overlap(area, bb)) out.push(bb);
        }
      }
    }
  }
  return out;
}

const hitsBlocks = (w: PhysicsWorld, x: number, y: number, z: number): boolean => blockBoxes(w, playerBox(x, y, z)).length > 0;

/** Сдвиг по одной оси с остановкой у первого препятствия; возвращает пройденное расстояние. */
function sweep(w: PhysicsWorld, p: Player, axis: 0 | 1 | 2, amount: number): number {
  if (amount === 0) return 0;
  const box = playerBox(p.x, p.y, p.z);
  const area = [...box] as Aabb;
  if (amount > 0) area[axis + 3] += amount; else area[axis] += amount;
  let allowed = amount;
  for (const b of blockBoxes(w, area)) {
    // препятствия, внутри которых игрок уже оказался, не удерживают его
    if (amount > 0) { const gap = b[axis] - box[axis + 3]; if (gap >= -EPS) allowed = Math.min(allowed, Math.max(0, gap)); }
    else { const gap = b[axis + 3] - box[axis]; if (gap <= EPS) allowed = Math.max(allowed, Math.min(0, gap)); }
  }
  if (axis === 0) p.x += allowed; else if (axis === 1) p.y += allowed; else p.z += allowed;
  return allowed;
}

/** Горизонтальный сдвиг с «шагом» на полублок или ступеньку. */
function walkAxis(w: PhysicsWorld, p: Player, axis: 0 | 1, amount: number, canStep: boolean): void {
  const before = { x: p.x, y: p.y, z: p.z };
  const moved = sweep(w, p, axis, amount);
  if (!canStep || Math.abs(moved - amount) < EPS) return;
  const trial: Player = { ...p, x: before.x, y: before.y, z: before.z };
  const up = sweep(w, trial, 2, STEP_HEIGHT);
  const further = sweep(w, trial, axis, amount);
  if (Math.abs(further) <= Math.abs(moved) + EPS) return;
  sweep(w, trial, 2, -up);
  p.x = trial.x; p.y = trial.y; p.z = trial.z;
}

/** Круг игрока против повёрнутого прямоугольника объекта города: выталкивание по кратчайшему пути. */
export function pushOutOfSolid(p: { x: number; y: number; z: number }, s: CitySolid): boolean {
  if (p.z >= s.height - 0.05 || p.z + PLAYER.height <= (s.bottom ?? 0)) return false;
  const l = worldToLocal(s, { x: p.x, y: p.y });
  const hl = s.length / 2; const hw = s.width / 2; const r = PLAYER.half;
  const cx = Math.max(-hl, Math.min(hl, l.x));
  const cy = Math.max(-hw, Math.min(hw, l.y));
  const dx = l.x - cx; const dy = l.y - cy;
  const d = Math.hypot(dx, dy);
  let nx = l.x; let ny = l.y;
  if (d > 1e-9) {
    if (d >= r) return false;
    nx = cx + (dx / d) * r; ny = cy + (dy / d) * r;
  } else if (hl - Math.abs(l.x) < hw - Math.abs(l.y)) nx = (l.x >= 0 ? 1 : -1) * (hl + r);
  else ny = (l.y >= 0 ? 1 : -1) * (hw + r);
  const q = localToWorld(s, { x: nx, y: ny });
  p.x = q.x; p.y = q.y;
  return true;
}

const overSolid = (s: CitySolid, x: number, y: number): boolean => {
  const l = worldToLocal(s, { x, y });
  return Math.abs(l.x) <= s.length / 2 + PLAYER.half * 0.7 && Math.abs(l.y) <= s.width / 2 + PLAYER.half * 0.7;
};

const onLadder = (w: PhysicsWorld, p: Player): boolean =>
  [0.1, 0.9].some((h) => defOfValue(w.get(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z + h)))?.shape === 'ladder');

function substep(w: PhysicsWorld, p: Player, input: MoveInput, dt: number): void {
  p.climbing = !p.flying && onLadder(w, p);
  const speed = p.flying ? (input.run ? SPEED.flyRun : SPEED.fly) : input.down ? SPEED.sneak : input.run ? SPEED.run : SPEED.walk;
  const dx = input.dx * speed * dt;
  const dy = input.dy * speed * dt;

  if (p.flying) p.vz = ((input.jump ? 1 : 0) - (input.down ? 1 : 0)) * SPEED.fly * 0.75;
  else if (p.climbing) {
    // вверх — прыжок или движение в стену, вниз — медленное сползание, приседание — удержаться
    p.vz = input.jump || (input.dx !== 0 || input.dy !== 0) ? SPEED.climb : input.down ? 0 : -SPEED.climb * 0.7;
  } else {
    if (input.jump && p.onGround) { p.vz = JUMP_VELOCITY; p.onGround = false; }
    p.vz = Math.max(-TERMINAL, p.vz - GRAVITY * dt);
  }

  const canStep = p.onGround && !p.flying;
  walkAxis(w, p, 0, dx, canStep);
  walkAxis(w, p, 1, dy, canStep);

  const solids = w.solids(p.x, p.y, 3);
  const beforePush = { x: p.x, y: p.y };
  let pushed = false;
  for (const s of solids) if (pushOutOfSolid(p, s)) pushed = true;
  // выталкивание из стены города не должно затолкнуть в блок
  if (pushed && hitsBlocks(w, p.x, p.y, p.z) && !hitsBlocks(w, beforePush.x, beforePush.y, p.z)) { p.x -= dx; p.y -= dy; }

  const fromZ = p.z;
  const dz = p.vz * dt;
  const moved = sweep(w, p, 2, dz);
  p.onGround = false;
  if (Math.abs(moved - dz) > EPS) {
    if (dz < 0) p.onGround = true;
    p.vz = 0;
  }
  // крыши объектов города
  if (p.vz <= 0) {
    for (const s of solids) {
      if (p.z <= s.height && fromZ >= s.height - 0.06 && overSolid(s, p.x, p.y)) { p.z = s.height; p.vz = 0; p.onGround = true; }
    }
  }
  // полотно эстакады и моста: по нему можно ходить, подниматься по съезду и спускаться
  if (p.vz <= 0 && w.floor && !p.flying) {
    const fz = w.floor(p.x, p.y);
    if (fz !== null && p.z <= fz + 0.02 && fromZ >= fz - 0.4) { p.z = fz; p.vz = 0; p.onGround = true; }
  }
  if (p.flying && p.onGround && input.down) p.flying = false;
  if (p.z < BEDROCK_Z + 1) { p.z = BEDROCK_Z + 1; p.vz = 0; p.onGround = true; }
}

/** Шаг симуляции; длинные кадры делятся на части, чтобы не проскочить сквозь стену. */
export function stepPlayer(w: PhysicsWorld, p: Player, input: MoveInput, dt: number): void {
  const total = Math.min(dt, 0.1);
  const n = Math.max(1, Math.ceil(total / (1 / 90)));
  for (let s = 0; s < n; s++) substep(w, p, input, total / n);
}

/** Свободное место для появления: поднимаемся, пока не выйдем из блоков и объектов города. */
export function findSpawn(w: PhysicsWorld, x: number, y: number, z = 0): Player {
  let h = z;
  for (let n = 0; n < 700; n++) {
    const solid = w.solids(x, y, 3).find((s) => h < s.height - 0.05 && h >= (s.bottom ?? 0) && overSolid(s, x, y));
    if (solid) { h = solid.height; continue; }
    if (!hitsBlocks(w, x, y, h)) break;
    h = Math.floor(h + 1);
  }
  return newPlayer(x, y, h);
}

/** Занимает ли блок в ячейке место, где сейчас стоит игрок. */
export function blockHitsPlayer(p: Player, i: number, j: number, k: number, boxes: Box[]): boolean {
  const me = playerBox(p.x, p.y, p.z);
  return boxes.some((b) => overlap(me, [i + b[0], j + b[1], k + b[2], i + b[3], j + b[4], k + b[5]]));
}
