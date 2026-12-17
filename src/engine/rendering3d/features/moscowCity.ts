/** «Москва-Сити»: у каждой башни свой контур в плане, верх и фасад. Комплекс расставлен по фото с набережной. */
import type { FeatureObject } from '@/types/objects';
import { shade, type P3 } from '../facade/MeshBuilder';
import { tileUv } from '../facade/atlas';
import type { Pen } from './kit';

type XY = [number, number];

/** Многоугольник с разбивкой сторон на панели ~6 м (вершины против часовой стрелки). */
function split(pts: XY[]): XY[] {
  return pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const n = 6; // одинаковое число панелей на всех этажах, даже когда башня сужается
    return Array.from({ length: n }, (_, k): XY => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
}
const rect = (w: number, d: number): XY[] => split([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]);
/** Прямоугольник с выпуклыми боками: bulge — стрела выгиба в метрах. */
const lens = (w: number, d: number, bulge: number): XY[] => rect(w, d).map(([x, y]): XY => [
  x * (1 + (bulge / w) * 2 * (1 - (2 * y / d) ** 2)), y * (1 + (bulge / d) * 2 * (1 - (2 * x / w) ** 2)),
]);

interface Tower {
  h: number; glass: number; line: number;
  plan: (t: number) => XY[];
  /** Высота кровли в точке плана: скосы, уступы, скругления. */
  top?: (x: number, y: number) => number;
  /** Доля этажа под светлый пояс. */
  band?: number; mullion?: number; windows?: boolean;
  /** Цвет огней по краю кровли. */
  glow?: number;
  /** Светящиеся рёбра по углам и пояса этажей через каждые bands этажей. */
  edge?: number; bands?: number;
}

export function led(p: Pen, a: P3, b: P3, color: number, w = 0.9): void {
  const t = tileUv('curtain'); const v = (t.v0 + t.v1) / 2; const uv = { u0: 7777, v0: v, u1: 7777, v1: v }; // уникальная метка, у стен таких координат нет
  const offs: P3[] = Math.abs(b[2] - a[2]) > Math.hypot(b[0] - a[0], b[1] - a[1]) ? [[w / 2, 0, 0], [0, w / 2, 0]] : [[0, 0, w / 2]];
  for (const [x, y, z] of offs) {
    const q: P3[] = [[a[0] - x, a[1] - y, a[2] - z], [b[0] - x, b[1] - y, b[2] - z], [b[0] + x, b[1] + y, b[2] + z], [a[0] + x, a[1] + y, a[2] + z]];
    p.quad(q[0], q[1], q[2], q[3], color, 'atlas', uv);
    p.quad(q[3], q[2], q[1], q[0], color, 'atlas', uv);
  }
}

/** Блок и цилиндр, которые ночью мягко и ровно светятся своим цветом. */
const SOFT = { u0: 8888, v0: 0.5, u1: 8888, v1: 0.5 };
export function litBox(p: Pen, cx: number, cy: number, z: number, lx: number, ly: number, h: number, c: number): void {
  const x0 = cx - lx / 2; const x1 = cx + lx / 2; const y0 = cy - ly / 2; const y1 = cy + ly / 2; const t = z + h;
  p.quad([x0, y0, z], [x1, y0, z], [x1, y0, t], [x0, y0, t], c, 'atlas', SOFT);
  p.quad([x1, y1, z], [x0, y1, z], [x0, y1, t], [x1, y1, t], c, 'atlas', SOFT);
  p.quad([x1, y0, z], [x1, y1, z], [x1, y1, t], [x1, y0, t], c, 'atlas', SOFT);
  p.quad([x0, y1, z], [x0, y0, z], [x0, y0, t], [x0, y1, t], c, 'atlas', SOFT);
  p.quad([x0, y0, t], [x1, y0, t], [x1, y1, t], [x0, y1, t], c, 'atlas', SOFT);
}
export function litTube(p: Pen, z0: number, z1: number, r0: number, r1: number, c: number, cx = 0, cy = 0, bright = false): void {
  const uv = bright ? { u0: 9999, v0: 0.5, u1: 9999, v1: 0.5 } : SOFT;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2; const b = ((i + 1) / 28) * Math.PI * 2;
    const at = (t: number, r: number, z: number): P3 => [cx + Math.cos(t) * r, cy + Math.sin(t) * r, z];
    p.quad(at(a, r0, z0), at(b, r0, z0), at(b, r1, z1), at(a, r1, z1), c, 'atlas', uv);
  }
}

function tower(p: Pen, dx: number, dy: number, s: Tower): void {
  const step = 4.6; const floors = Math.ceil(s.h / step);
  const at = (q: XY, z: number): P3 => [dx + q[0], dy + q[1], 9 + Math.min(z, s.top ? s.top(q[0], q[1]) : s.h)];
  for (let f = 0; f < floors; f++) {
    const z0 = f * step; const z1 = Math.min(s.h, z0 + step); const zm = z1 - (z1 - z0) * (s.band ?? 0.14);
    const a = s.plan(z0 / s.h); const m = s.plan(zm / s.h); const b = s.plan(z1 / s.h);
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      // «отражения»: стекло светлеет к небу и чуть меняется от панели к панели
      const c = shade(s.glass, (f % 18 === 17 ? -0.3 : 0) + (z0 / s.h) * 0.22 - 0.1 + (((i * 7 + (f >> 2) * 3) % 5) - 2) * 0.035);
      p.quad(at(a[i], z0), at(a[j], z0), at(m[j], zm), at(m[i], zm), c, 'atlas', tileUv('curtain'));
      // у медного фасада отдельная синеватая лента окон
      if (s.windows) p.quad(at(a[i], z0 + 1), at(a[j], z0 + 1), at(a[j], z0 + 2.6), at(a[i], z0 + 2.6), 0x55708c, 'atlas', tileUv('curtain'));
      p.quad(at(m[i], zm), at(m[j], zm), at(b[j], z1), at(b[i], z1), s.line);
      const inside = z1 <= (s.top ? Math.min(s.top(a[i][0], a[i][1]), s.top(a[j][0], a[j][1])) : s.h);
      const out = (q: XY): XY => [q[0] * 1.012, q[1] * 1.012];
      if (s.edge && i % 6 === 0) led(p, at(out(a[i]), z0), at(out(b[i]), z1), s.edge, 0.7);
      if (s.bands && inside && f % s.bands === 0) led(p, at(out(a[i]), z0), at(out(a[j]), z0), s.glow ?? 0x4fc8ff, 0.45);
      if (i % (s.mullion ?? 2) === 0) p.beam(at(a[i], z0), at(b[i], z1), 0.35, s.line);
    }
  }
  if (s.h > 60) lobby(p, dx, dy, s.plan(0), s.line);
  const roof = s.plan(1);
  const ring = (i: number, k: number): P3 => at([roof[i][0] * k, roof[i][1] * k], s.h);
  for (let i = 0; i < roof.length; i++) {
    const j = (i + 1) % roof.length;
    for (const [out, inn] of [[1, 0.66], [0.66, 0.33]]) p.quad(ring(i, out), ring(j, out), ring(j, inn), ring(i, inn), shade(s.glass, 0.08));
    p.tri(at([0, 0], s.h), ring(i, 0.33), ring(j, 0.33), shade(s.glass, 0.08));
    led(p, ring(i, 1.015), ring(j, 1.015), s.glow ?? 0x8fd0ff, 1.4);
    if (i % 8 === 0) { const [x, y, z] = ring(i, 1.02); p.light(x, y, z, s.glow ?? 0x8fd0ff, 2.5); }
  }
}

/** Стеклянный вестибюль по контуру башни и отдельный парадный вход со стороны -y. */
function lobby(p: Pen, dx: number, dy: number, base: XY[], trim: number): void {
  const at = (q: XY, z: number, k = 1): P3 => [dx + q[0] * k, dy + q[1] * k, z];
  for (let i = 0; i < base.length; i++) {
    const a = base[i]; const b = base[(i + 1) % base.length];
    p.quad(at(a, 0.6, 0.97), at(b, 0.6, 0.97), at(b, 9, 0.97), at(a, 9, 0.97), 0x9fc4dc, 'atlas', tileUv('curtain'));
    p.quad(at(a, 0, 1.12), at(b, 0, 1.12), at(b, 0.6, 1.06), at(a, 0.6, 1.06), 0x8d8a86); // цоколь-ступень
    p.quad(at(a, 0.6, 1.06), at(b, 0.6, 1.06), at(b, 0.6, 0.96), at(a, 0.6, 0.96), 0xa5a29d);
    p.beam(at(a, 9, 1.01), at(b, 9, 1.01), 0.7, trim);
    if (i % 2 === 0) p.beam(at(a, 0.6, 1.04), at(a, 9, 1.0), 0.55, 0xd9dee2); // колонны
    if (i % 3 === 0) p.beam(at(a, 4.8, 0.985), at(b, 4.8, 0.985), 0.14, 0x40464c);
  }
  const y = dy + Math.min(...base.map((q) => q[1]));
  const q = p.at(dx, y, 0);
  for (let i = 0; i < 3; i++) q.box(0, -3 + i * 0.5, i * 0.2, 12 - i, 5 - i, 0.2, 0xa5a29d, 'concrete', 2);
  q.box(0, -0.4, 0.6, 7, 0.4, 4.2, 0x24485e);
  for (const u of [-3.5, -1.8, 1.8, 3.5]) q.box(u, -0.65, 0.6, 0.12, 0.12, 4.2, 0xd9dee2);
  q.tube([0, -0.9, 0.6], [0, -0.9, 3.8], 1.5, 1.5, 0x88b4cc, 14, true);
  for (const u of [-1.5, 0, 1.5]) q.box(u, -2.42 + Math.abs(u) * 0.5, 0.6, 0.08, 0.08, 3.2, 0xd9dee2);
  q.box(0, -2.6, 5.2, 10, 5.2, 0.28, 0x2f373e, 'metal', 1, true);
  led(q, [-5, -5.2, 5.34], [5, -5.2, 5.34], 0x8fd0ff, 0.18);
  for (const u of [-4.6, 4.6]) {
    q.tube([u, -4.8, 0.6], [u, -4.8, 5.2], 0.16, 0.16, 0xd9dee2, 10, false, 'metal');
    q.box(u * 1.55, -2, 0, 2.2, 1.4, 0.8, 0x6b6965); q.box(u * 1.55, -2, 0.8, 1.9, 1.1, 0.6, 0x2f6b3a);
  }
  for (let u = -5; u <= 5; u += 1.25) q.tube([u, -6.4, 0], [u, -6.4, 0.85], 0.11, 0.11, 0x40464c, 8, true);
}

/** Площадь комплекса: проезды с разметкой, плитка, газоны, деревья, фонари, фонтан. */
function plaza(p: Pen, L: number, W: number): void {
  const flat = (x: number, y: number, lx: number, ly: number, z: number, c: number): void => p.quad([x - lx / 2, y - ly / 2, z], [x + lx / 2, y - ly / 2, z], [x + lx / 2, y + ly / 2, z], [x - lx / 2, y + ly / 2, z], c);
  p.box(0, 15, 0, L, W, 0.06, 0x8e8b84, 'concrete', 4);
  for (let x = -L / 2 + 8; x < L / 2; x += 16) flat(x, 15, 0.5, W - 4, 0.08, 0x77746e); // швы плитки
  for (const x of [-160, -65, 40, 135]) { // переходы и газоны с деревьями
    p.box(x + 22, -W / 2 + 34, 0.06, 20, 9, 0.35, 0x4f7a3a, 'concrete', 2);
    for (let i = -7; i <= 7; i += 7) {
      const [wx, wy, wz] = p.p([x + 22 + i, -W / 2 + 34, 0.4]);
      p.scene.trees.push({ species: 'birch', x: wx, y: wy, z: wz, height: 7, crown: 5, rot: i, tone: 0.4 });
    }
  }
  for (let x = -L / 2 + 20; x < L / 2 - 10; x += 28) for (const y of [15 - W / 2 + 16, 26]) {
    p.tube([x, y, 0], [x, y, 6], 0.12, 0.08, 0x40464c, 8, false, 'metal');
    p.box(x, y, 6, 0.9, 0.35, 0.18, 0xe8e4d0);
  }
  p.tube([8, -W / 2 + 36, 0], [8, -W / 2 + 36, 0.8], 9, 9, 0xa5a29d, 28, true, 'concrete'); // фонтан
  p.tube([8, -W / 2 + 36, 0.8], [8, -W / 2 + 36, 0.9], 8.2, 8.2, 0x4f8fb0, 28, true);
  for (let i = 0; i < 9; i++) p.tube([8 + Math.cos(i) * (i ? 4.5 : 0), -W / 2 + 36 + Math.sin(i) * (i ? 4.5 : 0), 0.9], [8 + Math.cos(i) * (i ? 4.5 : 0), -W / 2 + 36 + Math.sin(i) * (i ? 4.5 : 0), i ? 3.2 : 6], 0.25, 0.04, 0xdde8ee, 6, false);
}

/** «Эволюция»: скруглённый квадрат, поворот на 156°, на вершине две перекрещенные арки. */
function evolution(p: Pen, x: number, y: number, h = 246): void {
  const base = lens(36, 36, 3);
  const plan = (t: number): XY[] => {
    const a = (t * 156 * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a);
    return base.map(([u, v]): XY => [u * c - v * s, u * s + v * c]);
  };
  tower(p, x, y, { h, glass: 0x35607f, line: 0xdfe8ee, plan, band: 0.3, mullion: 3, bands: 2, glow: 0x3fd8e8 });
  const n = base.length / 4; const top = plan(1); const low = plan(0.97);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 40; k++) { // белые спиральные рёбра
    const a = plan(k / 40)[i * n]; const b = plan((k + 1) / 40)[i * n];
    led(p, [x + a[0] * 1.03, y + a[1] * 1.03, 9 + (k / 40) * h], [x + b[0] * 1.03, y + b[1] * 1.03, 9 + ((k + 1) / 40) * h], 0x35a8ff, 1.8);
  }
  const crown = plan(1); // открытая решётчатая корона
  for (let i = 0; i < crown.length; i++) {
    const a = crown[i]; const b = crown[(i + 1) % crown.length];
    const za = 9 + h + 9 + 7 * Math.sin((i / crown.length) * Math.PI * 4); const zb = 9 + h + 9 + 7 * Math.sin(((i + 1) / crown.length) * Math.PI * 4);
    led(p, [x + a[0], y + a[1], za], [x + b[0], y + b[1], zb], 0x35a8ff, 1.5);
    if (i % 2 === 0) { p.beam([x + a[0], y + a[1], 9 + h], [x + a[0], y + a[1], za], 0.7, 0xf6f8fa); p.light(x + a[0], y + a[1], za, 0xffffff, 2); }
  }
}

/** «Федерация»: сужающиеся выпуклые башни со скруглённым скошенным верхом. */
function federation(p: Pen, x: number, y: number, k = 1, o?: FeatureObject): void {
  const before = p.scene.signs.length;
  const text = o?.sign || 'URBANIST';
  p.sign(x + 18, y - 19.3, 9 + 270 * k, 34, 8, text, '#ffffff');
  for (const sg of p.scene.signs.slice(before)) { sg.light = o?.signLight || 'letters'; sg.lightColor = o?.signLightColor ?? ''; }
  for (const [dx, dy, h, w] of [[-26, 14, 243, 40], [18, 0, 374, 46]]) {
    tower(p, x + dx, y + dy, { h: h * k, glass: 0x24436a, line: 0x6f8cab, edge: 0x2f7fe0, glow: 0x6fe0ff, plan: (t) => lens(w * (1 - 0.3 * t * t), 34 * (1 - 0.25 * t), 5),
      top: (u) => h * k - 34 * k * Math.max(0, u / (w * 0.4) + 0.35) ** 2 });
  }
}

/** «Меркурий Сити»: медное стекло, диагональные уступы с одной стороны, белые грани. */
function mercury(p: Pen, x: number, y: number, h = 339): void {
  const k = h / 339;
  const top = (u: number): number => k * (u < -6 ? 339 : u < 5 ? 325 - (u + 6) * 9 : u < 8 ? 226 : 226 - (u - 8) * 8);
  tower(p, x, y, { h, glass: 0xb8703a, line: 0xe0a56c, plan: () => rect(42, 34), top: (u) => top(u), mullion: 1, windows: true, glow: 0xbfe0ff });
  for (const u of [-21, -6, 5, 21]) for (const v of [-17.3, 17.3]) led(p, [x + u, y + v, 9], [x + u, y + v, 9 + Math.min(h, top(u))], 0xbfe0ff, 1.3);
  for (const v of [-17.3, 17.3]) for (const [a, b] of [[-6, 5], [8, 21]]) led(p, [x + a, y + v, 9 + top(a)], [x + b, y + v, 9 + top(b)], 0xbfe0ff, 1.3);
}

function oko(p: Pen, x: number, y: number, k = 1): void {
  for (const [dx, h, w] of [[-25, 354, 36], [22, 245, 34]]) tower(p, x + dx, y, { h: h * k, glass: 0x1f3550, line: 0x7e93a8, edge: 0x3060d0, plan: (t) => rect(w * (1 - 0.08 * t), 38), top: (u) => (h + u * 0.35) * k });
}

/** «Город Столиц»: стопки крупных блоков, повёрнутых и сдвинутых друг относительно друга. */
function capitals(p: Pen, x: number, y: number, k = 1): void {
  for (const [dx, h] of [[-24, 302], [24, 257]]) tower(p, x + dx, y, { h: h * k, glass: 0x3f6f8f, line: 0xb7c9d4, glow: 0x7a6cff, edge: 0x5a4cd0, band: 0.22,
    plan: (t) => {
      const block = Math.min(5, Math.floor(t * 6)); const a = (block % 2 ? 0.14 : -0.1);
      const sx = [0, 3, -2, 3, -3, 1][block];
      return rect(30, 30).map(([u, v]): XY => [sx + u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]);
    } });
}

const eurasia = (p: Pen, x: number, y: number, h = 309): void => tower(p, x, y, { h, glass: 0x1f7a72, line: 0x7fc4b8, glow: 0x30f0b0, edge: 0x18a080, plan: (t) => lens(38 * (1 - 0.1 * t), 34, 4),
  top: (u) => h - (u / 20) ** 2 * 16 });

function neva(p: Pen, x: number, y: number, k = 1): void {
  for (const [dx, h] of [[-21, 345], [21, 302]]) tower(p, x + dx, y, { h: h * k, glass: 0x5a7890, line: 0xd5dee6, edge: 0x4080c0, plan: () => lens(34, 30, 9), band: 0.1 });
}

export function moscowCity(p: Pen, o: FeatureObject): void {
  const H = o.height; const v = o.variant;
  const city = v === 'city';
  if (city) plaza(p, Math.max(o.length, 540), Math.max(o.width, 250));
  if (city) {
    capitals(p, -195, 15);
    eurasia(p, -138, 80);
    evolution(p, -105, -50);
    tower(p, -68, 55, { h: 239, glass: 0x1b2f45, line: 0x5f7890, plan: () => rect(36, 32), top: (u) => 239 - (u / 18) ** 2 * 14 }); // «Империя»
    for (const [x, y, h] of [[-50, -28, 85], [-12, -45, 127], [-42, 10, 268]]) tower(p, x, y, { h, glass: 0x2d5570, line: 0x9db4c2, plan: () => rect(30, 26) }); // «Башня на Набережной»
    federation(p, 15, 40, 1, o);
    mercury(p, 82, -5);
    oko(p, 90, 98);
    neva(p, 178, 25);
    tower(p, 45, -55, { h: 108, glass: 0x517184, line: 0xc4d0d8, plan: () => rect(44, 24) }); // «Северная башня»
  } else if (v === 'federation') federation(p, 0, -5, H / 374, o);
  else if (v === 'mercury') mercury(p, 0, 0, H);
  else if (v === 'oko') oko(p, 0, 0, H / 354);
  else if (v === 'capitals') capitals(p, 0, 0, H / 302);
  else if (v === 'eurasia') eurasia(p, 0, 0, H);
  else if (v === 'neva') neva(p, 0, 0, H / 345);
  else evolution(p, 0, 0, H);
  p.light(0, 0, (city ? 374 : H) + 16, 0xff3028, 9);
  p.shadow(0, city ? 15 : 0, o.length / 2, o.width / 2, 0.05);
}
