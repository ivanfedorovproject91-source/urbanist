/**
 * Геометрия дорог для 3D без привязки к WebGL: станции вдоль оси, профиль высоты моста и эстакады,
 * дорожная разметка по правилам России (ГОСТ Р 51256: 1.1, 1.3, 1.5, 1.2.1) и расстановка фонарей.
 * Всё считается в метрах; тестируется отдельно от графики.
 */
import { dedupePoints, distanceToPolyline } from '@/engine/geometry/polyline';
import type { RoadObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { centerline, roadWidth } from './linear';

/** Точка вдоль оси: положение, единичная левая нормаль (с поправкой на излом), расстояние от начала. */
export interface Station { x: number; y: number; nx: number; ny: number; s: number }

const MITER_MAX = 2.2;

/** Ось, разбитая на отрезки не длиннее step; в изломах сохраняются исходные вершины. */
/** Ось, разбитая на отрезки не длиннее step; рядом с точками fine.pts (перекрёстки, переходы) — на мелкие отрезки fine.step: так разметка и бордюры режутся точно, а вдали от перекрёстков вершин мало. */
export function makeStations(pts: Vec2[], closed: boolean, step = 4, fine?: { pts: Vec2[]; radius: number; step: number }): Station[] {
  let line = dedupePoints(pts);
  if (closed && line.length > 2) line = [...line, line[0]];
  if (line.length < 2) return [];
  const raw: Vec2[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]; const b = line[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let useStep = step;
    if (fine && fine.step < step) {
      const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2; const reach = fine.radius + len / 2;
      for (const f of fine.pts) if (Math.abs(f.x - mx) < reach && Math.abs(f.y - my) < reach && Math.hypot(f.x - mx, f.y - my) < reach) { useStep = fine.step; break; }
    }
    const n = Math.max(1, Math.ceil(len / useStep));
    for (let k = 1; k <= n; k++) raw.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  const n = raw.length;
  const seg = (i: number): Vec2 => {
    const a = raw[i]; const b = raw[i + 1];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const out: Station[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    let dir: Vec2;
    let k = 1;
    if (i === 0) dir = closed ? mid(seg(n - 2), seg(0)) : seg(0);
    else if (i === n - 1) dir = closed ? mid(seg(n - 2), seg(0)) : seg(n - 2);
    else dir = mid(seg(i - 1), seg(i));
    if ((i > 0 && i < n - 1) || closed) {
      const a = i === 0 || i === n - 1 ? seg(n - 2) : seg(i - 1);
      const b = i === 0 || i === n - 1 ? seg(0) : seg(i);
      const cos = Math.max(0.01, (a.x * b.x + a.y * b.y + 1) / 2); // cos² половинного угла
      k = Math.min(MITER_MAX, 1 / Math.sqrt(cos));
    }
    const l = Math.hypot(dir.x, dir.y) || 1;
    const t = { x: dir.x / l, y: dir.y / l };
    if (i > 0) s += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    out.push({ x: raw[i].x, y: raw[i].y, nx: -t.y * k, ny: t.x * k, s });
  }
  return out;
}
const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });

export const stationAt = (st: Station, d: number): Vec2 => ({ x: st.x + st.nx * d, y: st.y + st.ny * d });

// ---------- мосты и эстакады ----------

export const BRIDGE_TOP = 6;       // высота полотна над землёй на ровном участке, м
export const RAMP_SLOPE = 0.06;    // уклон съезда, 6 %
export const DECK_THICKNESS = 1.1;
export const PIER_STEP = 18;

/** Высота полотна над землёй вдоль оси: съезды у концов (если включены) и ровный пролёт; top — высота пролёта. */
export function deckHeights(st: Station[], closed = false, opt: { top?: number; rampStart?: boolean; rampEnd?: boolean } = {}): number[] {
  const top = opt.top ?? BRIDGE_TOP;
  const total = st.length ? st[st.length - 1].s : 0;
  if (closed || total <= 0) return st.map(() => top);
  const rs = opt.rampStart !== false; const re = opt.rampEnd !== false;
  const ramp = Math.min(total / ((rs ? 1 : 0) + (re ? 1 : 0) || 1), top / RAMP_SLOPE);
  const peak = Math.min(top, ramp * RAMP_SLOPE * 1.5);
  const k = (e: number): number => { const t = Math.min(1, Math.max(0, e)); return t * t * (3 - 2 * t); };
  return st.map((p) => {
    const a = rs ? k(p.s / ramp) : 1; const b = re ? k((total - p.s) / ramp) : 1;
    return peak * Math.min(a, b);
  });
}

/** Номера станций, на которых ставятся опоры: через PIER_STEP по оси, пока полотно выше 1,6 м. */
export function pierStations(st: Station[], z: number[]): number[] {
  const out: number[] = [];
  let next = PIER_STEP / 2;
  for (let i = 0; i < st.length; i++) {
    if (st[i].s >= next) {
      if (z[i] > 1.6) out.push(i);
      next += PIER_STEP;
    }
  }
  return out;
}

// ---------- разметка ----------

export type MarkColor = 'white' | 'yellow';
export interface MarkLine {
  /** Смещение от оси влево (+) или вправо (−), м. */
  offset: number;
  /** Штрих и пауза, м; нет — сплошная линия. */
  dash?: [number, number];
  width: number;
  color: MarkColor;
  kind: '1.1' | '1.3' | '1.5' | '1.2.1' | '1.2.2';
}

/**
 * Линии разметки по правилам России: осевая 1.1 (сплошная) на узких улицах и 1.3 на широких без разделительной полосы,
 * 1.5 — прерывистая между полосами одного направления и по оси двухполосной дороги, 1.2.1 — краевая на магистралях и мостах.
 * Разметка белая; жёлтая в России только временная, поэтому здесь не используется.
 */
export function markingLines(o: Pick<RoadObject, 'lanes' | 'laneWidth' | 'median' | 'widthOverride' | 'oneWay' | 'category' | 'level' | 'surface' | 'edgeLine'>): MarkLine[] {
  if (o.surface === 'gravel' || o.surface === 'dirt' || o.surface === 'cobble' || o.category === 'yard' || o.level === 'tunnel') return [];
  const w = roadWidth(o);
  const laneW = Math.max(2.5, (w - o.median) / o.lanes);
  const lines: MarkLine[] = [];
  const dashed = (offset: number): MarkLine => ({ offset, dash: o.category === 'highway' || o.category === 'arterial' ? [3, 9] : [2, 6], width: 0.14, color: 'white', kind: '1.5' });
  const solid = (offset: number, kind: MarkLine['kind'] = '1.1', width = 0.15): MarkLine => ({ offset, width, color: 'white', kind });
  const edge = o.edgeLine;
  const half = w / 2;
  if (edge && w >= 5) for (const s of [-1, 1]) lines.push(solid(s * (half - 0.25), '1.2.1', 0.14));
  if (o.oneWay) {
    for (let k = 1; k < o.lanes; k++) lines.push(dashed(-half + k * laneW));
    return lines;
  }
  if (o.median > 0 && o.lanes >= 2) {
    const per = Math.max(1, Math.floor(o.lanes / 2));
    for (const s of [-1, 1]) {
      lines.push(solid(s * (o.median / 2 + 0.25), '1.2.2', 0.14));
      for (let k = 1; k < per; k++) lines.push(dashed(s * (o.median / 2 + k * laneW)));
    }
    return lines;
  }
  if (o.lanes === 1) return lines;
  // граница двух встречных потоков: ближайшая к оси граница полос
  const centerIndex = Math.round(o.lanes / 2);
  const center = -half + centerIndex * laneW;
  if (o.lanes === 2) lines.push(o.category === 'street' && w < 6.5 ? solid(0, '1.1') : dashed(0));
  else lines.push(solid(center, '1.3'));
  for (let k = 1; k < o.lanes; k++) if (k !== centerIndex) lines.push(dashed(-half + k * laneW));
  return lines;
}

/** Отрезки [от, до] вдоль оси (по расстоянию s), на которых линия рисуется; сплошная — один отрезок. */
export function dashIntervals(total: number, dash?: [number, number], phase = 0): Array<[number, number]> {
  if (!dash) return [[0, total]];
  const out: Array<[number, number]> = [];
  const period = dash[0] + dash[1];
  for (let s = -((phase % period) + period) % period; s < total; s += period) {
    const a = Math.max(0, s); const b = Math.min(total, s + dash[0]);
    if (b - a > 0.2) out.push([a, b]);
  }
  return out;
}

/** Другая дорога на том же уровне, внутри проезжей части которой разметка и бордюры прерываются (перекрёстки). */
export interface Cutter { line: Vec2[]; closed: boolean; half: number; /** Дополнительный запас вокруг проезжей части, м (длина прямого участка до начала скругления). */ reach?: number }

export function cuttersFor(self: RoadObject, others: RoadObject[]): Cutter[] {
  const out: Cutter[] = [];
  for (const r of others) {
    if (r.id === self.id || r.level !== self.level || r.deletedAt !== null) continue;
    out.push({ line: centerline(r), closed: r.closed, half: roadWidth(r) / 2 });
  }
  return out;
}

const boxes = new WeakMap<Cutter, [number, number, number, number]>();
function boxOf(c: Cutter): [number, number, number, number] {
  let b = boxes.get(c);
  if (!b) {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of c.line) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    b = [x0, y0, x1, y1]; boxes.set(c, b);
  }
  return b;
}

export const insideAny = (p: Vec2, cutters: Cutter[], shrink = 0.2): boolean => {
  for (const c of cutters) {
    const lim = c.half + (c.reach ?? 0) - shrink;
    if (lim <= 0) continue;
    const b = boxOf(c);
    if (p.x < b[0] - lim || p.x > b[2] + lim || p.y < b[1] - lim || p.y > b[3] + lim) continue; // быстро отсекаем далёкие дороги
    if (distanceToPolyline(p, c.line, c.closed) < lim) return true;
  }
  return false;
};

// ---------- фонари ----------

export interface LampSpot { i: number; x: number; y: number; /** Направление от столба к проезжей части (единичный вектор). */ dx: number; dy: number; side: 1 | -1 | 0 }

/** Места фонарных столбов вдоль дороги: шаг зависит от категории, на перекрёстках столбы не ставятся. */
export function lampSpots(o: RoadObject, st: Station[], cutters: Cutter[], blockers: Cutter[] = []): LampSpot[] {
  if (o.lamps === 'none' || o.level === 'tunnel' || st.length < 2) return [];
  const w = roadWidth(o);
  const bridge = o.level === 'bridge';
  const step = o.category === 'highway' ? 45 : o.category === 'arterial' ? 38 : 32;
  const total = st[st.length - 1].s;
  const mode = bridge && o.lamps === 'median' ? 'both' : o.lamps;
  const out: LampSpot[] = [];
  const out0 = bridge ? w / 2 + 0.25 : w / 2 + (o.sidewalk > 1.2 ? 0.7 : 0.55);
  let k = 0;
  for (let s = Math.min(step / 2, total / 2); s <= total + 1e-6; s += step) {
    const i = nearest(st, s);
    const p = st[i];
    const len = Math.hypot(p.nx, p.ny) || 1;
    const nx = p.nx / len; const ny = p.ny / len;
    const place = (d: number, side: 1 | -1 | 0): void => {
      const pos = { x: p.x + p.nx * d, y: p.y + p.ny * d };
      if (!bridge && (insideAny(pos, cutters, -1.2) || insideAny(pos, blockers, 0))) return;
      out.push({ i, x: pos.x, y: pos.y, dx: side === 0 ? ny : -side * nx, dy: side === 0 ? -nx : -side * ny, side });
    };
    if (mode === 'median') place(0, 0);
    else if (mode === 'both') { place(out0, 1); place(-out0, -1); }
    else place(k % 2 === 0 ? -out0 : out0, k % 2 === 0 ? -1 : 1);
    k++;
  }
  return out;
}

function nearest(st: Station[], s: number): number {
  let lo = 0; let hi = st.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (st[m].s < s) lo = m + 1; else hi = m; }
  return lo;
}

/** Высота опоры фонаря по категории дороги, м. */
export const lampHeight = (o: Pick<RoadObject, 'category' | 'level'>): number => (o.category === 'highway' ? 11 : o.category === 'arterial' ? 10 : o.level === 'bridge' ? 8.5 : 8);

/** Вычитает из отрезков a отрезки b. */
export function subtractIntervals(a: Array<[number, number]>, b: Array<[number, number]>): Array<[number, number]> {
  let out = a;
  for (const [x0, x1] of b) {
    const next: Array<[number, number]> = [];
    for (const [s0, s1] of out) {
      if (x1 <= s0 || x0 >= s1) { next.push([s0, s1]); continue; }
      if (x0 > s0) next.push([s0, x0]);
      if (x1 < s1) next.push([x1, s1]);
    }
    out = next;
  }
  return out.filter(([s0, s1]) => s1 - s0 > 0.05);
}

/** Объединяет пересекающиеся отрезки. */
export function mergeIntervals(a: Array<[number, number]>): Array<[number, number]> {
  const s = [...a].sort((p, q) => p[0] - q[0]);
  const out: Array<[number, number]> = [];
  for (const iv of s) { const last = out[out.length - 1]; if (last && iv[0] <= last[1] + 0.01) last[1] = Math.max(last[1], iv[1]); else out.push([iv[0], iv[1]]); }
  return out;
}

/** Номер ближайшей к точке станции. */
export function nearestStation(st: Station[], x: number, y: number): number {
  let best = 0; let bd = Infinity;
  for (let i = 0; i < st.length; i++) { const d = (st[i].x - x) ** 2 + (st[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
