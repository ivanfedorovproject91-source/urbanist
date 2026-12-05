/**
 * Колесо обозрения парка Припяти и Чернобыльская АЭС.
 * Колесо: два диска из обода, внутреннего кольца и спиц на А-образных опорах, кабинки висят на осях между дисками,
 * число кабинок растёт с диаметром. АЭС: машинный зал, деаэраторная этажерка, реакторный блок (в «Укрытии», станционный
 * или под аркой), галерея на опорах, трубопроводы, ёмкости и вентиляционная труба в красно-белую полоску на решётчатой опоре.
 */
import type { FeatureObject } from '@/types/objects';
import { shade, type P3 } from '../facade/MeshBuilder';
import { face, panel, railing, slab } from './arch';
import { rng, type Pen } from './kit';
import { clamp, colorOr, decayOf, deck, grove, pad, SOOT, sapling, vent } from './ruin';

// ------------------------------------------------------------------------------------------------ колесо обозрения

export function ferrisWheel(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 71);
  const D = clamp(Math.min(o.height, L - 4), 8, 90); const R = D / 2;
  const hz = R + 2.4;
  const metal = colorOr(o.color, decay === 0 ? 0xd9d6cb : decay === 1 ? 0xa05d3a : 0x86472c);
  const cabinColor = colorOr(o.accent, decay === 0 ? 0xf2c230 : decay === 1 ? 0xe0b524 : 0xcfa519);
  const wire = decay === 0 ? 0x8d949a : 0x4c5156;
  pad(p, L, W, decay, rand, 4);

  const pw = clamp(R * 0.13, 1.6, 3.4);                       // расстояние между дисками
  const n = clamp(Math.round(D * 0.62), 8, 24);
  const phase = ((o.seed % 360) * Math.PI) / 180;
  const pt = (a: number, r: number, y: number): P3 => [Math.cos(a) * r, y, hz + Math.sin(a) * r];

  // ось и А-образные опоры
  p.tube([0, -pw / 2 - 1.4, hz], [0, pw / 2 + 1.4, hz], 0.4, 0.4, shade(metal, -0.15), 10, true);
  for (const s of [-1, 1]) {
    const y = s * (pw / 2 + 1.1);
    for (const x of [-R * 0.62, R * 0.62]) {
      p.beam([x, s * (pw / 2 + 2.6), 0], [0, y, hz], 0.55, metal);
      p.beam([x, s * (pw / 2 + 2.6), 0], [x * 1.15, s * (pw / 2 + 2.6), 0.05], 0.7, 0x77746c);
    }
    const bz = hz * 0.35; const bx = R * 0.62 * (1 - bz / hz);
    p.beam([-bx, s * (pw / 2 + 2.6 - (bz / hz) * 1.5), bz], [bx, s * (pw / 2 + 2.6 - (bz / hz) * 1.5), bz], 0.32, metal);
  }
  p.beam([0, -pw / 2 - 3.2, hz * 0.2], [0, pw / 2 + 3.2, hz * 0.2], 0.3, metal);

  // диски: наружный обод, внутреннее кольцо, спицы
  const seg = clamp(Math.round(R * 2.4), 24, 64);
  for (const s of [-1, 1]) {
    const y = (s * pw) / 2;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2; const b = ((i + 1) / seg) * Math.PI * 2;
      p.beam(pt(a, R, y), pt(b, R, y), 0.26, metal);
      p.beam(pt(a, R * 0.8, y), pt(b, R * 0.8, y), 0.16, metal);
    }
    for (let k = 0; k < n; k++) {
      const a = phase + (k / n) * Math.PI * 2;
      p.beam(pt(a, 0.5, y), pt(a, R * 0.8, y), 0.1, wire);
      p.beam(pt(a, R * 0.8, y), pt(a, R, y), 0.12, metal);
      p.beam(pt(a + Math.PI / n, 0.5, y), pt(a, R * 0.8, y), 0.07, wire);
    }
  }
  // кабинки на осях между дисками
  for (let k = 0; k < n; k++) {
    const a = phase + (k / n) * Math.PI * 2;
    const [x, , z] = pt(a, R, 0);
    p.beam([x, -pw / 2, z], [x, pw / 2, z], 0.16, metal);
    if (decay === 2 && rand() < 0.08) continue;                  // кабинка давно снята
    const cw = 1.9; const cd = Math.max(1.2, pw - 0.25); const zTop = z - 0.3; const zFloor = zTop - 1.7;
    const sway = decay === 2 ? (rand() - 0.5) * 0.12 : 0;
    p.box(x + sway, 0, zFloor, cw, cd, 0.12, shade(cabinColor, -0.25), 'metal', 1);
    p.box(x + sway, 0, zTop - 0.15, cw + 0.25, cd + 0.25, 0.16, cabinColor, 'metal', 1);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) p.beam([x + dx * (cw / 2 - 0.05), dy * (cd / 2 - 0.05), zFloor], [x + dx * (cw / 2 - 0.05), dy * (cd / 2 - 0.05), zTop - 0.15], 0.07, cabinColor);
    p.box(x + sway, 0, zFloor + 0.12, cw - 0.4, 0.4, 0.45, 0x3a3f42);
    p.beam([x, 0, z], [x, 0, zTop], 0.08, metal);
  }
  // оградка вокруг основания и будка оператора
  const fx = R * 0.8; const fy = pw / 2 + 3.6;
  const corners: P3[] = [[-fx, -fy, 0], [fx, -fy, 0], [fx, fy, 0], [-fx, fy, 0]];
  for (let i = 0; i < 4; i++) railing(p, corners[i], corners[(i + 1) % 4], 1.05, decay === 0 ? 0xc9c6bb : 0x5d4a3e, 2.4);
  const bx = Math.min(L / 2 - 2.2, fx + 3.4); const by = -W / 2 + 2.4;
  p.box(bx, by, 0, 2.6, 2.6, 2.7, decay === 0 ? 0xe6e3d8 : 0xb5b2a6, 'plaster', 2);
  p.box(bx, by, 2.7, 3.1, 3.1, 0.2, shade(metal, -0.3));
  const bf = p.at(bx, by);
  panel(bf, -0.4, 0.4, 0, 2.0, -1.31 + 1.3, SOOT);
  panel(bf, -1.0, -0.6, 1.0, 1.9, -1.31 + 1.3, 0x35454f);
  if (decay === 2) {
    for (let i = 0; i < 6; i++) sapling(p, (rand() - 0.5) * (L - 4), (rand() - 0.5) * (W - 4), 0, 1.5 + rand() * 3.5, rand);
  }
  grove(p, L, W, decay, rand, 14);
}

// ------------------------------------------------------------------------------------------------ ЧАЭС

/** Вентиляционная труба на решётчатой опоре: красно-белые пояса, площадки и раскосы. */
function ventStack(p: Pen, x: number, y: number, H: number, stripe: number): void {
  const r0 = clamp(H * 0.032, 2, 6.5); const r1 = r0 * 0.72;
  const base = H * 0.1; const bands = 7;
  const rAt = (z: number): number => (z < base ? r0 : r0 + ((r1 - r0) * (z - base)) / (H - base));
  p.cylinder(x, y, 0, r0, base, 0xe8e6e0, 16);
  for (let i = 0; i < bands; i++) {
    const z0 = base + ((H - base) * i) / bands; const z1 = base + ((H - base) * (i + 1)) / bands;
    p.tube([x, y, z0], [x, y, z1], rAt(z0), rAt(z1), i % 2 === 0 ? stripe : 0xeeece6, 16, false);
  }
  p.cylinder(x, y, H, r1 + 0.5, 0.5, 0x8a8f8f, 16);
  // решётчатая опора до 0.66 H: четыре ноги, пояса и раскосы
  const lat = H * 0.66; const sw0 = clamp(H * 0.05, 3.4, 13); const sw1 = sw0 * 0.45; const levels = 6;
  const half = (z: number): number => sw0 + ((sw1 - sw0) * z) / lat;
  const corner = (z: number, i: number): P3 => [x + (i & 1 ? 1 : -1) * half(z), y + (i & 2 ? 1 : -1) * half(z), z];
  for (let i = 0; i < 4; i++) p.beam(corner(0, i), corner(lat, i), clamp(H * 0.006, 0.4, 1), 0x9aa09f);
  for (let l = 0; l <= levels; l++) {
    const z = (lat * l) / levels;
    const ring = [0, 1, 3, 2];
    for (let k = 0; k < 4; k++) p.beam(corner(z, ring[k]), corner(z, ring[(k + 1) % 4]), 0.3, 0x9aa09f);
    if (l < levels) {
      const z2 = (lat * (l + 1)) / levels;
      for (let k = 0; k < 4; k++) p.beam(corner(z, ring[k]), corner(z2, ring[(k + 1) % 4]), 0.2, 0x9aa09f);
    }
    if (l > 0 && l % 2 === 0) p.cylinder(x, y, z, Math.min(half(z) * 0.9, rAt(z) + 1.6), 0.25, 0x7c8282, 16);
  }
}

export function npp(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const rand = rng(o.seed + 83);
  const kind = o.variant === 'plant' ? 'plant' : o.variant === 'arch' ? 'arch' : 'sarcophagus';
  const wall = colorOr(o.color, kind === 'plant' ? 0xc9ccc4 : 0xb2b4ac);
  const stripe = colorOr(o.accent, 0xc23a2c);
  const grey = kind === 'plant' ? shade(wall, -0.04) : 0x9b9c95;
  const hr = H * 0.42; const hd = H * 0.47; const ht = H * 0.2;
  pad(p, L, W, kind === 'plant' ? 0 : 1, rand, 8);

  // машинный зал: длинный низкий объём с рядом узких окон под карнизом
  const th = { cx: -0.26 * L, cy: 0.1 * W, lx: 0.48 * L, ly: 0.3 * W };
  p.box(th.cx, th.cy, 0, th.lx, th.ly, ht, wall, 'panel', 3);
  {
    const { q, len } = face(p.at(th.cx, th.cy), 'front', th.lx, th.ly);
    const n = clamp(Math.round(len / 14), 3, 40);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (len / n) * (i + 0.5);
      panel(q, u - 1.4, u + 1.4, ht * 0.62, ht * 0.62 + 1.3, 0.05, 0x3b4146);
    }
    for (let i = 0; i <= n; i++) slab(q, -len / 2 + (len / n) * i - 0.25, -len / 2 + (len / n) * i + 0.25, 0, ht, 0.4, shade(wall, -0.08), 'concrete', 3);
    slab(q, -len / 2, len / 2, ht * 0.48, ht * 0.5, 0.18, shade(wall, -0.2));
  }
  deck(p, th.cx, th.cy, th.lx, th.ly, ht, 0.6, shade(wall, -0.15), kind === 'plant' ? 0 : 1, rand);
  // деаэраторная этажерка со стальной лестничной клетью
  const de = { cx: 0, cy: 0.17 * W, lx: 0.1 * L, ly: 0.34 * W };
  p.box(de.cx, de.cy, 0, de.lx, de.ly, hd, wall, 'panel', 3);
  deck(p, de.cx, de.cy, de.lx, de.ly, hd, 0.5, shade(wall, -0.15), 1, rand);
  {
    const { q, len } = face(p.at(de.cx, de.cy), 'front', de.lx, de.ly);
    for (let z = 4; z < hd - 3; z += 4) slab(q, -len / 2 + 1, -len / 2 + 3.2, z, z + 0.25, 1.4, 0x7d8282, 'metal', 1);
    for (let z = 4; z < hd - 3; z += 8) panel(q, len / 2 - 4, len / 2 - 1.6, z, z + 2, 0.05, 0x3b4146);
  }
  // реакторный блок
  const re = { cx: 0.22 * L, cy: 0.05 * W, lx: 0.28 * L, ly: 0.46 * W };
  p.box(re.cx, re.cy, 0, re.lx, re.ly, hr, kind === 'plant' ? wall : grey, kind === 'plant' ? 'panel' : 'concrete', 3.2);
  if (kind === 'plant') {
    deck(p, re.cx, re.cy, re.lx, re.ly, hr, 0.6, shade(wall, -0.15), 0, rand);
    p.box(re.cx - re.lx * 0.15, re.cy, hr, re.lx * 0.45, re.ly * 0.55, hr * 0.14, wall, 'panel', 3);
  } else {
    // «Укрытие»: ступенчатая крыша из бетонных блоков и стальных балок
    deck(p, re.cx, re.cy, re.lx, re.ly, hr, 0.5, shade(grey, -0.12), 1, rand);
    p.box(re.cx - re.lx * 0.1, re.cy + re.ly * 0.08, hr, re.lx * 0.55, re.ly * 0.5, hr * 0.2, shade(grey, -0.03), 'concrete', 3.2);
    for (let i = 0; i < 7; i++) {
      const x = re.cx - re.lx / 2 + (re.lx / 7) * (i + 0.5);
      p.beam([x, re.cy - re.ly * 0.45, hr], [x, re.cy + re.ly * 0.4, hr + 1.4], 0.5, 0x6b6e70);
    }
  }
  {
    const { q, len } = face(p.at(re.cx, re.cy), 'front', re.lx, re.ly);
    for (let z = 6; z < hr - 4; z += 12) panel(q, -len / 2 + 2, len / 2 - 2, z, z + 0.4, 0.06, shade(grey, -0.25));
    // вертикальный стальной кожух
    panel(q, len / 2 - 6, len / 2 - 5.3, 3, hr - 3, 0.12, 0x9a3b2c);
  }
  // каскадная стена и наклонные кровельные листы справа
  const sh = { cx: 0.44 * L, cy: 0.08 * W, lx: 0.12 * L, ly: 0.46 * W };
  const shH = hr * 0.72;
  p.box(sh.cx, sh.cy, 0, sh.lx, sh.ly, shH * 0.72, kind === 'plant' ? wall : grey, 'concrete', 3.2);
  {
    const x0 = sh.cx - sh.lx / 2; const x1 = sh.cx + sh.lx / 2; const y0 = sh.cy - sh.ly / 2; const y1 = sh.cy + sh.ly / 2;
    p.quad([x0, y0, shH * 0.72], [x1, y0, shH * 0.72], [x1, y1, shH], [x0, y1, shH], 0x7c8286, 'roofSheet', { u0: 0, v0: 0, u1: sh.lx / 3, v1: sh.ly / 3 });
    p.quad([x0, y0, shH * 0.72 - 0.05], [x0, y1, shH - 0.05], [x1, y1, shH - 0.05], [x1, y0, shH * 0.72 - 0.05], 0x6a6f72, 'roofSheet');
    const { q, len } = face(p.at(sh.cx, sh.cy), 'front', sh.lx, sh.ly);
    const piers = clamp(Math.round(len / 4), 3, 30);
    for (let i = 0; i <= piers; i++) {
      const u = -len / 2 + (len / piers) * i;
      slab(q, u - 0.35, u + 0.35, 0, shH * 0.72, 0.6, shade(grey, -0.12), 'concrete', 2);
    }
  }
  if (kind === 'arch') {
    // новая арка: полуцилиндр из стальных рёбер поверх блока
    const ax0 = 0.03 * L; const ax1 = 0.49 * L; const ay0 = -0.3 * W; const ay1 = 0.3 * W; const ah = H * 0.72; const n = 30;
    const at = (i: number): [number, number] => {
      const t = i / n;
      return [ax0 + (ax1 - ax0) * t, 0.5 + ah * Math.sin(Math.PI * t) ** 0.8];
    };
    for (let i = 0; i < n; i++) {
      const [xa, za] = at(i); const [xb, zb] = at(i + 1);
      p.quad([xa, ay0, za], [xb, ay0, zb], [xb, ay1, zb], [xa, ay1, za], shade(0xcfd3d4, i % 2 ? 0.03 : -0.03), 'metal', { u0: 0, v0: i / 3, u1: (ay1 - ay0) / 4, v1: (i + 1) / 3 });
      p.beam([xa, ay0, za], [xb, ay0, zb], 0.5, 0x8c9396);
      p.beam([xa, ay1, za], [xb, ay1, zb], 0.5, 0x8c9396);
    }
  }
  // низкий корпус спереди, ёмкости и галерея на опорах
  p.box(0.05 * L, -0.12 * W, 0, 0.35 * L, 0.18 * W, hd * 0.32, wall, 'panel', 3);
  deck(p, 0.05 * L, -0.12 * W, 0.35 * L, 0.18 * W, hd * 0.32, 0.4, shade(wall, -0.15), 1, rand);
  vent(p, 0.1 * L, -0.12 * W, hd * 0.32, 2.2, 2.4);
  for (const x of [-0.31, -0.26]) {
    p.cylinder(x * L, -0.1 * W, 0, 4.1, 6, 0xb6b9b3, 18);
    p.disc(x * L, -0.1 * W, 6.05, 4.1, 0xc4553a, 18);
  }
  const gy = -0.42 * W; const gz = Math.max(5, H * 0.1);
  p.box(0, gy, gz, L * 0.96, 3, 3, kind === 'plant' ? 0xe2e4de : 0xcfd3cc, 'metal', 2.5);
  const piers = clamp(Math.round(L / 16), 6, 60);
  for (let i = 0; i <= piers; i++) p.box(-L * 0.48 + ((L * 0.96) / piers) * i, gy, 0, 1, 1.2, gz, 0x9db3a5, 'concrete', 2);
  // трубопроводы вдоль фасада машинного зала
  for (const dz of [0, 1.3]) p.tube([-0.49 * L, -0.33 * W, 2.4 + dz], [-0.18 * L, -0.33 * W, 2.4 + dz], 0.45, 0.45, 0xe9eae5, 10, true);
  for (let i = 0; i <= 8; i++) p.box(-0.49 * L + ((0.31 * L) / 8) * i, -0.33 * W, 0, 0.5, 0.5, 2.4, 0x7c8282);
  ventStack(p, 0.1 * L, clamp(W / 2 - clamp(H * 0.05, 3.4, 13) - 1.5, 0.3 * W, 0.5 * W), H, stripe);
  if (kind !== 'plant') for (let i = 0; i < 8; i++) sapling(p, (rand() - 0.5) * L, -W / 2 + 2 + rand() * 0.2 * W, 0, 1.5 + rand() * 5, rand, rand() < 0.4 ? 'pine' : 'bush');
}
