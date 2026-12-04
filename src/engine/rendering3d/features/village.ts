/**
 * Деревня и дачи: избы (сруб, обшитая изба, двухэтажный купеческий дом), дачные и огородные участки.
 * Геометрия строится из размеров: при изменении длины, ширины, высоты стен и этажности достраиваются брёвна, окна,
 * наличники и ограда, а не растягиваются. Начало координат — центр пятна, передняя сторона смотрит в −Y.
 */
import type { FeatureObject } from '@/types/objects';
import { tileUv } from '../facade/atlas';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel, face, panel, slab, SIDES, type Side } from './arch';
import { fenceRun } from './fences';
import { Pen, ribbon, rng } from './kit';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export type HouseKind = 'log' | 'board' | 'merchant';

/** Цвета кровли: идентификатор хранится в объекте (поле «Вид крыши»). */
export const HOUSE_ROOFS: Record<string, number> = { slate: 0x7f8488, green: 0x3f6d4c, red: 0x8f3f35, brown: 0x6b4b3a, tes: 0x85775f };

const WALL: Record<HouseKind, number> = { log: 0xa8784a, board: 0x8d6b44, merchant: 0x5b3431 };
const TRIM: Record<HouseKind, number> = { log: 0xf0ece0, board: 0xf1eee4, merchant: 0xf4f1e8 };
const ROOF: Record<HouseKind, string> = { log: 'slate', board: 'green', merchant: 'red' };
const STUCCO = 0xe8e3d6;
const PLINTH = 0x8e8b83;
const DARK_WOOD = 0x3b2a20;
const BRICK = 0x8f5a47;
const FOUNDATION = 0.5;

/** Параметры дома для построителя. */
export interface HouseSpec {
  L: number;
  W: number;
  /** Высота стен от цоколя до карниза. */
  H: number;
  floors: number;
  kind: HouseKind;
  wall: number;
  trim: number;
  roof: string;
  seed: number;
  blank: ReadonlySet<string>;
  porch: boolean;
  chimney: 'brick' | 'pipe' | 'none';
  antenna?: boolean;
}

// ---------------------------------------------------------------- резные детали

/** Зубчатая кромка («городки»): ряд треугольников вдоль стены; up — зубцы вверх, иначе вниз. */
function lace(q: Pen, u0: number, u1: number, z: number, h: number, teeth: number, color: number, up: boolean, d: number): void {
  const n = Math.max(2, teeth);
  for (let i = 0; i < n; i++) {
    const a = u0 + ((u1 - u0) * i) / n; const b = u0 + ((u1 - u0) * (i + 1)) / n;
    q.tri([a, -d, z], [b, -d, z], [(a + b) / 2, -d, z + (up ? h : -h)], color);
  }
}

interface WinOpts { w: number; h: number; trim: number; carved: boolean; rich?: boolean; tile?: 'oldA' | 'oldB' }

/** Окно с наличником: рама, откосы, подоконник, у резных — «городки» сверху и «полотенце» снизу. */
function win(q: Pen, u: number, zb: number, o: WinOpts): void {
  const { w, h, trim, carved } = o;
  const t = 0.12;
  atlasPanel(q, u - w / 2, u + w / 2, zb, zb + h, 0.03, o.tile ?? 'oldB');
  slab(q, u - w / 2 - t, u - w / 2, zb - 0.02, zb + h + t, 0.07, trim);
  slab(q, u + w / 2, u + w / 2 + t, zb - 0.02, zb + h + t, 0.07, trim);
  slab(q, u - w / 2 - t, u + w / 2 + t, zb + h, zb + h + t, 0.08, trim);
  slab(q, u - w / 2 - t * 1.4, u + w / 2 + t * 1.4, zb - 0.1, zb - 0.02, 0.14, shade(trim, -0.06));
  if (!carved) return;
  const x0 = u - w / 2 - t; const x1 = u + w / 2 + t;
  lace(q, x0, x1, zb + h + t, 0.15, Math.round((x1 - x0) / 0.14), trim, true, 0.085);
  // навершие: центральный «кокошник»
  const top = zb + h + t + 0.15;
  const cw = Math.min(0.55, (x1 - x0) * 0.55);
  q.tri([u - cw / 2, -0.09, top], [u + cw / 2, -0.09, top], [u, -0.09, top + cw * 0.95], trim);
  lace(q, u - cw / 2, u + cw / 2, top, 0.09, 4, shade(trim, -0.08), true, 0.095);
  // «полотенце» под подоконником
  slab(q, x0, x1, zb - 0.3, zb - 0.1, 0.06, trim);
  lace(q, x0, x1, zb - 0.3, 0.16, Math.round((x1 - x0) / 0.15), trim, false, 0.065);
  if (o.rich) {
    // купеческий дом: боковые пилястры с капителями
    for (const s of [-1, 1]) {
      const cx = u + s * (w / 2 + t + 0.1);
      slab(q, cx - 0.07, cx + 0.07, zb - 0.1, zb + h + t + 0.15, 0.1, trim);
      slab(q, cx - 0.1, cx + 0.1, zb + h + t + 0.15, zb + h + t + 0.24, 0.12, shade(trim, -0.1));
    }
  }
}

function door(q: Pen, u: number, z0: number, w: number, h: number, trim: number, carved: boolean): void {
  atlasPanel(q, u - w / 2, u + w / 2, z0, z0 + h, 0.04, 'door');
  const t = 0.1;
  slab(q, u - w / 2 - t, u - w / 2, z0, z0 + h + t, 0.08, trim);
  slab(q, u + w / 2, u + w / 2 + t, z0, z0 + h + t, 0.08, trim);
  slab(q, u - w / 2 - t * 1.3, u + w / 2 + t * 1.3, z0 + h, z0 + h + t, 0.1, trim);
  if (carved) lace(q, u - w / 2 - t, u + w / 2 + t, z0 + h + t, 0.13, 7, trim, true, 0.09);
}

// ---------------------------------------------------------------- стены

/** Сруб «в обло»: ряды брёвен, на углах концы выпускаются через ряд. */
function logWalls(p: Pen, L: number, W: number, z0: number, H: number, color: number, r: () => number): void {
  const rad = 0.135;
  const n = Math.max(2, Math.round((H - rad * 2) / (rad * 1.8)) + 1);
  const step = (H - rad * 2) / (n - 1);
  const ext = 0.24;
  // тёмная сердцевина закрывает щели между брёвнами и проёмы окон
  p.box(0, 0, z0, L - rad * 1.2, W - rad * 1.2, H, shade(color, -0.5));
  for (let i = 0; i < n; i++) {
    const z = z0 + rad + step * i;
    const alongX = i % 2 === 0;
    for (const s of [-1, 1]) {
      const c = shade(color, (r() - 0.5) * 0.18);
      const c2 = shade(color, (r() - 0.5) * 0.18);
      // продольные брёвна лежат по длинным стенам, поперечные — по торцам
      const xa = alongX ? L / 2 + ext : L / 2 - rad; const ya = alongX ? W / 2 - rad : W / 2 + ext;
      p.tube([-xa, s * (W / 2 - rad), z], [xa, s * (W / 2 - rad), z], rad, rad, c, 7, true);
      p.tube([s * (L / 2 - rad), -ya, z], [s * (L / 2 - rad), ya, z], rad, rad, c2, 7, true);
    }
  }
  p.box(0, 0, z0 + H - 0.02, L, W, 0.04, shade(color, -0.45));
}

/** Стены, обшитые доской: горизонтальные пазы и угловые доски. */
function sidingWalls(p: Pen, L: number, W: number, z0: number, H: number, color: number, trim: number, groove = 0.17): void {
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    panel(q, -len / 2, len / 2, z0, z0 + H, 0, color);
    for (let z = z0 + groove; z < z0 + H - 0.04; z += groove) panel(q, -len / 2, len / 2, z - 0.012, z + 0.012, 0.012, shade(color, -0.3));
    slab(q, -len / 2 - 0.07, -len / 2 + 0.09, z0, z0 + H, 0.07, trim);
    slab(q, len / 2 - 0.09, len / 2 + 0.07, z0, z0 + H, 0.07, trim);
  }
  p.box(0, 0, z0 + H - 0.02, L, W, 0.04, shade(color, -0.45));
}

/** Оштукатуренный этаж с «русты»: швы-блоки и цоколь. */
function stuccoWalls(p: Pen, L: number, W: number, z0: number, H: number, color: number): void {
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    panel(q, -len / 2, len / 2, z0, z0 + H, 0, color, 'plaster', 5);
    const course = 0.5;
    for (let z = z0 + course; z < z0 + H - 0.1; z += course) panel(q, -len / 2, len / 2, z - 0.014, z + 0.014, 0.012, shade(color, -0.18));
    for (let u = -len / 2 + 0.9; u < len / 2 - 0.4; u += 1.8) {
      for (let z = z0 + course * 0.5; z < z0 + H - 0.2; z += course * 2) panel(q, u - 0.012, u + 0.012, z - course * 0.5, z + course * 0.5, 0.012, shade(color, -0.16));
    }
  }
}

// ---------------------------------------------------------------- крыша

/**
 * Двускатная крыша: конёк вдоль X, скаты ±Y. Щипцы забраны вертикальной доской, по скату — причелины,
 * у резных — «городки». z — отметка карниза стены.
 */
function gableRoof(p: Pen, len: number, span: number, z: number, rise: number, color: number, board: number, trim: number, carved: boolean): void {
  const ox = 0.4; const oy = 0.55;
  const slope = rise / (span / 2);
  const zE = z - oy * slope;
  const x0 = -len / 2 - ox; const x1 = len / 2 + ox; const yE = span / 2 + oy; const zR = z + rise;
  const sl = Math.hypot(yE, zR - zE);
  const uv = (w: number, h: number): { u0: number; v0: number; u1: number; v1: number } => ({ u0: 0, v0: 0, u1: w / 3, v1: h / 3 });
  p.quad([x0, -yE, zE], [x1, -yE, zE], [x1, 0, zR], [x0, 0, zR], color, 'roofSheet', uv(x1 - x0, sl));
  p.quad([x1, yE, zE], [x0, yE, zE], [x0, 0, zR], [x1, 0, zR], shade(color, -0.1), 'roofSheet', uv(x1 - x0, sl));
  p.box(0, 0, zR - 0.03, x1 - x0 + 0.04, 0.2, 0.12, shade(color, -0.32));
  // подзоры (карнизные доски) вдоль свесов
  for (const sy of [-1, 1]) {
    p.beam([x0, sy * yE, zE + 0.04], [x1, sy * yE, zE + 0.04], 0.17, trim);
    if (carved) {
      const n = Math.round((x1 - x0) / 0.2);
      for (let i = 0; i < n; i++) {
        const a = x0 + ((x1 - x0) * i) / n; const b = x0 + ((x1 - x0) * (i + 1)) / n;
        p.tri([a, sy * yE, zE - 0.05], [b, sy * yE, zE - 0.05], [(a + b) / 2, sy * yE, zE - 0.2], trim);
      }
    }
  }
  const n = Math.max(4, Math.round(span / 0.22) & ~1);
  for (const s of [-1, 1]) {
    const x = s * (len / 2);
    const hy = (y: number): number => rise * (1 - Math.abs(y) / (span / 2));
    for (let i = 0; i < n; i++) {
      const ya = -span / 2 + (span * i) / n; const yb = -span / 2 + (span * (i + 1)) / n;
      p.quad([x, ya, z], [x, yb, z], [x, yb, z + hy(yb)], [x, ya, z + hy(ya)], shade(board, (i % 2 ? -0.07 : 0.03)));
    }
    // причелины
    const xr = s * (len / 2 + ox - 0.05);
    for (const sy of [-1, 1]) {
      const a: [number, number] = [sy * yE, zE]; const b: [number, number] = [0, zR];
      p.beam([xr, a[0], a[1]], [xr, b[0], b[1]], 0.19, trim);
      if (!carved) continue;
      const dl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dir: [number, number] = [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl];
      let nrm: [number, number] = [dir[1], -dir[0]];
      if (nrm[1] > 0) nrm = [-nrm[0], -nrm[1]];
      const m = Math.round(dl / 0.2);
      for (let k = 0; k < m; k++) {
        const t0 = (k / m) * dl; const t1 = ((k + 1) / m) * dl; const tm = (t0 + t1) / 2;
        const P = (t: number, off = 0): P3 => [xr, a[0] + dir[0] * t + nrm[0] * off, a[1] + dir[1] * t + nrm[1] * off];
        p.tri(P(t0, 0.07), P(t1, 0.07), P(tm, 0.22), trim);
      }
    }
  }
}

function chimney(p: Pen, kind: 'brick' | 'pipe', x: number, z: number, top: number): void {
  if (kind === 'pipe') {
    p.cylinder(x, 0, z, 0.1, top - z, 0x6e7276, 8, true);
    p.cone(x, 0, top, 0.2, 0.18, 0x55595c, 8);
    return;
  }
  p.box(x, 0, z, 0.58, 0.58, top - z, BRICK, 'brick', 1.2);
  p.box(x, 0, top, 0.76, 0.76, 0.1, 0x5a5550);
  p.box(x, 0, top + 0.1, 0.5, 0.5, 0.08, 0x2c2a29);
}

function antenna(p: Pen, x: number, z: number): void {
  const top = z + 3.1;
  p.beam([x, 0, z], [x, 0, top], 0.04, 0x8d9498);
  for (let i = 0; i < 4; i++) p.beam([x, -0.55 + i * 0.02, top - 0.2 - i * 0.55], [x, 0.55, top - 0.2 - i * 0.55], 0.025, 0x8d9498);
  p.beam([x, 0.55, top - 0.2], [x, 0.55, top - 1.75], 0.025, 0x8d9498);
}

// ---------------------------------------------------------------- дом целиком

export function houseBody(p: Pen, s: HouseSpec): void {
  const { L, W, H, kind } = s;
  const floors = clamp(Math.round(s.floors), 1, 3);
  const r = rng(s.seed);
  // резные наличники — у обшитой избы и купеческого дома; «городки» по краю крыши — у всех изб
  const carved = kind !== 'log';
  const z0 = FOUNDATION;
  const fh = H / floors;
  const roofColor = HOUSE_ROOFS[s.roof] ?? HOUSE_ROOFS[ROOF[kind]];

  p.shadow(0, 0, L * 0.68, W * 0.7);
  // фундамент: ленточный, чуть шире стен
  p.box(0, 0, 0, L + 0.14, W + 0.14, z0, PLINTH, 'concrete', 2.2, false);

  // стены
  if (kind === 'log') logWalls(p, L, W, z0, H, s.wall, r);
  else if (kind === 'board') sidingWalls(p, L, W, z0, H, s.wall, s.trim);
  else {
    stuccoWalls(p, L, W, z0, fh, STUCCO);
    if (floors > 1) sidingWalls(p, L, W, z0 + fh, H - fh, s.wall, s.trim, 0.2);
    for (const side of SIDES) {
      const { q, len } = face(p, side, L, W);
      // междуэтажный пояс с «зубчиками»
      slab(q, -len / 2 - 0.1, len / 2 + 0.1, z0 + fh - 0.16, z0 + fh + 0.1, 0.12, s.trim);
      for (let u = -len / 2 + 0.15; u < len / 2 - 0.15; u += 0.3) panel(q, u, u + 0.14, z0 + fh - 0.3, z0 + fh - 0.16, 0.13, shade(s.trim, -0.08));
    }
  }

  // окна и двери
  const wh = Math.min(kind === 'merchant' ? 1.7 : 1.35, fh * 0.55);
  const ww = kind === 'merchant' ? 1.15 : 0.95;
  const frontBays = clamp(Math.round((L - 1.0) / (kind === 'merchant' ? 3.4 : 2.35)), 1, 14);
  const doorU = kind === 'merchant' ? -L / 2 + L / (2 * frontBays) : L >= 6.5 ? L / 2 - 1.5 : 0;
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    const blank = s.blank.has(side);
    const bays = side === 'front' ? frontBays : clamp(Math.round((len - 1.0) / (kind === 'merchant' ? 3.4 : 2.35)), 1, 14);
    if (side === 'right' || side === 'left') {
      if (!blank) for (let f = 0; f < floors; f++) {
        const zb = z0 + fh * f + Math.max(0.8, (fh - wh) * 0.5);
        const nw = len >= 4.6 ? clamp(Math.round((len - 1.2) / 2.6), 1, 3) : 1;
        if (len < 3) continue;
        for (let i = 0; i < nw; i++) win(q, ((i + 0.5) / nw - 0.5) * len * 0.78, zb, { w: ww, h: wh, trim: s.trim, carved, rich: kind === 'merchant' });
      }
      continue;
    }
    for (let f = 0; f < floors; f++) {
      const zb = z0 + fh * f + Math.max(0.8, (fh - wh) * 0.5);
      for (let i = 0; i < bays; i++) {
        const u = -len / 2 + (len * (i + 0.5)) / bays;
        const onDoor = side === 'front' && f === 0 && (kind === 'merchant' ? i === 0 : Math.abs(u - doorU) < 1.55);
        if (onDoor || blank) continue;
        win(q, u, zb, { w: ww, h: wh, trim: s.trim, carved, rich: kind === 'merchant' });
      }
    }
    if (side === 'front') {
      const dw = 0.95; const dh = Math.min(2.05, fh * 0.8);
      if (kind === 'merchant') door(q, doorU, z0, 1.1, Math.min(2.4, fh * 0.82), s.trim, true);
      else {
        door(q, doorU, z0, dw, dh, s.trim, carved);
        if (s.porch) porch(q, doorU, z0, s.trim, roofColor, true, s.wall);
      }
    }
  }

  // крыша
  const topZ = z0 + H;
  if (kind === 'merchant') {
    // щипец смотрит на улицу: конёк идёт вдоль Y
    const rise = clamp((L / 2) * 0.55, 1.2, 4.5);
    gableRoof(p.at(0, 0, 90), W, L, topZ, rise, roofColor, shade(s.wall, 0.05), s.trim, true);
    const { q } = face(p, 'front', L, W);
    win(q, 0, topZ + 0.45, { w: 0.9, h: Math.min(1.3, rise * 0.55), trim: s.trim, carved: true, rich: true });
    slab(q, -L / 2 - 0.2, L / 2 + 0.2, topZ - 0.18, topZ + 0.06, 0.2, s.trim);
    if (s.chimney !== 'none') chimney(p, 'brick', 0, topZ, topZ + rise + 0.9);
  } else {
    const rise = clamp((W / 2) * 0.65, 0.9, 4.2);
    gableRoof(p, L, W, topZ, rise, roofColor, kind === 'log' ? shade(s.wall, 0.12) : shade(s.wall, 0.04), s.trim, true);
    if (rise > 1.5) {
      for (const side of ['left', 'right'] as Side[]) {
        const { q } = face(p, side, L, W);
        win(q, 0, topZ + 0.4, { w: 0.7, h: Math.min(0.95, rise * 0.45), trim: s.trim, carved });
      }
    }
    if (s.chimney !== 'none') chimney(p, s.chimney, -L * 0.2, topZ, topZ + rise + 0.8);
    if (s.antenna) antenna(p, L * 0.28, topZ + rise - 0.05);
  }
}

/** Крыльцо с навесом: площадка, ступени, столбики и односкатная крыша. q — перо передней стены. */
function porch(q: Pen, u: number, z0: number, trim: number, roofColor: number, carved: boolean, wall: number): void {
  const deck = shade(wall, -0.25);
  slab(q, u - 1.0, u + 1.0, 0, z0 - 0.04, 1.55, deck, 'solid');
  slab(q, u - 0.8, u + 0.8, 0, z0 * 0.5, 2.0, shade(deck, -0.05), 'solid');
  for (const s of [-1, 1]) {
    q.box(u + s * 0.92, -1.45, z0, 0.13, 0.13, 1.95, trim);
    q.beam([u + s * 0.92, -1.45, z0 + 1.15], [u + s * 0.92, -0.1, z0 + 1.15], 0.07, trim);
    q.beam([u + s * 0.92, -1.45, z0 + 0.5], [u + s * 0.92, -0.1, z0 + 0.5], 0.06, trim);
  }
  const top = z0 + 2.2;
  q.quad([u - 1.15, 0, top + 0.28], [u + 1.15, 0, top + 0.28], [u + 1.15, -1.85, top - 0.18], [u - 1.15, -1.85, top - 0.18], roofColor, 'roofSheet', { u0: 0, v0: 0, u1: 0.8, v1: 0.7 });
  q.beam([u - 1.15, -1.85, top - 0.16], [u + 1.15, -1.85, top - 0.16], 0.15, trim);
  if (carved) for (let i = 0; i < 9; i++) {
    const a = u - 1.15 + (2.3 * i) / 9; const b = u - 1.15 + (2.3 * (i + 1)) / 9;
    q.tri([a, -1.85, top - 0.22], [b, -1.85, top - 0.22], [(a + b) / 2, -1.85, top - 0.42], trim);
  }
}

// ---------------------------------------------------------------- изба как объект окружения

export function izba(p: Pen, o: FeatureObject): void {
  const kind: HouseKind = o.variant === 'board' ? 'board' : o.variant === 'merchant' ? 'merchant' : 'log';
  houseBody(p, {
    L: o.length, W: o.width, H: o.height, floors: Math.round(o.tiers), kind,
    wall: o.color ? hexColor(o.color) : WALL[kind], trim: o.accent ? hexColor(o.accent) : TRIM[kind],
    roof: o.roof || ROOF[kind], seed: o.seed % 12, blank: new Set(o.blank.split(',').filter(Boolean)),
    porch: kind !== 'merchant', chimney: 'brick', antenna: kind !== 'merchant' && o.seed % 3 !== 0,
  });
}

// ---------------------------------------------------------------- хозяйственные постройки

function sheet(p: Pen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): void {
  p.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], color, 'roofSheet', { u0: 0, v0: 0, u1: (x1 - x0) / 3, v1: Math.hypot(y1 - y0, z1 - z0) / 3 });
}

/** Сарай или будка с односкатной крышей; дверь на передней (−Y) стороне. */
export function shed(p: Pen, w: number, d: number, h: number, color: number, roofColor: number, doorTile = true): void {
  p.shadow(0, 0, w * 0.7, d * 0.7);
  p.box(0, 0, 0.12, w, d, h, color);
  const front = h + 0.4; const back = h + 0.05;
  p.quad([-w / 2, -d / 2, 0.12 + h], [w / 2, -d / 2, 0.12 + h], [w / 2, -d / 2, 0.12 + front], [-w / 2, -d / 2, 0.12 + front], color);
  for (const s of [-1, 1]) p.quad([s * w / 2, -d / 2, 0.12 + h], [s * w / 2, d / 2, 0.12 + h], [s * w / 2, d / 2, 0.12 + back], [s * w / 2, -d / 2, 0.12 + front], shade(color, -0.08));
  sheet(p, -w / 2 - 0.2, w / 2 + 0.2, -d / 2 - 0.3, d / 2 + 0.3, 0.12 + front + 0.04, 0.12 + back + 0.04, roofColor);
  for (let x = -w / 2 + 0.35; x < w / 2 - 0.1; x += 0.35) p.box(x, -d / 2 - 0.01, 0.12, 0.025, 0.02, h, shade(color, -0.3));
  if (doorTile) p.quad([-0.4, -d / 2 - 0.03, 0.12], [0.4, -d / 2 - 0.03, 0.12], [0.4, -d / 2 - 0.03, 0.12 + Math.min(1.9, h - 0.15)], [-0.4, -d / 2 - 0.03, 0.12 + Math.min(1.9, h - 0.15)], 0xffffff, 'atlas', tileUv('door'));
}

/** Теплица: стальные дуги, лёгкое покрытие, торцы с дверью. Длина — вдоль X. */
function greenhouse(p: Pen, len: number, wid: number): void {
  const h = Math.min(wid * 0.62, 2.3);
  const rows = Math.max(3, Math.round(len / 1.0) + 1);
  const seg = 8;
  const arc = (i: number): P3 => [0, Math.cos((i / seg) * Math.PI) * (wid / 2), 0.3 + Math.sin((i / seg) * Math.PI) * h];
  p.box(0, 0, 0, len, wid, 0.3, 0x8a8271, 'solid');
  for (let k = 0; k < rows; k++) {
    const x = -len / 2 + (len * k) / (rows - 1);
    for (let i = 0; i < seg; i++) {
      const a = arc(i); const b = arc(i + 1);
      p.beam([x, a[1], a[2]], [x, b[1], b[2]], 0.06, 0xdfe3e1);
      if (k > 0) {
        const xp = -len / 2 + (len * (k - 1)) / (rows - 1);
        p.quad([xp, a[1], a[2]], [x, a[1], a[2]], [x, b[1], b[2]], [xp, b[1], b[2]], i % 2 ? 0xc6dccf : 0xd3e5d9);
      }
    }
  }
  p.beam([-len / 2, 0, 0.3 + h], [len / 2, 0, 0.3 + h], 0.07, 0xdfe3e1);
  for (const s of [-1, 1]) for (let i = 0; i < seg; i++) {
    const a = arc(i); const b = arc(i + 1);
    p.tri([s * len / 2, 0, 0.3], [s * len / 2, a[1], a[2]], [s * len / 2, b[1], b[2]], 0xcfe0d6);
  }
}

/** Грядки: ряды земляных гряд с растениями; rows идут вдоль X. */
function garden(p: Pen, w: number, d: number, density: number, r: () => number): void {
  if (w < 2 || d < 2) return;
  const rows = clamp(Math.floor(d / 1.5), 1, 14);
  const pitch = d / rows;
  const stepX = Math.max(0.42, w / 60 / Math.max(density, 0.2));
  for (let i = 0; i < rows; i++) {
    const y = -d / 2 + pitch * (i + 0.5);
    const bw = Math.min(0.95, pitch * 0.62);
    p.quad([-w / 2, y - bw / 2, 0.07], [w / 2, y - bw / 2, 0.07], [w / 2, y + bw / 2, 0.07], [-w / 2, y + bw / 2, 0.07], 0x6b523b, 'beds', { u0: 0, v0: 0, u1: w / 1.5, v1: bw / 1.5 });
    const kind = (i + Math.floor(r() * 3)) % 4;
    for (let x = -w / 2 + 0.4; x < w / 2 - 0.2; x += stepX) {
      const jitter = (r() - 0.5) * 0.08;
      if (r() > density + 0.35) continue;
      const g = shade(kind === 1 ? 0x86ad6d : 0x4e8a3c, (r() - 0.5) * 0.3);
      if (kind === 0) p.box(x, y + jitter, 0.07, 0.34, 0.3, 0.16, g);
      else if (kind === 1) p.cylinder(x, y + jitter, 0.07, 0.17, 0.2, g, 6, true);
      else if (kind === 2) { p.beam([x, y, 0.07], [x, y, 0.95], 0.03, 0x8a6c47); p.box(x, y, 0.3, 0.26, 0.26, 0.5, g); }
      else p.cone(x, y + jitter, 0.07, 0.13, 0.26, shade(0x5f9a45, (r() - 0.5) * 0.2), 5);
    }
  }
}

function barrel(p: Pen, x: number, y: number, color = 0x2f6288): void {
  p.cylinder(x, y, 0, 0.42, 0.95, color, 12, true);
  for (const z of [0.2, 0.75]) p.disc(x, y, z, 0.425, shade(color, -0.3), 12);
  p.shadow(x, y, 0.6, 0.6);
}

function woodpile(p: Pen, x: number, y: number, w: number, r: () => number): void {
  const rad = 0.085;
  const cols = Math.max(3, Math.floor(w / (rad * 2.1)));
  const rows = 6;
  p.box(x, y, 0, w + 0.2, 0.7, 0.1, 0x6b5235);
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols - (i % 2); k++) {
    const px = x - w / 2 + rad + (k + (i % 2 ? 0.5 : 0)) * (w / cols);
    p.tube([px, y - 0.28, 0.1 + rad + i * rad * 1.9], [px, y + 0.28, 0.1 + rad + i * rad * 1.9], rad, rad, shade(0xb98a55, (r() - 0.5) * 0.3), 5, true);
  }
  const top = 0.1 + rad * 2 + (rows - 1) * rad * 1.9 + 0.04;
  p.quad([x - w / 2 - 0.1, y - 0.4, top + 0.15], [x + w / 2 + 0.1, y - 0.4, top + 0.15], [x + w / 2 + 0.1, y + 0.4, top], [x - w / 2 - 0.1, y + 0.4, top], 0x6f6a62, 'roofSheet', { u0: 0, v0: 0, u1: 1, v1: 0.3 });
}

/** Колодец-журавль: сруб, столб и длинное плечо с противовесом. */
function well(p: Pen, x: number, y: number): void {
  const q = p.at(x, y);
  const logC = 0x8a6540;
  for (let i = 0; i < 4; i++) {
    const z = 0.13 + i * 0.22;
    for (const s of [-1, 1]) {
      q.tube([-0.55 - (i % 2) * 0.16, s * 0.42, z], [0.55 + (i % 2) * 0.16, s * 0.42, z], 0.11, 0.11, shade(logC, i % 2 ? 0.05 : -0.05), 6, true);
      q.tube([s * 0.42, -0.55 - ((i + 1) % 2) * 0.16, z + 0.04], [s * 0.42, 0.55 + ((i + 1) % 2) * 0.16, z + 0.04], 0.11, 0.11, shade(logC, i % 2 ? -0.05 : 0.05), 6, true);
    }
  }
  q.disc(0, 0, 0.7, 0.4, 0x1c2b31, 10);
  q.beam([0.9, 0, 0], [0.9, 0, 2.9], 0.16, 0x6b4f33);
  q.beam([-1.2, 0, 2.5], [2.9, 0, 3.55], 0.11, 0x6b4f33);
  q.wire([-1.2, 0, 2.5], [-1.2, 0, 1.2]);
  q.cylinder(-1.2, 0, 0.95, 0.15, 0.22, 0x555a5e, 8, true);
  q.box(2.95, 0, 3.35, 0.35, 0.3, 0.3, 0x756a5c);
  q.shadow(0, 0, 1.4, 1.1);
}

function compost(p: Pen, x: number, y: number): void {
  p.box(x, y, 0, 1.3, 1.2, 0.08, 0x5a4a37);
  for (const s of [-1, 1]) { p.box(x, y + s * 0.6, 0, 1.3, 0.05, 0.75, 0x8c6c47); p.box(x + s * 0.65, y, 0, 0.05, 1.2, 0.75, 0x7d6040); }
  p.cone(x, y, 0.08, 0.55, 0.45, 0x4f4331, 8);
}

// ---------------------------------------------------------------- участок

interface PlotStyle { fence: string; side: string; fenceColor: number; fenceH: number; sideH: number }

const PLOT: Record<string, PlotStyle> = {
  village: { fence: 'picket', side: 'planks', fenceColor: 0xa88961, fenceH: 1.45, sideH: 1.7 },
  dacha: { fence: 'profnastil', side: 'rabitz', fenceColor: 0x4d7a63, fenceH: 2, sideH: 1.7 },
  izbaDacha: { fence: 'picket', side: 'picket', fenceColor: 0x6a8f66, fenceH: 1.5, sideH: 1.5 },
  garden: { fence: 'rabitz', side: 'rabitz', fenceColor: 0x7e888c, fenceH: 1.6, sideH: 1.6 },
};

const GATE_W = 3.2;

/** Дачный или деревенский участок: ограда с воротами и калиткой, дом, постройки, грядки и деревья. */
export function dachaPlot(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const v = o.variant in PLOT ? o.variant : 'dacha';
  const st = PLOT[v];
  const r = rng(o.seed + 7);
  const hx = L / 2; const hy = W / 2;
  const fenceColor = o.color ? hexColor(o.color) : st.fenceColor;
  const roof = o.roof || (v === 'village' ? 'slate' : v === 'dacha' ? 'red' : 'green');
  const roofColor = HOUSE_ROOFS[roof] ?? HOUSE_ROOFS.slate;
  const trees = p.scene.trees;
  const tree = (species: string, x: number, y: number, height: number, crown: number): void => {
    trees.push({ species, x: Math.max(-hx + crown / 2, Math.min(hx - crown / 2, x)), y: Math.max(-hy + crown / 2, Math.min(hy - crown / 2, y)), z: 0, height, crown, rot: r() * 6, tone: r() });
  };

  // земля участка и дорожка к дому
  p.quad([-hx, -hy, 0.03], [hx, -hy, 0.03], [hx, hy, 0.03], [-hx, hy, 0.03], 0x78994f, 'grass', { u0: 0, v0: 0, u1: L / 4, v1: W / 4 });

  const gx = clamp(hx - 2.4, -hx + 3.4, hx - 2.2);
  const wicketX = gx - GATE_W / 2 - 0.9;

  // дом по виду участка
  const entry: { at: [number, number] | null } = { at: null };
  const sb = clamp(W * 0.12, 3, 7);
  const place = (hl: number, hw: number, kind: HouseKind, H: number, floors: number, wall: number, trim: number, roofId: string): void => {
    const cx = -hx + hl / 2 + clamp(L * 0.07, 1.4, 4);
    const cy = -hy + sb + hw / 2;
    houseBody(p.at(cx, cy), {
      L: hl, W: hw, H, floors, kind, wall, trim, roof: roofId, seed: o.seed % 12, blank: new Set(), porch: true,
      chimney: 'brick', antenna: v !== 'village',
    });
    entry.at = [cx + (hl >= 6.5 ? hl / 2 - 1.5 : 0), cy - hw / 2 - 1.9];
  };

  let houseBackY = -hy + sb;
  if (v === 'village') {
    const hl = clamp(L * 0.42, 7, 11.5); const hw = clamp(W * 0.19, 5.4, 7.2);
    place(hl, hw, 'log', 2.6, 1, WALL.log, TRIM.log, roof);
    houseBackY += hw;
  } else if (v === 'izbaDacha') {
    const hl = clamp(L * 0.34, 6.5, 9.5); const hw = clamp(W * 0.2, 5, 6.6);
    place(hl, hw, 'board', 2.5, 1, 0x6e7f58, TRIM.board, roof);
    houseBackY += hw;
  } else if (v === 'dacha') {
    const hl = clamp(L * 0.27, 5, 7.5); const hw = clamp(W * 0.22, 4.2, 6);
    place(hl, hw, 'board', 2.45, 1, 0xc6a46a, 0xf1eee4, roof);
    houseBackY += hw;
  }

  // ограда с воротами и калиткой
  const detailed = L + W < 120;
  const runs: Array<[number, number, number, number, 'front' | 'side']> = [
    [-hx, hy, hx, hy, 'side'], [-hx, -hy, -hx, hy, 'side'], [hx, -hy, hx, hy, 'side'],
    [-hx, -hy, wicketX - 0.5, -hy, 'front'], [wicketX + 0.5, -hy, gx - GATE_W / 2, -hy, 'front'], [gx + GATE_W / 2, -hy, hx, -hy, 'front'],
  ];
  for (const [ax, ay, bx, by, k] of runs) {
    if (Math.hypot(bx - ax, by - ay) < 0.6) continue;
    const kind = k === 'front' ? st.fence : st.side;
    const col = k === 'side' && (kind === 'rabitz') ? 0x7e888c : fenceColor;
    fenceRun(p, { x: ax, y: ay }, { x: bx, y: by }, kind, k === 'front' ? st.fenceH : st.sideH, col, r, detailed);
  }
  // ворота и калитка
  const leaf = shade(fenceColor, -0.12);
  for (const s of [-1, 1]) {
    const x0 = gx + s * 0.05; const x1 = gx + s * (GATE_W / 2 - 0.05);
    p.box((x0 + x1) / 2, -hy, 0.1, Math.abs(x1 - x0), 0.06, st.fenceH + 0.25, leaf);
    p.box((x0 + x1) / 2, -hy - 0.04, st.fenceH * 0.3, Math.abs(x1 - x0), 0.04, 0.1, shade(leaf, -0.25));
    p.box((x0 + x1) / 2, -hy - 0.04, st.fenceH * 0.78, Math.abs(x1 - x0), 0.04, 0.1, shade(leaf, -0.25));
  }
  for (const x of [gx - GATE_W / 2, gx, gx + GATE_W / 2, wicketX - 0.5, wicketX + 0.5]) p.box(x, -hy, 0, 0.2, 0.2, st.fenceH + 0.45, shade(fenceColor, -0.35));
  p.box(wicketX, -hy, 0.1, 0.92, 0.05, st.fenceH + 0.1, leaf);

  // дорожка от ворот к крыльцу
  const pathColor: Array<[number, number]> = [[-1, 0xb8ad97], [1, 0xb8ad97]];
  if (entry.at) {
    const [dx, dy] = entry.at;
    ribbon(p, [{ x: gx, y: -hy - 0.4 }, { x: gx, y: dy - 0.2 }, { x: dx, y: dy - 0.2 }, { x: dx, y: dy + 0.1 }], 0.55, 0.06, pathColor, 'gravel', 2);
  } else {
    ribbon(p, [{ x: gx, y: -hy - 0.4 }, { x: gx, y: -hy + clamp(W * 0.3, 4, 12) }], 0.55, 0.06, pathColor, 'gravel', 2);
  }

  // хозяйственные постройки и огород
  const backZone = hy - 1.2;
  const room = backZone - (houseBackY + 2.2); // свободная глубина за домом
  const gardenW = Math.max(0, L - 4);
  const dens = clamp(o.density, 0.1, 1);

  const addShed = (x: number, y: number, w: number, d: number, h: number, color: number, deg = 0): void => shed(p.at(x, y, deg), w, d, h, color, 0x6e665c);
  const wood = 0x8a6b46;

  if (v === 'village') {
    if (room > 4 && L > 14) {
      // баня и сарай у задней границы
      houseBody(p.at(hx - 3.9, hy - 3.4), { L: 4.4, W: 3.4, H: 2.2, floors: 1, kind: 'log', wall: WALL.log, trim: TRIM.log, roof: 'tes', seed: o.seed % 12, blank: new Set(), porch: false, chimney: 'pipe' });
      addShed(-hx + 3, hy - 2.2, 4.2, 3, 2.1, shade(wood, -0.1));
      woodpile(p, -hx + 7.4, hy - 1.1, 2.4, r);
    }
    if (W > 22 && L > 12) well(p, hx - 3.2, -hy + sb + 3);
    const gz = Math.min(room - 6.5, W * 0.3);
    if (gz > 3 && gardenW > 6) garden(p.at(0, houseBackY + 3 + gz / 2, 0), gardenW - 2, gz, dens, r);
    tree('birch', -hx + 1.8, -hy + 2.2, 13, 5.5);
    tree('birch', hx - 1.6, -hy + 3.6, 11, 5);
    if (L > 16) tree('apple', -hx + 3, houseBackY + 2.5, 4.5, 4.2);
    if (L > 20) tree('apple', hx - 3.5, houseBackY + 4.5, 4.5, 4.2);
    tree('bush', hx - 1.2, hy - 7.5, 1.8, 2.2);
    barrel(p, -hx + 0.9, houseBackY - 1.2);
  } else if (v === 'dacha') {
    if (room > 3.5) {
      greenhouse(p.at(hx - 3.7, hy - 4.2), 5.6, 3.2);
      addShed(-hx + 2.2, hy - 2, 3, 2.4, 2.1, 0x7a6a54);
      shed(p.at(-hx + 1.4, hy - 6.2, 0), 1.15, 1.15, 2.15, 0x84795f, 0x64605a, true); // дачный туалет
      compost(p, hx - 1.4, hy - 8.6);
    }
    const gz = Math.min(room - 6, W * 0.28);
    if (gz > 3 && gardenW > 6) garden(p.at(0, houseBackY + 3.2 + gz / 2, 0), gardenW - 2, gz, dens, r);
    barrel(p, -hx + 1.1, houseBackY + 0.6);
    barrel(p, -hx + 1.1, houseBackY + 1.7, 0x3d6b3a);
    for (const [fx, fy] of [[0.1, 0.72], [0.28, 0.5], [0.66, 0.46], [0.84, 0.64], [0.52, 0.8]] as const) if (L > 14) tree('apple', -hx + L * fx, -hy + W * fy, 4.6, 4.2);
    for (let i = 0; i < 4; i++) tree('bush', -hx + 1.5 + i * 2.1, hy - 0.9, 1.6, 2);
  } else if (v === 'izbaDacha') {
    if (room > 3.5 && L > 16) {
      houseBody(p.at(hx - 3.6, hy - 3.4), { L: 4.2, W: 3.4, H: 2.2, floors: 1, kind: 'log', wall: WALL.log, trim: TRIM.log, roof: 'brown', seed: o.seed % 12, blank: new Set(), porch: false, chimney: 'pipe' });
      addShed(-hx + 2.6, hy - 2.2, 3.4, 2.6, 2.1, 0x7a6a54);
      woodpile(p, -hx + 6.4, hy - 1.0, 2.2, r);
    }
    const gz = Math.min(room - 6.5, W * 0.3);
    if (gz > 3 && gardenW > 6) garden(p.at(0, houseBackY + 3.2 + gz / 2, 0), gardenW - 2, gz, dens, r);
    barrel(p, -hx + 1.1, houseBackY + 0.8);
    tree('apple', -hx + L * 0.12, -hy + W * 0.7, 4.8, 4.4);
    tree('apple', -hx + L * 0.46, houseBackY + 1.8, 4.6, 4.2);
    tree('birch', hx - 1.8, -hy + 5.2, 12, 5);
    for (let i = 0; i < 3; i++) tree('bush', hx - 1.4, hy - 8 - i * 2.2, 1.6, 2);
  } else {
    // огородный участок: сарайчик, грядки, теплица, бочки
    addShed(-hx + 2.4, -hy + 3.2, 3, 2.4, 2.1, 0x7a6a54, 0);
    if (W > 12) greenhouse(p.at(hx - 3, -hy + 6.2), 3.2, 2.6);
    garden(p.at(0, 3.2, 0), Math.max(0, L - 2.4), Math.max(0, W - 11), dens, r);
    barrel(p, hx - 1, -hy + 2.6);
    barrel(p, hx - 1, -hy + 3.7, 0x4b7a46);
    compost(p, -hx + 1.3, hy - 1.3);
    tree('apple', hx - 2.2, hy - 2.6, 4.4, 4);
  }
  p.shadow(0, 0, L * 0.7, W * 0.7);
}
