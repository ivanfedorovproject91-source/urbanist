/**
 * Общие приёмы «заброшенных» зданий: пятна на стенах, выбитые окна, трещиноватая площадка, зарастание,
 * кровельные надстройки и каркас для крупной надписи. Состояние объекта берётся из его варианта:
 * abandoned — заброшенный (выбитые окна, трава, деревья), worn — обшарпанный, soviet — целый, как до 1986 года.
 * Всё детерминировано по seed объекта, поэтому здание выглядит одинаково при каждой перестройке.
 */
import { hexColor, shade } from '../facade/MeshBuilder';
import type { AtlasTile } from '../facade/atlas';
import { atlasPanel, panel } from './arch';
import type { Pen } from './kit';

/** 0 — ухоженный, 1 — обшарпанный, 2 — заброшенный. */
export type Decay = 0 | 1 | 2;
export const decayOf = (variant: string): Decay => (variant === 'soviet' ? 0 : variant === 'worn' ? 1 : 2);

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
export const cssOr = (s: string, d: string): string => (s || d);

export const SOOT = 0x15191c;
export const RUST = 0x8a4d30;
export const BITUMEN = 0x3f4143;
export const DRY_GRASS = 0x8b8350;

/** Площадка вокруг здания: потрескавшийся асфальт и пятна сухой травы, которые тем больше, чем сильнее запущено место. */
export function pad(p: Pen, L: number, W: number, decay: Decay, rand: () => number, margin = 6): void {
  const x = L / 2 + margin; const y = W / 2 + margin;
  p.quad([-x, -y, 0.04], [x, -y, 0.04], [x, y, 0.04], [-x, y, 0.04], decay === 0 ? 0x8d8b84 : 0x6f6d67, 'asphalt', { u0: 0, v0: 0, u1: (2 * x) / 4, v1: (2 * y) / 4 });
  if (decay === 0) return;
  const n = decay === 2 ? 12 : 5;
  for (let i = 0; i < n; i++) {
    const w = 2.5 + rand() * 8; const h = 2 + rand() * 6;
    const cx = (rand() - 0.5) * (2 * x - w); const cy = (rand() - 0.5) * (2 * y - h);
    p.quad([cx - w / 2, cy - h / 2, 0.058], [cx + w / 2, cy - h / 2, 0.058], [cx + w / 2, cy + h / 2, 0.058], [cx - w / 2, cy + h / 2, 0.058],
      shade(DRY_GRASS, (rand() - 0.5) * 0.2), 'meadow', { u0: 0, v0: 0, u1: w / 3, v1: h / 3 });
  }
}

/** Саженец или куст, пробившийся из трещины: точка задаётся в системе пера. */
export function sapling(p: Pen, x: number, y: number, z: number, height: number, rand: () => number, species?: string): void {
  const [wx, wy, wz] = p.p([x, y, z]);
  const kind = species ?? (rand() < 0.65 ? 'birch' : rand() < 0.5 ? 'bush' : 'maple');
  p.scene.trees.push({ species: kind, x: wx, y: wy, z: wz, height, crown: Math.max(0.8, height * 0.5), rot: rand() * 6, tone: rand() });
}

/** Самосев вокруг здания: берёзы, тополя, кусты и сосны в полосе шириной до reach метров от стен. */
export function grove(p: Pen, L: number, W: number, decay: Decay, rand: () => number, count: number, reach = 5): void {
  if (decay === 0) return;
  const n = Math.round(count * (decay === 2 ? 1 : 0.35));
  for (let i = 0; i < n; i++) {
    const side = Math.floor(rand() * 4);
    const t = rand(); const out = 1.2 + rand() * reach;
    const x = side < 2 ? (t - 0.5) * (L + 2 * out) : (side === 2 ? -1 : 1) * (L / 2 + out);
    const y = side < 2 ? (side === 0 ? -1 : 1) * (W / 2 + out) : (t - 0.5) * (W + 2 * out);
    const r = rand();
    const [species, h] = r < 0.36 ? ['birch', 5 + rand() * 5] : r < 0.5 ? ['poplar', 8 + rand() * 6] : r < 0.82 ? ['bush', 1.2 + rand() * 1.2] : ['pine', 6 + rand() * 4];
    sapling(p, x, y, 0, h as number, rand, species as string);
  }
}

/** Пятна облупившейся краски и копоти на стене: u ∈ [−hw, hw], z ∈ [z0, z1]; рисуются под окнами. */
export function weather(q: Pen, hw: number, z0: number, z1: number, wall: number, decay: Decay, rand: () => number): void {
  if (decay === 0) return;
  const area = 2 * hw * (z1 - z0);
  const n = Math.min(70, Math.round(area / (decay === 2 ? 35 : 85)));
  for (let i = 0; i < n; i++) {
    const w = 0.8 + rand() * 3.4; const h = 0.8 + rand() * 4.2;
    if (2 * hw < w || z1 - z0 < h) continue;
    const u = -hw + rand() * (2 * hw - w); const z = z0 + rand() * (z1 - z0 - h);
    panel(q, u, u + w, z, z + h, 0.012, shade(wall, -(0.05 + rand() * 0.17)));
  }
  // длинные подтёки от карниза
  const streaks = Math.min(40, Math.round((2 * hw) / (decay === 2 ? 4 : 9)));
  for (let i = 0; i < streaks; i++) {
    const u = -hw + rand() * 2 * hw; const h = Math.min(z1 - z0, 2 + rand() * 7);
    panel(q, u, Math.min(hw, u + 0.25 + rand() * 0.4), z1 - h, z1, 0.014, shade(wall, -0.2));
  }
}

export type PaneState = 'ok' | 'broken' | 'gone';

/** Состояние окна: чем запущеннее здание, тем больше выбитых стёкол. */
export function paneState(decay: Decay, rand: () => number): PaneState {
  if (decay === 0) return 'ok';
  const r = rand();
  if (decay === 1) return r < 0.08 ? 'gone' : r < 0.26 ? 'broken' : 'ok';
  return r < 0.42 ? 'gone' : r < 0.72 ? 'broken' : 'ok';
}

/** Окно с учётом состояния: целое стекло, чёрный проём с осколком или пустая рама. */
export function pane(q: Pen, u0: number, u1: number, z0: number, z1: number, d: number, tile: AtlasTile, state: PaneState, wall: number, decay: Decay, rand: () => number): void {
  if (u1 - u0 < 0.05 || z1 - z0 < 0.05) return;
  if (state === 'ok') {
    atlasPanel(q, u0, u1, z0, z1, d, tile, decay === 0 ? 0xffffff : 0xc4c7c2);
    return;
  }
  panel(q, u0, u1, z0, z1, d, SOOT);
  const w = u1 - u0; const h = z1 - z0;
  if (state === 'broken') {
    if (rand() < 0.5) atlasPanel(q, u0, u0 + w * 0.45, z0, z0 + h * 0.6, d + 0.01, tile, 0x8f9696);
    else atlasPanel(q, u0 + w * 0.5, u1, z0 + h * 0.4, z1, d + 0.01, tile, 0x8f9696);
  }
  // уцелевший переплёт
  const mid = (u0 + u1) / 2;
  panel(q, mid - 0.025, mid + 0.025, z0, z1, d + 0.02, 0xcfcdc4);
  if (state === 'gone') panel(q, u0, u1, z0 + h * 0.5 - 0.025, z0 + h * 0.5 + 0.025, d + 0.02, 0xcfcdc4);
  // подтёк под проёмом
  const sz = Math.max(0, z0 - h * 0.9);
  if (z0 - sz > 0.2) panel(q, u0 + w * 0.12, u1 - w * 0.12, sz, z0, 0.013, shade(wall, -0.2));
}

/** Сетка окон на стене: этажи × оси. skip(i, floor) — места без окон (двери, лоджии). */
export function windowGrid(
  q: Pen, len: number, base: number, floors: number, floorH: number, bay: number, winW: number, winH: number, sill: number,
  tile: AtlasTile, wall: number, decay: Decay, rand: () => number, skip?: (bay: number, floor: number) => boolean, margin = 0.8,
): void {
  const usable = len - margin * 2;
  const n = Math.max(1, Math.min(70, Math.round(usable / bay)));
  const step = usable / n;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < n; i++) {
      if (skip?.(i, f)) continue;
      const cu = -len / 2 + margin + step * (i + 0.5);
      const z0 = base + f * floorH + sill;
      pane(q, cu - winW / 2, cu + winW / 2, z0, Math.min(base + (f + 1) * floorH - 0.2, z0 + winH), 0.05, tile, paneState(decay, rand), wall, decay, rand);
    }
  }
}

/** Плоская кровля: настил, парапет по краю, лужи и трещины. */
export function deck(p: Pen, cx: number, cy: number, lx: number, ly: number, z: number, parapet: number, edge: number, decay: Decay, rand: () => number): void {
  const x0 = cx - lx / 2; const x1 = cx + lx / 2; const y0 = cy - ly / 2; const y1 = cy + ly / 2;
  p.quad([x0, y0, z + 0.03], [x1, y0, z + 0.03], [x1, y1, z + 0.03], [x0, y1, z + 0.03], decay === 0 ? 0x55575a : BITUMEN, 'roofFlat', { u0: 0, v0: 0, u1: lx / 6, v1: ly / 6 });
  if (parapet > 0) {
    p.box(cx, y0 + 0.15, z, lx, 0.3, parapet, edge, 'concrete', 3);
    p.box(cx, y1 - 0.15, z, lx, 0.3, parapet, edge, 'concrete', 3);
    p.box(x0 + 0.15, cy, z, 0.3, ly - 0.6, parapet, edge, 'concrete', 3);
    p.box(x1 - 0.15, cy, z, 0.3, ly - 0.6, parapet, edge, 'concrete', 3);
  }
  if (decay === 0) return;
  const puddles = Math.min(8, Math.round((lx * ly) / (decay === 2 ? 90 : 200)));
  for (let i = 0; i < puddles; i++) {
    const w = 1.5 + rand() * 4; const h = 1.2 + rand() * 3;
    if (lx < w + 2 || ly < h + 2) break;
    const px = x0 + 1 + rand() * (lx - w - 2); const py = y0 + 1 + rand() * (ly - h - 2);
    p.quad([px, py, z + 0.05], [px + w, py, z + 0.05], [px + w, py + h, z + 0.05], [px, py + h, z + 0.05], rand() < 0.5 ? 0x2c3033 : 0x5a5d5a, 'solid');
  }
}

/** Вентиляционный короб на кровле. */
export function vent(p: Pen, x: number, y: number, z: number, s = 1.6, h = 1.8, color = 0x9a9c97): void {
  p.box(x, y, z, s, s, h, color, 'concrete', 2);
  p.box(x, y, z + h, s + 0.4, s + 0.4, 0.14, shade(color, -0.2));
}

/** Каркас для крупных букв на кровле: стойки, два пояса и раскосы. Буквы ставятся отдельно, по центру каркаса. */
export function signFrame(p: Pen, cx: number, y: number, z: number, w: number, h: number, color = 0x5a4034): void {
  const n = Math.max(2, Math.min(24, Math.round(w / 3)));
  for (let i = 0; i <= n; i++) {
    const x = cx - w / 2 + (w / n) * i;
    p.beam([x, y, z], [x, y, z + h], 0.14, color);
    if (i < n) p.beam([x, y, z], [x + w / n, y, z + h], 0.08, color);
  }
  p.beam([cx - w / 2, y, z + h], [cx + w / 2, y, z + h], 0.16, color);
  p.beam([cx - w / 2, y, z + h * 0.45], [cx + w / 2, y, z + h * 0.45], 0.1, color);
}

/** Вертикальные потёки ржавчины. */
export function rustStreaks(q: Pen, hw: number, z0: number, z1: number, rand: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const u = -hw + rand() * 2 * hw; const h = Math.min(z1 - z0, 1 + rand() * 5);
    panel(q, u, u + 0.15 + rand() * 0.25, z1 - h, z1, 0.016, shade(RUST, (rand() - 0.5) * 0.2));
  }
}
