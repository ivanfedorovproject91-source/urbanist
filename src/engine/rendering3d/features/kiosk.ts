/**
 * Палатка с шаурмой: арочный тёмный навес с вывеской, окно-витрина с вертелом, окно выдачи, меню с ценами,
 * нижние панели, торцы и задняя стенка под картинки игрока (без картинки — огненный узор), столик и урна.
 * Название, подпись, меню и картинки задаёт игрок. Передняя сторона с окнами — к дороге (−Y).
 */
import type { FeatureObject } from '@/types/objects';
import { fitOf, imageOf } from '@/modules/features/pics';
import { hexColor, shade } from '../facade/MeshBuilder';
import { face, glazing, panel, slab } from './arch';
import { rng, type Pen } from './kit';

const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const BLACK = 0x121416; const FLAME = [0xe8531c, 0xf08a1c, 0xffc23a];

/** Огненный узор по низу панели: ряд языков пламени разной высоты. */
function flames(q: Pen, u0: number, u1: number, z0: number, maxH: number, d: number, seed: number): void {
  const r = rng(seed);
  const n = Math.max(3, Math.floor((u1 - u0) / 0.26));
  for (let i = 0; i < n; i++) {
    const w = (u1 - u0) / n; const x = u0 + w * (i + 0.5); const h = maxH * (0.45 + r() * 0.55);
    q.tri([x - w * 0.62, -d, z0], [x + w * 0.62, -d, z0], [x + (r() - 0.5) * w * 0.4, -d, z0 + h], FLAME[0]);
    q.tri([x - w * 0.38, -d - 0.002, z0], [x + w * 0.38, -d - 0.002, z0], [x, -d - 0.002, z0 + h * 0.62], FLAME[1]);
    q.tri([x - w * 0.18, -d - 0.004, z0], [x + w * 0.18, -d - 0.004, z0], [x, -d - 0.004, z0 + h * 0.3], FLAME[2]);
  }
}

/** Панель под картинку игрока: если картинки нет — тёмный фон с пламенем. */
function picPanel(q: Pen, o: FeatureObject, slot: number, cx: number, w: number, z0: number, h: number, d: number): void {
  const img = imageOf(o, slot);
  panel(q, cx - w / 2, cx + w / 2, z0, z0 + h, d, BLACK);
  if (img) q.image(cx, -d - 0.006, z0 + h / 2, w, h, img, 0, fitOf(o, slot), true);
  else flames(q, cx - w / 2 + 0.04, cx + w / 2 - 0.04, z0 + 0.02, h * 0.7, d + 0.004, o.seed + slot * 17);
}

/** Меню: строки «блюдо — цена»; цена золотом справа. */
function menuBoard(q: Pen, o: FeatureObject, cx: number, w: number, z0: number, h: number): void {
  const lines = o.menu.split('\n').filter(Boolean).slice(0, 14);
  if (lines.length === 0) return;
  panel(q, cx - w / 2, cx + w / 2, z0, z0 + h, 0.12, 0x0d0f11);
  panel(q, cx - w / 2 + 0.03, cx + w / 2 - 0.03, z0 + 0.03, z0 + h - 0.03, 0.125, 0x16191c);
  const rowH = Math.min(0.17, (h - 0.1) / lines.length);
  lines.forEach((ln, i) => {
    const m = ln.match(/^(.*?)\s*[—–-]\s*([\d][\d\s.,–-]*)$/);
    const name = (m ? m[1] : ln).trim(); const price = m ? m[2].trim() : '';
    const zc = z0 + h - 0.06 - rowH * (i + 0.5);
    q.sign(price ? cx - w * 0.14 : cx, -0.132, zc, w * (price ? 0.64 : 0.9), rowH * 0.8, name, '#f3f1ea', '#16191c');
    if (price) q.sign(cx + w * 0.38, -0.132, zc, w * 0.2, rowH * 0.8, price, '#ffd23f', '#16191c');
  });
}

export function shawarmaTent(p0: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const wall = colorOr(o.color, 0xf0efea); const awn = colorOr(o.accent, 0x17181a);
  const name = (o.sign || 'ШАУРМА').toUpperCase();
  p0.box(0, 0, 0, L + 0.3, W + 0.3, 0.28, 0x3a3e41, 'concrete', 2);        // платформа
  for (const s of [-1, 1]) p0.box(s * (L / 2 + 0.2), -W / 2 - 0.35, 0, 0.9, 0.7, 0.14, 0x55595c, 'concrete', 1.5); // ступеньки у окон
  const p = p0.at(0, 0, 0, 0.28);
  p.box(0, 0, 0, L, W, H, wall, 'metal', 1);                                 // корпус
  const front = face(p, 'front', L, W).q;

  // ---- фасад: нижние панели, окно-витрина слева, окно выдачи справа, простенок, верхняя полоса
  const lowH = 0.95; const winZ0 = lowH + 0.05; const winZ1 = H - 0.5;
  const dispW = L * 0.5; const serveW = L * 0.34;
  const dispC = -L / 2 + 0.3 + dispW / 2; const serveC = L / 2 - 0.3 - serveW / 2;
  picPanel(front, o, 3, dispC, dispW, 0.02, lowH, 0.035);
  picPanel(front, o, 3, serveC, serveW, 0.02, lowH, 0.035);
  const frame = 0xf4f4f1;
  for (const [c, w] of [[dispC, dispW], [serveC, serveW]] as Array<[number, number]>) {
    panel(front, c - w / 2 - 0.05, c + w / 2 + 0.05, winZ0 - 0.05, winZ1 + 0.05, 0.03, frame);
    panel(front, c - w / 2, c + w / 2, winZ0, winZ1, 0.05, 0x55707f);
    panel(front, c - w / 2, c + w / 2, winZ0, winZ0 + (winZ1 - winZ0) * 0.45, 0.052, 0x435a68);
    for (const u of [0.12, 0.2, 0.68]) { const x = c - w / 2 + w * u; const bw = u === 0.2 ? w * 0.025 : w * 0.06; front.quad([x, -0.054, winZ0], [x + bw, -0.054, winZ0], [x + bw + 0.45, -0.054, winZ1], [x + 0.45, -0.054, winZ1], 0x7f9aa8); }
    for (const x of [c - w / 2, c, c + w / 2]) panel(front, x - 0.025, x + 0.025, winZ0, winZ1, 0.06, 0xd9dcda);
  }
  // витрина: вертел с шаурмой и тёплая подсветка
  const sx = dispC - dispW * 0.18;
  p.cylinder(sx, -W / 2 + 0.55, 0.9, 0.2, 0.75, 0x9a5a2c, 14); p.cylinder(sx, -W / 2 + 0.55, 1.65, 0.1, 0.12, 0x7a4220, 14);
  p.tube([sx, -W / 2 + 0.55, 0.85], [sx, -W / 2 + 0.55, 1.9], 0.025, 0.025, 0x8d9396, 8, true, 'metal');
  p.box(sx + 0.45, -W / 2 + 0.55, 0.95, 0.06, 0.5, 0.7, 0xff8a2a);              // раскалённая решётка
  p.box(dispC + dispW * 0.2, -W / 2 + 0.5, 1.15, 0.7, 0.35, 0.05, 0x8d9396);     // полка с лотками
  p.light(dispC, -W / 2 - 1.2, 1.6, 0xffc47a, 5);
  // окно выдачи: раздвижные стёкла, прилавок снаружи, держатель салфеток
  p.box(serveC - serveW * 0.22, -W / 2 + 0.03, winZ0, serveW * 0.5, 0.03, winZ1 - winZ0 - 0.55, 0x9db8c6);
  p.box(serveC, -W / 2 - 0.3, winZ0 - 0.06, serveW + 0.2, 0.55, 0.07, 0xb7b9b8, 'metal', 1);
  p.box(serveC + serveW * 0.3, -W / 2 - 0.35, winZ0 + 0.01, 0.14, 0.1, 0.16, 0xd8d8d2);
  // меню над окном выдачи
  menuBoard(front, o, serveC, serveW - 0.1, winZ1 - 1.15, 1.1);
  panel(front, dispC - dispW / 2, dispC + dispW / 2, winZ1 + 0.06, H - 0.04, 0.04, 0x0f1114);
  front.sign(dispC, -0.05, H - 0.27, dispW - 0.2, 0.3, o.welcome, '#f0c75e', '#0f1114');
  panel(front, serveC - serveW / 2, serveC + serveW / 2, winZ1 + 0.06, H - 0.04, 0.04, 0x0f1114);
  front.sign(serveC, -0.05, H - 0.27, serveW - 0.2, 0.3, o.bye, '#f0c75e', '#0f1114');
  // простенок с дверцей и огоньком «Открыто»
  const midC = (dispC + dispW / 2 + serveC - serveW / 2) / 2;
  panel(front, midC - 0.18, midC + 0.18, 0.05, H - 0.6, 0.05, shade(wall, -0.12));

  // ---- торцы и задняя стенка: картинки игрока или пламя
  const ends = [p.at(-L / 2, 0, -90), p.at(L / 2, 0, 90)];
  ends.forEach((e, i) => picPanel(e, o, i, 0, W - 0.2, 0.15, H - 0.3, 0.03));
  picPanel(p.at(0, W / 2, 180), o, 2, 0, L - 0.2, 0.15, H - 0.3, 0.03);

  // ---- арочный навес с вывеской
  const zR = H + 0.02; const bulge = clamp(L * 0.07, 0.25, 0.7); const ov = 0.95;
  const n = 16;
  const top = (x: number): number => zR + 0.18 + bulge * (1 - Math.pow((2 * x) / (L + 0.8), 2));
  const yF = -W / 2 - ov; const yB = W / 2 + 0.3; const xe = (L + 0.8) / 2;
  for (let i = 0; i < n; i++) {
    const x0 = -xe + (2 * xe * i) / n; const x1 = -xe + (2 * xe * (i + 1)) / n;
    p.quad([x0, yF, top(x0)], [x1, yF, top(x1)], [x1, yB, top(x1) - 0.1], [x0, yB, top(x0) - 0.1], awn);                 // кровля
    p.quad([x0, yF, zR], [x1, yF, zR], [x1, yF, top(x1) + 0.78], [x0, yF, top(x0) + 0.78], awn);                       // фасад вывески
    p.quad([x0, yB, zR], [x1, yB, zR], [x1, yB, top(x1) - 0.1], [x0, yB, top(x0) - 0.1], shade(awn, 0.05));
    p.quad([x0, yF, zR], [x1, yF, zR], [x1, -W / 2, zR], [x0, -W / 2, zR], shade(awn, 0.12));                           // потолок свеса
  }
  for (const s of [-1, 1]) p.quad([s * xe, yF, zR], [s * xe, yB, zR], [s * xe, yB, top(s * xe) - 0.1], [s * xe, yF, top(s * xe) + 0.78], awn);
  const fz = zR + 0.34;
  const nw = clamp(name.length * 0.52 + 0.8, 2.2, L - 0.6);
  p.sign(0, yF - 0.012, fz + bulge + 0.18, nw, 0.62, name, '#ffd21f', '#101214');
  if (o.caption) p.sign(0, yF - 0.012, fz + bulge - 0.28, Math.min(L - 0.5, o.caption.length * 0.2 + 0.8), 0.24, o.caption.toUpperCase(), '#ffffff', '#101214');
  for (const x of [-L * 0.28, 0, L * 0.28]) { p.box(x, -W / 2 - 0.5, zR - 0.1, 0.5, 0.04, 0.06, 0xfff2cc); p.light(x, -W / 2 - 0.55, zR - 0.2, 0xffe6b0, 4.5); } // подсветка под навесом
  p.tube([L * 0.3, W * 0.2, H], [L * 0.3, W * 0.2, H + 0.9], 0.07, 0.07, 0x8d9396, 8, true, 'metal');                         // вытяжка
  p.box(-L * 0.28, W * 0.15, H + 0.1, 0.7, 0.6, 0.45, 0xd8dad9, 'metal', 1);

  // ---- у палатки: высокий столик и урна
  const tx = L / 2 + 1.1; const ty = -W / 2 - 1.4;
  p0.cylinder(tx, ty, 0.02, 0.28, 0.05, 0x5a1d1a, 14); p0.cylinder(tx, ty, 0.07, 0.04, 1.0, 0xa23025, 10); p0.cylinder(tx, ty, 1.07, 0.38, 0.05, 0xb53428, 16);
  p0.box(tx - 1.1, ty + 0.1, 0.02, 0.42, 0.42, 0.85, 0x2c3a2e); p0.box(tx - 1.1, ty + 0.1, 0.86, 0.46, 0.46, 0.05, 0x1f2a21);
  p0.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}
