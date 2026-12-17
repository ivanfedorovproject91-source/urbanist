/** Сталинские высотки: МГУ, дом на Котельнической набережной и здание МИД. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel } from './arch';
import { Pen } from './kit';
import { led } from './moscowCity';

/** Перо, растягивающее всю модель по осям (под длину, ширину и высоту из свойств). */
class Stretch extends Pen {
  constructor(private readonly base: Pen, private readonly k: P3, x = 0, y = 0, z = 0, private readonly turn = 0) {
    super(base.scene, x, y, z, turn);
  }

  override at(x: number, y: number, deg = 0, z = 0): Pen {
    const [wx, wy, wz] = super.p([x, y, z]);
    return new Stretch(this.base, this.k, wx, wy, wz, this.turn + (deg * Math.PI) / 180);
  }

  override p(v: P3): P3 {
    const [x, y, z] = super.p(v);
    return this.base.p([x * this.k[0], y * this.k[1], z * this.k[2]]);
  }
}

const GOLD = 0xe0b040; const RED = 0xc62a22; const BASE = 0x7d4f42; const WARM = 0xffb860;

/** Шпиль-обелиск на углу яруса. */
function pinnacle(p: Pen, x: number, y: number, z: number, h: number, c: number): void {
  p.box(x, y, z, h * 0.26, h * 0.26, h * 0.3, c);
  p.tube([x, y, z + h * 0.3], [x, y, z + h], h * 0.1, 0.05, shade(c, 0.1), 8, false);
}

/** Ярус: стены, окна (ночью горят), пилястры, карниз с зубцами, угловые обелиски и тёплая подсветка. */
function block(p: Pen, cx: number, cy: number, z: number, lx: number, ly: number, h: number, c: number): void {
  p.box(cx, cy, z, lx, ly, h, c);
  const floor = 4; const rows = Math.floor((h - 2) / floor);
  const faces: Array<[Pen, number]> = [
    [p.at(cx, cy - ly / 2, 0), lx], [p.at(cx, cy + ly / 2, 180), lx], [p.at(cx + lx / 2, cy, 90), ly], [p.at(cx - lx / 2, cy, -90), ly],
  ];
  for (const [q, w] of faces) {
    const n = Math.max(1, Math.round(w / 3.6)); const bay = w / n;
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + bay * (i + 0.5);
      for (let f = 0; f < rows; f++) atlasPanel(q, u - bay * 0.27, u + bay * 0.27, z + 1.2 + f * floor, z + 3.8 + f * floor, 0.08, 'tall');
    }
    for (let i = 0; i <= n; i += 2) q.box(-w / 2 + bay * i, -0.3, z, 0.7, 0.6, h - 1, shade(c, 0.07));
    for (let i = 0; i <= n; i++) q.box(-w / 2 + bay * i, -0.3, z + h, 0.9, 0.8, i % 2 ? 1 : 2, shade(c, 0.04)); // зубцы
    led(q, [-w / 2, -0.9, z + h - 1], [w / 2, -0.9, z + h - 1], WARM, 0.35);
  }
  p.box(cx, cy, z + h - 0.9, lx + 1.4, ly + 1.4, 0.9, shade(c, 0.1));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) pinnacle(p, cx + (sx * (lx - 2)) / 2, cy + (sy * (ly - 2)) / 2, z + h, Math.max(5, Math.min(14, lx * 0.3)), c);
}

/** Шпиль: восьмигранный барабан, острие и звезда в венке (или герб без звезды). */
function spire(p: Pen, z: number, r: number, h: number, c: number, needle: number, star: boolean): void {
  p.tube([0, 0, z], [0, 0, z + h * 0.18], r, r, c, 8, true);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    pinnacle(p, Math.cos(a) * r, Math.sin(a) * r, z + h * 0.18, h * 0.14, c);
    p.beam([Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, z], [Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, z + h * 0.18], 0.8, shade(c, 0.1));
  }
  p.tube([0, 0, z + h * 0.18], [0, 0, z + h * 0.42], r * 0.7, r * 0.42, shade(c, 0.05), 8, true);
  p.tube([0, 0, z + h * 0.42], [0, 0, z + h * 0.92], r * 0.34, 0.35, needle, 8, false, 'metal');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    led(p, [Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, z + h * 0.43], [Math.cos(a) * 0.45, Math.sin(a) * 0.45, z + h * 0.91], WARM, 0.25);
  }
  const zs = z + h * 0.96; const R = h * 0.05;
  if (!star) { p.tube([0, 0, z + h * 0.9], [0, 0, z + h], 0.5, 0.05, needle, 8, false); return; }
  const at = (i: number): P3 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? R * 0.42 : R;
    return [Math.cos(a) * k, 0, zs + Math.sin(a) * k];
  };
  for (let i = 0; i < 10; i++) {
    const glow = { u0: 9999, v0: 0.5, u1: 9999, v1: 0.5 };
    p.quad([0, -0.4, zs], at(i), at(i + 1), [0, -0.4, zs], 0xff1c10, 'atlas', glow);
    p.quad([0, 0.4, zs], at(i + 1), at(i), [0, 0.4, zs], 0xff1c10, 'atlas', glow);
  }
  for (let i = 1; i < 20; i++) { // венок из колосьев
    const a = -Math.PI / 2 + (i / 20) * Math.PI * 2; const b = a + Math.PI / 12;
    if (i === 10) continue;
    p.beam([Math.cos(a) * R * 1.35, 0, zs + Math.sin(a) * R * 1.35], [Math.cos(b) * R * 1.35, 0, zs + Math.sin(b) * R * 1.35], R * 0.16, GOLD);
  }
  p.light(0, 0, zs, 0xff3020, 8);
}

/** Круглые часы на фасаде. */
function clock(q: Pen, z: number, r: number): void {
  q.tube([0, -0.4, z], [0, -0.9, z], r, r, GOLD, 24, true);
  q.tube([0, -0.9, z], [0, -1, z], r * 0.84, r * 0.84, 0xf4f1e6, 24, true);
  q.beam([0, -1.1, z], [0, -1.1, z + r * 0.65], 0.3, 0x222222);
  q.beam([0, -1.1, z], [r * 0.45, -1.1, z - r * 0.15], 0.45, 0x222222);
}

function mgu(p: Pen, c: number): void {
  block(p, 0, 0, 3, 46, 40, 108, c); // центральная часть
  for (const s of [-1, 1]) {
    block(p, s * 34, 0, 3, 22, 24, 72, c);
    block(p, s * 58, -4, 3, 26, 44, 56, c); // боковые корпуса с башенками
    block(p, s * 58, -4, 59, 14, 14, 20, c);
    const t = p.at(s * 58, -11, 0); clock(t, 70, 4.2);
    p.tube([s * 58, -4, 79], [s * 58, -4, 94], 5, 0.3, shade(c, -0.1), 8, false);
    block(p, s * 80, 0, 3, 18, 56, 36, c);
  }
  block(p, 0, 0, 111, 34, 30, 30, c);
  block(p, 0, 0, 141, 25, 23, 20, c);
  block(p, 0, 0, 161, 17, 17, 12, c);
  spire(p, 173, 8, 67, c, GOLD, true);
  // парадный портик с колоннами
  for (let x = -17; x <= 17; x += 4.25) p.tube([x, -27, 3], [x, -27, 17], 0.9, 0.75, c, 12, false);
  p.box(0, -24, 17, 40, 10, 3.5, shade(c, 0.08));
}

function kotel(p: Pen, c: number): void {
  block(p, 0, 0, 3, 30, 30, 104, c);
  block(p, 0, 0, 107, 22, 22, 20, c);
  block(p, 0, 0, 127, 15, 15, 12, c);
  // три крыла буквой Y, повёрнутые от центра
  for (const deg of [-12, 192, 90]) {
    const a = (deg * Math.PI) / 180; const q = p.at(Math.cos(a) * 14, Math.sin(a) * 14, deg);
    block(q, 12, 0, 3, 24, 20, 68, c);
    block(q, 36, 0, 3, 24, 18, 46, c);
    block(q, 30, 0, 49, 10, 10, 14, c);
    q.tube([30, 0, 63], [30, 0, 76], 3.5, 0.2, shade(c, -0.1), 8, false);
  }
  spire(p, 139, 7, 37, c, 0xd9d2bd, true);
}

function mid(p: Pen, c: number): void {
  block(p, 0, 0, 3, 40, 26, 112, c); // высокая «плита» с частыми пилястрами
  for (let x = -18; x <= 18; x += 4) p.box(x, -13.6, 3, 1.1, 1.2, 116, shade(c, 0.09));
  for (const s of [-1, 1]) {
    block(p, s * 27, 0, 3, 14, 24, 82, c);
    block(p, s * 40, -6, 3, 14, 40, 52, c);
  }
  block(p, 0, 0, 115, 28, 20, 16, c);
  block(p, 0, 0, 131, 18, 14, 9, c);
  p.tube([0, -10.4, 123], [0, -11.2, 123], 5, 5, 0xb9a46a, 20, true); // герб
  spire(p, 140, 6, 32, c, 0x8a4a36, false);
}

export function stalinTower(p: Pen, o: FeatureObject): void {
  const c = o.color ? hexColor(o.color) : 0xd9ccb0;
  const v = o.variant;
  // модели построены в натуральную величину; ширина, длина и высота из свойств масштабируют их
  const [L, W, H] = v === 'kotel' ? [120, 60, 165] : v === 'mid' ? [100, 60, 160] : [180, 60, 220];
  const sx = o.length / L; const sy = o.width / W; const sz = o.height / H;
  p.box(0, 0, 0, o.length, o.width, 3, BASE, 'concrete', 4);
  for (let i = 0; i < 4; i++) p.box(0, -o.width / 2 - 1 - i, 0, o.length * 0.25, 1, 2.4 - i * 0.6, shade(BASE, 0.15), 'concrete', 4);
  const q = new Stretch(p, [sx, sy, sz]);
  if (v === 'kotel') kotel(q, c); else if (v === 'mid') mid(q, c); else mgu(q, c);
  for (let i = -2; i <= 2; i++) p.light((i * o.length) / 5, -o.width / 2 - 3, 6, 0xffd9a0, 16);
  p.shadow(0, 0, o.length / 2, o.width / 2, 0.05);
}
