/** Дом-книга: два раскрытых крыла с ленточными окнами, лестничный ствол сзади и стилобат с павильонами. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { atlasPanel, face, type Side } from './arch';
import { rng, type Pen } from './kit';

export function bookHouse(p: Pen, o: FeatureObject): void {
  const L = o.length, W = o.width, H = o.height;
  const c = o.color ? hexColor(o.color) : 0xc2c2bc;
  const light = shade(c, 0.25), dim = shade(c, -0.35);
  const blank = new Set(o.blank.split(',').filter(Boolean));
  // постоянная высота этажа: при изменении высоты этажи только добавляются или убираются
  const r = rng(o.seed);
  const base = 10, fh = 2.2, floors = Math.max(1, Math.round((H - base - 3) / fh)), top = base + floors * fh;
  const box = (q: Pen, x: number, y: number, z: number, lx: number, ly: number, h: number, col = c) => q.box(x, y, z, lx, ly, h, col, lx > 3 && h > 1 ? 'panel' : 'concrete', 3, true);
  /** Ряд узких рам одного этажа: импосты, пилястры каждые четыре окна, местами кондиционеры. */
  const row = (q: Pen, len: number, z: number, h: number, pitch: number) => {
    const n = Math.max(1, Math.round(len / pitch)), w = len / n;
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + w * (i + 0.5), t = r();
      atlasPanel(q, u - w / 2, u + w / 2, z, z + h, 0.05, t < 0.5 ? 'plasticA' : 'plasticB', t > 0.86 ? 0xd9d2c4 : t > 0.7 ? 0xc3d2dc : 0xffffff);
      box(q, u - w / 2, -0.1, z, i % 4 ? 0.07 : 0.2, i % 4 ? 0.14 : 0.3, h, light);
      if (r() < 0.035) box(q, u, -0.3, z - 0.15, 0.7, 0.35, 0.4, 0x8d918f);
    }
    box(q, len / 2, -0.15, z, 0.2, 0.3, h, light);
  };

  // стилобат: два этажа витрин, козырёк, парапет
  const podium = () => {
    box(p, 0, 0, 0, L, W, base - 1);
    for (const side of ['front', 'right', 'back', 'left'] as Side[]) {
      const { q, len } = face(p, side, L, W);
      if (!blank.has(side)) {
        row(q, len - 1, 0.6, 3.4, 1.8);
        row(q, len - 1, 5.4, 2.6, 1.4);
        for (let u = -len / 2 + 2; u < len / 2; u += 7) box(q, u, -0.45, 0, 0.5, 0.7, base - 1, light);
        if (side === 'front') for (let u = -len / 2 + 9; u < 0; u += 14) box(q, u, -1.65, 4.65, 6, 0.15, 0.8, 0xb0352c);
      }
      box(q, 0, -0.8, 4.3, len + 1.6, 1.6, 0.35, light);
      box(q, 0, -0.25, base - 1, len + 0.5, 0.5, 1, light);
    }
  };
  podium();
  // вход с изогнутым козырьком-«крышей»
  const ex = L * 0.14;
  box(p, ex, -W / 2 - 2.3, base - 1.2, 15, 4.6, 0.6, light);
  box(p, ex, -W / 2 - 2.3, base - 0.6, 11, 3.6, 0.5, c);
  atlasPanel(p.at(ex, -W / 2 - 0.3), -5, 5, 0.4, base - 1.2, 0.05, 'glazing');
  for (const u of [-6, -3, 3, 6]) box(p, ex + u, -W / 2 - 4.3, 0, 0.4, 0.4, base - 1.2, light);
  // павильоны с шатровыми крышами и стеклянный купол
  for (const x of [-L * 0.42, L * 0.41]) {
    box(p, x, -W * 0.15, base, 9, 9, 2.6, light);
    for (const side of ['front', 'right', 'back', 'left'] as Side[]) row(face(p.at(x, -W * 0.15), side, 9, 9).q, 8, base + 0.6, 1.5, 1);
    p.cone(x, -W * 0.15, base + 2.6, 7.6, 1.6, 0x6f767a, 4);
    box(p, x, -W * 0.15, base + 3.4, 4, 4, 1.4, light);
    p.cone(x, -W * 0.15, base + 4.8, 3.6, 1.6, 0x6f767a, 4);
  }
  p.cylinder(L * 0.1, -W * 0.3, base, 3.6, 0.8, light, 14);
  p.cone(L * 0.1, -W * 0.3, base + 0.8, 3.4, 2.6, 0x6f93a8, 14);

  // ограждение и оборудование на крыше стилобата
  for (let x = -L / 2; x <= L / 2; x += 1.5) for (const y of [-W / 2, W / 2]) box(p, x, y, base, 0.08, 0.08, 0.9, dim);
  for (const y of [-W / 2, W / 2]) box(p, 0, y, base + 0.9, L, 0.1, 0.08, dim);
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * (L - 6), y = (r() < 0.5 ? -1 : 1) * W * (0.36 + r() * 0.08);
    box(p, x, y, base, 1 + r() * 2.5, 1 + r() * 1.5, 0.5 + r(), r() < 0.5 ? c : 0x8d918f);
  }
  // белый шатёр на правом краю и ступени входа
  for (let x = L * 0.4; x <= L / 2; x += 3) box(p, x, -W / 2 - 3.5, 0, 0.2, 0.2, 3.4, light);
  p.cone(L * 0.45, -W / 2 - 2.6, 3.4, 6, 1.6, 0xf0f0ec, 4);
  // крыльцо: площадка от стены до ступеней, двери с рамами и ручками, коврик
  box(p, ex, -W / 2 - 2.2, 0, 15, 4.4, 0.6, 0x9a9a94);
  for (const u of [-3.2, 0, 3.2]) {
    box(p, ex + u, -W / 2 - 0.45, 0.6, 2.5, 0.2, 3.2, light);
    atlasPanel(p.at(ex + u, -W / 2 - 0.6), -1.1, 1.1, 0.65, 3.6, 0.05, 'glazing');
    box(p, ex + u, -W / 2 - 0.72, 0.6, 0.12, 0.1, 3.05, dim);
    for (const k of [-1, 1]) box(p, ex + u + k * 0.28, -W / 2 - 0.76, 1.5, 0.07, 0.08, 0.8, 0x2a2c2e);
  }
  box(p, ex, -W / 2 - 1.6, 0.6, 9, 1.6, 0.04, 0x55484a);
  for (let i = 0; i < 4; i++) box(p, ex, -W / 2 - 4.6 - i * 0.4, 0, 15 + i, 0.5, 0.6 - i * 0.15, 0x9a9a94);

  // два крыла
  const a = 17, rad = (a * Math.PI) / 180, half = L * 0.35, d = Math.min(16, W * 0.45);
  const tall = Math.floor(floors * 0.42);
  for (const k of [-1, 1]) {
    const b = p.at((k * half * Math.cos(rad)) / 2, W * 0.2 - (half * Math.sin(rad)) / 2, -k * a);
    box(b, 0, 0, base, half, d, top - base);
    for (const side of ['front', 'back'] as Side[]) {
      if (blank.has(side)) continue;
      const { q, len } = face(b, side, half, d);
      for (let i = 0; i < floors; i++) {
        const z = base + i * fh, high = i === tall || i === tall + 1;
        row(q, len - 0.6, z + (high ? 0.2 : 0.75), high ? fh - 0.25 : fh - 0.8, high ? 0.9 : 1.3);
        box(q, 0, -0.22, z + (high ? 0 : 0.55), len, 0.44, 0.2, light);
      }
    }
    // торец: белый простенок и столбик балконов
    const end = face(b, k > 0 ? 'right' : 'left', half, d).q;
    box(end, -k * d * 0.22, -0.25, base, d * 0.4, 0.5, top - base + 1.5, light);
    for (let i = 0; i < floors; i++) {
      const z = base + i * fh, u = k * d * 0.2;
      atlasPanel(end, u - d * 0.2, u + d * 0.2, z + 0.6, z + fh - 0.15, 0.05, 'plasticA');
      box(end, u, -0.6, z, d * 0.46, 1.2, 0.18, light);
      box(end, u, -1.15, z + 0.18, d * 0.46, 0.08, 0.6, dim);
      for (const s of [-1, 1]) box(end, u + s * d * 0.23, -0.6, z + 0.18, 0.08, 1.2, 0.6, dim);
    }
    // верхний этаж с частыми рёбрами, кровля, будки и антенны
    box(b, 0, 0, top, half - 0.8, d - 0.8, 2.4, dim);
    for (let x = -half / 2 + 0.3; x < half / 2; x += 0.9) for (const s of [-1, 1]) box(b, x, (s * (d - 0.4)) / 2, top, 0.25, 0.4, 2.4, light);
    box(b, 0, 0, top + 2.4, half + 0.4, d + 0.4, 0.6, light);
    for (const x of [-half * 0.28, half * 0.22]) {
      box(b, x, 0, top + 3, 4.5, d * 0.45, 2);
      box(b, x + 1, 0, top + 5, 0.12, 0.12, 3.5, dim);
    }
  }
  // лестнично-лифтовой ствол сзади
  const cy = W * 0.2 + d * 0.55, cw = Math.max(5, L * 0.075);
  box(p, 0, cy, base - 1, cw, d * 0.55, top - base + 6, light);
  for (let i = 0; i < floors; i += 1) box(p, 0, cy + d * 0.275, base + i * fh, cw, 0.08, 0.08, dim);
  box(p, 0, cy, top + 5, cw * 0.6, d * 0.35, 1.8, c);
  for (let i = 0; i < floors; i += 2) atlasPanel(p.at(0, cy + d * 0.275, 180), -0.5, 0.5, base + i * fh + 0.6, base + i * fh + 1.8, 0.1, 'plasticB');
  for (let x = -cw * 0.4; x <= cw * 0.4; x += cw * 0.4) box(p, x, cy, top + 6.8, 0.12, 0.12, 4, dim);
  if (o.sign) p.sign(ex, -W / 2 - 4.65, base - 0.1, 14, 1.8, o.sign, '#ffd86a');
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1);
}
