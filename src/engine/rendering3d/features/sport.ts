/** Спорт: крытый ледовый дворец, дворовые футбольные поля и стадионы с трибунами. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel, CONCRETE, DARK, face, glazing, inkOn, panel, railing, roof, SIDES, signWidth, slab, STEEL, steps, type RoofKind } from './arch';
import { rng, type Pen } from './kit';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const LINE = 0xeceee6;

function quadZ(p: Pen, x0: number, y0: number, x1: number, y1: number, z: number, color: number): void {
  p.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color);
}

/** Прямоугольник разметки: рисуется поверх любого покрытия. */
function mark(p: Pen, x0: number, y0: number, x1: number, y1: number, z: number, color: number): void {
  p.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color, 'paint');
}

function ground(p: Pen, L: number, W: number, z: number, color: number, k: 'grass' | 'gravel' | 'asphalt' | 'tile', tile: number, cx = 0, cy = 0): void {
  p.quad([cx - L / 2, cy - W / 2, z], [cx + L / 2, cy - W / 2, z], [cx + L / 2, cy + W / 2, z], [cx - L / 2, cy + W / 2, z], color, k, { u0: 0, v0: 0, u1: L / tile, v1: W / tile });
}

/** Подложка без фактуры: фактурные слои имеют смещение глубины и перекрыли бы лежащее выше покрытие. */
function base(p: Pen, L: number, W: number, z: number, color: number, cx = 0, cy = 0): void {
  quadZ(p, cx - L / 2, cy - W / 2, cx + L / 2, cy + W / 2, z, color);
}

function flatRing(p: Pen, cx: number, cy: number, r: number, w: number, z: number, color: number, from = 0, to = Math.PI * 2, n = 36): void {
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * i) / n; const b = from + ((to - from) * (i + 1)) / n;
    const at = (t: number, rr: number): P3 => [cx + Math.cos(t) * rr, cy + Math.sin(t) * rr, z];
    p.quad(at(a, r - w / 2), at(a, r + w / 2), at(b, r + w / 2), at(b, r - w / 2), color, 'paint');
  }
}

/** Разметка футбольного поля размером fl × fw. */
function pitchLines(p: Pen, fl: number, fw: number, z: number, lw: number): void {
  const h = (x0: number, x1: number, y: number): void => mark(p, x0, y - lw / 2, x1, y + lw / 2, z, LINE);
  const v = (y0: number, y1: number, x: number): void => mark(p, x - lw / 2, y0, x + lw / 2, y1, z, LINE);
  const a = fl / 2; const b = fw / 2;
  h(-a, a, -b); h(-a, a, b); v(-b, b, -a); v(-b, b, a); v(-b, b, 0);
  const centre = Math.min(9.15, fw * 0.17);
  flatRing(p, 0, 0, centre, lw, z, LINE);
  p.disc(0, 0, z + 0.002, lw * 1.4, LINE, 10, 'paint');
  const boxD = Math.min(16.5, fl * 0.16); const boxW = Math.min(40.3, fw * 0.62);
  const goalD = boxD / 3; const goalW = boxW * 0.46;
  for (const s of [-1, 1]) {
    for (const [d, w] of [[boxD, boxW], [goalD, goalW]] as const) {
      v(-w / 2, w / 2, s * (a - d));
      h(Math.min(s * a, s * (a - d)), Math.max(s * a, s * (a - d)), -w / 2);
      h(Math.min(s * a, s * (a - d)), Math.max(s * a, s * (a - d)), w / 2);
    }
    p.disc(s * (a - boxD * 0.66), 0, z + 0.002, lw * 1.3, LINE, 8, 'paint');
    flatRing(p, s * (a - boxD * 0.66), 0, centre, lw, z, LINE, s > 0 ? Math.PI - 0.9 : -0.9, s > 0 ? Math.PI + 0.9 : 0.9, 16);
  }
}

/** Ворота у лицевой линии x; s — в какую сторону уходит сетка. */
function goal(p: Pen, x: number, s: number, width: number, h: number, frame: number): void {
  const w = width / 2; const d = Math.min(2, h * 0.8);
  for (const y of [-w, w]) {
    p.beam([x, y, 0], [x, y, h], 0.13, frame);
    p.beam([x, y, h], [x + s * d * 0.5, y, h], 0.07, frame);
    p.beam([x + s * d * 0.5, y, h], [x + s * d, y, 0.05], 0.07, frame);
    p.quad([x, y, 0.05], [x + s * d, y, 0.05], [x + s * d * 0.5, y, h], [x, y, h], 0xd7dadb, 'chainlink', { u0: 0, v0: 0, u1: d / 0.5, v1: h / 0.5 });
  }
  p.beam([x, -w, h], [x, w, h], 0.13, frame);
  p.quad([x + s * d, -w, 0.05], [x + s * d, w, 0.05], [x + s * d * 0.5, w, h], [x + s * d * 0.5, -w, h], 0xd7dadb, 'chainlink', { u0: 0, v0: 0, u1: width / 0.5, v1: h / 0.5 });
  p.quad([x, -w, h], [x + s * d * 0.5, -w, h], [x + s * d * 0.5, w, h], [x, w, h], 0xd7dadb, 'chainlink', { u0: 0, v0: 0, u1: 2, v1: width / 0.5 });
}

/** Сетчатое ограждение вдоль отрезка. */
function mesh(p: Pen, a: [number, number], b: [number, number], z0: number, h: number, post: number): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.2) return;
  const n = Math.max(1, Math.round(len / 2.6));
  for (let i = 0; i <= n; i++) {
    const t = i / n; const x = a[0] + (b[0] - a[0]) * t; const y = a[1] + (b[1] - a[1]) * t;
    p.beam([x, y, 0], [x, y, z0 + h], 0.09, post);
  }
  p.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z0 + h], [a[0], a[1], z0 + h], 0x9aa3a6, 'chainlink', { u0: 0, v0: 0, u1: len / 0.7, v1: h / 0.7 });
  p.beam([a[0], a[1], z0 + h], [b[0], b[1], z0 + h], 0.07, post);
  if (h > 2) p.beam([a[0], a[1], z0 + h * 0.5], [b[0], b[1], z0 + h * 0.5], 0.05, post);
}

export function yardField(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant === 'boards' || o.variant === 'turf' ? o.variant : 'dirt';
  const r = rng(o.seed);
  const fl = L - 2.4; const fw = W - 1.6;
  const a = L / 2; const b = W / 2;

  base(p, L + 1.6, W + 1.6, 0.035, v === 'dirt' ? 0x6f7a48 : 0x8c8a82);
  if (v === 'dirt') {
    ground(p, L - 0.4, W - 0.4, 0.055, 0x8f7a58, 'gravel', 5);
    // островки травы по краям и вытоптанные пятна у ворот
    for (let i = 0; i < 70; i++) {
      const side = r() < 0.5 ? -1 : 1;
      const x = (r() - 0.5) * (L - 3); const y = side * (b - 0.6 - r() * r() * W * 0.3);
      p.disc(x, y, 0.085 + i * 0.00005, 0.35 + r() * 0.9, shade(0x6f8038, (r() - 0.5) * 0.2), 7, 'grass', 4);
    }
    for (const s of [-1, 1]) p.disc(s * (fl / 2 - 1.6), 0, 0.075, Math.min(3, fw * 0.2), 0x7d694c, 12);
  } else if (v === 'turf') {
    const n = Math.max(4, Math.round(L / 3));
    for (let i = 0; i < n; i++) ground(p, (L - 0.3) / n, W - 0.3, 0.056, i % 2 ? 0x3f7f3c : 0x4a8c43, 'grass', 3, ((i + 0.5) / n - 0.5) * (L - 0.3), 0);
    pitchLines(p, fl, fw, 0.1, 0.14);
  } else {
    base(p, L - 0.3, W - 0.3, 0.056, 0x55705a);
    pitchLines(p, fl, fw, 0.085, 0.14);
  }

  const gw = clamp(W * 0.24, 2.4, 5); const gh = clamp(gw * 0.5, 1.5, 2.2);
  const frame = v === 'dirt' ? 0xd8d4c8 : 0xf2f2ee;
  for (const s of [-1, 1]) {
    goal(p, s * (fl / 2), s, gw, gh, frame);
    if (v === 'dirt') for (const y of [-gw / 2, gw / 2]) { p.beam([s * (fl / 2), y, 0.4], [s * (fl / 2), y, 0.9], 0.15, 0xa8402f); }
  }

  const gate = Math.min(2.2, L * 0.12);
  const post = v === 'turf' ? 0x2f5a46 : v === 'boards' ? 0x4d5357 : 0x7d5a45;
  if (v === 'boards') {
    const bh = 1.2;
    const wood = 0x7b6a58;
    const board = (x0: number, y0: number, x1: number, y1: number): void => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const q = p.at((x0 + x1) / 2, (y0 + y1) / 2, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI);
      for (let k = 0; k < 6; k++) {
        // доски секциями: облезлая краска разного тона, кое-где выбиты
        const n = Math.max(1, Math.round(len / 2.4)); const w = len / n;
        for (let i = 0; i < n; i++) {
          if (r() < 0.05 && k > 1) continue;
          const paint = r() < 0.4 ? [0x55707c, 0x5f7258, 0x8a4f3f][(k < 3 ? 0 : 1) + (i % 2)] : wood;
          q.box(-len / 2 + w * (i + 0.5), 0, 0.06 + k * (bh / 6), w - 0.03, 0.07, bh / 6 - 0.025, shade(paint, (r() - 0.5) * 0.3));
        }
      }
      q.box(0, 0, bh + 0.06, len + 0.05, 0.14, 0.07, 0x4c6f8c);
      for (let u = -len / 2; u <= len / 2 + 0.01; u += len / Math.max(1, Math.round(len / 2.4))) q.box(u, 0.06, 0, 0.1, 0.1, bh + 0.1, DARK);
    };
    // заплатки и трещины на площадке
    for (let i = 0; i < 22; i++) {
      const x = (r() - 0.5) * (L - 3); const y = (r() - 0.5) * (W - 2); const s = 0.3 + r() * 1.2;
      p.quad([x - s, y - s * 0.4, 0.062], [x + s * 0.7, y - s * 0.5, 0.062], [x + s, y + s * 0.3, 0.062], [x - s * 0.6, y + s * 0.5, 0.062], r() < 0.25 ? 0x5f6b3e : 0x66645f);
    }
    // баскетбольные щиты с ржавыми стойками
    for (const s of [-1, 1]) {
      const x = s * (a - 0.5);
      p.beam([x, 1.8, 0], [x, 1.8, 3.4], 0.14, 0x7a4b32);
      p.box(x - s * 0.25, 1.8, 2.9, 0.08, 1.6, 1.0, 0xb9b4a6, 'solid', 0, true);
      for (let k = 0; k < 10; k++) {
        const t = (k / 10) * Math.PI * 2; const u = ((k + 1) / 10) * Math.PI * 2; const cx = x - s * 0.55;
        p.beam([cx + Math.cos(t) * 0.23, 1.8 + Math.sin(t) * 0.23, 3.05], [cx + Math.cos(u) * 0.23, 1.8 + Math.sin(u) * 0.23, 3.05], 0.035, 0xa8482a);
      }
    }
    // мини-трибуна: три облезлые лавки ступенями
    const tl = Math.min(14, L * 0.6);
    for (let i = 0; i < 3; i++) {
      const y = b + 0.5 + i * 0.6; const z = 0.4 + i * 0.35;
      p.box(0, y, z, tl, 0.34, 0.07, shade(0x7b6a58, (r() - 0.5) * 0.3), 'solid', 0, true);
      for (let x = -tl / 2; x <= tl / 2 + 0.01; x += tl / 5) p.box(x, y, 0, 0.1, 0.1, z, 0x5a4438);
    }
    board(-a, b, a, b); board(a, -b, a, b); board(-a, -b, -a, b); board(-a, -b, -gate / 2, -b); board(gate / 2, -b, a, -b);
    for (const s of [-1, 1]) if (H > bh + 0.5) {
      mesh(p, [s * a, -b], [s * a, b], bh + 0.1, H - bh, post);
      for (const t of [-1, 1]) mesh(p, [s * a, t * b], [s * (a - Math.min(4, L * 0.14)), t * b], bh + 0.1, H - bh, post);
    }
  } else {
    const low = v === 'turf' ? H : Math.min(1.1, H);
    for (const s of [-1, 1]) mesh(p, [s * a, -b], [s * a, b], 0.05, H, post);
    mesh(p, [-a, b], [a, b], 0.05, low, post);
    mesh(p, [-a, -b], [-gate / 2, -b], 0.05, low, post);
    mesh(p, [gate / 2, -b], [a, -b], 0.05, low, post);
  }
  // калитка и табличка
  for (const s of [-1, 1]) p.box((s * gate) / 2, -b, 0, 0.14, 0.14, 2.5, post);
  p.beam([-gate / 2, -b, 2.45], [gate / 2, -b, 2.45], 0.12, post);
  if (o.sign) {
    const sw = signWidth(o.sign, 0.55, Math.min(L - 1, 9));
    p.box(0, -b, 2.5, sw + 0.2, 0.08, 0.75, 0x2c5b8a, 'solid', 0, true);
    p.sign(0, -b - 0.055, 2.875, sw, 0.55, o.sign, '#ffffff');
  }
  // лавки за бровкой (в «коробке» вместо них трибуна)
  for (const x of v === 'boards' ? [] : [-L * 0.28, L * 0.28]) {
    p.box(x, b + 0.55, 0.4, 3, 0.35, 0.07, 0x8c6a45);
    for (const s of [-1.3, 1.3]) p.box(x + s, b + 0.55, 0, 0.12, 0.3, 0.4, DARK);
  }
}

/**
 * Трибуна: перо в середине внутренней кромки, X — вдоль, +Y — наружу и вверх.
 * Ряды ступенями, сиденья блоками двух цветов, проходы-лестницы.
 */
function stand(p: Pen, length: number, depth: number, height: number, seats: number, wall: number): void {
  const rows = clamp(Math.round(depth / 0.85), 3, 34);
  const rd = depth / rows;
  const rh = height / rows;
  const sectors = clamp(Math.round(length / 12), 1, 24);
  const sw = length / sectors;
  for (let i = 0; i < rows; i++) {
    const y0 = i * rd; const y1 = y0 + rd; const z = 0.7 + i * rh; const zp = i === 0 ? 0 : z - rh;
    p.quad([-length / 2, y0, zp], [length / 2, y0, zp], [length / 2, y0, z], [-length / 2, y0, z], 0x9c9a93, 'concrete', { u0: 0, v0: 0, u1: length / 3, v1: 0.3 });
    p.quad([-length / 2, y0, z], [length / 2, y0, z], [length / 2, y1, z], [-length / 2, y1, z], 0xb6b3aa, 'concrete', { u0: 0, v0: 0, u1: length / 3, v1: rd / 3 });
    for (let s = 0; s < sectors; s++) {
      const x0 = -length / 2 + sw * s + 0.6; const x1 = x0 + sw - 1.2;
      if (x1 - x0 < 0.5) continue;
      const color = (s + (i > rows * 0.62 ? 1 : 0)) % 3 === 1 ? 0xe7e5dc : seats;
      const sy = y0 + rd * 0.52;
      p.quad([x0, sy, z + 0.02], [x1, sy, z + 0.02], [x1, sy, z + 0.4], [x0, sy, z + 0.4], shade(color, -0.12));
      p.quad([x0, sy, z + 0.4], [x1, sy, z + 0.4], [x1, sy + rd * 0.28, z + 0.4], [x0, sy + rd * 0.28, z + 0.4], color);
    }
  }
  // боковые стенки и задняя стена
  const top = 0.7 + (rows - 1) * rh;
  for (const x of [-length / 2, length / 2]) {
    p.tri([x, 0, 0], [x, depth, 0], [x, depth, top + 1.1], wall);
    p.tri([x, 0, 0], [x, depth, top + 1.1], [x, 0, 1.7], wall);
  }
  p.quad([length / 2, depth, 0], [-length / 2, depth, 0], [-length / 2, depth, top + 1.1], [length / 2, depth, top + 1.1], wall, 'plaster', { u0: 0, v0: 0, u1: length / 7, v1: (top + 1.1) / 7 });
  railing(p, [-length / 2, 0.05, 0.7], [length / 2, 0.05, 0.7], 0.9, 0xd9dcdd, 3);
  // проходы
  for (let s = 0; s <= sectors; s++) {
    const x = clamp(-length / 2 + sw * s, -length / 2 + 0.5, length / 2 - 0.5);
    for (let i = 0; i < rows; i++) p.quad([x - 0.45, i * rd + 0.02, 0.71 + i * rh], [x + 0.45, i * rd + 0.02, 0.71 + i * rh], [x + 0.45, (i + 1) * rd, 0.71 + i * rh], [x - 0.45, (i + 1) * rd, 0.71 + i * rh], 0xd5d0bd);
  }
}

/** Наружный фасад трибуны: пилоны, ряд окон и проходы; перо стороны смотрит наружу в −Y. */
function outerWall(q: Pen, len: number, h: number, wall: number, trim: number): void {
  const n = clamp(Math.round(len / 6), 1, 60);
  const w = len / n;
  panel(q, -len / 2, len / 2, 0, h, 0.02, wall, 'plaster', 7);
  for (let i = 0; i <= n; i++) slab(q, clamp(-len / 2 + w * i, -len / 2 + 0.3, len / 2 - 0.3) - 0.3, clamp(-len / 2 + w * i, -len / 2 + 0.3, len / 2 - 0.3) + 0.3, 0, h + 0.15, 0.4, shade(wall, 0.12));
  for (let i = 0; i < n; i++) {
    const u = -len / 2 + w * (i + 0.5);
    if (h > 3.2 && i % 3 === 1) panel(q, u - 1.1, u + 1.1, 0.05, 2.6, 0.04, 0x2b2e30);
    else if (h > 3.2) atlasPanel(q, u - w * 0.28, u + w * 0.28, 1, 2.4, 0.05, 'plasticB');
    for (let z = 3.6; z + 1.6 < h; z += 3) glazing(q, u - w * 0.3, u + w * 0.3, z, z + 1.6, 0.05, 1.5, 'curtain');
  }
  slab(q, -len / 2 - 0.2, len / 2 + 0.2, h - 0.3, h + 0.2, 0.55, trim);
}

/** Парадный вход с названием: перо у наружной стены, смотрит в −Y. */
function portal(q: Pen, width: number, h: number, wall: number, trim: number, sign: string): void {
  const ph = Math.max(6.4, h + 1.6);
  const depth = 2.2;
  const signH = clamp(width * 0.075, 0.9, 2.6);
  const bandZ = ph - signH - 1;
  q.box(0, -0.35, 0, width, 0.7, ph, wall, 'plaster', 7);
  const cols = clamp(Math.round(width / 3.4), 3, 12);
  for (let i = 0; i <= cols; i++) {
    const u = -width / 2 + 0.5 + ((width - 1) / cols) * i;
    slab(q.at(0, -0.7), u - 0.28, u + 0.28, 0, bandZ, depth - 0.9, 0xece8dc);
  }
  for (let i = 0; i < cols; i++) {
    const u = -width / 2 + 0.5 + ((width - 1) / cols) * (i + 0.5);
    const w = (width - 1) / cols - 0.8;
    glazing(q.at(0, -0.7), u - w / 2, u + w / 2, 0.45, Math.min(3.4, bandZ - 0.5), 0.05, 1.3, 'shopfront');
    if (bandZ > 5.4) glazing(q.at(0, -0.7), u - w / 2, u + w / 2, 3.9, bandZ - 0.5, 0.05, 1.3, 'tall');
  }
  slab(q.at(0, -0.7), -width / 2 - 0.4, width / 2 + 0.4, bandZ, ph, depth - 0.7, trim);
  slab(q.at(0, -0.7), -width / 2 - 0.7, width / 2 + 0.7, ph, ph + 0.35, depth - 0.4, 0xece8dc);
  if (sign) q.sign(0, -0.7 - (depth - 0.7) - 0.03, bandZ + (ph - bandZ) / 2, signWidth(sign, signH, width - 0.5), signH, sign, inkOn(trim));
  steps(q.at(0, -0.7), width - 0.4, 0.4, depth + 0.4);
  for (const s of [-1, 1]) {
    q.cylinder(s * (width / 2 + 1.4), -2.4, 0, 0.08, ph + 1.8, 0xd8dbdc, 8);
    q.box(s * (width / 2 + 1.4) + 0.75, -2.4, ph + 0.6, 1.4, 0.04, 0.9, s < 0 ? 0xf0efe9 : 0x2d5f9e);
  }
}

function floodlight(p: Pen, x: number, y: number, h: number): void {
  p.tube([x, y, 0], [x, y, h], 0.55, 0.28, 0xa7adb1, 8);
  const deg = (Math.atan2(-y, -x) * 180) / Math.PI + 90;
  const q = p.at(x, y, deg);
  q.box(0, -0.2, h - 0.2, 4.4, 0.4, 2.2, 0x4a5156, 'solid', 0, true);
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) q.box(-1.7 + i * 0.85, -0.45, h + 0.05 + k * 0.62, 0.6, 0.1, 0.45, 0xfff6cf);
}

export function stadium(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant === 'arena' || o.variant === 'small' ? o.variant : 'city';
  const wall = colorOr(o.color, v === 'arena' ? 0xcfd4d6 : 0xd8cfb8);
  const seats = colorOr(o.accent, v === 'arena' ? 0x2c5f9e : v === 'small' ? 0x2f7a4a : 0xb23a30);
  const trim = v === 'arena' ? seats : 0x8c6a52;
  const depth = clamp(Math.min(W * 0.17, H * 1.9), 4.5, 34);
  const sides = v === 'arena' ? { front: true, back: true, ends: true } : v === 'city' ? { front: true, back: true, ends: false } : { front: false, back: true, ends: false };
  const endDepth = sides.ends ? Math.min(depth, L * 0.14) : 0;

  base(p, L, W, 0.035, 0x9b978c);
  const innerW = W - (sides.front ? depth : 3) - (sides.back ? depth : 3) - 2;
  const innerY = ((sides.front ? depth : 3) - (sides.back ? depth : 3)) / 2;
  const innerL = L - endDepth * 2 - 3;
  const track = v === 'city' ? clamp(innerW * 0.11, 3, 10) : 0;
  const field = p.at(0, innerY);
  const fw = Math.min(68, innerW - track * 2 - 3);
  const fl = Math.min(105, innerL - (track ? innerW * 0.55 : 6));
  base(field, innerL, innerW, 0.05, 0x8f9486);
  if (track > 0) {
    const straight = Math.max(4, Math.min(innerL - innerW, fl + 4));
    const radius = innerW / 2 - 0.4;
    const capsule = (r: number, z: number, color: number): void => {
      base(field, straight, r * 2, z, color);
      for (const s of [-1, 1]) for (let i = 0; i < 20; i++) {
        const a0 = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (i / 20) * Math.PI; const a1 = a0 + Math.PI / 20;
        const c: P3 = [(s * straight) / 2, 0, z];
        field.tri(c, [c[0] + Math.cos(a0) * r, Math.sin(a0) * r, z], [c[0] + Math.cos(a1) * r, Math.sin(a1) * r, z], color);
      }
    };
    capsule(radius, 0.065, 0xa84b3a);
    capsule(radius - track, 0.08, 0x4a7d38);
    for (let lane = 1; lane < 6; lane++) {
      const r = radius - (track / 6) * lane;
      for (const s of [-1, 1]) {
        mark(field, -straight / 2, s * r - 0.05, straight / 2, s * r + 0.05, 0.1, 0xe8d8cf);
        flatRing(field, (s * straight) / 2, 0, r, 0.1, 0.1, 0xe8d8cf, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5, 24);
      }
    }
  }
  const stripes = clamp(Math.round(fl / 6), 6, 20);
  for (let i = 0; i < stripes; i++) ground(field, (fl + 4) / stripes, fw + 3, 0.11, i % 2 ? 0x3f8236 : 0x4d9340, 'grass', 4, ((i + 0.5) / stripes - 0.5) * (fl + 4), 0);
  pitchLines(field, fl, fw, 0.15, clamp(fl * 0.003, 0.14, 0.35));
  const gw = Math.min(7.32, fw * 0.18);
  for (const s of [-1, 1]) {
    goal(field, (s * fl) / 2, s, gw, Math.min(2.44, gw * 0.4), 0xf4f5f2);
    for (const y of [-fw / 2, fw / 2]) { field.beam([(s * fl) / 2, y, 0], [(s * fl) / 2, y, 1.5], 0.07, 0xf2f2ee); field.box((s * fl) / 2 - s * 0.25, y, 1.2, 0.45, 0.04, 0.3, 0xd9482f); }
  }
  // скамейки запасных
  for (const x of [-Math.min(10, fl * 0.12), Math.min(10, fl * 0.12)]) {
    const y = -fw / 2 - 2.2;
    field.box(x, y - 0.7, 0, 5, 0.12, 1.9, 0x8fb4c4);
    field.box(x, y - 0.1, 1.9, 5.2, 1.5, 0.1, 0x3d4a55);
    field.box(x, y - 0.4, 0.4, 4.8, 0.45, 0.12, seats);
  }

  const standH = Math.max(1.4, H - 1.8);
  const longLen = v === 'small' ? Math.min(L * 0.6, 90) : L - endDepth * 2 - (sides.ends ? 0 : 4);
  const place = (side: 'front' | 'back'): void => {
    const s = side === 'back' ? 1 : -1;
    const q = p.at(0, s * (W / 2 - depth), side === 'back' ? 0 : 180);
    stand(q, longLen, depth - 0.1, standH, seats, wall);
    outerWall(face(p, side, longLen, W).q, longLen, standH + 1.75, wall, trim);
  };
  if (sides.back) place('back');
  if (sides.front) place('front');
  if (sides.ends) {
    const len = W - depth * 2;
    for (const s of [-1, 1]) {
      stand(p.at(s * (L / 2 - endDepth), 0, s > 0 ? 270 : 90), len, endDepth - 0.1, standH, seats, wall);
      outerWall(face(p, s > 0 ? 'right' : 'left', L, W).q, W, standH + 1.75, wall, trim);
    }
    // угловые блоки с лестницами
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.box(sx * (L / 2 - endDepth / 2), sy * (W / 2 - depth / 2), 0, endDepth - 0.2, depth - 0.2, standH + 1.7, shade(wall, -0.04), 'plaster', 7);
  }

  // козырьки над трибунами
  const roofZ = standH + 3.9;
  const canopy = (cx: number, cy: number, deg: number, len: number, d: number): void => {
    const q = p.at(cx, cy, deg);
    const reach = d * (v === 'arena' ? 0.95 : 0.8);
    const y0 = d - reach; const y1 = d + 0.7;
    const a: P3 = [-len / 2, y0, roofZ + 0.5]; const b: P3 = [len / 2, y0, roofZ + 0.5]; const c: P3 = [len / 2, y1, roofZ]; const e: P3 = [-len / 2, y1, roofZ];
    q.quad(a, b, c, e, v === 'arena' ? 0xe3e7e8 : 0x8e9ca4, 'roofSheet', { u0: 0, v0: 0, u1: len / 3, v1: reach / 3 });
    q.box(0, y0, roofZ + 0.2, len, 0.18, 0.42, trim);
    const n = clamp(Math.round(len / 11), 2, 24);
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + 0.2 + ((len - 0.4) / n) * i;
      q.beam([x, d - 0.3, 0.5], [x, d - 0.3, roofZ + 2.4], 0.26, 0xdadfe1);
      q.beam([x, d - 0.3, roofZ + 2.4], [x, y0 + 0.4, roofZ + 0.55], 0.1, 0xdadfe1);
      q.beam([x, d - 0.3, roofZ - 0.9], [x, y0 + reach * 0.4, roofZ + 0.25], 0.12, 0xc4cacd);
    }
  };
  if (v === 'arena') {
    canopy(0, W / 2 - depth, 0, L - 0.4, depth);
    canopy(0, -(W / 2 - depth), 180, L - 0.4, depth);
    for (const s of [-1, 1]) canopy(s * (L / 2 - endDepth), 0, s > 0 ? 270 : 90, W - depth * 2 + 1, endDepth);
  } else if (H >= 5) {
    if (sides.back) canopy(0, W / 2 - depth, 0, longLen * 0.72, depth);
    if (v === 'city') canopy(0, -(W / 2 - depth), 180, longLen * 0.4, depth);
  }

  // главный вход с названием
  const pw = clamp(L * 0.24, 10, 34);
  if (sides.front) {
    portal(face(p, 'front', L, W).q, pw, standH + 1.75, wall, trim, o.sign);
  } else {
    // ограда и въездная арка
    const y = -W / 2 + 0.3; const half = pw / 2;
    for (const [x0, x1] of [[-L / 2, -half], [half, L / 2]] as const) railing(p, [x0, y, 0], [x1, y, 0], 2, 0x3c4a44, 0.8);
    for (const s of [-1, 1]) {
      p.box(s * half, y, 0, 1.2, 1.2, 4.6, wall, 'plaster', 7);
      p.box(s * half, y, 4.6, 1.5, 1.5, 0.3, 0xece8dc);
      p.box(s * (half + 2.4), y + 0.9, 0, 2.4, 1.8, 2.6, shade(wall, -0.08), 'brick', 2);
      p.box(s * (half + 2.4), y + 0.9, 2.6, 2.7, 2.1, 0.15, 0x57504a);
    }
    p.box(0, y, 4.1, pw, 0.5, 1.7, trim, 'solid', 0, true);
    if (o.sign) {
      const sh = clamp(pw * 0.085, 0.8, 1.3);
      p.sign(0, y - 0.27, 4.95, signWidth(o.sign, sh, pw - 1.4), sh, o.sign, inkOn(trim));
    }
    for (const s of [-1, 1]) { railing(p, [s * (L / 2), y, 0], [s * (L / 2), W / 2 - depth, 0], 2, 0x3c4a44, 1.2); }
  }

  if (v !== 'arena') {
    const fh = clamp(H * 2.4, 18, 52);
    const fx = Math.min(L / 2 - 2, longLen / 2 + 3);
    const spots = v === 'small' ? [[-1, 1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [sx, sy] of spots) floodlight(p, sx * (v === 'city' ? L / 2 - 2.5 : fx), sy * (W / 2 - 3), fh);
    // табло на торце
    const x = -L / 2 + 2; const sz = clamp(H * 0.55, 3, 7);
    if (v === 'city') {
      for (const y of [-3, 3]) p.box(x, innerY + y, 0, 0.4, 0.4, sz, STEEL);
      p.box(x, innerY, sz, 0.6, 9, 3.6, DARK, 'solid', 0, true);
      p.at(x + 0.32, innerY, 90).sign(0, 0, sz + 1.8, 8, 2.4, 'ХОЗЯЕВА 0:0 ГОСТИ', '#ffcf45', '#10151a');
    }
  } else {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) floodlight(p, sx * (L / 2 - 1.5), sy * (W / 2 - 1.5), roofZ + 9);
  }
  p.shadow(0, 0, L / 2 + 2, W / 2 + 2, 0.04);
}

// ---------------------------------------------------------------- ледовый дворец

/** Рельеф на фасаде: две скрещённые клюшки и шайба. */
function hockeyEmblem(q: Pen, u: number, z: number, s: number, color: number): void {
  for (const k of [-1, 1]) {
    q.beam([u - k * s, -0.25, z + s], [u + k * s * 0.75, -0.25, z - s * 0.8], s * 0.11, color);
    q.beam([u + k * s * 0.75, -0.25, z - s * 0.8], [u + k * s * 1.25, -0.25, z - s * 0.8], s * 0.2, color);
  }
  q.tube([u, -0.32, z - s * 0.95], [u, -0.12, z - s * 0.95], s * 0.2, s * 0.2, DARK, 14, true);
}

export function icePalace(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant === 'vault' || o.variant === 'glass' ? o.variant : 'classic';
  const wall = colorOr(o.color, v === 'vault' ? 0xd6d9d6 : v === 'glass' ? 0xdfe2e0 : 0xd9d2c0);
  const accent = colorOr(o.accent, v === 'classic' ? 0x8f3b31 : v === 'vault' ? 0x2f5f8c : 0x1f4f7a);
  const blank = new Set(o.blank.split(',').filter(Boolean));
  const kind = (o.roof || (v === 'vault' ? 'arch' : 'flat')) as RoofKind | 'flat';
  const terrace = clamp(W * 0.09, 3, 8);
  const W2 = W - terrace;
  const b = p.at(0, terrace / 2);
  const frieze = clamp(H * 0.22, 1.8, 5);
  const fz = H - frieze;
  const plinth = clamp(H * 0.08, 0.6, 1.5);

  ground(p, L + 6, W + 5, 0.045, 0xa29e93, 'tile', 3, 0, -0.5);
  for (const side of SIDES) {
    const { q, len } = face(b, side, L, W2);
    const hw = len / 2;
    const closed = blank.has(side);
    panel(q, -hw, hw, 0, H, 0, wall, 'plaster', 7);
    slab(q, -hw - 0.15, hw + 0.15, 0, plinth, 0.22, 0x7b756b, 'block', 2.4);
    if (side === 'front') {
      // фойе: сплошное остекление и ряд пилонов
      const glassTop = v === 'glass' ? fz - 0.2 : fz - Math.min(1.2, H * 0.08);
      const gw = len - Math.min(8, len * 0.1);
      if (!closed) {
        panel(q, -gw / 2 - 0.1, gw / 2 + 0.1, plinth, glassTop + 0.1, 0.03, 0x2f363b);
        const levels = Math.max(1, Math.round((glassTop - plinth) / 3.4));
        for (let k = 0; k < levels; k++) {
          const z0 = plinth + ((glassTop - plinth) / levels) * k; const z1 = plinth + ((glassTop - plinth) / levels) * (k + 1);
          glazing(q, -gw / 2, gw / 2, z0, z1 - 0.12, 0.06, 2.2, k === 0 ? 'shopfront' : 'curtain');
        }
      }
      if (v !== 'glass') {
        const n = clamp(Math.round(gw / 5.2), 4, 36);
        for (let i = 0; i <= n; i++) {
          const u = -gw / 2 + (gw / n) * i;
          const t = v === 'classic' ? 0.5 : 0.28;
          slab(q, u - t, u + t, plinth, fz, v === 'classic' ? 1.5 : 0.8, v === 'classic' ? 0xece8da : shade(accent, 0.3));
        }
      } else for (let i = 0; i <= 12; i++) slab(q, -gw / 2 + (gw / 12) * i - 0.07, -gw / 2 + (gw / 12) * i + 0.07, plinth, glassTop, 0.3, 0xe5e9ea);
      // массивный фриз с названием
      slab(q, -hw - 0.5, hw + 0.5, fz, H - 0.25, 1.9, v === 'classic' ? 0xe7e1cf : accent);
      slab(q, -hw - 0.9, hw + 0.9, H - 0.25, H + 0.35, 2.3, v === 'classic' ? accent : 0xeef0ee);
      slab(q, -hw - 0.6, hw + 0.6, fz - 0.22, fz, 2, accent);
      if (o.sign) {
        const sh = clamp(frieze * 0.62, 1.1, 3.4);
        const sw = signWidth(o.sign, sh, len * 0.9);
        q.sign(0, -1.93, fz + (H - 0.25 - fz) / 2, sw, sh, o.sign, v === 'classic' ? '#8a2a22' : '#ffffff');
      }
    } else {
      const bays = clamp(Math.round(len / 6), 2, 50);
      const bw = len / bays;
      for (let i = 0; i <= bays; i++) {
        const u = clamp(-hw + bw * i, -hw + 0.35, hw - 0.35);
        slab(q, u - 0.35, u + 0.35, plinth, fz, v === 'classic' ? 0.7 : 0.35, v === 'classic' ? 0xe9e4d4 : shade(wall, -0.12));
      }
      if (!closed) for (let i = 0; i < bays; i++) {
        const u = -hw + bw * (i + 0.5);
        const w = bw - 1.4;
        if (w < 0.8) continue;
        // высокие ленты верхнего света над трибунами и окна служебных помещений
        glazing(q, u - w / 2, u + w / 2, Math.max(plinth + 3.4, fz - clamp(H * 0.3, 1.6, 6)), fz - 0.5, 0.05, 1.4, 'ribbon');
        if (H >= 9) glazing(q, u - w / 2, u + w / 2, plinth + 0.8, plinth + 2.4, 0.05, 1.2, 'plasticA');
      }
      slab(q, -hw - 0.2, hw + 0.2, fz, H - 0.25, 0.3, shade(wall, 0.12));
      slab(q, -hw - 0.4, hw + 0.4, H - 0.25, H + 0.3, 0.6, accent);
      if (side !== 'back') {
        atlasPanel(q, -hw + 2, -hw + 4.4, plinth * 0.2, plinth + 2.4, 0.75, 'door');
        if (len > 24) hockeyEmblem(q, 0, fz + (H - fz) / 2 - 0.1, Math.min(frieze * 0.36, 1.5), accent);
      } else atlasPanel(q, -2.4, 2.4, 0.1, Math.min(4.4, fz - 1), 0.75, 'gate');
    }
  }

  // главный вход: козырёк, двери и широкая лестница
  const f = face(b, 'front', L, W2).q;
  const ew = clamp(L * 0.34, 10, 40);
  const doorH = 2.7;
  glazing(f, -ew / 2 + 1, ew / 2 - 1, 0.8, 0.8 + doorH, 1.55, 1.4, 'shopfront');
  panel(f, -ew / 2 + 0.85, ew / 2 - 0.85, 0.8, 0.95 + doorH, 1.5, 0x2a2f33);
  slab(f, -ew / 2, ew / 2, 1.05 + doorH, 1.55 + doorH, Math.min(terrace * 0.75, 4.2), v === 'classic' ? 0xe7e1cf : accent);
  for (let i = 0; i <= 4; i++) f.cylinder(-ew / 2 + 0.5 + ((ew - 1) / 4) * i, -Math.min(terrace * 0.75, 4.2) + 0.35, 0, 0.16, 1.1 + doorH, 0xcfd2d0, 10);
  steps(f, ew + 4, 0.8, Math.max(1.8, terrace - 1.9));
  for (const s of [-1, 1]) {
    const u = s * (ew / 2 + 3.6);
    slab(f, u - 1.2, u + 1.2, 0, 0.8, Math.max(2, terrace - 1.2), 0x8b857a, 'block', 2.4);
    for (let i = 0; i < 3; i++) {
      const x = s * (L / 2 - 3 - i * 2.4);
      f.cylinder(x, -terrace + 0.6, 0, 0.08, 8.5, 0xd5d8d9, 8);
      f.box(x + 0.7, -terrace + 0.6, 7.3, 1.3, 0.04, 0.9, [0xf0efe9, 0x2d5f9e, 0xb8362c][i]);
    }
  }

  const rise = kind === 'arch' ? clamp(W2 * 0.17, 3, 20) : kind === 'wave' ? clamp(H * 0.25, 2, 8) : kind === 'gable' ? clamp(W2 * 0.12, 2, 12) : 1.2;
  roof(b, kind, L, W2, H + 0.05, rise, kind === 'flat' || kind === 'skylight' ? 0x77766f : v === 'vault' ? 0x8fa3ad : accent, wall, accent, o.seed);
  p.shadow(0, 0, L / 2 + 2.5, W / 2 + 2, 0.055);
}
