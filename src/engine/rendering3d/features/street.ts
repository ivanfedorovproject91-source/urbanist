/** Станция железной дороги, остановки, дворовые помойки и гаражи. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { DARK, glazing, panel, railing, signWidth, slab, STEEL, steps } from './arch';
import { rng, type Pen } from './kit';
import { bench, repeats, trashArea } from './yard';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);

function urn(p: Pen, x: number, y: number, z: number): void {
  p.cylinder(x, y, z, 0.2, 0.62, 0x4d5457, 10, false);
  p.cylinder(x, y, z + 0.62, 0.23, 0.05, 0x34393c, 10, false);
  p.disc(x, y, z + 0.55, 0.19, 0x1c1f21, 10);
}

// ---------------------------------------------------------------- железнодорожная платформа

function stationLamp(p: Pen, x: number, y: number, z: number): void {
  p.cylinder(x, y, z, 0.08, 4.6, 0x8e969a, 8, false);
  p.beam([x, y, z + 4.55], [x, y - 0.9, z + 4.75], 0.09, 0x8e969a);
  p.box(x, y - 1.05, z + 4.62, 0.26, 0.5, 0.18, 0xdfe3de, 'solid', 0, true);
  p.light(x, y - 1.05, z + 4.55, 0xfff5e0, 6);
}

function nameBoard(p: Pen, x: number, y: number, z: number, name: string): void {
  const w = signWidth(name, 0.75, 9);
  for (const s of [-1, 1]) p.box(x + s * (w / 2 + 0.05), y, z, 0.1, 0.1, 3, 0x5d666b);
  p.box(x, y, z + 2, w + 0.35, 0.08, 1, 0xf3f4ef, 'solid', 0, true);
  p.sign(x, y - 0.047, z + 2.5, w, 0.75, name, '#17365f');
  p.at(x, y + 0.047, 180).sign(0, 0, z + 2.5, w, 0.75, name, '#17365f');
}

/** Навес: гофрированная плоская кровля на стойках, сзади — остеклённая стенка. */
function shelter(p: Pen, x: number, y0: number, y1: number, z: number, length: number): void {
  const h = 3;
  const n = Math.max(1, Math.round(length / 3));
  for (let i = 0; i <= n; i++) {
    const u = x - length / 2 + (length / n) * i;
    for (const y of [y0 + 0.25, y1 - 0.2]) p.box(u, y, z, 0.11, 0.11, h, 0x6a7a84);
    p.beam([u, y0 - 0.15, z + h + 0.1], [u, y1 + 0.15, z + h - 0.12], 0.12, 0x6a7a84);
  }
  for (let i = 0; i < n; i++) {
    const a = x - length / 2 + (length / n) * i; const b = a + length / n;
    p.box((a + b) / 2, y1 - 0.2, z + 0.15, length / n - 0.14, 0.05, 0.75, 0x7d9aa8);
    p.box((a + b) / 2, y1 - 0.2, z + 1, length / n - 0.14, 0.03, 1.5, 0xa9c6cf);
    p.box((a + b) / 2, y1 - 0.2, z + 1.72, length / n - 0.14, 0.06, 0.06, 0x6a7a84);
  }
  const lo = y0 - 0.45; const hi = y1 + 0.3;
  const a: P3 = [x - length / 2 - 0.35, lo, z + h + 0.3]; const b: P3 = [x + length / 2 + 0.35, lo, z + h + 0.3];
  const c: P3 = [x + length / 2 + 0.35, hi, z + h]; const d: P3 = [x - length / 2 - 0.35, hi, z + h];
  p.quad(a, b, c, d, 0x8b9ca6, 'roofSheet', { u0: 0, v0: 0, u1: (length + 0.7) / 1.5, v1: 1 });
  p.quad([a[0], a[1], a[2] - 0.12], [b[0], b[1], b[2] - 0.12], b, a, 0x54707f);
  p.quad([c[0], c[1], c[2] - 0.12], [d[0], d[1], d[2] - 0.12], d, c, 0x54707f);
}

export function railStation(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const Z = o.height;
  const v = o.variant === 'canopy' || o.variant === 'bare' ? o.variant : 'pavilion';
  const front = -W / 2; const back = W / 2;
  const slabT = Math.min(0.22, Z * 0.5);

  ground(p, L + 8, W + 1.6, 0.04, 0x8b857a);
  // плита на опорах
  p.box(0, 0, Z - slabT, L, W, slabT, 0xb4b1a8, 'concrete', 3, true);
  const bays = clamp(Math.round(L / 3), 2, 220);
  for (let i = 0; i <= bays; i++) {
    const x = -L / 2 + 0.25 + ((L - 0.5) / bays) * i;
    for (const y of [front + 0.55, back - 0.4]) p.box(x, y, 0, 0.34, 0.5, Z - slabT, 0x8f8c83, 'concrete', 2);
  }
  p.box(0, 0.35, 0, L - 0.4, W - 1.7, Math.max(0.05, Z - slabT - 0.08), 0x4c4a45);
  p.quad([-L / 2, front, Z + 0.004], [L / 2, front, Z + 0.004], [L / 2, back, Z + 0.004], [-L / 2, back, Z + 0.004], 0x8d8e8c, 'asphalt', { u0: 0, v0: 0, u1: L / 6, v1: W / 6 });
  // край у пути: белая кромка и жёлтая ограничительная линия
  const stripe = (y0: number, y1: number, color: number): void => p.quad([-L / 2, y0, Z + 0.04], [L / 2, y0, Z + 0.04], [L / 2, y1, Z + 0.04], [-L / 2, y1, Z + 0.04], color, 'paint');
  stripe(front, front + 0.18, 0xe6e6e0);
  stripe(front + 0.62, front + 0.82, 0xf0c22c);

  // ограждение с задней стороны (с разрывом для центрального схода) и торцевые лестницы
  const gap = 1.5;
  railing(p, [-L / 2, back - 0.12, Z], [-gap, back - 0.12, Z], 1.1, 0x59666e, 2);
  railing(p, [gap, back - 0.12, Z], [L / 2, back - 0.12, Z], 1.1, 0x59666e, 2);
  const run = Math.max(0.9, Z * 2);
  const flight = Math.min(W - 0.5, 3);
  for (const s of [-1, 1]) {
    const q = p.at((s * L) / 2, 0, s > 0 ? 90 : 270);
    steps(q.at(0, 0), flight, Z, 0.35);
    for (const u of [-flight / 2, flight / 2]) railing(q, [u, -0.05, Z], [u, -run - 0.35, 0.1], 1, 0x59666e, 1.2);
    if (W - flight > 0.8) railing(p, [(s * L) / 2, front + flight / 2 + W / 2 + 0.05, Z], [(s * L) / 2, back - 0.12, Z], 1.1, 0x59666e, 1);
  }
  steps(p.at(0, back, 180).at(0, 0), 2.6, Z, 0.3);

  const boards = clamp(Math.round(L / 55), 1, 8);
  const taken: number[] = [];
  if (o.sign) for (let i = 0; i < boards; i++) {
    const x = ((i + 0.5) / boards - 0.5) * (L - 6);
    const shift = v !== 'bare' && Math.abs(x) < 4 ? 0 : x;
    if (v === 'bare' || Math.abs(x) >= 4) { nameBoard(p, shift, back - 0.45, Z, o.sign); taken.push(shift); }
  }

  const sl = v === 'canopy' ? clamp(L * 0.45, 12, 180) : v === 'pavilion' ? clamp(L * 0.13, 9, 30) : 0;
  if (sl > 0) {
    const y0 = back - Math.min(3, W - 1.4);
    shelter(p, 0, y0, back - 0.15, Z, sl);
    for (let x = -sl / 2 + 2; x <= sl / 2 - 2; x += 4.5) { bench(p.at(x, back - 0.9, 0, Z)); }
    urn(p, -sl / 2 + 0.5, back - 0.7, Z);
    if (o.sign) {
      // название на кромке навеса, обращённой к пути
      const w = signWidth(o.sign, 0.62, sl - 0.6);
      p.box(0, y0 - 0.46, Z + 3.2, w + 0.3, 0.07, 0.8, 0x1f4a7a, 'solid', 0, true);
      p.sign(0, y0 - 0.5, Z + 3.6, w, 0.62, o.sign, '#ffffff');
    }
  }
  if (v === 'pavilion') {
    const bl = 4.6; const bd = Math.min(2.6, W - 1.7); const x = sl / 2 + bl / 2 + 1;
    const y = back - bd / 2 - 0.15;
    p.box(x, y, Z, bl, bd, 2.75, 0xe9e9e2, 'panel', 1.5);
    p.box(x, y, Z + 2.75, bl + 0.5, bd + 0.5, 0.16, 0x54707f, 'solid', 0, true);
    const q = p.at(x, y - bd / 2, 0, Z);
    panel(q, -bl / 2 + 0.35, -bl / 2 + 1.45, 0.02, 2.25, 0.02, 0x57656d);
    glazing(q, -0.45, bl / 2 - 0.35, 1.05, 2.05, 0.03, 0.9, 'plasticA');
    slab(q, -0.5, bl / 2 - 0.3, 0.95, 1.05, 0.2, 0x57656d);
    q.sign(0.75, -0.03, 2.45, 2.2, 0.38, 'КАССА', '#ffffff', '#b2362c');
  }
  // лавки, урны и фонари вдоль всей платформы
  const lamps = clamp(Math.round(L / 20), 2, 40);
  for (let i = 0; i < lamps; i++) stationLamp(p, ((i + 0.5) / lamps - 0.5) * (L - 3), back - 0.3, Z);
  for (let x = -L / 2 + 12; x < L / 2 - 8; x += 22) {
    if (Math.abs(x) < sl / 2 + 8 || taken.some((t) => Math.abs(t - x) < 6.5)) continue;
    bench(p.at(x, back - 0.75, 0, Z));
    urn(p, x + 1.5, back - 0.6, Z);
  }
  // пешеходный настил от центрального схода
  p.quad([-1.4, back, 0.07], [1.4, back, 0.07], [1.4, back + 3.2, 0.07], [-1.4, back + 3.2, 0.07], 0x9d9a90, 'concrete');
}

function ground(p: Pen, L: number, W: number, z: number, color: number): void {
  p.quad([-L / 2, -W / 2, z], [L / 2, -W / 2, z], [L / 2, W / 2, z], [-L / 2, W / 2, z], color, 'gravel', { u0: 0, v0: 0, u1: L / 4, v1: W / 4 });
}

// ---------------------------------------------------------------- автобусная остановка

/** Синий дорожный знак «остановка» с силуэтом автобуса. */
function busSign(p: Pen, x: number, y: number): void {
  p.cylinder(x, y, 0, 0.045, 2.9, STEEL, 8);
  p.box(x, y, 2.3, 0.72, 0.06, 0.72, 0x1e63b0, 'solid', 0, true);
  for (const s of [-1, 1]) {
    const yy = y + s * 0.036;
    p.box(x, yy, 2.36, 0.6, 0.008, 0.6, 0xf2f4f4);
    p.box(x, yy + s * 0.006, 2.5, 0.46, 0.008, 0.32, DARK);
    p.box(x, yy + s * 0.012, 2.66, 0.38, 0.008, 0.11, 0xf2f4f4);
    for (const k of [-0.14, 0.14]) p.box(x + k, yy + s * 0.006, 2.44, 0.09, 0.008, 0.08, DARK);
  }
}

export function busStop(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant === 'soviet' || o.variant === 'modern' ? o.variant : 'arch';
  p.quad([-L / 2 - 1.3, -W / 2 - 0.6, 0.07], [L / 2 + 1.3, -W / 2 - 0.6, 0.07], [L / 2 + 1.3, W / 2 + 0.25, 0.07], [-L / 2 - 1.3, W / 2 + 0.25, 0.07], 0xaaa69c, 'tile', { u0: 0, v0: 0, u1: (L + 2.6) / 2.5, v1: (W + 0.85) / 2.5 });
  const back = W / 2 - 0.12;
  const bays = Math.max(2, Math.round(L / 1.8));

  if (v === 'soviet') {
    const color = colorOr(o.color, 0x3f7d86);
    p.box(0, back, 0.07, L, 0.24, H - 0.3, 0xd5cfbf, 'plaster', 5);
    for (const s of [-1, 1]) p.box(s * (L / 2 - 0.11), 0.12, 0.07, 0.22, W - 0.45, H - 0.3, 0xd5cfbf, 'plaster', 5);
    // мозаичный пояс
    const r = rng(o.seed + 3);
    for (let x = -L / 2 + 0.3; x < L / 2 - 0.3; x += 0.22) for (let k = 0; k < 4; k++) {
      const wave = Math.floor(2 + 1.6 * Math.sin(x * 2.1));
      p.box(x + 0.11, back - 0.125, 0.95 + k * 0.22, 0.2, 0.02, 0.2, k === wave ? 0xe0b23a : shade(color, (r() - 0.5) * 0.35));
    }
    p.box(0, -0.05, H - 0.23, L + 0.5, W + 0.35, 0.28, 0xc6c1b3, 'concrete', 3, true);
    p.box(0, -W / 2 - 0.23, H - 0.2, L + 0.5, 0.05, 0.22, color);
    bench(p.at(0, back - 0.42, 0, 0.07));
    if (o.sign) p.sign(0, back - 0.14, 2.05, signWidth(o.sign, 0.34, L - 0.8), 0.34, o.sign, '#23323c', '#eee9da');
  } else if (v === 'modern') {
    const frame = 0x2f353a;
    const accent = colorOr(o.color, 0x2f6f9f);
    for (let i = 0; i <= bays; i++) p.box(-L / 2 + (L / bays) * i, back, 0.07, 0.09, 0.12, H - 0.18, frame);
    for (let i = 0; i < bays; i++) p.box(-L / 2 + (L / bays) * (i + 0.5), back, 0.35, L / bays - 0.12, 0.03, H - 0.85, 0x9fc0cd);
    p.box(-L / 2 + 0.02, 0.15, 0.35, 0.09, W * 0.62, H - 0.7, 0xdfe3e1);
    p.box(-L / 2 - 0.035, 0.15, 0.55, 0.02, W * 0.5, H - 1.15, 0x37678f);
    p.box(L / 2 - 0.02, 0.15, 0.35, 0.03, W * 0.6, H - 0.85, 0x9fc0cd);
    for (const x of [-L / 2, L / 2]) p.box(x, -W / 2 + 0.35, 0.07, 0.09, 0.09, H - 0.18, frame);
    p.box(0, -0.05, H - 0.12, L + 0.35, W + 0.3, 0.2, frame, 'solid', 0, true);
    p.box(0, -W / 2 - 0.2, H - 0.1, L + 0.35, 0.05, 0.16, accent);
    bench(p.at(0, back - 0.45, 0, 0.07), 0x9a7248);
    if (o.sign) p.sign(0, -W / 2 - 0.235, H - 0.02, signWidth(o.sign, 0.17, L - 0.4), 0.17, o.sign, '#ffffff');
  } else {
    // арочная крыша из синего профлиста на металлическом каркасе
    const color = colorOr(o.color, 0x2a62b8);
    const frame = 0x4a545c;
    const eave = H - 0.45;
    const n = 12;
    const yf = -W / 2 - 0.15; const yb = W / 2 + 0.1;
    const at = (i: number): [number, number] => {
      const t = i / n;
      return [yf + (yb - yf) * t, eave + 0.55 * Math.sin(Math.PI * (0.12 + t * 0.82)) - 0.45 * t * t];
    };
    const half = L / 2 + 0.25;
    for (let i = 0; i < n; i++) {
      const [ya, za] = at(i); const [yc, zc] = at(i + 1);
      p.quad([-half, ya, za], [half, ya, za], [half, yc, zc], [-half, yc, zc], shade(color, i % 2 ? 0.07 : -0.03), 'roofSheet', { u0: 0, v0: i / 6, u1: L / 0.9, v1: (i + 1) / 6 });
      for (let k = 0; k <= bays; k++) {
        const x = -half + 0.05 + ((half * 2 - 0.1) / bays) * k;
        p.beam([x, ya, za - 0.05], [x, yc, zc - 0.05], 0.08, frame);
      }
    }
    for (const i of [0, n]) { const [y, z] = at(i); p.beam([-half, y, z], [half, y, z], 0.1, shade(color, -0.2)); }
    for (let k = 0; k <= bays; k++) {
      const x = -L / 2 + (L / bays) * k;
      p.box(x, back, 0.07, 0.09, 0.09, eave - 0.12, frame);
      if (k < bays) {
        p.box(x + L / bays / 2, back, 0.55, L / bays - 0.14, 0.025, eave - 0.95, 0xc3d3d6);
        p.beam([x, back, 0.52], [x + L / bays, back, 0.52], 0.06, frame);
      }
    }
    p.beam([-L / 2, back, eave - 0.37], [L / 2, back, eave - 0.37], 0.07, frame);
    // боковина с матовым стеклом и передние стойки
    p.box(-L / 2, 0.22, 0.55, 0.025, W * 0.62, eave - 0.95, 0xc3d3d6);
    for (const z of [0.52, eave - 0.37]) p.beam([-L / 2, -W * 0.09, z], [-L / 2, back, z], 0.06, frame);
    p.box(-L / 2, -W * 0.09, 0.07, 0.08, 0.08, eave + 0.05, frame);
    p.box(L / 2, -W * 0.09, 0.07, 0.08, 0.08, eave + 0.05, frame);
    // длинная деревянная лавка
    const bl = L - 0.5;
    for (let i = 0; i < 4; i++) p.box(0, back - 0.62 + i * 0.13, 0.5, bl, 0.11, 0.05, shade(0xa9763f, (i % 2) * 0.08));
    for (let i = 0; i < 2; i++) p.box(0, back - 0.09, 0.72 + i * 0.17, bl, 0.04, 0.12, 0xa9763f);
    for (let k = 0; k <= bays; k++) p.box(-bl / 2 + (bl / bays) * k, back - 0.42, 0.07, 0.07, 0.4, 0.43, frame);
    if (o.sign) {
      // жёлтая табличка с названием и расписанием
      const w = signWidth(o.sign, 0.24, Math.min(2.6, L - 1));
      const x = L / 2 - w / 2 - 0.25;
      p.box(x, back - 0.05, 1.25, w + 0.12, 0.03, 0.78, 0xf0c932, 'solid', 0, true);
      p.sign(x, back - 0.07, 1.85, w, 0.24, o.sign, '#17191a');
      p.sign(x, back - 0.07, 1.53, w, 0.17, 'АВТОБУС 7 · 12 · 45', '#17191a');
      p.sign(x, back - 0.07, 1.34, w, 0.14, '06:00 — 23:30', '#17191a');
    }
  }
  urn(p, -L / 2 - 0.55, -W * 0.12, 0.07);
  busSign(p, L / 2 + 0.85, -W / 2 - 0.25);
  p.shadow(0, 0.1, L / 2 + 0.3, W / 2 + 0.2, 0.078);
}

// ---------------------------------------------------------------- дворовая помойка

const BAGS = [0x23262a, 0x23262a, 0x2c3f57, 0xd9d8d1, 0x5a7350, 0xb9a074];

/** Мешок с мусором: неровный низкий купол с завязкой. */
function bag(p: Pen, x: number, y: number, z: number, radius: number, color: number, r: () => number): void {
  const sides = 8;
  const k = Array.from({ length: sides }, () => 0.75 + r() * 0.45);
  const ring = (i: number, scale: number, h: number): P3 => {
    const a = (i / sides) * Math.PI * 2; const rr = radius * scale * k[i % sides];
    return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + radius * h];
  };
  const levels: Array<[number, number]> = [[0.8, 0], [1, 0.45], [0.7, 1.05], [0.15, 1.3]];
  for (let l = 0; l + 1 < levels.length; l++) for (let i = 0; i < sides; i++) {
    p.quad(ring(i, ...levels[l]), ring(i + 1, ...levels[l]), ring(i + 1, ...levels[l + 1]), ring(i, ...levels[l + 1]), shade(color, (i % 3) * 0.06 - 0.06 + l * 0.04));
  }
  p.cone(x, y, z + radius * 1.27, radius * 0.17, radius * 0.4, shade(color, 0.1), 6);
}

function cardboard(p: Pen, x: number, y: number, z: number, r: () => number): void {
  const q = p.at(x, y, r() * 360, z);
  const color = shade(0xb08a57, (r() - 0.5) * 0.2);
  if (r() < 0.55) {
    const w = 0.35 + r() * 0.4; const d = 0.3 + r() * 0.3;
    q.box(0, 0, 0, w, d, 0.2 + r() * 0.3, color);
    q.box(0, 0, 0.001, w + 0.02, 0.06, 0.2, shade(color, -0.2));
  } else {
    // сложенный лист, прислонённый к стенке
    q.quad([-0.5, -0.2, 0.02], [0.5, -0.2, 0.02], [0.5, 0.15, 0.55], [-0.5, 0.15, 0.55], color);
  }
}

function litter(p: Pen, L: number, W: number, count: number, r: () => number): void {
  const colors = [0xe8e6df, 0xc9cdd0, 0x3f6e9a, 0xb8452f, 0xd2b24a, 0x4f7d4a, 0xa98a62, 0x2c2f31];
  for (let i = 0; i < count; i++) {
    const x = (r() - 0.5) * L; const y = (r() - 0.5) * W;
    const s = 0.05 + r() * 0.13; const a = r() * 6.28;
    const z = 0.092 + (i % 20) * 0.0004;
    p.tri([x + Math.cos(a) * s, y + Math.sin(a) * s, z], [x + Math.cos(a + 2.2) * s, y + Math.sin(a + 2.2) * s, z], [x + Math.cos(a + 4.1) * s * 0.7, y + Math.sin(a + 4.1) * s * 0.7, z], colors[Math.floor(r() * colors.length)]);
  }
}

/** Металлический бак: расширяющийся кверху короб с рёбрами и отбортовкой. */
function metalBin(p: Pen, color: number, mess: number, r: () => number): void {
  const b: P3[] = [[-0.58, -0.38, 0.16], [0.58, -0.38, 0.16], [0.58, 0.38, 0.16], [-0.58, 0.38, 0.16]];
  const t: P3[] = [[-0.72, -0.52, 1.22], [0.72, -0.52, 1.22], [0.72, 0.52, 1.22], [-0.72, 0.52, 1.22]];
  for (let i = 0; i < 4; i++) p.quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], shade(color, i % 2 ? -0.12 : 0), 'metal', { u0: 0, v0: 0, u1: 0.9, v1: 0.3 });
  for (let i = 0; i < 4; i++) p.beam(t[i], t[(i + 1) % 4], 0.09, shade(color, -0.2));
  for (const x of [-0.36, 0, 0.36]) p.beam([x, -0.4, 0.2], [x * 1.22, -0.535, 1.18], 0.05, shade(color, 0.14));
  for (const x of [-0.5, 0.5]) for (const y of [-0.3, 0.3]) p.box(x, y, 0.02, 0.1, 0.1, 0.16, DARK);
  p.quad([-0.68, -0.48, 1.0], [0.68, -0.48, 1.0], [0.68, 0.48, 1.0], [-0.68, 0.48, 1.0], 0x232826);
  const n = Math.round(1 + mess * 7);
  for (let i = 0; i < n; i++) bag(p, (r() - 0.5) * 1, (r() - 0.5) * 0.6, 0.98 + r() * 0.12 * mess, 0.18 + r() * 0.14, BAGS[Math.floor(r() * BAGS.length)], r);
  if (r() < mess * 0.6) cardboard(p, (r() - 0.5) * 0.6, 0, 1.22, r);
}

/** Пластиковый евроконтейнер на 1100 л. */
function euroBin(p: Pen, mess: number, r: () => number): void {
  const color = r() < 0.82 ? 0x2f7a4b : 0x3a6ea5;
  const b: P3[] = [[-0.6, -0.45, 0.3], [0.6, -0.45, 0.3], [0.6, 0.45, 0.3], [-0.6, 0.45, 0.3]];
  const t: P3[] = [[-0.68, -0.54, 1.22], [0.68, -0.54, 1.22], [0.68, 0.54, 1.22], [-0.68, 0.54, 1.22]];
  for (let i = 0; i < 4; i++) p.quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i], shade(color, i % 2 ? -0.1 : 0.02));
  p.quad(b[0], b[3], b[2], b[1], shade(color, -0.3));
  for (let i = 0; i < 4; i++) p.beam(t[i], t[(i + 1) % 4], 0.1, shade(color, -0.16));
  p.box(0, -0.54, 0.98, 1.1, 0.06, 0.1, shade(color, -0.2));
  for (const x of [-0.48, 0.48]) for (const y of [-0.34, 0.34]) {
    p.tube([x - 0.05, y, 0.12], [x + 0.05, y, 0.12], 0.12, 0.12, 0x17191a, 10, true);
    p.box(x, y, 0.2, 0.14, 0.14, 0.12, 0x6a7074);
  }
  const full = r() < 0.35 + mess * 0.65;
  if (full) {
    for (let i = 0; i < Math.round(2 + mess * 7); i++) bag(p, (r() - 0.5) * 0.95, (r() - 0.5) * 0.7, 1.05 + r() * 0.15 * mess, 0.2 + r() * 0.13, BAGS[Math.floor(r() * BAGS.length)], r);
    // крышка откинута назад
    p.quad([-0.68, 0.56, 1.22], [0.68, 0.56, 1.22], [0.68, 0.86, 0.55], [-0.68, 0.86, 0.55], shade(color, -0.06));
  } else {
    p.quad([-0.7, -0.56, 1.25], [0.7, -0.56, 1.25], [0.7, 0, 1.38], [-0.7, 0, 1.38], shade(color, 0.07));
    p.quad([-0.7, 0, 1.38], [0.7, 0, 1.38], [0.7, 0.56, 1.25], [-0.7, 0.56, 1.25], shade(color, -0.02));
    for (const x of [-0.7, 0.7]) p.tri([x, -0.56, 1.25], [x, 0.56, 1.25], [x, 0, 1.38], shade(color, -0.1));
  }
}

export function trash(p: Pen, o: FeatureObject): void {
  if (o.variant === 'site') { trashArea(p, o); return; }
  const L = o.length; const W = o.width; const H = o.height;
  const euro = o.variant === 'euro';
  const mess = o.density;
  const r = rng(o.seed + 17);
  p.quad([-L / 2 - 0.5, -W / 2 - 0.5, 0.062], [L / 2 + 0.5, -W / 2 - 0.5, 0.062], [L / 2 + 0.5, W / 2 + 0.2, 0.062], [-L / 2 - 0.5, W / 2 + 0.2, 0.062], 0x6e6e6a, 'asphalt', { u0: 0, v0: 0, u1: L / 4, v1: W / 4 });
  const cage = !euro && L >= 6 ? clamp(L * 0.28, 2.2, 5) : 0;
  const avail = L - cage - 0.3;
  const n = clamp(Math.floor(avail / 1.62), 1, 16);
  const step = avail / n;
  const binY = W / 2 - 1.05;

  if (!euro) {
    // слева — серая бетонная стена, остальное — зелёное ограждение из профлиста
    const split = -L / 2 + L * 0.38;
    p.box((-L / 2 + split) / 2, W / 2 - 0.1, 0.06, split + L / 2, 0.2, H, 0x9b9b94, 'concrete', 2);
    p.box((split + L / 2) / 2, W / 2 - 0.1, 0.06, L / 2 - split, 0.1, H, 0x3f6b50, 'metal', 1.2);
    for (let x = split; x <= L / 2 + 0.01; x += Math.max(1.5, (L / 2 - split) / Math.max(1, Math.round((L / 2 - split) / 2)))) p.box(x, W / 2 - 0.18, 0.06, 0.09, 0.09, H + 0.08, 0x2f4f3d);
    p.box(-L / 2 + 0.07, 0.2, 0.06, 0.14, W - 0.6, H * 0.85, 0x9b9b94, 'concrete', 2);
    p.box(L / 2 - 0.05, 0.2, 0.06, 0.1, W - 0.6, H * 0.85, 0x3f6b50, 'metal', 1.2);
  }
  for (let i = 0; i < n; i++) {
    const q = p.at(-L / 2 + 0.15 + step * (i + 0.5), binY + (r() - 0.5) * 0.18, (r() - 0.5) * 9, 0.04);
    if (euro) euroBin(q, mess, r); else metalBin(q, shade(0x2f5a41, (r() - 0.5) * 0.16), mess, r);
    p.shadow(-L / 2 + 0.15 + step * (i + 0.5), binY, 0.85, 0.7, 0.07);
  }
  if (cage > 0) {
    // сетчатый отсек для крупного мусора
    const x0 = L / 2 - cage; const x1 = L / 2 - 0.15; const y0 = -W / 2 + 0.7; const y1 = W / 2 - 0.25; const hh = H * 0.82;
    for (const [a, b] of [[[x0, y0], [x0, y1]], [[x1, y0], [x1, y1]], [[x0, y0], [x0 + (x1 - x0) * 0.35, y0]]] as const) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      p.quad([a[0], a[1], 0.15], [b[0], b[1], 0.15], [b[0], b[1], hh], [a[0], a[1], hh], 0x6f8f7a, 'chainlink', { u0: 0, v0: 0, u1: len / 0.45, v1: hh / 0.45 });
      for (const z of [0.15, hh]) p.beam([a[0], a[1], z], [b[0], b[1], z], 0.07, 0x2f5a41);
      for (const c of [a, b]) p.beam([c[0], c[1], 0], [c[0], c[1], hh + 0.05], 0.09, 0x2f5a41);
    }
    const cx = (x0 + x1) / 2;
    // старый диван, доски, коробки
    p.box(cx, 0.35, 0.08, Math.min(1.9, cage - 0.6), 0.85, 0.42, 0x7a5a52);
    p.box(cx, 0.7, 0.5, Math.min(1.9, cage - 0.6), 0.2, 0.55, 0x6b4d46);
    for (let i = 0; i < 6; i++) p.beam([cx - 0.8 + r() * 1.6, -0.5 + r() * 0.5, 0.1], [cx - 0.9 + r() * 1.8, 0.2 + r() * 0.7, 0.5 + r() * 1], 0.09, shade(0x96734a, (r() - 0.5) * 0.3));
    for (let i = 0; i < 4; i++) cardboard(p, cx + (r() - 0.5) * (cage - 1), (r() - 0.5) * (W - 1.8), 0.08, r);
  }
  const piles = Math.round(mess * n * 3);
  for (let i = 0; i < piles; i++) bag(p, -L / 2 + 0.3 + r() * avail, binY - 0.65 - r() * 0.7 * (0.4 + mess), 0.06, 0.17 + r() * 0.15, BAGS[Math.floor(r() * BAGS.length)], r);
  for (let i = 0; i < Math.round(1 + mess * n * 0.9); i++) cardboard(p, -L / 2 + 0.4 + r() * avail, binY - 0.7 - r() * (W - 1.7) * 0.6, 0.075, r);
  litter(p, L + 0.8, W + 0.4, Math.min(700, Math.round(mess * L * 14)), r);
}

// ---------------------------------------------------------------- гаражи

type GarageKind = 'brick' | 'metal' | 'rusty';
const GATE_PAINT = [0x4f6b55, 0x6d4638, 0x566b82, 0x75797c, 0x87724a, 0x7d4a3a];
const METAL_PAINT = [0x7d868a, 0x6d8272, 0x7b8798, 0x93897a];

/** Один гараж: ворота смотрят в −Y. */
function garageBox(p: Pen, w: number, d: number, h: number, kind: GarageKind, color: number | null, r: () => number, number?: number): void {
  const brick = kind === 'brick';
  const wall = color ?? (brick ? shade(0x9b5a45, (r() - 0.5) * 0.18) : kind === 'rusty' ? [0x9a8a7c, 0x8a7a6c, 0x7f8480, 0x948070][Math.floor(r() * 4)] : METAL_PAINT[Math.floor(r() * METAL_PAINT.length)]);
  const key = brick ? 'brick' : kind === 'rusty' ? 'rust' : 'metal';
  const tile = brick ? 2 : kind === 'rusty' ? 3.4 : 2.4;
  const drop = brick ? 0 : 0.14;
  p.box(0, 0.05, 0, w - 0.04, d - 0.1, h - drop, wall, key, tile);
  if (brick) {
    p.box(0, 0, h, w + 0.06, d + 0.2, 0.14, shade(0x55524e, (r() - 0.5) * 0.3), 'roofFlat', 3);
    for (const s of [-1, 1]) p.box((s * (w - 0.24)) / 2, -d / 2 + 0.04, 0, 0.24, 0.1, h, shade(wall, -0.1), 'brick', 2);
  } else {
    // односкатная крыша из листа с загнутым краем
    const roofColor = kind === 'rusty' ? 0x8d7260 : shade(wall, -0.22);
    p.quad([-w / 2 - 0.06, -d / 2 - 0.15, h + 0.1], [w / 2 + 0.06, -d / 2 - 0.15, h + 0.1], [w / 2 + 0.06, d / 2 + 0.05, h - 0.14], [-w / 2 - 0.06, d / 2 + 0.05, h - 0.14], roofColor, kind === 'rusty' ? 'rust' : 'roofSheet', { u0: 0, v0: 0, u1: w / 2.2, v1: d / 2.2 });
    p.quad([-w / 2, -d / 2, h - drop], [w / 2, -d / 2, h - drop], [w / 2, -d / 2, h + 0.08], [-w / 2, -d / 2, h + 0.08], wall, key);
    for (const s of [-1, 1]) p.tri([(s * w) / 2, -d / 2, h - drop], [(s * w) / 2, d / 2, h - drop], [(s * w) / 2, -d / 2, h + 0.08], wall, key);
  }
  const dw = Math.min(w - 0.4, 2.9); const dh = h - (brick ? 0.45 : 0.3);
  const gate = kind === 'rusty' ? [0x8d6f58, 0x75564a, 0x6e7266, 0x93785e][Math.floor(r() * 4)] : brick || color === null ? GATE_PAINT[Math.floor(r() * GATE_PAINT.length)] : shade(wall, -0.18);
  const gk = kind === 'rusty' ? 'rust' : 'solid';
  const y = -d / 2;
  for (const s of [-1, 1]) {
    const lift = (r() - 0.5) * 0.03;
    p.box((s * dw) / 4, y + 0.01, 0.05 + lift, dw / 2 - 0.035, 0.08, dh, shade(gate, s * 0.04), gk, 1.7);
    for (const z of [0.38, dh - 0.35]) p.box(s * (dw / 2 - 0.24), y - 0.045, z, 0.44, 0.03, 0.08, 0x2e2c2a);
    for (const z of [0.14, dh - 0.12]) p.box((s * dw) / 4, y - 0.04, z, dw / 2 - 0.12, 0.02, 0.05, shade(gate, -0.25));
  }
  p.box(0.13, y - 0.05, dh * 0.47, 0.15, 0.05, 0.2, 0x45484a);
  p.box(0, y - 0.01, dh + 0.07, dw + 0.22, 0.09, 0.12, brick ? 0xb7b2a6 : 0x4a4542);
  for (const s of [-1, 1]) p.box(s * (dw / 2 + 0.06), y - 0.005, 0, 0.08, 0.08, dh + 0.08, 0x4a4542);
  p.quad([-dw / 2, y - 0.6, 0.075], [dw / 2, y - 0.6, 0.075], [dw / 2, y, 0.095], [-dw / 2, y, 0.095], 0x8d8a80, 'concrete');
  if (number !== undefined) p.sign(-dw / 4, y - 0.075, dh * 0.72, 0.6, 0.36, String(number), '#e8e5d8');
}

export function garage(p: Pen, o: FeatureObject): void {
  const kind: GarageKind = o.variant === 'brick' || o.variant === 'metal' ? o.variant : 'rusty';
  const r = rng(o.seed + 5);
  garageBox(p, o.length, o.width, o.height, kind, o.color ? hexColor(o.color) : null, r);
  p.shadow(0, 0, o.length / 2 + 0.4, o.width / 2 + 0.5);
}

function pickKind(variant: string, r: () => number): GarageKind {
  if (variant === 'brick' || variant === 'metal' || variant === 'rusty') return variant;
  const v = r();
  return v < 0.4 ? 'brick' : v < 0.65 ? 'metal' : 'rusty';
}

/** Ряд боксов длиной length, воротами в −Y пера. */
function boxes(p: Pen, length: number, d: number, h: number, variant: string, r: () => number, first: number, numbered: boolean): number {
  const n = repeats(length, 3.5);
  const step = length / n;
  const mixed = variant === 'mixed';
  for (let g = 0; g < n; g++) {
    const kind = pickKind(variant, r);
    const hh = h + (r() - 0.5) * (mixed ? 0.5 : 0.18);
    const depth = d - (mixed ? r() * 0.5 : 0);
    // номера — только на первых боксах: каждая надпись рисуется отдельно, сотни номеров тормозили бы телефон
    garageBox(p.at(((g + 0.5) / n - 0.5) * length, (d - depth) / 2), step - (mixed ? 0.04 : 0), depth, hh, kind, null, r, numbered && first + g <= 40 ? first + g : undefined);
  }
  return first + n;
}

export function garageRow(p: Pen, o: FeatureObject): void {
  boxes(p, o.length, o.width, o.height, o.variant || 'brick', rng(o.seed + 9), 1, false);
  p.shadow(0, 0, o.length / 2 + 0.4, o.width / 2 + 0.5);
}

export function garageCoop(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed + 21);
  p.quad([-L / 2, -W / 2, 0.055], [L / 2, -W / 2, 0.055], [L / 2, W / 2, 0.055], [-L / 2, W / 2, 0.055], 0x847b68, 'gravel', { u0: 0, v0: 0, u1: L / 5, v1: W / 5 });
  const depth = 6; const pass = 7;
  const lane = clamp(L * 0.14, 4.5, 7);
  const rowLen = L - lane - 2;
  const cx = -L / 2 + lane + 0.6 + rowLen / 2;
  const pairs = Math.max(0, Math.floor((W - 3) / (depth * 2 + pass + 0.4)));
  let number = 1;
  if (pairs === 0) {
    number = boxes(p.at(cx, W / 2 - 1 - depth / 2), rowLen, depth, H, o.variant, r, number, true);
  } else {
    const block = depth * 2 + pass;
    const spare = (W - 3 - pairs * block) / pairs;
    for (let i = 0; i < pairs; i++) {
      const top = W / 2 - 1 - i * (block + spare);
      // дальний ряд смотрит в проезд на −Y, ближний — на +Y
      number = boxes(p.at(cx, top - depth / 2), rowLen, depth, H, o.variant, r, number, true);
      number = boxes(p.at(cx, top - depth - pass - depth / 2, 180), rowLen, depth, H, o.variant, r, number, true);
      for (let k = 0; k < Math.floor(rowLen / 18); k++) {
        const x = cx - rowLen / 2 + 8 + k * 18 + r() * 5;
        p.disc(x, top - depth - pass / 2 + (r() - 0.5) * 2, 0.068, 0.8 + r() * 1.2, 0x5f5747, 9, 'soil', 4);
      }
    }
  }
  // ограда из бетонных плит, ворота и будка сторожа
  const fence = (x0: number, y0: number, x1: number, y1: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) return;
    const n = Math.max(1, Math.round(len / 3));
    const q = p.at((x0 + x1) / 2, (y0 + y1) / 2, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (len / n) * (i + 0.5);
      q.box(u, 0, 0.12, len / n - 0.06, 0.14, 1.9, shade(0xa6a39a, (r() - 0.5) * 0.12), 'concrete', 2);
      q.box(u + len / n / 2, 0, 0, 0.22, 0.24, 2.1, 0x8f8c83);
    }
  };
  const gateX = -L / 2 + 0.6 + lane / 2;
  const gw = lane - 0.6;
  const y = -W / 2;
  fence(-L / 2, y, gateX - gw / 2, y);
  fence(gateX + gw / 2, y, L / 2, y);
  fence(L / 2, y, L / 2, W / 2);
  fence(L / 2, W / 2, -L / 2, W / 2);
  fence(-L / 2, W / 2, -L / 2, y);
  for (const s of [-1, 1]) p.box(gateX + (s * gw) / 2, y, 0, 0.4, 0.4, 3.9, 0x6d5a4a, 'brick', 2);
  // одна створка закрыта, другая открыта внутрь
  p.box(gateX - gw / 4, y, 0.15, gw / 2 - 0.1, 0.07, 1.9, 0x7a6a5c, 'rust', 1.8);
  p.box(gateX + gw / 2 - 0.1, y + gw / 4, 0.15, 0.07, gw / 2 - 0.1, 1.9, 0x7a6a5c, 'rust', 1.8);
  if (o.sign) {
    const w = signWidth(o.sign, 0.7, Math.max(gw + 2.6, 5));
    p.box(gateX, y, 3.1, w + 0.3, 0.14, 0.95, 0x2b4d6e, 'solid', 0, true);
    p.sign(gateX, y - 0.085, 3.575, w, 0.7, o.sign, '#ffffff');
  }
  const hx = gateX + gw / 2 + 2;
  if (hx + 1.5 < L / 2 && pairs > 0) {
    const free = W - 2 - pairs * (depth * 2 + pass);
    if (free >= 3.2) {
      p.box(hx, y + 1.7, 0, 2.6, 2.4, 2.4, 0xb9b09a, 'panel', 1.5);
      p.box(hx, y + 1.7, 2.4, 3, 2.8, 0.15, 0x57504a);
      glazing(p.at(hx, y + 0.5), -0.9, 0.9, 1.05, 2, 0.03, 0.9, 'oldB');
      p.sign(hx, y + 0.46, 2.22, 1.6, 0.26, 'СТОРОЖ', '#ffffff', '#7d3a2c');
    }
  }
}
