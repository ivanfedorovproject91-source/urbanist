/**
 * Модели деревьев: ствол с ветвями и крона из карточек-«веточек» с прозрачной листвой.
 * Дерево строится в единичных размерах (высота 1, диаметр кроны 1) и масштабируется при установке.
 * Нормали карточек направлены от центра кроны — освещение получается мягким и объёмным.
 */
import { rng } from './kit';

export type LeafTile = 0 | 1 | 2 | 3; // лиственная, берёзовая (свисающая), сосновая хвоя, еловая лапа

interface SpeciesLook {
  tile: LeafTile;
  color: number;
  trunk: number;
  /** Низ кроны, доля высоты. */
  base: number;
  /** Радиус кроны (доля диаметра/2) на уровне t от низа кроны (0) до вершины (1). */
  profile: (t: number) => number;
  cards: number;
  /** Размер карточки в долях диаметра кроны. */
  size: number;
  trunkWidth: number;
}

const dome = (t: number): number => Math.sqrt(Math.max(0, 1 - Math.pow(t * 2 - 0.9, 2) / 1.25));
const oval = (t: number): number => Math.sin(Math.PI * Math.min(0.97, 0.08 + t * 0.9)) * 0.95 + 0.05;

export const TREE_LOOKS: Record<string, SpeciesLook> = {
  birch: { tile: 1, color: 0x8fa84c, trunk: 0xd9d6cc, base: 0.3, profile: (t) => oval(t) * (1 - t * 0.28), cards: 92, size: 0.34, trunkWidth: 0.052 },
  linden: { tile: 0, color: 0x5c7a36, trunk: 0x55483a, base: 0.2, profile: oval, cards: 96, size: 0.34, trunkWidth: 0.062 },
  poplar: { tile: 0, color: 0x647f3c, trunk: 0x5d5547, base: 0.1, profile: (t) => Math.sin(Math.PI * Math.min(0.96, 0.14 + t * 0.82)), cards: 86, size: 0.46, trunkWidth: 0.085 },
  maple: { tile: 0, color: 0x6d8a38, trunk: 0x584a3b, base: 0.24, profile: dome, cards: 84, size: 0.35, trunkWidth: 0.055 },
  willow: { tile: 1, color: 0x97aa5c, trunk: 0x5b4e3d, base: 0.16, profile: (t) => Math.sqrt(Math.max(0.03, 1 - t * t * 0.96)), cards: 100, size: 0.34, trunkWidth: 0.065 },
  apple: { tile: 0, color: 0x708c3d, trunk: 0x514234, base: 0.28, profile: dome, cards: 64, size: 0.38, trunkWidth: 0.07 },
  spruce: { tile: 3, color: 0x3d5c3a, trunk: 0x4b3b2e, base: 0.07, profile: (t) => Math.max(0.04, 1 - t) , cards: 88, size: 0.4, trunkWidth: 0.055 },
  pine: { tile: 2, color: 0x4c6a40, trunk: 0x8d5b3b, base: 0.56, profile: (t) => dome(t) * (1 - t * 0.2), cards: 58, size: 0.4, trunkWidth: 0.052 },
  bush: { tile: 0, color: 0x637c35, trunk: 0x4f4232, base: 0, profile: (t) => Math.sqrt(Math.max(0.05, 1 - t * t)), cards: 44, size: 0.46, trunkWidth: 0.03 },
};

export const SHAPE_VARIANTS = 3;

export interface Arrays { pos: number[]; nor: number[]; uv: number[]; col: number[] }
export interface TreeModel { wood: Arrays; leaves: Arrays }

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const rgb = (color: number, k: number): [number, number, number] => [
  lin(Math.min(1, (((color >> 16) & 255) / 255) * k)), lin(Math.min(1, (((color >> 8) & 255) / 255) * k)), lin(Math.min(1, ((color & 255) / 255) * k)),
];
const arrays = (): Arrays => ({ pos: [], nor: [], uv: [], col: [] });

type V = [number, number, number];

function limb(out: Arrays, a: V, b: V, r0: number, r1: number, color: (k: number) => number, sides: number, segments: number): void {
  const dx = b[0] - a[0]; const dy = b[1] - a[1]; const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const d: V = [dx / len, dy / len, dz / len];
  const ref: V = Math.abs(d[2]) < 0.99 ? [0, 0, 1] : [1, 0, 0];
  const u0: V = [ref[1] * d[2] - ref[2] * d[1], ref[2] * d[0] - ref[0] * d[2], ref[0] * d[1] - ref[1] * d[0]];
  const ul = Math.hypot(...u0);
  const u: V = [u0[0] / ul, u0[1] / ul, u0[2] / ul];
  const v: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  for (let s = 0; s < segments; s++) {
    const k0 = s / segments; const k1 = (s + 1) / segments;
    const c = rgb(color(s), 1);
    for (let i = 0; i < sides; i++) {
      const vert = (k: number, j: number): [V, V] => {
        const t = (j / sides) * Math.PI * 2;
        const n: V = [u[0] * Math.cos(t) + v[0] * Math.sin(t), u[1] * Math.cos(t) + v[1] * Math.sin(t), u[2] * Math.cos(t) + v[2] * Math.sin(t)];
        const r = r0 + (r1 - r0) * k;
        return [[a[0] + dx * k + n[0] * r, a[1] + dy * k + n[1] * r, a[2] + dz * k + n[2] * r], n];
      };
      const q = [vert(k0, i), vert(k0, i + 1), vert(k1, i + 1), vert(k0, i), vert(k1, i + 1), vert(k1, i)];
      for (const [p, n] of q) { out.pos.push(...p); out.nor.push(...n); out.col.push(...c); out.uv.push(0, 0); }
    }
  }
}

function card(out: Arrays, center: V, right: V, up: V, normal: V, color: [number, number, number], tile: LeafTile): void {
  // атлас 2×2
  const u0 = (tile % 2) * 0.5 + 0.004; const u1 = u0 + 0.492;
  const v0 = (tile < 2 ? 0.5 : 0) + 0.004; const v1 = v0 + 0.492;
  const at = (a: number, b: number): V => [center[0] + right[0] * a + up[0] * b, center[1] + right[1] * a + up[1] * b, center[2] + right[2] * a + up[2] * b];
  const quad: Array<[V, number, number]> = [[at(-0.5, -0.5), u0, v0], [at(0.5, -0.5), u1, v0], [at(0.5, 0.5), u1, v1], [at(-0.5, -0.5), u0, v0], [at(0.5, 0.5), u1, v1], [at(-0.5, 0.5), u0, v1]];
  for (const [p, u, v] of quad) { out.pos.push(...p); out.nor.push(...normal); out.col.push(...color); out.uv.push(u, v); }
}

/** lod 0 — близкое дерево, 1 — упрощённое среднее, 2 — очень далёкое (несколько огромных карточек без ствола, несколько пикселей на экране). */
export function buildTreeModel(species: string, variant: number, lod: 0 | 1 | 2): TreeModel {
  const look = TREE_LOOKS[species] ?? TREE_LOOKS.linden;
  const r = rng(species.length * 977 + species.charCodeAt(0) * 131 + variant * 7919 + 1);
  const wood = arrays();
  const leaves = arrays();
  const birch = species === 'birch';
  const bush = species === 'bush';
  const conifer = species === 'spruce';
  const tw = look.trunkWidth * 0.5;
  const trunkTop = conifer ? 0.94 : bush ? 0.3 : look.base + (1 - look.base) * 0.62;
  // у берёзы — тёмные чечевички и основание
  const trunkColor = (s: number): number => (birch ? (s === 0 ? 0x4a453d : (s * 7 + variant) % 5 === 0 ? 0x55514a : look.trunk) : look.trunk);
  const lean: V = [(r() - 0.5) * 0.04, (r() - 0.5) * 0.04, 0];
  if (!bush && lod < 2) limb(wood, [0, 0, 0], [lean[0], lean[1], trunkTop], tw, tw * 0.28, trunkColor, lod ? 4 : 7, birch && !lod ? 12 : 1);
  if (!lod && !conifer) {
    const branches = bush ? 5 : 6;
    for (let i = 0; i < branches; i++) {
      const a = (i / branches) * Math.PI * 2 + r();
      const z = bush ? 0.02 : look.base + (trunkTop - look.base) * (0.05 + r() * 0.75) - 0.04;
      const reach = 0.2 + r() * 0.17;
      limb(wood, [(lean[0] * z) / trunkTop, (lean[1] * z) / trunkTop, z], [Math.cos(a) * reach, Math.sin(a) * reach, Math.min(0.96, z + 0.14 + r() * 0.2)], tw * 0.38, tw * 0.07, () => (birch ? 0x8f8a80 : look.trunk), 4, 1);
    }
  }

  const span = 1 - look.base;
  const count = lod === 2 ? (conifer ? 5 : 4) : lod ? (conifer ? 15 : 12) : look.cards;
  const size = look.size * (lod === 2 ? 2.9 : lod ? 1.75 : 1);
  const golden = 2.39996;
  const centerZ = look.base + span * 0.45;
  for (let i = 0; i < count; i++) {
    const t = conifer ? i / count : Math.min(0.99, (i + r()) / count);
    const angle = i * golden + r() * 0.6;
    const radius = look.profile(t) * 0.5;
    // листва в основном у поверхности кроны, часть — внутри
    const depth = conifer ? 0.62 : 0.45 + Math.sqrt(r()) * 0.52;
    const rr = Math.max(0, radius * depth - (lod ? size * 0.12 : size * 0.18));
    const pos: V = [Math.cos(angle) * rr, Math.sin(angle) * rr, look.base + span * (0.04 + t * 0.9)];
    const outward: V = [Math.cos(angle) * Math.max(0.15, radius), Math.sin(angle) * Math.max(0.15, radius), ((pos[2] - centerZ) / span) * 0.8 + 0.35];
    const nl = Math.hypot(...outward);
    const normal: V = [outward[0] / nl, outward[1] / nl, outward[2] / nl];
    // низ и глубина кроны темнее
    const light = 0.78 + t * 0.26 + (depth - 0.7) * 0.3 + (r() - 0.5) * 0.16;
    const color = rgb(look.color, light);
    if (conifer) {
      // еловая лапа: наклонена вниз от ствола, ширина убывает к вершине
      const len = Math.max(0.1, radius * 1.06);
      const dir: V = [Math.cos(angle), Math.sin(angle), -0.38 - r() * 0.18];
      const side: V = [-Math.sin(angle), Math.cos(angle), 0];
      const mid: V = [dir[0] * len * 0.5, dir[1] * len * 0.5, pos[2] + dir[2] * len * 0.5 * 0.55 + 0.045];
      const w = len * (lod ? 1.35 : 0.8);
      card(leaves, mid, [dir[0] * len, dir[1] * len, dir[2] * len * 0.55], [side[0] * w, side[1] * w, 0], normal, color, look.tile);
      if (!lod && i % 2 === 0) card(leaves, mid, [dir[0] * len, dir[1] * len, dir[2] * len * 0.55], [0, 0, len * 0.42], normal, color, look.tile);
      continue;
    }
    const yaw = angle + Math.PI / 2 + (r() - 0.5) * 1.6;
    const droop = species === 'willow';
    const tilt = droop ? Math.PI / 2 : lod ? 1.15 : 0.35 + r() * 1.15;
    const right: V = [Math.cos(yaw) * size, Math.sin(yaw) * size, 0];
    // высота кроны меньше диаметра у раскидистых пород: карточки по высоте считаются от пропорций кроны
    const vertical = Math.min(size * (droop ? 1.2 : 0.8), span * (droop ? 0.55 : 0.42));
    const up: V = [-Math.sin(yaw) * Math.cos(tilt) * size * 0.85, Math.cos(yaw) * Math.cos(tilt) * size * 0.85, Math.sin(tilt) * vertical];
    if (droop) pos[2] = Math.max(vertical / 2 + 0.02, pos[2] - vertical * 0.35);
    card(leaves, pos, right, up, normal, color, look.tile);
    if (lod) card(leaves, pos, [-right[1], right[0], 0], [0, 0, vertical], normal, color, look.tile);
  }
  // макушка хвойных
  if (conifer || species === 'poplar') {
    for (const a of [0, Math.PI / 2]) card(leaves, [lean[0], lean[1], 0.945], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0], [0, 0, 0.13], [Math.sin(a) * 0.4, -Math.cos(a) * 0.4, 0.82], rgb(look.color, 1.06), conifer ? 2 : 0);
  }
  return { wood, leaves };
}
