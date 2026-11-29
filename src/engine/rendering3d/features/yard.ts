/** Предметы двора. Ось X — «длина» пятна, Y — «ширина»; начало координат — центр. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { Pen, rng } from './kit';
import { wheel } from './industry';

const RED = 0xbb4a35;
const YELLOW = 0xd7a62f;
const BLUE = 0x40799c;
const GREEN = 0x4f8455;
const WOOD = 0x8c6a45;
const STEEL = 0x8a9195;
const DARK = 0x33383b;
const SAND = 0xd3bc8a;
const PAINT = [RED, BLUE, YELLOW, GREEN];

const pick = <T>(list: T[], r: () => number): T => list[Math.floor(r() * list.length) % list.length];
/** Сколько повторяющихся элементов помещается на длине. */
export const repeats = (length: number, module: number): number => Math.max(1, Math.floor((length + 0.001) / module));

function ring(p: Pen, cx: number, cy: number, z: number, radius: number, t: number, color: number, n = 14): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2;
    p.beam([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z], [cx + Math.cos(b) * radius, cy + Math.sin(b) * radius, z], t, color);
  }
}

export function bench(p: Pen, wood = WOOD, back = true): void {
  for (const x of [-0.72, 0.72]) {
    p.box(x, 0, 0, 0.1, 0.5, 0.42, 0x5c6063);
    if (back) p.beam([x, 0.22, 0.4], [x, 0.34, 0.9], 0.08, 0x5c6063);
  }
  for (let i = 0; i < 3; i++) p.box(0, -0.17 + i * 0.17, 0.43, 1.75, 0.13, 0.05, shade(wood, i * 0.04));
  if (back) for (let i = 0; i < 2; i++) p.box(0, 0.27 + i * 0.04, 0.62 + i * 0.17, 1.75, 0.04, 0.12, wood);
  p.shadow(0, 0, 1, 0.4);
}

export function benches(p: Pen, o: FeatureObject): void {
  const n = repeats(o.length + 0.5, 2.3);
  for (let i = 0; i < n; i++) {
    const q = p.at((i - (n - 1) / 2) * 2.3, 0);
    bench(q, o.seed % 3 === 0 ? 0x5e7e5a : WOOD);
    if (i % 2 === 0) { q.cylinder(1.1, 0, 0, 0.17, 0.5, 0x4c5a55, 10, false); q.disc(1.1, 0, 0.42, 0.16, 0x222222, 10); }
  }
}

export function sandbox(p: Pen, L: number, W: number, color = YELLOW): void {
  p.quad([-L / 2, -W / 2, 0.13], [L / 2, -W / 2, 0.13], [L / 2, W / 2, 0.13], [-L / 2, W / 2, 0.13], SAND, 'sand', { u0: 0, v0: 0, u1: L / 5, v1: W / 5 });
  for (const s of [-1, 1]) {
    p.box(0, (s * W) / 2, 0, L + 0.14, 0.14, 0.28, color);
    p.box((s * L) / 2, 0, 0, 0.14, W - 0.1, 0.28, shade(color, -0.1));
    p.box(0, (s * W) / 2, 0.28, L + 0.2, 0.24, 0.05, WOOD);
  }
  // забытое ведёрко и формочки
  p.tube([L * 0.18, W * 0.1, 0.13], [L * 0.18, W * 0.1, 0.36], 0.08, 0.12, RED, 10);
  p.box(-L * 0.2, -W * 0.18, 0.13, 0.22, 0.14, 0.08, BLUE);
}

export function mushroom(p: Pen, d: number, H: number): void {
  const r = d / 2;
  p.cylinder(0, 0, 0, Math.max(0.07, r * 0.09), H - r * 0.45, 0xe6e0cf, 10);
  const z = H - r * 0.55;
  const profile: Array<[number, number]> = [[z, r], [z + r * 0.22, r * 0.9], [z + r * 0.4, r * 0.64], [z + r * 0.52, r * 0.32], [z + r * 0.57, 0.02]];
  for (let i = 0; i + 1 < profile.length; i++) p.tube([0, 0, profile[i][0]], [0, 0, profile[i + 1][0]], profile[i][1], profile[i + 1][1], RED, 16);
  p.disc(0, 0, z + 0.01, r * 0.98, 0xd9d2bf, 16);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4; const k = 0.28 + (i % 3) * 0.24;
    const zz = z + r * (k > 0.7 ? 0.2 : k > 0.5 ? 0.37 : 0.52);
    p.disc(Math.cos(a) * r * k, Math.sin(a) * r * k, zz + 0.045, r * 0.085, 0xf0ece0, 8);
  }
  p.shadow(0, 0, r, r);
}

export function swing(p: Pen, L: number, color = BLUE): void {
  const H = 2.35;
  for (const x of [-L / 2, L / 2]) {
    p.beam([x, -0.95, 0], [x, 0, H], 0.09, color);
    p.beam([x, 0.95, 0], [x, 0, H], 0.09, color);
    p.beam([x, -0.55, H * 0.42], [x, 0.55, H * 0.42], 0.06, color);
  }
  p.beam([-L / 2, 0, H], [L / 2, 0, H], 0.11, color);
  const n = repeats(L - 0.3, 1.45);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (L / n) * (i + 0.5);
    const tilt = ((i % 3) - 1) * 0.14;
    for (const dx of [-0.24, 0.24]) p.beam([x + dx, 0, H], [x + dx, tilt, 0.55], 0.025, DARK);
    p.box(x, tilt, 0.5, 0.56, 0.26, 0.05, pick([RED, YELLOW, GREEN], rng(i + 3)), 'solid', 0, true);
    p.quad([x - 0.5, -0.5, 0.065], [x + 0.5, -0.5, 0.065], [x + 0.5, 0.5, 0.065], [x - 0.5, 0.5, 0.065], 0x000000, 'shadow');
  }
}

/** Горка: лесенка с одной стороны, скат — вдоль +X. */
export function slide(p: Pen, L: number, H: number, frame = RED, sheet = 0xb9c0c4): void {
  const top = -L / 2 + L * 0.3;
  const w = 0.62;
  for (const y of [-w / 2, w / 2]) {
    p.beam([-L / 2, y, 0], [top - 0.35, y, H], 0.07, frame);
    p.beam([top - 0.35, y, H], [top + 0.25, y, H], 0.06, frame);
    p.beam([top + 0.2, y, 0], [top + 0.2, y, H + 0.75], 0.07, frame);
    p.beam([top - 0.35, y, H], [top - 0.35, y, H + 0.75], 0.05, frame);
    p.beam([top - 0.35, y, H + 0.75], [top + 0.25, y, H + 0.75], 0.05, frame);
  }
  const steps = Math.round(H / 0.25);
  for (let i = 1; i <= steps; i++) {
    const k = i / (steps + 1);
    p.beam([-L / 2 + (top - 0.35 + L / 2) * k, -w / 2, H * k], [-L / 2 + (top - 0.35 + L / 2) * k, w / 2, H * k], 0.05, frame);
  }
  p.box(top - 0.05, 0, H - 0.05, 0.62, w, 0.05, sheet, 'solid', 0, true);
  const profile: Array<[number, number]> = [[top + 0.25, H], [top + (L / 2 - top) * 0.3, H * 0.62], [top + (L / 2 - top) * 0.72, H * 0.18], [L / 2 - 0.25, 0.28], [L / 2, 0.3]];
  for (let i = 0; i + 1 < profile.length; i++) {
    const [x0, z0] = profile[i]; const [x1, z1] = profile[i + 1];
    p.quad([x0, -w / 2, z0], [x1, -w / 2, z1], [x1, w / 2, z1], [x0, w / 2, z0], sheet);
    for (const y of [-w / 2, w / 2]) p.quad([x0, y, z0], [x1, y, z1], [x1, y, z1 + 0.18], [x0, y, z0 + 0.18], frame);
  }
  p.beam([L / 2 - 0.4, 0, 0], [L / 2 - 0.4, 0, 0.28], 0.08, frame);
  p.shadow(0, 0, L / 2, 0.6);
}

export function carousel(p: Pen, d: number): void {
  const r = d / 2;
  p.cylinder(0, 0, 0, 0.14, 0.28, DARK, 10);
  const sectors = 12;
  for (let i = 0; i < sectors; i++) {
    const a = (i / sectors) * Math.PI * 2; const b = ((i + 1) / sectors) * Math.PI * 2;
    p.tri([0, 0, 0.32], [Math.cos(a) * r, Math.sin(a) * r, 0.32], [Math.cos(b) * r, Math.sin(b) * r, 0.32], PAINT[i % 4]);
  }
  ring(p, 0, 0, 0.3, r, 0.07, DARK, 20);
  ring(p, 0, 0, 1.05, r * 0.9, 0.05, YELLOW, 20);
  ring(p, 0, 0, 0.95, r * 0.22, 0.05, RED, 12);
  p.beam([0, 0, 0.32], [0, 0, 1], 0.1, RED);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    p.beam([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 0.32], [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 1.05], 0.05, BLUE);
    p.beam([0, 0, 1], [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 1.05], 0.035, BLUE);
  }
  p.shadow(0, 0, r * 1.05, r * 1.05);
}

/** Знаменитая горка-ракета из труб: стойки-рёбра, пояса, острый нос и скат. */
export function rocket(p: Pen, d: number, H: number): void {
  const r = d * 0.34;
  const ribs = 8;
  const profile: Array<[number, number]> = [[0, 0.62], [H * 0.18, 0.92], [H * 0.42, 1], [H * 0.62, 0.8], [H * 0.78, 0.42]];
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    for (let k = 0; k + 1 < profile.length; k++) {
      p.beam([Math.cos(a) * r * profile[k][1], Math.sin(a) * r * profile[k][1], profile[k][0]],
        [Math.cos(a) * r * profile[k + 1][1], Math.sin(a) * r * profile[k + 1][1], profile[k + 1][0]], 0.07, RED);
    }
  }
  for (const [z, k] of profile.slice(1)) ring(p, 0, 0, z, r * k, 0.055, YELLOW, 16);
  p.cone(0, 0, H * 0.78, r * 0.48, H * 0.2, RED, 14);
  p.beam([0, 0, H * 0.96], [0, 0, H * 1.08], 0.05, DARK);
  p.cone(0, 0, H * 1.04, 0.12, 0.2, YELLOW, 8);
  // стабилизаторы
  for (let i = 0; i < 3; i++) {
    const q = p.at(0, 0, i * 120 + 90);
    q.tri([r * 0.7, 0, 0.1], [r * 1.5, 0, 0], [r * 0.9, 0, H * 0.28], BLUE);
  }
  p.disc(0, 0, H * 0.34, r * 0.92, STEEL, 16);
  slide(p.at(r * 0.85 + 0.9, 0), 2.6, Math.max(0.9, H * 0.34), BLUE);
  p.shadow(0, 0, r * 1.3, r * 1.3);
}

/** Лестница-радуга. */
export function climber(p: Pen, L: number): void {
  const H = Math.min(2.1, L * 0.55);
  const n = Math.max(10, Math.round(L / 0.32));
  const at = (i: number, y: number): P3 => [-(L / 2) * Math.cos((i / n) * Math.PI), y, Math.sin((i / n) * Math.PI) * H];
  for (let i = 0; i < n; i++) {
    for (const y of [-0.42, 0.42]) p.beam(at(i, y), at(i + 1, y), 0.08, y < 0 ? RED : BLUE);
    if (i > 0) p.beam(at(i, -0.42), at(i, 0.42), 0.055, PAINT[i % 4]);
  }
  p.shadow(0, 0, L / 2, 0.6);
}

/** Паутинка-полусфера. */
function globe(p: Pen, r: number): void {
  const meridians = 10;
  const levels = 4;
  const at = (i: number, k: number): P3 => {
    const a = (i / meridians) * Math.PI * 2; const b = (k / levels) * (Math.PI / 2) * 0.94;
    return [Math.cos(a) * Math.cos(b) * r, Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r * 1.1];
  };
  for (let i = 0; i < meridians; i++) for (let k = 0; k < levels; k++) {
    p.beam(at(i, k), at(i, k + 1), 0.06, GREEN);
    p.beam(at(i, k + 1), at(i + 1, k + 1), 0.05, YELLOW);
  }
  p.shadow(0, 0, r, r);
}

function seesaw(p: Pen): void {
  p.box(0, 0, 0, 0.22, 0.5, 0.42, DARK);
  p.beam([-1.8, 0, 0.2], [1.8, 0, 0.85], 0.14, YELLOW);
  for (const [x, z] of [[-1.7, 0.28], [1.7, 0.88]]) {
    p.box(x, 0, z, 0.35, 0.3, 0.06, RED);
    p.beam([x * 0.82, 0, z], [x * 0.82, 0, z + 0.35], 0.05, BLUE);
    p.beam([x * 0.82, -0.2, z + 0.35], [x * 0.82, 0.2, z + 0.35], 0.05, BLUE);
  }
  p.shadow(0, 0, 1.9, 0.4);
}

/** Половинки крашеных покрышек, вкопанные в ряд. */
function halfTyres(p: Pen, n: number): void {
  for (let i = 0; i < n; i++) {
    const q = p.at((i - (n - 1) / 2) * 0.95, 0);
    const color = i % 3 === 0 ? 0xe6e2d6 : PAINT[i % 4];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI; const b = ((k + 1) / 7) * Math.PI;
      q.beam([Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], [Math.cos(b) * 0.42, 0, Math.sin(b) * 0.42], 0.2, color);
    }
  }
}

function groundRect(p: Pen, L: number, W: number, z: number, color: number, tile = 4): void {
  p.quad([-L / 2, -W / 2, z], [L / 2, -W / 2, z], [L / 2, W / 2, z], [-L / 2, W / 2, z], color, 'gravel', { u0: 0, v0: 0, u1: L / tile, v1: W / tile });
}

/** Места под снаряды: сетка ячеек, заполняется по порядку списка. */
export function slots(L: number, W: number, cw: number, ch: number): Array<[number, number]> {
  const nx = repeats(L - 1, cw); const ny = repeats(W - 1, ch);
  const out: Array<[number, number]> = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([((i + 0.5) / nx - 0.5) * (L - 1), ((j + 0.5) / ny - 0.5) * (W - 1)]);
  // ближние к центру заполняются первыми — самое заметное оказывается в середине
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
}

export function playgroundSoviet(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  groundRect(p, L, W, 0.058, 0x93805f);
  const r = rng(o.seed);
  const items: Array<(q: Pen) => void> = [
    (q) => rocket(q.at(-0.8, 0), 3.2, 5.6),
    (q) => swing(q, 4.2),
    (q) => { sandbox(q.at(-1.4, 0), 2.8, 2.8); mushroom(q.at(1.7, 0.4), 2.4, 2.3); },
    (q) => carousel(q, 2.6),
    (q) => slide(q, 5.2, 2.1),
    (q) => climber(q, 4),
    (q) => seesaw(q),
    (q) => globe(q, 1.7),
    (q) => { swing(q.at(0, 0.3), 3, GREEN); },
    (q) => { mushroom(q.at(-1.2, 0), 2.6, 2.4); bench(q.at(1.5, -0.4, 12)); },
  ];
  const places = slots(L, W, 7.5, 6.5);
  places.forEach(([x, y], i) => items[i % items.length](p.at(x, y, Math.round(r() * 4) * 90 * (i % 3 === 0 ? 1 : 0))));
  // низкая оградка из крашеных труб по периметру с входами
  const rim = (len: number, q: Pen): void => {
    const n = repeats(len, 2);
    for (let i = 0; i < n; i++) {
      if (i === Math.floor(n / 2)) continue;
      const a = -len / 2 + (len / n) * i; const b = a + len / n;
      q.beam([a, 0, 0.5], [b, 0, 0.5], 0.06, GREEN);
      for (const x of [a, b]) q.beam([x, 0, 0], [x, 0, 0.5], 0.05, YELLOW);
    }
  };
  rim(L, p.at(0, -W / 2)); rim(L, p.at(0, W / 2)); rim(W, p.at(-L / 2, 0, 90)); rim(W, p.at(L / 2, 0, 90));
  for (let i = 0; i < repeats(L - 2, 8); i++) bench(p.at(-L / 2 + 3 + i * 8, -W / 2 + 0.7, 180));
  if (W > 11) halfTyres(p.at(L * 0.12, W / 2 - 0.9), Math.min(12, repeats(L * 0.4, 0.95)));
}

/** Игровой комплекс: две башенки с крышами, мостик, горки и скалодром. */
function playComplex(p: Pen): void {
  const tower = (q: Pen, roof: number, floor: number): void => {
    for (const x of [-0.8, 0.8]) for (const y of [-0.8, 0.8]) q.box(x, y, 0, 0.13, 0.13, floor + 2.05, 0xc58f4e);
    q.box(0, 0, floor, 1.75, 1.75, 0.12, 0x9a6b3c, 'solid', 0, true);
    for (const y of [-0.8, 0.8]) for (const z of [floor + 0.5, floor + 0.85]) q.beam([-0.8, y, z], [0.8, y, z], 0.06, BLUE);
    const z = floor + 2.05; const s = 1.15; const apex: P3 = [0, 0, z + 0.95];
    const c: P3[] = [[-s, -s, z], [s, -s, z], [s, s, z], [-s, s, z]];
    for (let i = 0; i < 4; i++) q.tri(c[i], c[(i + 1) % 4], apex, shade(roof, i % 2 ? -0.12 : 0.04));
  };
  tower(p.at(-2, 0), RED, 1.3);
  tower(p.at(2, 0), GREEN, 1.3);
  // мостик
  for (let i = 0; i < 9; i++) p.box(-1.05 + i * 0.26, 0, 1.32 - Math.sin((i / 8) * Math.PI) * 0.12, 0.2, 1, 0.07, WOOD, 'solid', 0, true);
  for (const y of [-0.55, 0.55]) { p.beam([-1.2, y, 2.15], [1.2, y, 2.15], 0.06, YELLOW); for (let x = -1; x <= 1; x += 0.4) p.beam([x, y, 1.3], [x, y, 2.15], 0.04, YELLOW); }
  slide(p.at(2, -2.2, -90), 3.2, 1.4, BLUE, YELLOW);
  // труба-спуск из второй башни
  const pts: P3[] = [[-2.85, 0, 1.65], [-3.7, 0.2, 1.4], [-4.3, 0.7, 0.9], [-4.5, 1.5, 0.45]];
  for (let i = 0; i + 1 < pts.length; i++) p.tube(pts[i], pts[i + 1], 0.42, 0.42, RED, 12);
  // скалодром
  p.quad([-2.75, 1.7, 0], [-1.25, 1.7, 0], [-1.25, 0.88, 1.35], [-2.75, 0.88, 1.35], BLUE);
  for (let i = 0; i < 10; i++) p.box(-2.6 + (i % 4) * 0.42, 1.55 - Math.floor(i / 4) * 0.26, 0.28 + Math.floor(i / 4) * 0.4, 0.14, 0.14, 0.1, PAINT[i % 4]);
  p.shadow(0, 0, 4, 1.4);
}

function nestSwing(p: Pen): void {
  const H = 2.4;
  for (const x of [-1.5, 1.5]) for (const y of [-0.9, 0.9]) p.beam([x, y, 0], [x * 0.93, 0, H], 0.1, 0x4d5a63);
  p.beam([-1.42, 0, H], [1.42, 0, H], 0.14, GREEN);
  ring(p, 0, 0, 0.65, 0.65, 0.12, RED, 18);
  p.disc(0, 0, 0.62, 0.55, 0x2c3033, 18);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; p.beam([i % 2 ? -0.3 : 0.3, 0, H], [Math.cos(a) * 0.63, Math.sin(a) * 0.63, 0.65], 0.03, DARK); }
  p.shadow(0, 0, 1.6, 0.9);
}

function springRider(p: Pen, color: number): void {
  for (let i = 0; i < 5; i++) ring(p, 0, 0, 0.12 + i * 0.07, 0.13, 0.035, DARK, 8);
  p.box(0, 0, 0.46, 0.8, 0.18, 0.3, color, 'solid', 0, true);
  p.box(0.34, 0, 0.74, 0.22, 0.2, 0.3, shade(color, 0.12));
  p.beam([0.2, -0.22, 0.9], [0.2, 0.22, 0.9], 0.05, DARK);
  p.shadow(0, 0, 0.5, 0.3);
}

export function playgroundModern(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  p.quad([-L / 2, -W / 2, 0.058], [L / 2, -W / 2, 0.058], [L / 2, W / 2, 0.058], [-L / 2, W / 2, 0.058], 0x93544a, 'gravel', { u0: 0, v0: 0, u1: L / 3, v1: W / 3 });
  const r = rng(o.seed);
  for (let i = 0; i < Math.max(3, Math.round((L * W) / 60)); i++) {
    const rad = 1 + r() * 2.2;
    if (rad * 2 > Math.min(L, W) - 1) continue;
    p.disc((r() - 0.5) * (L - rad * 2 - 0.5), (r() - 0.5) * (W - rad * 2 - 0.5), 0.062 + i * 0.0003, rad, pick([0x4b7d88, 0x6a8a52, 0xc39143, 0x7f5a86], r), 20, 'gravel', 3);
  }
  for (const s of [-1, 1]) {
    p.box(0, (s * W) / 2, 0, L, 0.14, 0.14, 0xb9b6ad);
    p.box((s * L) / 2, 0, 0, 0.14, W, 0.14, 0xb9b6ad);
  }
  const items: Array<(q: Pen) => void> = [
    (q) => playComplex(q),
    (q) => nestSwing(q),
    (q) => swing(q, 3.4, 0x4d5a63),
    (q) => { springRider(q.at(-1.5, 0, 20), YELLOW); springRider(q.at(0.2, 1, -70), GREEN); springRider(q.at(1.5, -0.4, 160), BLUE); },
    (q) => carousel(q, 2.2),
    (q) => globe(q, 1.5),
    (q) => { sandbox(q, 3, 3, GREEN); },
    (q) => playComplex(q.at(0, 0, 180)),
    (q) => climber(q, 4.2),
    (q) => seesaw(q),
  ];
  slots(L, W, 8, 6.5).forEach(([x, y], i) => items[i % items.length](p.at(x, y)));
  for (let i = 0; i < repeats(L - 2, 7); i++) {
    bench(p.at(-L / 2 + 2.5 + i * 7, W / 2 - 0.6));
    p.cylinder(-L / 2 + 3.9 + i * 7, W / 2 - 0.6, 0, 0.18, 0.6, 0x45525a, 10);
  }
}

export function workout(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  groundRect(p, L + 0.6, W, 0.058, 0x6f6a62, 3);
  const n = repeats(L - 0.5, 1.5);
  const heights = [2.5, 2.2, 1.9, 2.35, 1.4];
  for (let i = 0; i < n; i++) {
    const a = -L / 2 + 0.25 + ((L - 0.5) / n) * i; const b = a + (L - 0.5) / n;
    const h = heights[i % heights.length];
    for (const x of [a, b]) p.cylinder(x, 0, 0, 0.055, h + 0.05, i % 2 ? BLUE : DARK, 8);
    p.beam([a, 0, h], [b, 0, h], 0.05, 0xc9ced0);
  }
  for (const y of [0.7, 1.15]) if (W > 2.4) {
    for (const x of [-L / 4 - 1, -L / 4 + 1]) p.cylinder(x, y, 0, 0.05, 1.3, YELLOW, 8);
    p.beam([-L / 4 - 1.1, y, 1.3], [-L / 4 + 1.1, y, 1.3], 0.06, 0xc9ced0);
  }
  p.shadow(0, 0, L / 2, 0.4);
}

export function carpetRack(p: Pen, o: FeatureObject): void {
  const L = o.length;
  const n = repeats(L, 3);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (L / n) * i;
    p.cylinder(x, 0, 0, 0.05, 1.85, 0x5a6f5c, 8);
  }
  for (const z of [1.8, 1.4, 0.6]) p.beam([-L / 2, 0, z], [L / 2, 0, z], 0.07, 0x5a6f5c);
  // забытый ковёр
  const w = Math.min(2, L * 0.55);
  for (const y of [-0.06, 0.06]) p.quad([-L / 2 + 0.3, y, 0.75], [-L / 2 + 0.3 + w, y, 0.75], [-L / 2 + 0.3 + w, y, 1.84], [-L / 2 + 0.3, y, 1.84], 0x8e3b34);
  for (const y of [-0.065, 0.065]) p.quad([-L / 2 + 0.55, y, 0.98], [-L / 2 + 0.05 + w, y, 0.98], [-L / 2 + 0.05 + w, y, 1.62], [-L / 2 + 0.55, y, 1.62], 0xb98f57);
  p.shadow(0, 0, L / 2, 0.3);
}

export function laundry(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = Math.min(o.width, 3);
  const n = repeats(L, 6);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (L / n) * i;
    p.cylinder(x, 0, 0, 0.06, 2.1, 0x6b8fa0, 8);
    p.beam([x, -W / 2, 2.08], [x, W / 2, 2.08], 0.08, 0x6b8fa0);
    p.shadow(x, 0, 0.25, 0.25);
  }
  const r = rng(o.seed);
  for (let k = 0; k < 4; k++) {
    const y = -W / 2 + 0.1 + ((W - 0.2) * k) / 3;
    for (let i = 0; i < n; i++) {
      const a = -L / 2 + (L / n) * i; const b = a + L / n;
      p.wire([a, y, 2.12], [b, y, 2.12], 0.08, 6);
      if (r() < 0.35) {
        let x = a + 0.4;
        while (x < b - 1.2) {
          const w = 0.5 + r() * 0.9; const h = 0.5 + r() * 0.7;
          if (r() < 0.65) p.quad([x, y, 2.04 - h], [x + w, y, 2.04 - h], [x + w, y, 2.05], [x, y, 2.05], pick([0xe9e7df, 0xb9cbd8, 0xd9b8ae, 0xe3d9a8, 0x7f95a8], r));
          x += w + 0.25;
        }
      }
    }
  }
}

export function domino(p: Pen): void {
  p.box(0, 0, 0, 0.14, 0.14, 0.72, DARK);
  p.box(0, 0, 0.72, 1.5, 1, 0.07, GREEN, 'solid', 0, true);
  for (let i = 0; i < 7; i++) p.box(-0.4 + i * 0.13, ((i * 5) % 3) * 0.11 - 0.1, 0.79, 0.09, 0.19, 0.02, 0xf0ece2);
  for (const s of [-1, 1]) {
    for (const x of [-0.55, 0.55]) p.box(x, s * 0.88, 0, 0.1, 0.3, 0.42, 0x55595c);
    p.box(0, s * 0.88, 0.42, 1.55, 0.32, 0.07, WOOD);
  }
  p.shadow(0, 0, 1, 1.1);
}

export function gazebo(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const n = 8;
  const at = (i: number, k: number, z: number): P3 => {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    return [(Math.cos(a) * L * k) / 2, (Math.sin(a) * W * k) / 2, z];
  };
  for (let i = 0; i < n; i++) {
    p.tri([0, 0, 0.18], at(i, 1, 0.18), at(i + 1, 1, 0.18), shade(WOOD, i % 2 ? 0.05 : -0.05));
    p.quad(at(i, 1, 0), at(i + 1, 1, 0), at(i + 1, 1, 0.18), at(i, 1, 0.18), shade(WOOD, -0.2));
    p.beam(at(i, 0.94, 0), at(i, 0.94, H * 0.72), 0.12, 0xdfd8c4);
    if (i !== 5) {
      p.beam(at(i, 0.94, 1), at(i + 1, 0.94, 1), 0.08, 0xdfd8c4);
      p.beam(at(i, 0.94, 0.2), at(i + 1, 0.94, 1), 0.05, 0xdfd8c4);
      p.beam(at(i + 1, 0.94, 0.2), at(i, 0.94, 1), 0.05, 0xdfd8c4);
    }
    p.tri(at(i, 1.16, H * 0.7), at(i + 1, 1.16, H * 0.7), [0, 0, H], shade(0x6d4a3c, i % 2 ? -0.12 : 0.06));
  }
  p.cone(0, 0, H - 0.05, 0.14, 0.3, DARK, 8);
  p.shadow(0, 0, L * 0.58, W * 0.58);
}

export function flowerbed(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const nx = repeats(L, 1.25); const ny = repeats(W, 1.25);
  const r = rng(o.seed);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = ((i + 0.5) / nx - 0.5) * L + (r() - 0.5) * 0.2; const y = ((j + 0.5) / ny - 0.5) * W + (r() - 0.5) * 0.2;
    const tyre = pick([0xe8e5da, 0xe8e5da, BLUE, YELLOW, RED, GREEN], r);
    p.tube([x, y, 0], [x, y, 0.28], 0.5, 0.5, tyre, 14);
    ring(p, x, y, 0.28, 0.4, 0.18, tyre, 14);
    p.disc(x, y, 0.24, 0.34, 0x4b3a29, 14);
    const flower = pick([0xd8463d, 0xe7c63a, 0xe9e4da, 0xb35bb0, 0xe68a2e], r);
    for (let k = 0; k < 16; k++) {
      const a = r() * 6.28; const d = Math.sqrt(r()) * 0.3; const z = 0.3 + r() * 0.2;
      const fx = x + Math.cos(a) * d; const fy = y + Math.sin(a) * d;
      p.tri([fx - 0.08, fy, z], [fx + 0.08, fy - 0.07, z + 0.03], [fx + 0.05, fy + 0.08, z], k % 3 === 0 ? 0x4f7a38 : flower);
    }
    p.shadow(x, y, 0.6, 0.6);
  }
}

function container(p: Pen, color: number, open: boolean): void {
  p.box(0, 0, 0.18, 1.35, 1.05, 0.95, color, 'metal', 1.5);
  if (open) p.quad([-0.7, 0.55, 1.14], [0.7, 0.55, 1.14], [0.7, 0.75, 1.95], [-0.7, 0.75, 1.95], shade(color, -0.2));
  else p.box(0, 0, 1.13, 1.42, 1.12, 0.1, shade(color, -0.25));
  for (const x of [-0.5, 0.5]) for (const y of [-0.35, 0.35]) wheel(p.at(x, y, 90), 0, 0, 0.1, 0.07);
}

export function trashArea(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  p.quad([-L / 2, -W / 2, 0.06], [L / 2, -W / 2, 0.06], [L / 2, W / 2, 0.06], [-L / 2, W / 2, 0.06], 0x9d9a92, 'concrete', { u0: 0, v0: 0, u1: L / 3, v1: W / 3 });
  const wall = 0x74807a;
  p.box(0, W / 2, 0, L, 0.1, 1.7, wall, 'metal', 2);
  for (const x of [-L / 2, L / 2]) p.box(x, 0.05, 0, 0.1, W - 0.1, 1.7, wall, 'metal', 2);
  const n = repeats(L - 0.5, 1.65);
  const r = rng(o.seed);
  for (let i = 0; i < n; i++) container(p.at(((i + 0.5) / n - 0.5) * (L - 0.4), 0.2), i % 3 === 2 ? 0x3f6f8c : 0x45664c, r() < 0.35);
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * (L - 0.6); const y = -W / 2 + 0.2 + r() * 0.4;
    p.tube([x, y, 0.06], [x, y, 0.36], 0.2, 0.08, pick([0x26282a, 0x2f4458, 0xd8d6cf], r), 8, true);
  }
}

/** Гараж-«ракушка»: арочная металлическая оболочка; въезд со стороны −Y. */
export function rakushka(p: Pen, o: FeatureObject): void {
  const n = repeats(o.length, 3);
  const step = o.length / n;
  const r = rng(o.seed);
  for (let g = 0; g < n; g++) {
    const q = p.at((g - (n - 1) / 2) * step, 0);
    const color = o.color ? hexColor(o.color) : pick([0x8a9296, 0x6f8570, 0x8a6f5a, 0x9a9a8e, 0x66798c], r);
    const w = Math.min(2.8, step - 0.15) / 2; const d = o.width / 2; const H = o.height;
    const arch: Array<[number, number]> = [[-w, 0], [-w, H * 0.58], [-w * 0.78, H * 0.86], [-w * 0.4, H], [w * 0.4, H], [w * 0.78, H * 0.86], [w, H * 0.58], [w, 0]];
    for (let i = 0; i + 1 < arch.length; i++) {
      const [x0, z0] = arch[i]; const [x1, z1] = arch[i + 1];
      q.quad([x0, -d, z0], [x1, -d, z1], [x1, d, z1], [x0, d, z0], shade(color, i === 3 ? 0.14 : i % 2 ? 0.03 : -0.06), 'metal', { u0: 0, v0: 0, u1: o.width / 1.4, v1: 0.5 });
    }
    for (const y of [-d, d]) for (let i = 1; i + 1 < arch.length; i++) {
      q.tri([arch[0][0], y, arch[0][1]], [arch[i][0], y, arch[i][1]], [arch[i + 1][0], y, arch[i + 1][1]], shade(color, -0.12));
    }
    q.box(0, -d - 0.02, 0.05, 0.05, 0.03, H * 0.72, DARK);
    q.box(0.2, -d - 0.04, H * 0.36, 0.16, 0.05, 0.05, 0xc9ced0);
    q.shadow(0, 0, w + 0.4, d + 0.3);
  }
}

export function garageRow(p: Pen, o: FeatureObject): void {
  const brick = o.variant !== 'metal';
  const n = repeats(o.length, 3.5);
  const step = o.length / n;
  const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = brick ? 0x9b5a45 : 0x7d868a;
  for (let g = 0; g < n; g++) {
    const q = p.at(((g + 0.5) / n - 0.5) * o.length, 0);
    const h = H + (r() - 0.5) * 0.22;
    q.box(0, 0.06, 0, step, W - 0.12, h, shade(wall, (r() - 0.5) * 0.14), brick ? 'brick' : 'metal', brick ? 2 : 2.4);
    q.box(0, 0, h, step + 0.02, W + 0.18, 0.12, shade(0x55585a, (r() - 0.5) * 0.25), 'roofSheet', 3);
    // ворота: две створки с петлями и замком
    const dw = Math.min(step - 0.5, 2.7); const dh = h - 0.45;
    const color = pick([0x4f6b55, 0x6d4638, 0x566b82, 0x75797c, 0x87724a], r);
    for (const s of [-1, 1]) {
      q.box((s * dw) / 4, -W / 2 + 0.02, 0.05, dw / 2 - 0.04, 0.07, dh, shade(color, s * 0.04));
      for (const z of [0.4, dh - 0.35]) q.box(s * (dw / 2 - 0.22), -W / 2 - 0.03, z, 0.4, 0.03, 0.08, DARK);
    }
    q.box(0.12, -W / 2 - 0.04, dh * 0.48, 0.14, 0.05, 0.2, 0xb8bdbf);
    q.box(0, -W / 2 - 0.02, dh + 0.1, dw + 0.3, 0.08, 0.14, 0xb7b2a6);
  }
  p.shadow(0, 0, o.length / 2 + 0.4, W / 2 + 0.5);
}

export function kiosk(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const color = o.color ? hexColor(o.color) : [0x3f6e8c, 0x4f7a56, 0x9a4a3c, 0xd2cdbd][o.seed % 4];
  p.box(0, 0, 0, L, W, 0.9, color);
  p.box(0, 0.05, 0.9, L - 0.12, W - 0.16, H - 1.5, 0x33424c);
  const n = repeats(L, 0.95);
  for (let i = 0; i <= n; i++) p.box(-L / 2 + 0.05 + ((L - 0.1) / n) * i, -W / 2 + 0.05, 0.9, 0.08, 0.1, H - 1.5, 0xe0ddd2);
  for (let i = 0; i < n * 3; i++) p.box(-L / 2 + 0.3 + (i % n) * ((L - 0.4) / n), -W / 2 + 0.08, 1.05 + Math.floor(i / n) * 0.34, 0.5, 0.04, 0.2, PAINT[(i * 3 + o.seed) % 4]);
  p.box(0, 0, H - 0.6, L, W, 0.5, shade(color, 0.08));
  p.box(0, -0.25, H - 0.12, L + 0.3, W + 0.8, 0.12, 0xd8d5ca, 'solid', 0, true);
  p.shadow(0, 0, L / 2 + 0.4, W / 2 + 0.4);
}

export function busStop(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  p.box(0, 0, 0, L + 1, W + 0.5, 0.12, 0xa9a69d, 'concrete', 3);
  const n = repeats(L, 2);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (L / n) * i;
    p.box(x, W / 2 - 0.15, 0.12, 0.1, 0.1, H - 0.3, 0x49545b);
  }
  p.box(0, W / 2 - 0.15, 0.55, L, 0.04, H - 1.1, 0x7fa0ae);
  for (const x of [-L / 2, L / 2]) p.box(x, W * 0.12, 0.55, 0.05, W * 0.5, H - 1.1, 0x8aa9b5);
  p.box(0, -0.12, H - 0.18, L + 0.4, W + 0.3, 0.14, 0x3f6e8c, 'solid', 0, true);
  bench(p.at(0, W / 2 - 0.55, 0, 0.12), WOOD, false);
  p.cylinder(L / 2 + 0.45, -W / 2, 0, 0.045, 2.5, STEEL, 8);
  p.box(L / 2 + 0.45, -W / 2, 2.1, 0.55, 0.05, 0.55, 0xe3b92e);
}

export function hockey(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const R = Math.min(5, W * 0.28);
  const outline: Array<[number, number]> = [];
  const corner = (cx: number, cy: number, from: number): void => {
    for (let i = 0; i <= 6; i++) { const a = from + (i / 6) * (Math.PI / 2); outline.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
  };
  corner(L / 2 - R, W / 2 - R, 0); corner(-L / 2 + R, W / 2 - R, Math.PI / 2); corner(-L / 2 + R, -W / 2 + R, Math.PI); corner(L / 2 - R, -W / 2 + R, Math.PI * 1.5);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]; const b = outline[(i + 1) % outline.length];
    p.tri([0, 0, 0.06], [a[0], a[1], 0.06], [b[0], b[1], 0.06], 0x8f9a9a);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const q = p.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);
    if (i === 13) continue; // проход в борту
    q.box(0, 0, 0, len + 0.04, 0.12, H, 0xdedbd0);
    q.box(0, 0, H, len + 0.04, 0.18, 0.08, BLUE);
    q.box(0, 0, 0.02, len + 0.04, 0.15, 0.22, YELLOW);
    if (Math.abs(a[0] + b[0]) / 2 > L / 2 - R) {
      q.quad([-len / 2, 0, H], [len / 2, 0, H], [len / 2, 0, H + 1.8], [-len / 2, 0, H + 1.8], 0x6d777c, 'chainlink', { u0: 0, v0: 0, u1: len / 0.8, v1: 1.8 / 0.8 });
      q.beam([-len / 2, 0, H], [-len / 2, 0, H + 1.85], 0.07, DARK);
    }
  }
  const line = (x: number, w: number, color: number): void => p.quad([x - w / 2, -W / 2 + 0.1, 0.064], [x + w / 2, -W / 2 + 0.1, 0.064], [x + w / 2, W / 2 - 0.1, 0.064], [x - w / 2, W / 2 - 0.1, 0.064], color);
  line(0, 0.3, RED); line(-L / 6, 0.25, BLUE); line(L / 6, 0.25, BLUE);
  ring(p, 0, 0, 0.07, Math.min(3, W * 0.18), 0.08, BLUE, 24);
  for (const s of [-1, 1]) {
    const gx = s * (L / 2 - Math.min(3.5, L * 0.1));
    for (const y of [-0.9, 0.9]) { p.beam([gx, y, 0], [gx, y, 1.2], 0.09, RED); p.beam([gx, y, 1.2], [gx + s * 0.8, y, 0.1], 0.04, STEEL); }
    p.beam([gx, -0.9, 1.2], [gx, 0.9, 1.2], 0.09, RED);
    p.quad([gx + s * 0.05, -0.9, 1.18], [gx + s * 0.8, -0.9, 0.08], [gx + s * 0.8, 0.9, 0.08], [gx + s * 0.05, 0.9, 1.18], 0xdfe2e3, 'chainlink', { u0: 0, v0: 0, u1: 2.4, v1: 1.6 });
  }
}

const CAR_COLORS = [0xd9d9d4, 0x2e3236, 0x8f959a, 0x7a2f2a, 0x2f4b6e, 0x4d5e4a, 0xb7a98a, 0xe8e6df];

/** Автомобиль без марки; перед смотрит вдоль +X. */
export function car(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const color = o.color ? hexColor(o.color) : CAR_COLORS[o.seed % CAR_COLORS.length];
  const glass = 0x2b3a45;
  const big = o.variant === 'bus' || o.variant === 'truck';
  const wr = big ? 0.5 : o.variant === 'van' ? 0.38 : 0.32;
  const axles = [L / 2 - L * (big ? 0.17 : 0.19), -L / 2 + L * (big ? 0.22 : 0.18)];
  for (const x of axles) for (const y of [-W / 2 + 0.14, W / 2 - 0.14]) wheel(p, x, y, wr, big ? 0.34 : 0.22);
  /** Объём с трапециевидным боковым профилем: (x0, x1) по низу и (t0, t1) по верху. */
  const shell = (x0: number, x1: number, t0: number, t1: number, z0: number, z1: number, w0: number, w1: number, side: number, cap: number): void => {
    const b: P3[] = [[x0, -w0 / 2, z0], [x1, -w0 / 2, z0], [x1, w0 / 2, z0], [x0, w0 / 2, z0]];
    const t: P3[] = [[t0, -w1 / 2, z1], [t1, -w1 / 2, z1], [t1, w1 / 2, z1], [t0, w1 / 2, z1]];
    for (let i = 0; i < 4; i++) p.quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], i % 2 ? cap : side);
    p.quad(t[0], t[1], t[2], t[3], shade(color, 0.07));
  };
  if (o.variant === 'bus') {
    shell(-L / 2, L / 2, -L / 2, L / 2, 0.45, H * 0.48, W, W, color, color);
    shell(-L / 2, L / 2, -L / 2 + 0.05, L / 2 - 0.1, H * 0.48, H * 0.82, W, W * 0.97, glass, glass);
    shell(-L / 2 + 0.05, L / 2 - 0.1, -L / 2 + 0.2, L / 2 - 0.35, H * 0.82, H, W * 0.97, W * 0.9, color, color);
    for (let x = -L / 2 + 1.2; x < L / 2 - 0.8; x += 1.45) for (const y of [-W / 2 - 0.005, W / 2 + 0.005]) p.box(x, y, H * 0.48, 0.1, 0.02, H * 0.34, color);
  } else if (o.variant === 'truck') {
    p.box(-0.1, 0, wr, L - 0.2, W * 0.55, 0.35, DARK);
    shell(L / 2 - 1.9, L / 2, L / 2 - 1.9, L / 2 - 0.12, wr + 0.15, H * 0.55, W * 0.96, W * 0.96, color, color);
    shell(L / 2 - 1.9, L / 2 - 0.12, L / 2 - 1.85, L / 2 - 0.45, H * 0.55, H * 0.8, W * 0.96, W * 0.9, glass, glass);
    p.box(-1.05, 0, wr + 0.35, L - 2.2, W, H - wr - 0.35, 0xd3d1c8, 'metal', 2.4, true);
  } else if (o.variant === 'van') {
    shell(-L / 2, L / 2, -L / 2, L / 2 - 0.15, wr * 0.9, H * 0.55, W, W, color, color);
    shell(-L / 2, L / 2 - 0.15, -L / 2 + 0.08, L / 2 - 0.85, H * 0.55, H * 0.85, W, W * 0.92, glass, glass);
    shell(-L / 2 + 0.08, L / 2 - 0.85, -L / 2 + 0.15, L / 2 - 1.05, H * 0.85, H, W * 0.92, W * 0.84, color, color);
  } else {
    const sedan = o.variant !== 'hatch';
    shell(-L / 2, L / 2, -L / 2 + 0.06, L / 2 - 0.1, wr * 0.8, H * 0.58, W, W * 0.96, color, color);
    shell(sedan ? -L * 0.29 : -L / 2 + 0.07, L * 0.2, sedan ? -L * 0.18 : -L / 2 + 0.3, L * 0.06, H * 0.58, H * 0.94, W * 0.94, W * 0.76, glass, glass);
    shell(sedan ? -L * 0.18 : -L / 2 + 0.3, L * 0.06, sedan ? -L * 0.16 : -L / 2 + 0.36, L * 0.03, H * 0.94, H, W * 0.76, W * 0.72, color, color);
    for (const y of [-W * 0.425, W * 0.425]) p.beam([-L * 0.05, y, H * 0.58], [-L * 0.06, y * 0.87, H * 0.95], 0.07, color);
  }
  for (const y of [-W * 0.32, W * 0.32]) {
    p.box(L / 2 - 0.01, y, H * (big ? 0.2 : 0.38), 0.06, 0.28, 0.14, 0xf2ecd2);
    p.box(-L / 2 + 0.01, y, H * (big ? 0.2 : 0.4), 0.06, 0.24, 0.12, 0xa8302a);
  }
  p.shadow(0, 0, L / 2 + 0.2, W / 2 + 0.2);
}
