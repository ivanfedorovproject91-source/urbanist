import type { UvRect } from './MeshBuilder';

/** Раскладка атласа окон и дверей: сетка 4×4 ячеек по 256 px. Сами рисунки — в textures.ts. */
export const ATLAS_SIZE = 1024;
export const ATLAS_CELL = 256;
const GUTTER = 3; // px: чтобы соседние ячейки не «протекали» при уменьшении

export const ATLAS_TILES = [
  'oldA', 'oldB', 'plasticA', 'plasticB',
  'tall', 'wide', 'industrial', 'curtain',
  'ribbon', 'stair', 'balconyDoor', 'glazing',
  'door', 'shopfront', 'gate', 'railing',
] as const;
export type AtlasTile = (typeof ATLAS_TILES)[number];

export function tileUv(tile: AtlasTile): UvRect {
  const i = ATLAS_TILES.indexOf(tile);
  const col = i % 4;
  const row = Math.floor(i / 4);
  const x0 = col * ATLAS_CELL + GUTTER;
  const x1 = (col + 1) * ATLAS_CELL - GUTTER;
  const y0 = row * ATLAS_CELL + GUTTER;
  const y1 = (row + 1) * ATLAS_CELL - GUTTER;
  // в текстуре canvas ось v направлена вверх
  return { u0: x0 / ATLAS_SIZE, u1: x1 / ATLAS_SIZE, v0: 1 - y1 / ATLAS_SIZE, v1: 1 - y0 / ATLAS_SIZE };
}
