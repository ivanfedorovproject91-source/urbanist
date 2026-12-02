/** Естественный грунт под городом. Не хранится: вычисляется по координатам, сохраняются только изменения. */
import { valueOf } from './blocks';

/** Самый нижний слой (коренная порода): глубже копать нельзя. */
export const BEDROCK_Z = -32;
/** Верхняя граница стройки. */
export const MAX_Z = 319;

const GRASS = valueOf('grass');
const DIRT = valueOf('dirt');
const STONE = valueOf('stone');
const GRAVEL = valueOf('gravel');
const COAL = valueOf('coal_ore');
const IRON = valueOf('iron_ore');
const GOLD = valueOf('gold_ore');
const BEDROCK = valueOf('bedrock');

function hash(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Значение блока грунта в ячейке или 0 (воздух) выше поверхности. Ячейка k занимает высоты [k, k+1]. */
export function naturalValue(i: number, j: number, k: number): number {
  if (k >= 0) return 0;
  if (k <= BEDROCK_Z) return BEDROCK;
  if (k === -1) return GRASS;
  if (k >= -4) return DIRT;
  // жилы: общий признак берётся от «крупной» ячейки 2×2×2
  const vein = hash(i >> 1, j >> 1, k >> 1);
  const grain = hash(i, j, k);
  if (grain < 0.75) {
    if (vein < 0.035) return COAL;
    if (vein < 0.055 && k < -10) return IRON;
    if (vein < 0.063 && k < -20) return GOLD;
    if (vein > 0.965) return GRAVEL;
    if (vein > 0.945) return DIRT;
  }
  return STONE;
}
