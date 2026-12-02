/** Построение треугольников одного куска мира. Не зависит от WebGL (проверяется тестами). */
import { AIR, defOfValue, isOpaqueValue, stateOfValue, type BlockDef } from './blocks';
import { computeLight, MAX_LIGHT, needsLighting, OPEN_SKY, type LightField } from './lighting';
import { DIRS, linksAt, polyNormal, shapePolys, type Poly } from './shapes';
import { BEDROCK_Z } from './terrain';
import { CHUNK, type VoxelWorld } from './world';

export interface ChunkMesh {
  /** Позиции относительно начала куска. */
  pos: number[];
  /** u, v, номер слоя текстуры. */
  uv: number[];
  /** Небесный свет, свет источников (0–1) и оттенок грани. */
  light: number[];
}

/** Оттенок граней: сверху светлее всего, снизу темнее — объём читается без теней. */
export function faceShade(n: readonly number[]): number {
  const [x, y, z] = n;
  return Math.min(1, x * x * 0.66 + y * y * 0.8 + z * z * (z > 0 ? 1 : 0.52));
}

export function buildChunkMesh(world: VoxelWorld, ci: number, cj: number, ck: number, layerOf: (name: string) => number): ChunkMesh {
  const out: ChunkMesh = { pos: [], uv: [], light: [] };
  const chunk = world.chunks.get(`${ci},${cj},${ck}`);
  if (!chunk) return out;
  const field: LightField = needsLighting(world, ci, cj, ck) ? computeLight(world, ci, cj, ck) : OPEN_SKY;
  const get = (i: number, j: number, k: number): number => world.get(i, j, k);
  const ox = ci * CHUNK; const oy = cj * CHUNK; const oz = ck * CHUNK;

  const emit = (def: BlockDef, p: Poly, i: number, j: number, k: number, lx: number, ly: number, lz: number, glow: boolean): void => {
    const n = polyNormal(p);
    const layer = layerOf(def.tex[p.tex]);
    const shade = glow ? 1 : faceShade(n);
    const sky = field.sky(lx, ly, lz) / MAX_LIGHT;
    const own = glow ? 1 : field.block(lx, ly, lz) / MAX_LIGHT;
    const tris = p.pts.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3];
    for (const t of tris) {
      const v = p.pts[t];
      out.pos.push(i - ox + v[0], j - oy + v[1], k - oz + v[2]);
      out.uv.push(p.uv[t][0], p.uv[t][1], layer);
      out.light.push(sky, own, shade);
    }
  };

  for (const cell of chunk.cells.values()) {
    const { i, j, k, value } = cell;
    const def = defOfValue(value);
    if (def) {
      const links = linksAt(get, i, j, k, value);
      for (const p of shapePolys(def, stateOfValue(value), links)) {
        let lx = i; let ly = j; let lz = k;
        if (p.cull >= 0) {
          const d = DIRS[p.cull];
          const nv = get(i + d[0], j + d[1], k + d[2]);
          if (isOpaqueValue(nv)) continue;
          // между одинаковыми прозрачными блоками (стекло, листва) внутренних граней нет
          if (def.shape === 'cube' && nv !== AIR && defOfValue(nv) === def) continue;
          lx += d[0]; ly += d[1]; lz += d[2];
        } else if (def.opaque) lz += 1;
        // грань непрозрачного блока освещается соседней ячейкой, неполного — своей
        emit(def, p, i, j, k, lx, ly, lz, def.light > 0);
      }
    }
    if (def?.opaque) continue;
    // открывшиеся стенки естественного грунта вокруг пустой (или неполной) ячейки
    for (let side = 0; side < 6; side++) {
      const d = DIRS[side];
      const ni = i + d[0]; const nj = j + d[1]; const nk = k + d[2];
      if (nk >= 0 || nk < BEDROCK_Z || world.edited(ni, nj, nk)) continue;
      const ground = defOfValue(get(ni, nj, nk));
      if (!ground) continue;
      const opposite = side ^ 1;
      const face = shapePolys(ground, 0)[opposite];
      emit(ground, face, ni, nj, nk, i, j, k, false);
    }
  }
  return out;
}
