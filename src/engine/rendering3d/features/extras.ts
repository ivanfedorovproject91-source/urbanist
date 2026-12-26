/** Цветы для аллей, дворовый инвентарь и основные дорожные знаки (ГОСТ Р 52290, упрощённо). */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { rng, type Pen } from './kit';

const WHITE = 0xf4f4f0; const RED = 0xc8201c; const BLUE = 0x1c5fb0; const YELLOW = 0xf6c915;
const BLACK = 0x17181a; const STEEL = 0x8d9296; const WOOD = 0x8c6a45;

export function flowers(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const color = o.color ? hexColor(o.color) : 0xd8363f;
  const r = rng(o.seed);
  p.quad([-L / 2, -W / 2, 0.05], [L / 2, -W / 2, 0.05], [L / 2, W / 2, 0.05], [-L / 2, W / 2, 0.05], 0x4b3a29);
  const n = Math.min(500, Math.ceil(L * W * 12));
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * (L - 0.2); const y = (r() - 0.5) * (W - 0.2); const z = H * (0.6 + r() * 0.4);
    p.tri([x - 0.14, y, 0.05], [x + 0.14, y, 0.05], [x, y, z * 0.9], 0x3f7a34);
    const s = 0.09; const c = shade(color, (r() - 0.5) * 0.2);
    p.quad([x - s, y, z], [x, y - s, z], [x + s, y, z], [x, y + s, z], c);
  }
}

export function yardExtra(p: Pen, o: FeatureObject): void {
  if (o.variant === 'pump') {
    p.box(0, 0, 0, 1.2, 1.2, 0.08, 0x8a8880, 'concrete', 1);
    p.tube([0, 0, 0.08], [0, 0, 1.15], 0.13, 0.11, 0x2f5d8a, 10, true, 'metal');
    p.beam([0, 0, 0.9], [0, -0.35, 0.85], 0.07, 0x2f5d8a);
    p.beam([0, 0, 1.1], [0.35, 0, 1.3], 0.05, BLACK);
  } else if (o.variant === 'bikes') {
    for (let x = -1.2; x <= 1.21; x += 0.6) {
      for (const y of [-0.3, 0.3]) p.beam([x, y, 0], [x, y, 0.75], 0.05, STEEL);
      p.beam([x, -0.3, 0.75], [x, 0.3, 0.75], 0.05, STEEL);
    }
  } else {
    const pong = o.variant === 'pingpong';
    const L = pong ? 2.74 : 1.8; const W = pong ? 1.52 : 0.8;
    p.box(0, 0, 0.72, L, W, 0.06, pong ? 0x2f6b55 : WOOD, 'solid', 0, true);
    for (const x of [-L * 0.4, L * 0.4]) p.box(x, 0, 0, 0.1, W * 0.7, 0.72, STEEL);
    if (pong) {
      p.box(0, 0, 0.782, L, 0.03, 0.002, WHITE);
      p.box(0, 0, 0.78, 0.03, W + 0.2, 0.16, 0x9a9d9f);
    } else for (const y of [-0.75, 0.75]) {
      p.box(0, y, 0.42, L, 0.3, 0.06, WOOD, 'solid', 0, true);
      for (const x of [-L * 0.4, L * 0.4]) p.box(x, y, 0, 0.09, 0.22, 0.42, STEEL);
    }
  }
  p.shadow(0, 0, 1.3, 0.8, 0.05);
}

export function roadSign(p: Pen, o: FeatureObject): void {
  const v = o.variant; const cz = o.height - 0.4;
  p.tube([0, 0.03, 0], [0, 0.03, cz], 0.045, 0.045, STEEL, 8, true, 'metal');
  // плоский многоугольник на щите; слой k выносит его вперёд
  const poly = (n: number, rad: number, turn: number, k: number, c: number): void => {
    const y = -0.03 - k * 0.006;
    const at = (i: number): P3 => { const a = turn + (i / n) * Math.PI * 2; return [Math.cos(a) * rad, y, cz + Math.sin(a) * rad]; };
    for (let i = 0; i < n; i++) p.tri([0, y, cz], at(i), at(i + 1), c);
  };
  const bar = (w: number, h: number, c: number, k = 3, x = 0, z = 0): void => p.box(x, -0.03 - k * 0.006, cz + z - h / 2, w, 0.006, h, c);
  if (v === 'main') { poly(4, 0.45, 0, 0, WHITE); poly(4, 0.39, 0, 1, BLACK); poly(4, 0.36, 0, 2, WHITE); poly(4, 0.27, 0, 3, YELLOW); }
  else if (v === 'yield') { poly(3, 0.5, -Math.PI / 2, 0, RED); poly(3, 0.32, -Math.PI / 2, 1, WHITE); }
  else if (v === 'stop') { poly(8, 0.42, Math.PI / 8, 0, WHITE); poly(8, 0.39, Math.PI / 8, 1, RED); p.sign(0, -0.05, cz, 0.62, 0.22, 'STOP', '#ffffff'); }
  else if (v === 'noentry') { poly(20, 0.4, 0, 0, WHITE); poly(20, 0.37, 0, 1, RED); bar(0.5, 0.11, WHITE); }
  else if (v === 'bump') { poly(3, 0.5, Math.PI / 2, 0, RED); poly(3, 0.36, Math.PI / 2, 1, WHITE); p.box(0, -0.05, cz - 0.16, 0.42, 0.006, 0.035, BLACK); p.box(0, -0.052, cz - 0.13, 0.2, 0.006, 0.07, BLACK); }
  else if (v === 'settlement') { poly(20, 0.4, 0, 0, RED); poly(20, 0.31, 0, 1, WHITE); p.sign(0, -0.05, cz, 0.42, 0.32, '60', '#17181a'); }
  else if (v === 'limit40') { poly(20, 0.4, 0, 0, RED); poly(20, 0.31, 0, 1, WHITE); p.sign(0, -0.05, cz, 0.42, 0.32, '40', '#17181a'); }
  else {
    bar(0.76, 0.76, BLUE, 0);
    if (v === 'parking') p.sign(0, -0.05, cz, 0.5, 0.55, 'P', '#ffffff');
    else if (v === 'bump520') {
      // 5.20 «Искусственная неровность»: синий квадрат, белый треугольник с горбом
      poly(3, 0.37, Math.PI / 2, 1, WHITE);
      p.box(0, -0.048, cz - 0.1, 0.5, 0.006, 0.05, BLACK);
      p.box(0, -0.052, cz - 0.07, 0.22, 0.006, 0.07, BLACK);
    } else {
      // 5.19.1 «Пешеходный переход»: белый треугольник, идущий человек на «зебре»
      poly(3, 0.37, Math.PI / 2, 1, WHITE);
      // всё помещается внутри белого треугольника: основание на cz − 0.185, вершина на cz + 0.37
      for (let i = 0; i < 5; i++) p.box(-0.1 + i * 0.05, -0.05, cz - 0.17, 0.028, 0.006, 0.035, BLACK); // полосы «зебры»
      const limb = (a: [number, number], b2: [number, number], w: number): void => { p.beam([a[0] * 0.62, -0.055, cz + 0.02 + a[1] * 0.62], [b2[0] * 0.62, -0.055, cz + 0.02 + b2[1] * 0.62], w, BLACK); };
      limb([0.01, 0.105], [0.0, -0.035], 0.036);            // корпус
      limb([0.0, -0.035], [-0.055, -0.185], 0.03);          // нога назад
      limb([0.0, -0.035], [0.07, -0.185], 0.03);            // нога вперёд
      limb([0.01, 0.085], [0.085, 0.0], 0.027);             // рука вперёд
      limb([0.01, 0.085], [-0.065, 0.015], 0.027);          // рука назад
      const hz = cz + 0.02 + 0.155 * 0.62; const hx = 0.012 * 0.62;
      for (let k = 0; k < 10; k++) { const a1 = (k / 10) * Math.PI * 2; const a2 = ((k + 1) / 10) * Math.PI * 2; p.tri([hx, -0.056, hz], [hx + Math.cos(a1) * 0.024, -0.056, hz + Math.sin(a1) * 0.024], [hx + Math.cos(a2) * 0.024, -0.056, hz + Math.sin(a2) * 0.024], BLACK); } // голова
    }
  }
}

/** Новогодняя ёлка: настоящая ель из проекта, на ней гирлянды, редкие шары и звезда. */
export function newYearTree(p: Pen, o: FeatureObject): void {
  const H = o.height;
  const [wx, wy, wz] = p.p([0, 0, 0]);
  p.scene.trees.push({ species: 'spruce', x: wx, y: wy, z: wz, height: H, crown: H * 0.5, rot: (o.seed % 628) / 100, tone: 0.3 });
  const r = rng(o.seed);
  const radius = (t: number): number => H * 0.25 * (1 - (t - 0.07) / 0.93);
  const spot = (a: number, t: number, out: number): P3 => [Math.cos(a) * radius(t) * out, Math.sin(a) * radius(t) * out, t * H];
  const colors = [0xff3028, 0xffc020, 0x30d060, 0x3080ff];
  const bulb = Math.max(0.05, H * 0.006);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 36; i++) {
    const t = 0.12 + (i / 36) * 0.78;
    const [x, y, z] = spot((i / 36) * Math.PI * 7 + (s * Math.PI * 2) / 3, t, 1.04);
    const c = colors[(i + s) % colors.length];
    p.box(x, y, z, bulb, bulb, bulb, c);
    p.light(x, y, z, c, 0.6);
  }
  const ball = Math.max(0.1, H * 0.016);
  for (let i = 0; i < 40; i++) {
    const [x, y, z] = spot(r() * 6.28, 0.15 + r() * 0.72, 0.98);
    p.tube([x, y, z - ball], [x, y, z], ball * 0.5, ball * 0.5, colors[Math.floor(r() * colors.length)], 8, true);
  }
  const zs = H * 1.02; const Rs = H * 0.055; const red = 0xe01818;
  const at = (i: number): P3 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? Rs * 0.42 : Rs;
    return [Math.cos(a) * k, 0, zs + Math.sin(a) * k];
  };
  for (let i = 0; i < 10; i++) {
    p.tri([0, -0.12, zs], at(i), at(i + 1), red);
    p.tri([0, 0.12, zs], at(i + 1), at(i), red);
  }
  p.light(0, 0, zs, red, 6);
}

/** Рекламный щит на двух опорах: лицевая сторона — проект URBANIST, тыльная — картинка игрока или белый фон. */
export function billboard(p: Pen, o: FeatureObject): void {
  const w = Math.max(5, o.length); const h = (w * 9) / 16; const z0 = 4.2; const frame = 0x5f6368;
  for (const x of [-w * 0.32, w * 0.32]) { // опоры упираются в раму снизу и не заслоняют картинку
    p.box(x, 0, 0, 1.1, 1.1, 0.4, 0x8d8a84, 'concrete', 1);
    p.tube([x, 0, 0.4], [x, 0, z0 - 0.3], 0.28, 0.24, 0x7b7f84, 12, true, 'metal');
  }
  p.box(0, 0, z0 - 0.3, w + 0.4, 0.45, 0.3, frame, 'metal', 1, true);
  p.box(0, 0, z0 + h, w + 0.4, 0.45, 0.2, frame, 'metal', 1, true);
  for (const x of [-w / 2 - 0.1, w / 2 + 0.1]) p.box(x, 0, z0 - 0.3, 0.2, 0.45, h + 0.5, frame, 'metal', 1, true);
  p.box(0, 0, z0 - 0.02, w, 0.18, h + 0.04, 0xf2f2f2);
  p.image(0, -0.12, z0 + h / 2, w, h, 'donate');
  p.image(0, 0.12, z0 + h / 2, w, h, o.adImage || 'white', Math.PI, [o.adZoom, o.adX, o.adY]);
  for (const s of [-1, 1]) for (const x of [-w * 0.3, 0, w * 0.3]) { // прожекторы с обеих сторон
    p.beam([x, s * 0.2, z0 + h + 0.2], [x, s * 1.3, z0 + h + 0.9], 0.07, 0x40464c);
    p.box(x, s * 1.3, z0 + h + 0.7, 0.5, 0.3, 0.22, 0x23262a, 'metal', 1, true);
    p.light(x, s * 1.3, z0 + h + 0.7, 0xfff0d0, 1.2);
  }
}
