/** Московские достопримечательности: Останкинская телебашня и Дом Правительства («Белый дом»). */
import type { FeatureObject } from '@/types/objects';
import { shade } from '../facade/MeshBuilder';
import { tileUv } from '../facade/atlas';
import type { Pen } from './kit';
import { led, litBox, litTube } from './moscowCity';

const CONCRETE = 0xaaa59a; const DARK = 0x3a3f45; const STEEL = 0xb9bec3; const RED = 0xc4302b;
const STONE = 0xe9e7e0; const GLASS = 0x384550; const GRANITE = 0x8f6d5f; const GOLD = 0xd9a93a;

export function ostankino(p: Pen, o: FeatureObject): void {
  const k = o.height / 540;
  const ring = (z0: number, z1: number, r: number, c: number): void => p.tube([0, 0, z0 * k], [0, 0, z1 * k], r * k, r * k, c, 32, true, 'metal');
  const cone = (z0: number, z1: number, r0: number, r1: number, c = CONCRETE): void => p.tube([0, 0, z0 * k], [0, 0, z1 * k], r0 * k, r1 * k, c, 32, false, 'concrete');
  // десять широких наклонных опор-плит; между ними высокие арки, внутри — стеклянный цилиндр с этажами
  const leg = (a: number): void => {
    const c = Math.cos(a); const sn = Math.sin(a); const tx = -sn; const ty = c;
    const pt = (rad: number, half: number, z: number): [number, number, number] => [(c * rad + tx * half) * k, (sn * rad + ty * half) * k, z * k];
    const [r0, h0, r1, h1, z1] = [34, 4.6, 21.2, 3.2, 24];
    const q: Array<[number, number, number]> = [pt(r0, -h0, -0.4), pt(r0, h0, -0.4), pt(r1, h1, z1), pt(r1, -h1, z1)];
    const t = [pt(r1 - 2.4, -h1 * 0.75, z1 + 4), pt(r1 - 2.4, h1 * 0.75, z1 + 4)];
    p.quad(q[0], q[1], q[2], q[3], CONCRETE, 'concrete', { u0: 0, v0: 0, u1: 4, v1: 4 });
    p.quad(q[3], q[2], q[1], q[0], shade(CONCRETE, -0.2));
    p.quad(q[0], q[3], t[0], q[0], shade(CONCRETE, -0.25)); p.quad(q[1], q[2], t[1], q[1], shade(CONCRETE, -0.25));
    p.quad(q[0], pt(r0, -h0, 2), pt(r1 + 1, -h1, z1), q[3], shade(CONCRETE, -0.12)); p.quad(q[1], q[2], pt(r1 + 1, h1, z1), pt(r0, h0, 2), shade(CONCRETE, -0.12));
    p.box(c * (r0 + 1) * k, sn * (r0 + 1) * k, -0.4, 9.4 * k, 4 * k, 1.2, 0x7d7a73, 'concrete', 1, true);
  };
  for (let n = 0; n < 10; n++) leg((n / 10) * Math.PI * 2);
  // внутренний стеклянный цилиндр между опорами: этажи светятся ночью
  p.tube([0, 0, 0], [0, 0, 24 * k], 18.6 * k, 18.6 * k, 0x2a2f33, 30, true);
  for (let n = 0; n < 10; n++) {
    const a0 = ((n + 0.12) / 10) * Math.PI * 2; const a1 = ((n + 0.88) / 10) * Math.PI * 2;
    for (let f = 0; f < 5; f++) for (let m = 0; m < 6; m++) {
      const u = a0 + ((a1 - a0) * m) / 6; const v = a0 + ((a1 - a0) * (m + 0.8)) / 6; const rr = 18.9 * k;
      p.quad([Math.cos(u) * rr, Math.sin(u) * rr, (2 + f * 4) * k], [Math.cos(v) * rr, Math.sin(v) * rr, (2 + f * 4) * k], [Math.cos(v) * rr, Math.sin(v) * rr, (4.6 + f * 4) * k], [Math.cos(u) * rr, Math.sin(u) * rr, (4.6 + f * 4) * k], 0x4a5f78, 'atlas', tileUv('curtain'));
    }
  }
  cone(22, 36, 21.2, 16.5); cone(36, 63, 16.5, 9.5);
  // круглые окна конуса: ряды уменьшаются кверху, ниже — над опорами
  for (const [z, n, s2] of [[28, 10, 1.8], [33, 20, 1.0], [39, 14, 0.9], [45, 20, 0.7], [51, 16, 0.55], [57, 22, 0.4]]) {
    const rad = 21.2 + ((z - 22) / 14) * (16.5 - 21.2) * (z <= 36 ? 1 : 0) + (z > 36 ? (16.5 - 21.2) + ((z - 36) / 27) * (9.5 - 16.5) : 0);
    for (let i2 = 0; i2 < n; i2++) {
      const a = (n === 10 ? (i2 + 0.5) / n : (i2 + 0.25) / n) * Math.PI * 2;
      p.tube([Math.cos(a) * (rad - 0.6) * k, Math.sin(a) * (rad - 0.6) * k, z * k], [Math.cos(a) * (rad + 0.45) * k, Math.sin(a) * (rad + 0.45) * k, z * k], s2 * k, s2 * k, DARK, 12, true);
      p.tube([Math.cos(a) * (rad + 0.45) * k, Math.sin(a) * (rad + 0.45) * k, z * k], [Math.cos(a) * (rad + 0.55) * k, Math.sin(a) * (rad + 0.55) * k, z * k], s2 * 1.12 * k, s2 * 1.12 * k, 0x8a867c, 12, true); // обод
    }
  }
  ring(62, 65, 11.5, STEEL);
  cone(63, 385, 9.3, 4.1);
  // синие экраны-чехлы на стволе
  cone(92, 165, 9.3, 8, 0x4a5fc0); cone(182, 248, 7.6, 6.6, 0x4a5fc0);
  // кольцевые площадки: высота, радиус
  for (const [z, r] of [[90, 11], [166, 10], [172, 11.5], [180, 10], [253, 8.4], [296, 8], [325, 9], [330, 11], [337, 10], [343, 8], [385, 8.5], [392, 10], [400, 8.5], [408, 7], [416, 5.5]]) {
    ring(z, z + 2.6, r, STEEL);
    for (let i = 0; i < 24; i++) { // перила, стойки и антенны площадки
      const a = (i / 24) * Math.PI * 2; const b = ((i + 1) / 24) * Math.PI * 2;
      const at = (t: number, d: number, h: number): [number, number, number] => [Math.cos(t) * (r + d) * k, Math.sin(t) * (r + d) * k, (z + h) * k];
      p.beam(at(a, 0.9, 0), at(a, 0.9, 1.6), 0.12, STEEL); p.beam(at(a, 0.9, 1.6), at(b, 0.9, 1.6), 0.12, STEEL);
      if (i % 4 === 0) { p.beam(at(a, 0, 1), at(a, 3.4, 1), 0.16, STEEL); p.tube(at(a, 3.2, 1), at(a, 3.6, 1), 0.7 * k, 0.7 * k, 0xe8e6e0, 8, true); }
      led(p, at(a, 1, 0.1), at(b, 1, 0.1), z > 370 ? 0xf4f8ff : 0xff2a30, 0.6 * k);
    }
    ring(z + 2.6, z + 4, r * 0.82, DARK);
  }
  // антенна: секции сужаются, красно-белые
  const mast: Array<[number, number, number]> = [[385, 420, 3.6], [420, 455, 2.4], [455, 488, 1.7], [488, 515, 1.1], [515, 540, 0.5]];
  mast.forEach(([z0, z1, r], i) => {
    litTube(p, z0 * k, z1 * k, r * k, r * k, i % 2 ? STEEL : 0xe8e6e0);
    for (let z = z0; z < z1 - 3; z += 5) for (let n = 0; n < 4; n++) { // решётка мачты
      const at = (j: number, h: number): [number, number, number] => [Math.cos((j * Math.PI) / 2) * (r + 0.8) * k, Math.sin((j * Math.PI) / 2) * (r + 0.8) * k, h * k];
      p.beam(at(n, z), at(n, z + 5), 0.14, STEEL); p.beam(at(n, z), at(n + 1, z + 5), 0.1, STEEL); p.beam(at(n, z), at(n + 1, z), 0.1, STEEL);
    }
    ring(z1 - 2, z1, r + 1.2, DARK);
    p.light((r + 1.3) * k, 0, z1 * k, 0xff2a20, 7);
  });
  ring(530, 533, 1.2, RED);
  // ночная подсветка ствола: цветные секции и кольца, как на празднике
  const shaft = (z: number): number => 9.3 - ((z - 63) / 322) * 5.2;
  for (const [z0, z1, c] of [[66, 90, 0x9fa8b4], [253, 272, 0x2a5cff], [272, 294, 0xd8303a], [346, 383, 0xd8dee8]]) litTube(p, z0 * k, z1 * k, (shaft(z0) + 0.15) * k, (shaft(z1) + 0.15) * k, c, 0, 0, z0 === 253 || z0 === 272);
  for (let z = 100; z <= 380; z += 14) for (let i = 0; i < 20; i++) {
    const a2 = (i / 20) * Math.PI * 2; const b2 = ((i + 1) / 20) * Math.PI * 2; const r = (shaft(z) + 0.35) * k;
    if ((z > 110 && z < 165) || (z > 195 && z < 248)) continue;
    led(p, [Math.cos(a2) * r, Math.sin(a2) * r, z * k], [Math.cos(b2) * r, Math.sin(b2) * r, z * k], 0xff3040, 0.7 * k);
  }
  for (const [z0, z1, r] of [[322, 334, 10], [347, 358, 8.4], [388, 406, 8.6]]) { // кабины на конусных переходах от ствола
    const sh = (z: number): number => (shaft(z) + 0.15) * k;
    litTube(p, (z0 - 8) * k, z0 * k, sh(z0 - 8), r * k, 0xcdd6e2);
    litTube(p, z0 * k, z1 * k, r * k, r * k, 0xdde6f2);
    litTube(p, z1 * k, (z1 + 7) * k, r * k, sh(z1 + 7), 0xcdd6e2);
  }
  for (const [z, r] of [[138, 9.1], [222, 7.6]]) { // круговые экраны с бегущей строкой
    p.sign(0, 0, z * k, 1, 1, o.sign || 'URBANIST', '#ffffff');
    const sg = p.scene.signs[p.scene.signs.length - 1];
    sg.ring = { r: r * k, h: 20 * k };
    sg.lightColor = o.signLightColor;
  }
  const ringAt = (z: number, r: number, c: number, w: number, n = 28): void => {
    for (let i = 0; i < n; i++) {
      const a2 = (i / n) * Math.PI * 2; const b2 = ((i + 1) / n) * Math.PI * 2;
      led(p, [Math.cos(a2) * r * k, Math.sin(a2) * r * k, z * k], [Math.cos(b2) * r * k, Math.sin(b2) * r * k, z * k], c, w * k);
    }
  };
  for (let z = 300; z <= 384; z += 14) ringAt(z, shaft(z) + 0.4, 0xd8202c, 0.5); // красные «пояса» на стволе над экранами
  for (const [z, r] of [[322, 10.6], [334, 10.6], [347, 9], [358, 9], [388, 9], [406, 9.2]]) ringAt(z, r, 0xff8a38, 0.35); // оранжевые окантовки кабин
  for (const [z, r] of [[63, 11.8], [90, 11.3], [166, 10.4], [253, 8.8]]) ringAt(z, r, 0xffb060, 0.45); // тёплые кольца нижних площадок
  for (let z = 425; z < 530; z += 26) ringAt(z, 3.4 - (z - 385) * 0.0115, 0xe8f0ff, 0.2, 10); // редкие огни на антенне
  for (let n = 0; n < 10; n++) { const a2 = ((n + 0.5) / 10) * Math.PI * 2; for (const s3 of [-1, 1]) led(p, [Math.cos(a2 + s3 * 0.2) * 19.6 * k, Math.sin(a2 + s3 * 0.2) * 19.6 * k, 1 * k], [Math.cos(a2 + s3 * 0.2) * 19.6 * k, Math.sin(a2 + s3 * 0.2) * 19.6 * k, 20 * k], 0x3a90ff, 0.35 * k); } // синие линии в арках
  p.light(0, -11 * k, 100 * k, 0xff3040, 0.6); // включает перерисовку кадров ночью
  p.shadow(0, 0, 34 * k, 34 * k, 0.05);
}

export function whiteHouse(p: Pen, o: FeatureObject): void {
  /** Корпус: тёмное остекление, белые пояса этажей и пилоны. */
  const wing = (cx: number, cy: number, z: number, lx: number, ly: number, h: number, step = 3.4, floor = 3.8): void => {
    p.box(cx, cy, z, lx - 0.6, ly - 0.6, h, GLASS);
    for (let v = z; v < z + h - 1; v += floor) litBox(p, cx, cy, v, lx - 0.2, ly - 0.2, 1.3, STONE);
    litBox(p, cx, cy, z + h - 1.2, lx + 0.6, ly + 0.6, 1.6, STONE);
    const nx = Math.round(lx / step); const ny = Math.round(ly / step);
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) litBox(p, cx - lx / 2 + (i * lx) / nx, cy + (s * ly) / 2, z, 1.1, 0.7, h, STONE);
    for (let i = 1; i < ny; i++) for (const s of [-1, 1]) litBox(p, cx + (s * lx) / 2, cy - ly / 2 + (i * ly) / ny, z, 0.7, 1.1, h, STONE);
  };
  // гранитный стилобат и площадь с фонтанами
  p.box(0, 0, 0, 170, 100, 5, GRANITE, 'concrete', 4);
  p.box(0, -54, 0, 60, 8, 2.5, GRANITE, 'concrete', 4);
  for (const x of [-25, 25]) {
    p.box(x, -28, 5, 16, 10, 0.5, 0x6f8fa0);
    for (let i = -3; i <= 3; i++) p.tube([x + i * 2, -28, 5.5], [x + i * 2, -28, 8], 0.25, 0.05, 0xdde8ee, 6);
  }
  // боковые крылья, задний корпус и колоннада
  for (const s of [-1, 1]) wing(s * 65, -5, 5, 34, 80, 24);
  wing(0, 25, 5, 96, 30, 24);
  p.box(0, 9.5, 5, 96, 0.6, 21, 0x6b5a35);
  for (let x = -45; x <= 45; x += 6) litBox(p, x, 6, 5, 1.6, 2.2, 20, STONE);
  litBox(p, 0, 7, 25, 96, 7, 4, STONE);
  p.sign(0, 3.4, 27, 56, 2.2, o.sign || 'ДОМ ПРАВЛЕНИЯ URBANIST', '#8a6d2a');
  // башня со скруглёнными торцами
  wing(0, 25, 29, 66, 28, 62, 3.3, 3.5);
  for (const s of [-1, 1]) {
    p.tube([s * 33, 25, 29], [s * 33, 25, 91], 13.6, 13.6, GLASS, 24, true);
    for (let v = 29; v < 91; v += 3.5) litTube(p, v, v + 1.3, 13.9, 13.9, STONE, s * 33, 25);
    for (let i = -4; i <= 4; i++) {
      const a = (i / 9) * Math.PI; const x = s * (33 + Math.cos(a) * 14); const y = 25 + Math.sin(a) * 14;
      litBox(p, x, y, 29, 0.9, 0.9, 68, STONE);
    }
    litTube(p, 91, 93, 14.2, 14.2, STONE, s * 33, 25);
  }
  // корона из рёбер и надстройка с эмблемой
  for (let x = -32; x <= 32; x += 3.3) for (const y of [11, 39]) litBox(p, x, y, 91, 1, 1, 7, STONE);
  litBox(p, 0, 25, 91, 60, 22, 5, STONE);
  litBox(p, 0, 25, 96, 14, 12, 12, STONE);
  p.tube([0, 18.9, 103], [0, 18.6, 103], 3, 3, GOLD, 20, true);
  // ночная подсветка фасада
  for (let x = -75; x <= 75; x += 25) p.light(x, -47, 6, 0xfff0d0, 14);
  for (let x = -40; x <= 40; x += 20) p.light(x, 8, 30, 0xfff0d0, 16);
  p.shadow(0, 0, 88, 54, 0.05);
}
