/**
 * Общие архитектурные элементы крупных зданий: стены по сторонам пятна, остекление, крыши, входы.
 * Начало координат — центр пятна, передняя сторона смотрит в −Y.
 */
import { tileUv, type AtlasTile } from '../facade/atlas';
import { shade, type MaterialKey, type P3 } from '../facade/MeshBuilder';
import type { Pen } from './kit';

export const CONCRETE = 0xaaa79f;
export const DARK = 0x33373a;
export const STEEL = 0x9aa0a4;
export const GLASS = 0x35495a;

export type Side = 'front' | 'back' | 'left' | 'right';
export const SIDES: Side[] = ['front', 'right', 'back', 'left'];

/**
 * Перо стороны здания: ось X — вдоль стены (слева направо, если смотреть снаружи),
 * наружу — в −Y, начало — середина стены на уровне земли.
 */
export function face(p: Pen, side: Side, L: number, W: number): { q: Pen; len: number } {
  switch (side) {
    case 'front': return { q: p.at(0, -W / 2), len: L };
    case 'right': return { q: p.at(L / 2, 0, 90), len: W };
    case 'back': return { q: p.at(0, W / 2, 180), len: L };
    case 'left': return { q: p.at(-L / 2, 0, 270), len: W };
  }
}

/** Плоскость на фасаде, выступающая на d метров; tile — размер повтора фактуры. */
export function panel(q: Pen, u0: number, u1: number, z0: number, z1: number, d: number, color: number, k: MaterialKey = 'solid', tile = 0): void {
  if (u1 - u0 < 0.001 || z1 - z0 < 0.001) return;
  q.quad([u0, -d, z0], [u1, -d, z0], [u1, -d, z1], [u0, -d, z1], color, k,
    tile > 0 ? { u0: u0 / tile, u1: u1 / tile, v0: z0 / tile, v1: z1 / tile } : undefined);
}

export function atlasPanel(q: Pen, u0: number, u1: number, z0: number, z1: number, d: number, t: AtlasTile, tint = 0xffffff): void {
  if (u1 - u0 < 0.001 || z1 - z0 < 0.001) return;
  q.quad([u0, -d, z0], [u1, -d, z0], [u1, -d, z1], [u0, -d, z1], tint, 'atlas', tileUv(t));
}

/** Лента остекления: отрезок делится на равные секции шириной около pane. */
export function glazing(q: Pen, u0: number, u1: number, z0: number, z1: number, d: number, pane: number, t: AtlasTile = 'curtain', tint = 0xffffff): void {
  const w = u1 - u0;
  if (w < 0.3 || z1 - z0 < 0.3) return;
  const n = Math.max(1, Math.min(160, Math.round(w / pane)));
  for (let i = 0; i < n; i++) atlasPanel(q, u0 + (w / n) * i, u0 + (w / n) * (i + 1), z0, z1, d, t, tint);
}

/** Выступ на фасаде: козырёк, карниз, пилястра, ступень. */
export function slab(q: Pen, u0: number, u1: number, z0: number, z1: number, depth: number, color: number, k: MaterialKey = 'solid', tile = 0): void {
  if (u1 - u0 < 0.001 || z1 - z0 < 0.001 || depth <= 0) return;
  q.box((u0 + u1) / 2, -depth / 2, z0, u1 - u0, depth, z1 - z0, color, k, tile, true);
}

/** Крыльцо из ступеней перед входом: верх на высоте h. */
export function steps(q: Pen, width: number, h: number, landing: number, color = CONCRETE): void {
  const n = Math.max(1, Math.round(h / 0.16));
  for (let i = 0; i < n; i++) {
    const depth = landing + (n - 1 - i) * 0.32;
    slab(q, -width / 2 - (n - 1 - i) * 0.1, width / 2 + (n - 1 - i) * 0.1, (h / n) * i, (h / n) * (i + 1), depth, shade(color, (i % 2) * 0.05), 'concrete', 3);
  }
}

/** Перила вдоль отрезка. */
export function railing(p: Pen, a: P3, b: P3, h = 1.05, color = 0x50585d, step = 1.5): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (len < 0.2) return;
  const n = Math.max(1, Math.min(200, Math.round(len / step)));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const base: P3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    p.beam(base, [base[0], base[1], base[2] + h], 0.07, color);
  }
  for (const k of [1, 0.55]) p.beam([a[0], a[1], a[2] + h * k], [b[0], b[1], b[2] + h * k], 0.06, color);
}

export type RoofKind = 'flat' | 'gable' | 'arch' | 'wave' | 'skylight';

/** Инженерные блоки на плоской кровле. */
export function roofUnits(p: Pen, L: number, W: number, z: number, seed: number): void {
  const nx = Math.min(8, Math.floor(L / 14)); const ny = Math.min(4, Math.floor(W / 14));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if ((seed + i * 5 + j * 3) % 3 === 0) continue;
    const x = ((i + 0.5) / nx - 0.5) * (L - 4) + (((seed + i + j) % 3) - 1) * 1.2;
    const y = ((j + 0.5) / ny - 0.5) * (W - 4);
    p.box(x, y, z, 2.6, 1.7, 0.85, 0xc2c5c2, 'metal', 1.4);
    p.cylinder(x - 0.6, y, z + 0.85, 0.42, 0.18, 0x6d7276, 10);
    p.cylinder(x + 0.6, y, z + 0.85, 0.42, 0.18, 0x6d7276, 10);
    p.box(x + 2, y, z + 0.25, 1.6, 0.45, 0.4, 0xaeb3b3, 'metal', 1);
  }
}

function flatDeck(p: Pen, L: number, W: number, z: number, edge: number, parapet: number): void {
  p.quad([-L / 2, -W / 2, z], [L / 2, -W / 2, z], [L / 2, W / 2, z], [-L / 2, W / 2, z], 0x77766f, 'roofFlat', { u0: 0, v0: 0, u1: L / 8, v1: W / 8 });
  if (parapet <= 0) return;
  for (const s of [-1, 1]) {
    p.box(0, (s * (W - 0.3)) / 2, z, L, 0.3, parapet, edge);
    p.box((s * (L - 0.3)) / 2, 0, z, 0.3, W - 0.6, parapet, edge);
  }
}

/** Профиль изогнутой крыши: высота над стеной в точке t ∈ [0, 1]. */
export const waveProfile = (t: number, waves: number): number => 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * waves);

/**
 * Крыша над прямоугольником L×W на высоте z. rise — подъём конька или свода,
 * color — цвет кровли, wall — цвет фронтонов, edge — цвет парапета.
 */
export function roof(p: Pen, kind: RoofKind, L: number, W: number, z: number, rise: number, color: number, wall: number, edge: number, seed = 0): void {
  const over = 0.45;
  const x0 = -L / 2 - over; const x1 = L / 2 + over;
  if (kind === 'flat' || kind === 'skylight') {
    flatDeck(p, L, W, z, edge, Math.min(0.8, rise * 0.4 + 0.35));
    if (kind === 'flat') { roofUnits(p, L, W, z, seed); return; }
    const n = Math.max(1, Math.min(10, Math.floor(L / 11)));
    const lw = Math.min(6, (L / n) * 0.6); const ld = Math.max(2, W * 0.5);
    for (let i = 0; i < n; i++) {
      const cx = ((i + 0.5) / n - 0.5) * L;
      const a: P3 = [cx - lw / 2, -ld / 2, z + 0.5]; const b: P3 = [cx + lw / 2, -ld / 2, z + 0.5];
      const c: P3 = [cx + lw / 2, ld / 2, z + 0.5]; const d: P3 = [cx - lw / 2, ld / 2, z + 0.5];
      const e: P3 = [cx, -ld / 2 + lw * 0.3, z + 1.9]; const f: P3 = [cx, ld / 2 - lw * 0.3, z + 1.9];
      p.box(cx, 0, z, lw + 0.2, ld + 0.2, 0.5, 0xb9bcb9);
      p.tri(a, b, e, 0x9cc4d8); p.tri(c, d, f, 0x9cc4d8);
      p.quad(b, c, f, e, 0x8ab6cc); p.quad(d, a, e, f, 0x7aa6bd);
      p.beam(e, f, 0.14, 0xe2e6e8);
      for (const [m, n2] of [[a, e], [b, e], [c, f], [d, f]] as const) p.beam(m, n2, 0.1, 0xe2e6e8);
    }
    return;
  }
  if (kind === 'gable') {
    const y = W / 2 + over; const top = z + rise;
    const sheet = (u: number, v: number): { u0: number; v0: number; u1: number; v1: number } => ({ u0: 0, v0: 0, u1: u / 3, v1: v / 3 });
    p.quad([x0, -y, z], [x1, -y, z], [x1, 0, top], [x0, 0, top], color, 'roofSheet', sheet(L, Math.hypot(y, rise)));
    p.quad([x1, y, z], [x0, y, z], [x0, 0, top], [x1, 0, top], shade(color, -0.12), 'roofSheet', sheet(L, Math.hypot(y, rise)));
    for (const x of [-L / 2, L / 2]) p.tri([x, -W / 2, z], [x, W / 2, z], [x, 0, top - 0.05], shade(wall, -0.05));
    for (const s of [-1, 1]) p.box(0, s * y, z - 0.18, x1 - x0, 0.12, 0.22, edge);
    return;
  }
  if (kind === 'arch') {
    const n = 18;
    const at = (i: number): [number, number] => {
      const t = i / n;
      return [-(W / 2 + over) + (W + over * 2) * t, z + rise * Math.sin(Math.PI * t) ** 0.85];
    };
    for (let i = 0; i < n; i++) {
      const [ya, za] = at(i); const [yb, zb] = at(i + 1);
      p.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], shade(color, i % 2 ? 0.04 : -0.03), 'roofSheet', { u0: 0, v0: i / 4, u1: L / 3, v1: (i + 1) / 4 });
      for (const x of [-L / 2, L / 2]) p.quad([x, ya, z], [x, yb, z], [x, yb, zb - 0.04], [x, ya, za - 0.04], wall);
      for (const x of [x0, x1]) p.beam([x, ya, za], [x, yb, zb], 0.28, edge);
    }
    for (const s of [-1, 1]) p.box(0, s * (W / 2 + over), z - 0.2, x1 - x0, 0.18, 0.3, edge);
    return;
  }
  // волна: гребни идут поперёк здания, на длинных фасадах виден изогнутый силуэт
  const waves = Math.max(1, Math.min(4, Math.round(L / 60) + 0.5));
  const n = Math.max(16, Math.min(80, Math.round(L / 3)));
  const zAt = (i: number): number => z + 0.5 + rise * waveProfile(i / n, waves);
  const y = W / 2 + over + 0.4;
  for (let i = 0; i < n; i++) {
    const xa = x0 + ((x1 - x0) * i) / n; const xb = x0 + ((x1 - x0) * (i + 1)) / n;
    const za = zAt(i); const zb = zAt(i + 1);
    p.quad([xa, -y, za], [xb, -y, zb], [xb, y, zb], [xa, y, za], shade(color, i % 3 === 0 ? 0.05 : -0.02), 'roofSheet', { u0: xa / 3, v0: 0, u1: xb / 3, v1: (2 * y) / 3 });
    for (const s of [-1, 1]) {
      // кромка свеса и заполнение между стеной и крышей
      p.quad([xa, s * y, za - 0.6], [xb, s * y, zb - 0.6], [xb, s * y, zb + 0.06], [xa, s * y, za + 0.06], shade(color, -0.06));
      p.quad([xa, s * (W / 2), z], [xb, s * (W / 2), z], [xb, s * (W / 2), zb - 0.05], [xa, s * (W / 2), za - 0.05], wall);
      p.quad([xa, s * y, za - 0.6], [xb, s * y, zb - 0.6], [xb, s * (W / 2), zb - 0.1], [xa, s * (W / 2), za - 0.1], 0xd8d9d6);
    }
  }
  for (const [x, i] of [[-L / 2, 0], [L / 2, n]] as const) p.quad([x, -W / 2, z], [x, W / 2, z], [x, W / 2, zAt(i) - 0.05], [x, -W / 2, zAt(i) - 0.05], wall);
}

export const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
/** Контрастный цвет букв на заданном фоне. */
export function inkOn(bg: number): string {
  const light = 0.299 * ((bg >> 16) & 255) + 0.587 * ((bg >> 8) & 255) + 0.114 * (bg & 255);
  return light > 160 ? '#22282c' : '#ffffff';
}
/** Ширина надписи: по числу букв, но не шире отведённого места. */
export const signWidth = (text: string, h: number, max: number): number => Math.min(max, Math.max(h * 2.2, text.length * h * 0.62 + h * 0.8));
