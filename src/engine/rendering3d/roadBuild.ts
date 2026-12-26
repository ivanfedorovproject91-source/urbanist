/**
 * Построение координат дорожных объёмов: полосы, выдавленные профили (бордюры, ограждения, пролётное строение),
 * опоры и фонари. Только массивы чисел (x, y, z на вершину, по три вершины на треугольник): без WebGL, поэтому
 * проверяется тестами.
 */
import { insideAny, stationAt, type Cutter, type LampSpot, type Station } from '@/modules/linear/roadGeometry';

export type Pos = number[];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Точка между станциями i и i+1 со смещением d от оси. */
function at(st: Station[], z: number[], i: number, t: number, d: number, dz: number): [number, number, number] {
  const a = st[i]; const b = st[i + 1];
  return [
    lerp(a.x, b.x, t) + lerp(a.nx, b.nx, t) * d,
    lerp(a.y, b.y, t) + lerp(a.ny, b.ny, t) * d,
    lerp(z[i], z[i + 1], t) + dz,
  ];
}

const quad = (out: Pos, a: number[], b: number[], c: number[], d: number[]): void => { out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]); };

/** Добавляет элементы одного массива в другой без spread (на больших дорогах spread переполняет стек и тормозит). */
export function pushAll(into: Pos, from: Pos): void { for (let i = 0; i < from.length; i++) into.push(from[i]); }

const tri2 = (out: Pos, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): void => {
  out.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
};

/** Полоса между смещениями d0 и d1 (слева положительные), поднятая на dz над z[i]. */
export function ribbon(st: Station[], z: number[], d0: number, d1: number, dz: number, from = 0, to = Infinity, cut?: { cutters: Cutter[]; shrink: number }): Pos {
  const out: Pos = [];
  // начало участка ищется бинарным поиском: на длинных дорогах это экономит почти весь перебор
  let lo = 0; let hi = st.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (st[m].s < from) lo = m + 1; else hi = m; }
  const dm = (d0 + d1) / 2;
  for (let i = Math.max(0, lo - 1); i + 1 < st.length; i++) {
    const A = st[i]; const B = st[i + 1];
    if (A.s >= to) break;
    if (B.s <= from) continue;
    const span = B.s - A.s || 1;
    const t0 = Math.max(0, (from - A.s) / span); const t1 = Math.min(1, (to - A.s) / span);
    if (t1 - t0 < 1e-4) continue;
    if (cut) {
      const tm = (t0 + t1) / 2;
      const mx = A.x + (B.x - A.x) * tm + (A.nx + (B.nx - A.nx) * tm) * dm; const my = A.y + (B.y - A.y) * tm + (A.ny + (B.ny - A.ny) * tm) * dm;
      if (insideAny({ x: mx, y: my }, cut.cutters, cut.shrink)) continue;
    }
    const za = z[i]; const zb = z[i + 1];
    const px = (t: number, d: number): number => A.x + (B.x - A.x) * t + (A.nx + (B.nx - A.nx) * t) * d;
    const py = (t: number, d: number): number => A.y + (B.y - A.y) * t + (A.ny + (B.ny - A.ny) * t) * d;
    const pz = (t: number): number => za + (zb - za) * t + dz;
    tri2(out, px(t0, d0), py(t0, d0), pz(t0), px(t1, d0), py(t1, d0), pz(t1), px(t1, d1), py(t1, d1), pz(t1), px(t0, d1), py(t0, d1), pz(t0));
  }
  return out;
}

/**
 * Выдавленный профиль: замкнутый многоугольник в плоскости (смещение, высота) тянется вдоль станций.
 * Боковые грани без торцов; base — высота нижней точки профиля над z[i].
 */
export function sweep(st: Station[], z: number[], profile: Array<[number, number]>, base = 0, cut?: { cutters: Cutter[]; shrink: number }, stripe?: { len: number; parity: 0 | 1 }): Pos {
  const out: Pos = [];
  const m = profile.length;
  const dMid = (profile[0][0] + profile[Math.floor(m / 2)][0]) / 2;
  // положения вершин профиля на каждой станции считаются один раз
  const P = new Float64Array(st.length * m * 3);
  for (let i = 0; i < st.length; i++) for (let k = 0; k < m; k++) {
    const o = (i * m + k) * 3; const s = st[i];
    P[o] = s.x + s.nx * profile[k][0]; P[o + 1] = s.y + s.ny * profile[k][0]; P[o + 2] = z[i] + base + profile[k][1];
  }
  for (let i = 0; i + 1 < st.length; i++) {
    // чередующаяся окраска: полоса определяется длиной вдоль оси, а не номером станции
    if (stripe && (Math.floor(((st[i].s + st[i + 1].s) / 2) / stripe.len) & 1) !== stripe.parity) continue;
    if (cut) {
      const mx = (st[i].x + st[i + 1].x) / 2 + ((st[i].nx + st[i + 1].nx) / 2) * dMid; const my = (st[i].y + st[i + 1].y) / 2 + ((st[i].ny + st[i + 1].ny) / 2) * dMid;
      if (insideAny({ x: mx, y: my }, cut.cutters, cut.shrink)) continue;
    }
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m;
      const a = (i * m + k) * 3; const b = ((i + 1) * m + k) * 3; const c = ((i + 1) * m + k2) * 3; const d = (i * m + k2) * 3;
      tri2(out, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], P[d], P[d + 1], P[d + 2]);
    }
  }
  return out;
}

/** Параллелепипед с центром основания (cx, cy, z0), повёрнутый на угол a вокруг вертикали. */
export function box(cx: number, cy: number, z0: number, lx: number, ly: number, h: number, a = 0): Pos {
  const c = Math.cos(a); const s = Math.sin(a);
  const p = (x: number, y: number, z: number): number[] => [cx + x * c - y * s, cy + x * s + y * c, z];
  const x = lx / 2; const y = ly / 2; const z1 = z0 + h;
  const out: Pos = [];
  quad(out, p(-x, -y, z0), p(x, -y, z0), p(x, -y, z1), p(-x, -y, z1));
  quad(out, p(x, y, z0), p(-x, y, z0), p(-x, y, z1), p(x, y, z1));
  quad(out, p(x, -y, z0), p(x, y, z0), p(x, y, z1), p(x, -y, z1));
  quad(out, p(-x, y, z0), p(-x, -y, z0), p(-x, -y, z1), p(-x, y, z1));
  quad(out, p(-x, -y, z1), p(x, -y, z1), p(x, y, z1), p(-x, y, z1));
  quad(out, p(-x, y, z0), p(x, y, z0), p(x, -y, z0), p(-x, -y, z0));
  return out;
}

/** Вертикальная усечённая призма (столб): n граней, радиус r0 внизу и r1 вверху. */
export function post(cx: number, cy: number, z0: number, z1: number, r0: number, r1: number, n = 6): Pos {
  const out: Pos = [];
  const ring = (r: number, z: number, i: number): number[] => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r, z];
  for (let i = 0; i < n; i++) quad(out, ring(r0, z0, i), ring(r0, z0, i + 1), ring(r1, z1, i + 1), ring(r1, z1, i));
  return out;
}

/** Стержень между двумя точками (прямоугольного сечения, толщина t). */
export function bar(a: number[], b: number[], t: number): Pos {
  const dx = b[0] - a[0]; const dy = b[1] - a[1]; const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  // поперечные оси: горизонтальная и «почти вертикальная»
  let hx = -dy; let hy = dx; const hl = Math.hypot(hx, hy);
  if (hl < 1e-6) { hx = 1; hy = 0; } else { hx /= hl; hy /= hl; }
  const ux = (dy * 0 - dz * hy) / len; const uy = (dz * hx - dx * 0) / len; const uz = (dx * hy - dy * hx) / len;
  const ul = Math.hypot(ux, uy, uz) || 1;
  const o = (p: number[], sx: number, sy: number): number[] => [p[0] + hx * t * sx + (ux / ul) * t * sy, p[1] + hy * t * sx + (uy / ul) * t * sy, p[2] + (uz / ul) * t * sy];
  const out: Pos = [];
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let k = 0; k < 4; k++) {
    const [s0, t0] = corners[k]; const [s1, t1] = corners[(k + 1) % 4];
    quad(out, o(a, s0 * 0.5, t0 * 0.5), o(b, s0 * 0.5, t0 * 0.5), o(b, s1 * 0.5, t1 * 0.5), o(a, s1 * 0.5, t1 * 0.5));
  }
  return out;
}

export interface Piers { column: Pos; cap: Pos }

/** Опоры эстакады: колонна от земли до низа полотна и ригель-оголовок поперёк дороги. */
export function piers(st: Station[], z: number[], idx: number[], halfWidth: number, thickness: number): Piers {
  const column: Pos = []; const cap: Pos = [];
  for (const i of idx) {
    const p = st[i];
    const a = Math.atan2(p.ny, p.nx); // поперёк дороги
    const bottom = z[i] - thickness;
    const colW = Math.min(1.6, Math.max(0.9, halfWidth * 0.22));
    const capLen = halfWidth * 2 * 0.86;
    const capH = 0.9;
    // две колонны при широком полотне, одна — при узком
    const cols = halfWidth > 6 ? [-0.32, 0.32] : [0];
    for (const f of cols) {
      const cx = p.x + p.nx * halfWidth * 2 * f; const cy = p.y + p.ny * halfWidth * 2 * f;
      column.push(...box(cx, cy, 0, colW, colW * 0.8, Math.max(0.2, bottom - capH), a));
    }
    cap.push(...box(p.x, p.y, bottom - capH, capLen, colW * 1.25, capH, a));
  }
  return { column, cap };
}

/** Фонарь: столб с изогнутым кронштейном и светильником; возвращает детали и положение источника света. */
export function lamp(spot: LampSpot, z0: number, height: number): { pole: Pos; head: Pos; lights: Array<{ x: number; y: number; z: number }> } {
  const pole: Pos = []; const head: Pos = [];
  const a = Math.atan2(spot.dy, spot.dx);
  pole.push(...box(spot.x, spot.y, z0, 0.55, 0.55, 0.25, a)); // фундамент
  pole.push(...post(spot.x, spot.y, z0 + 0.2, z0 + height, 0.14, 0.075, 6));
  const arms = spot.side === 0 ? [-1, 1] : [1];
  const lights: Array<{ x: number; y: number; z: number }> = [];
  for (const sgn of arms) {
    const dx = spot.side === 0 ? sgn * Math.cos(a + Math.PI / 2) : Math.cos(a);
    const dy = spot.side === 0 ? sgn * Math.sin(a + Math.PI / 2) : Math.sin(a);
    const reach = spot.side === 0 ? 1.7 : 2.0;
    const top = z0 + height;
    pole.push(...bar([spot.x, spot.y, top - 0.15], [spot.x + dx * reach * 0.55, spot.y + dy * reach * 0.55, top + 0.35], 0.09));
    pole.push(...bar([spot.x + dx * reach * 0.55, spot.y + dy * reach * 0.55, top + 0.35], [spot.x + dx * reach, spot.y + dy * reach, top + 0.3], 0.09));
    head.push(...box(spot.x + dx * reach, spot.y + dy * reach, top + 0.12, 0.85, 0.3, 0.17, Math.atan2(dy, dx)));
    lights.push({ x: spot.x + dx * reach, y: spot.y + dy * reach, z: top + 0.1 });
  }
  return { pole, head, lights };
}

export { stationAt };
