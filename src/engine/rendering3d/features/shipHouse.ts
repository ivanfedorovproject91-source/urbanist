/** Дом-корабль: колоннада с проёмами, ленточный корпус, ребристый техэтаж и выступающие верхние ярусы. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { atlasPanel, face, panel, type Side } from './arch';
import { rng, type Pen } from './kit';

export function shipHouse(p: Pen, o: FeatureObject): void {
  const L = o.length, W = o.width, H = o.height;
  const c = o.color ? hexColor(o.color) : 0xbdbab1;
  const light = shade(c, 0.2), dim = shade(c, -0.3);
  const blank = new Set(o.blank.split(',').filter(Boolean));
  const r = rng(o.seed);
  // этажи имеют постоянную высоту: при изменении размера они только добавляются или убираются
  const nb = H < 17 ? Math.max(1, Math.floor((H - 5) / 3.4)) : 3, base = nb * 3.4 + 0.8;
  const tiers = Math.min(4, Math.max(0, Math.floor((H - base - 9.5) / 4.5)));
  const tech = tiers ? 4.5 : 0, gap = tiers > 2 ? 1 : 0;
  const floors = Math.max(1, Math.round((H - base - tech - tiers * 3 - gap - 2) / 3));
  const z1 = base + floors * 3, z2 = z1 + tech;
  const box = (q: Pen, x: number, y: number, z: number, lx: number, ly: number, h: number, col = c) => q.box(x, y, z, lx, ly, h, col, lx > 3 && h > 0.6 ? 'panel' : 'concrete', 3, true);
  /** Узкие окна в ряд с простенками. */
  const windows = (side: Side, lx: number, ly: number, z: number, h: number, pitch: number) => {
    if (blank.has(side)) return;
    const { q, len } = face(p, side, lx, ly);
    const n = Math.max(1, Math.round((len - 1) / pitch)), w = (len - 1) / n;
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + 0.5 + w * (i + 0.5);
      atlasPanel(q, u - w * 0.4, u + w * 0.4, z, z + h, 0.05, r() < 0.5 ? 'plasticA' : r() < 0.6 ? 'oldA' : 'plasticB');
      box(q, u, -0.12, z - 0.1, w * 0.86, 0.22, 0.1, light);
      box(q, u + w * 0.5, -0.1, z - 0.25, 0.12, 0.14, h + 0.4, c);
    }
  };

  // колоннада: заглублённые объёмы, между ними сквозные проёмы, по фасаду — высокие прямоугольные столбы
  const n = Math.max(6, Math.round(L / 4.4)), step = (L - 1) / n;
  const open = new Set([Math.round(n * 0.25), Math.round(n * 0.25) + 1, Math.round(n * 0.73), Math.round(n * 0.73) + 1]);
  for (let i = 0; i < n; i++) {
    if (open.has(i)) continue;
    const x = -L / 2 + 0.5 + step * (i + 0.5);
    box(p, x, 0, 0, step, W - 4, base, dim);
    for (const s of [-1, 1]) {
      const q = p.at(x, s * (W / 2 - 2), s < 0 ? 0 : 180);
      for (let j = 0; j < nb; j++) {
        const z = 0.6 + j * 3.4;
        atlasPanel(q, -step * 0.38, step * 0.38, z, z + 2.4, 0.06, j ? 'glazing' : 'shopfront');
        box(q, 0, -0.16, z - 0.25, step * 0.84, 0.3, 0.18, c);
        box(q, 0, -0.1, z, 0.1, 0.1, 2.4, light);
      }
    }
  }
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) box(p, -L / 2 + 0.5 + step * i, s * (W / 2 - 0.6), 0, 0.9, 1.1, base, light);
  box(p, 0, 0, base - 0.7, L, W, 0.7, light);

  // подъезды: дверь, крыльцо и козырёк в простенках колоннады; количество задаётся в свойствах
  const cells = Array.from({ length: n }, (_, i) => i).filter((i) => !open.has(i));
  const doors = Math.min(cells.length, Math.round(o.beach));
  for (let d = 0; d < doors; d++) {
    const q = p.at(-L / 2 + 0.5 + step * (cells[Math.floor(((d + 0.5) * cells.length) / doors)]! + 0.5), -(W / 2 - 2));
    box(q, 0, -0.18, 0.25, 2.3, 0.2, 2.9, light);
    box(q, 0, -0.32, 0.25, 1.7, 0.1, 2.4, 0x5a3a2c);
    box(q, 0, -0.4, 0.25, 0.08, 0.06, 2.4, 0x2a1c16);
    box(q, 0, -0.8, 0, 3, 1.6, 0.25, dim);
    box(q, 0, -0.9, 3.15, 3.2, 1.8, 0.2, dim);
  }

  // корпус
  const fh = 3;
  box(p, 0, 0, base, L, W, z1 - base);
  for (let i = 0; i < floors; i++) {
    const z = base + i * fh;
    for (const side of ['front', 'back'] as Side[]) {
      windows(side, L, W, z + fh * 0.34, fh * 0.5, 1.5);
      const { q, len } = face(p, side, L, W);
      box(q, 0, -0.18, z + fh * 0.22, len, 0.36, fh * 0.1, light);
      for (let u = -len / 2 + 6; u < len / 2; u += 6) panel(q, u - 0.03, u + 0.03, z, z + fh, 0.03, dim);
      for (let a = 0; a < len / 14; a++) { const u = (r() - 0.5) * (len - 2); panel(q, u, u + 0.2 + r() * 0.4, z + fh * (0.02 + r() * 0.1), z + fh * 0.32, 0.035, shade(c, -0.12)); }
      for (let a = 0; a < len / 9; a++) box(q, (r() - 0.5) * (len - 2), -0.3, z + fh * 0.06, 0.8, 0.35, 0.5, 0x6d6f6c);
    }
  }
  // торцы: справа столбик балконов, слева большой тёмный экран
  const right = face(p, 'right', L, W).q, left = face(p, 'left', L, W).q;
  for (let i = 0; i < floors; i++) {
    const z = base + i * fh;
    box(right, 0, -0.5, z + 0.2, 2.8, 1, 0.18, light);
    box(right, 0, -0.98, z + 0.38, 2.8, 0.06, 0.8, 0x55585a);
    for (const u of [-1.37, 1.37]) box(right, u, -0.5, z + 0.38, 0.06, 1, 0.8, 0x55585a);
    atlasPanel(right, -0.7, 0.7, z + 0.4, z + fh * 0.85, 0.05, 'balconyDoor');
    for (const u of [-W * 0.38, W * 0.38]) atlasPanel(right, u - 0.45, u + 0.45, z + fh * 0.3, z + fh * 0.8, 0.05, 'oldB');
  }
  if (!blank.has('left')) box(left, 0, -0.2, base + 1.2, W * 0.86, 0.4, z1 - base - 2.4, 0x17191b);

  // технический этаж: частые вертикальные рёбра (у низкого дома его нет)
  if (tech) box(p, 0, 0, z1, L - 1.6, W - 1.6, tech, 0x55564f);
  for (let x = -L / 2 + 0.6; tech && x < L / 2; x += 1.15) for (const s of [-1, 1]) box(p, x, s * (W / 2 - 0.45), z1, 0.3, 0.9, tech, light);
  for (let y = -W / 2 + 0.8; tech && y < W / 2; y += 1.15) for (const s of [-1, 1]) box(p, s * (L / 2 - 0.45), y, z1, 0.9, 0.3, tech, light);

  /** Выступающий ярус: плиты, лента окон, ограждение балкона и зубцы консолей. */
  const tier = (z: number, h: number, lx: number, ly: number) => {
    box(p, 0, 0, z + h * 0.1, lx - 2.4, ly - 2.4, h * 0.9, dim);
    box(p, 0, 0, z, lx, ly, h * 0.16, light);
    for (const side of ['front', 'back', 'left', 'right'] as Side[]) {
      windows(side, lx - 2.4, ly - 2.4, z + h * 0.52, h * 0.38, 1.7);
      const { q, len } = face(p, side, lx, ly);
      box(q, 0, 0.08, z + h * 0.44, len, 0.12, h * 0.08, light);
      for (let u = -len / 2 + 0.2; u < len / 2; u += 0.55) box(q, u, 0.08, z + h * 0.16, 0.1, 0.08, h * 0.28, c);
      for (let u = -len / 2 + 1.5; u < len / 2; u += 4.4) box(q, u, 0.3, z - h * 0.14, 1.2, 0.8, h * 0.3, c);
    }
  };
  for (let i = 0; i < tiers; i++) {
    const z = z2 + i * 3 + (i >= 2 ? gap : 0), narrow = i < 2 ? 0 : 0.5;
    tier(z, 3, L + 2.4 - narrow, W + 3.4 - narrow);
  }
  if (gap) box(p, 0, 0, z2 + 6, L - 4, W - 3, gap, 0x66675f);
  const top = z2 + tiers * 3 + gap, roofZ = top + 2;
  box(p, 0, 0, top, L - 1, W - 1, 2, c);
  windows('front', L - 1, W - 1, top + 0.4, 1.2, 2.2);
  windows('back', L - 1, W - 1, top + 0.4, 1.2, 2.2);
  box(p, 0, 0, roofZ, L - 0.6, W - 0.6, 0.3, light);
  for (const x of [-L * 0.36, -L * 0.1, L * 0.17, L * 0.4]) {
    box(p, x, 0, roofZ + 0.3, 6, W * 0.5, 2.6);
    box(p, x, 0, roofZ + 2.9, 6.5, W * 0.55, 0.25, dim);
  }
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1);
}
