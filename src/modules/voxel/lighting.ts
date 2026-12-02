/**
 * Освещение как в кубических играх: небесный свет и свет факелов расходятся по пустым ячейкам и слабеют
 * на единицу за шаг. Считается для куска мира с запасом в дальность света.
 */
import { isOpaqueValue, lightOfValue } from './blocks';
import { CHUNK, type VoxelWorld } from './world';

export const MAX_LIGHT = 15;
/** Запас вокруг куска: дальше свет не доходит. */
export const LIGHT_REACH = 15;

export interface LightField {
  sky(i: number, j: number, k: number): number;
  block(i: number, j: number, k: number): number;
}

export const OPEN_SKY: LightField = { sky: () => MAX_LIGHT, block: () => 0 };

const SIZE = CHUNK + 2 * LIGHT_REACH;
const AREA = SIZE * SIZE;
const VOLUME = AREA * SIZE;

function spread(light: Uint8Array, solid: Uint8Array, buckets: number[][]): void {
  for (let level = MAX_LIGHT; level > 1; level--) {
    const list = buckets[level];
    for (let n = 0; n < list.length; n++) {
      const at = list[n];
      if (light[at] !== level) continue;
      const x = at % SIZE; const y = Math.floor(at / SIZE) % SIZE; const z = Math.floor(at / AREA);
      const visit = (to: number): void => {
        if (!solid[to] && light[to] < level - 1) { light[to] = level - 1; buckets[level - 1].push(to); }
      };
      if (x > 0) visit(at - 1);
      if (x < SIZE - 1) visit(at + 1);
      if (y > 0) visit(at - SIZE);
      if (y < SIZE - 1) visit(at + SIZE);
      if (z > 0) visit(at - AREA);
      if (z < SIZE - 1) visit(at + AREA);
    }
  }
}

/** Нужен ли расчёт для куска: под землёй, под крышей из блоков или рядом с источником света. */
export function needsLighting(world: VoxelWorld, ci: number, cj: number, ck: number): boolean {
  if (ck * CHUNK < 0) return true;
  const x0 = ci * CHUNK - LIGHT_REACH; const y0 = cj * CHUNK - LIGHT_REACH; const z0 = ck * CHUNK - LIGHT_REACH;
  for (const c of world.lights.values()) {
    if (c.i >= x0 && c.i < x0 + SIZE && c.j >= y0 && c.j < y0 + SIZE && c.k >= z0 && c.k < z0 + SIZE) return true;
  }
  const chunk = world.chunks.get(`${ci},${cj},${ck}`);
  if (chunk) for (const c of chunk.cells.values()) if (world.roofAt(c.i, c.j) > c.k) return true;
  return false;
}

export function computeLight(world: VoxelWorld, ci: number, cj: number, ck: number): LightField {
  const x0 = ci * CHUNK - LIGHT_REACH; const y0 = cj * CHUNK - LIGHT_REACH; const z0 = ck * CHUNK - LIGHT_REACH;
  const solid = new Uint8Array(VOLUME);
  const sky = new Uint8Array(VOLUME);
  const block = new Uint8Array(VOLUME);
  const skyB: number[][] = Array.from({ length: MAX_LIGHT + 1 }, () => []);
  const blockB: number[][] = Array.from({ length: MAX_LIGHT + 1 }, () => []);

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = x0 + x; const j = y0 + y;
      // идём по столбцу сверху вниз: небо видно до первого непрозрачного блока
      let open = world.seesSky(i, j, z0 + SIZE - 1);
      for (let z = SIZE - 1; z >= 0; z--) {
        const at = z * AREA + y * SIZE + x;
        const v = world.get(i, j, z0 + z);
        if (isOpaqueValue(v)) { solid[at] = 1; open = false; }
        else if (open) { sky[at] = MAX_LIGHT; skyB[MAX_LIGHT].push(at); }
        const own = lightOfValue(v);
        if (own > 0) { block[at] = own; blockB[own].push(at); }
      }
    }
  }
  spread(sky, solid, skyB);
  spread(block, solid, blockB);

  const read = (a: Uint8Array, fallback: number) => (i: number, j: number, k: number): number => {
    const x = i - x0; const y = j - y0; const z = k - z0;
    if (x < 0 || y < 0 || z < 0 || x >= SIZE || y >= SIZE || z >= SIZE) return fallback;
    return a[z * AREA + y * SIZE + x];
  };
  return { sky: read(sky, 0), block: read(block, 0) };
}
