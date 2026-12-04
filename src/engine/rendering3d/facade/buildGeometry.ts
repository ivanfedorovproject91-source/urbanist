import {
  bayCount, cellKey, cellNoise, entranceBays, facadeEntrances, resolveStyle, STYLE_SPECS, wallTexture,
  type FacadeStyle, type StyleSpec, type WallSide,
} from '@/modules/buildings/facade';
import type { BuildingObject } from '@/types/objects';
import { tileUv, type AtlasTile } from './atlas';
import { hexColor, MeshBuilder, shade, type MaterialKey, type P3 } from './MeshBuilder';

/**
 * Процедурная геометрия одного здания в его локальных осях: X — длина, Y — ширина, Z — вверх.
 * Главный фасад (подъезды, входы) — сторона −Y. Всё строится из размеров и этажности.
 */

const WHITE = 0xffffff;
const CONCRETE = 0x9b9993;
const DARK = 0x3a3836;
const TRIM = 0xd6d2c6;
const RUST_DARK = 0x5a3a30;
const BRICK_RED = 0x8e5343;
const BALCONY_COLORS = [0x7a4a3c, 0x66705f, 0x7d8794, 0x8c867a, 0x6d4f45, 0x9a968c];
/** Предел ячеек «окно» на здание: у гигантских объектов пролёты укрупняются. */
const MAX_CELLS = 16000;
const OLD_STYLES: FacadeStyle[] = ['khrushchev-brick', 'khrushchev-panel', 'panel-low', 'panel-high', 'brezhnev', 'stalin', 'stalin-portico', 'house'];

/** Плоскость одного фасада: u — вдоль стены слева направо (если смотреть снаружи), off — наружу. */
interface Face { ox: number; oy: number; ux: number; uy: number; nx: number; ny: number; len: number }

interface Ctx {
  m: MeshBuilder;
  style: FacadeStyle;
  spec: StyleSpec;
  L: number;
  W: number;
  H: number;
  floors: number;
  fh: number;
  color: number;
  wall: MaterialKey;
  entrances: number;
  variant: number;
  bayScale: number;
  faces: { front: Face; right: Face; back: Face; left: Face };
  blankWalls: Set<WallSide>;
  blankCells: Set<string>;
  /** Грузовая платформа — без жёлтой линии безопасности. */
  cargo: boolean;
}

function makeFaces(L: number, W: number): Ctx['faces'] {
  const hl = L / 2; const hw = W / 2;
  return {
    front: { ox: -hl, oy: -hw, ux: 1, uy: 0, nx: 0, ny: -1, len: L },
    right: { ox: hl, oy: -hw, ux: 0, uy: 1, nx: 1, ny: 0, len: W },
    back: { ox: hl, oy: hw, ux: -1, uy: 0, nx: 0, ny: 1, len: L },
    left: { ox: -hl, oy: hw, ux: 0, uy: -1, nx: -1, ny: 0, len: W },
  };
}

const at = (f: Face, u: number, z: number, off: number): P3 => [f.ox + f.ux * u + f.nx * off, f.oy + f.uy * u + f.ny * off, z];

/** Прямоугольник на фасаде одним цветом. */
function rect(c: Ctx, f: Face, u0: number, u1: number, z0: number, z1: number, off: number, color: number, k: MaterialKey = 'solid'): void {
  if (u1 <= u0 || z1 <= z0) return;
  c.m.quad(k, at(f, u0, z0, off), at(f, u1, z0, off), at(f, u1, z1, off), at(f, u0, z1, off), color);
}

const sideOf = (c: Ctx, f: Face): WallSide => (f === c.faces.front ? 'front' : f === c.faces.back ? 'back' : f === c.faces.left ? 'left' : 'right');

/** Убрано ли окно в точке (u, z) стены: вся стена глухая или убрана эта ячейка сетки. */
function hidden(c: Ctx, f: Face, u: number, z: number): boolean {
  if (c.blankWalls.size === 0 && c.blankCells.size === 0) return false;
  const side = sideOf(c, f);
  if (c.blankWalls.has(side)) return true;
  if (c.blankCells.size === 0) return false;
  const endWall = c.spec.residential && (side === 'left' || side === 'right');
  const bays = bayCount(f.len, endWall ? 5.2 : c.spec.bay);
  const bay = Math.max(0, Math.min(bays - 1, Math.floor((u / f.len) * bays)));
  const floor = Math.max(0, Math.min(c.floors - 1, Math.floor(z / c.fh)));
  return c.blankCells.has(cellKey(side, bay, floor));
}

/** Окно, дверь или ворота из атласа. */
function tile(c: Ctx, f: Face, u0: number, u1: number, z0: number, z1: number, off: number, t: AtlasTile, tint = WHITE): void {
  if (u1 <= u0 || z1 <= z0) return;
  if (t !== 'door' && t !== 'gate' && t !== 'railing' && hidden(c, f, (u0 + u1) / 2, (z0 + z1) / 2)) return;
  c.m.quad('atlas', at(f, u0, z0, off), at(f, u1, z0, off), at(f, u1, z1, off), at(f, u0, z1, off), tint, tileUv(t));
}

/** Выступ на фасаде (козырёк, плита, карниз): параллелепипед от стены наружу на depth. */
function ledge(c: Ctx, f: Face, u0: number, u1: number, z0: number, z1: number, depth: number, color: number): void {
  const a = at(f, u0, z0, 0);
  const b = at(f, u1, z1, depth);
  c.m.box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), z0, Math.max(a[0], b[0]), Math.max(a[1], b[1]), z1, color);
}

/** Размер повтора фактуры стены (м по горизонтали и вертикали). */
function wallRepeat(c: Ctx, bayW: number): [number, number] {
  switch (c.wall) {
    case 'brick': return [2.4, 1.2];
    case 'panel': return [bayW, c.fh];
    case 'block': return [2.4, 1.6];
    case 'metal': return [2, 4];
    default: return [7, 7];
  }
}

function wallQuad(c: Ctx, f: Face, u0: number, u1: number, z0: number, z1: number, off: number, bayW: number, color = c.color): void {
  const [ru, rv] = wallRepeat(c, bayW);
  c.m.quad(c.wall, at(f, u0, z0, off), at(f, u1, z0, off), at(f, u1, z1, off), at(f, u0, z1, off), color,
    { u0: u0 / ru, u1: u1 / ru, v0: z0 / rv, v1: z1 / rv });
}

const baysOf = (c: Ctx, len: number): number => bayCount(len, c.spec.bay * c.bayScale);

function windowTile(c: Ctx, side: number, floor: number, bay: number): AtlasTile {
  const n = cellNoise(c.variant * 7 + side, floor, bay);
  switch (c.spec.window) {
    case 'old': return n < 0.3 ? 'plasticA' : n < 0.68 ? 'oldA' : 'oldB';
    case 'plastic': return n < 0.55 ? 'plasticA' : n < 0.85 ? 'plasticB' : 'oldA';
    case 'tall': return 'tall';
    case 'wide': return 'wide';
    case 'industrial': return 'industrial';
    default: return 'plasticA';
  }
}

/** Обычное окно в ячейке (пролёт × этаж). */
function windowCell(c: Ctx, f: Face, side: number, floor: number, bay: number, bayW: number): void {
  const w = bayW * c.spec.winW;
  const h = c.fh * c.spec.winH;
  const u = bay * bayW + (bayW - w) / 2;
  const z = floor * c.fh + (c.fh - h) * 0.58;
  if (hidden(c, f, u + w / 2, z + h / 2)) return;
  if (c.style === 'brezhnev' || c.style === 'stalin' || c.style === 'civic' || c.style === 'station' || c.style === 'palace' || c.style === 'palace-empire' || c.style === 'stalin-portico') {
    rect(c, f, u - 0.14, u + w + 0.14, z + h, z + h + Math.min(0.2, c.fh * 0.07), 0.05, c.style === 'brezhnev' ? CONCRETE : TRIM);
    rect(c, f, u - 0.08, u + w + 0.08, z - 0.09, z, 0.07, c.style === 'brezhnev' ? CONCRETE : TRIM);
  } else if (OLD_STYLES.includes(c.style)) {
    rect(c, f, u - 0.05, u + w + 0.05, z - 0.07, z, 0.07, 0x85827c);
  }
  tile(c, f, u, u + w, z, z + h, 0.04, windowTile(c, side, floor, bay));
}

/** Балкон или лоджия с балконной дверью за ним. */
function balcony(c: Ctx, f: Face, side: number, floor: number, bay: number, bayW: number): void {
  const loggia = c.spec.balconies === 'loggia';
  const w = Math.min(bayW * (loggia ? 0.96 : 0.9), loggia ? 3.6 : 3);
  const u0 = bay * bayW + (bayW - w) / 2;
  const u1 = u0 + w;
  const z = floor * c.fh;
  if (hidden(c, f, u0 + w / 2, z + c.fh / 2)) return;
  const k = c.fh / 2.8;
  const depth = loggia ? 0.75 : 0.95;
  const guard = Math.min(1.05 * k, c.fh * 0.42);
  const noise = cellNoise(c.variant * 13 + side, floor, bay);
  const glazed = noise < (loggia ? 0.68 : 0.3);

  tile(c, f, u0 + w * 0.12, u1 - w * 0.12, z + 0.05, z + c.fh * 0.82, 0.04, 'balconyDoor');
  ledge(c, f, u0, u1, z - 0.12, z + 0.04, depth + 0.04, CONCRETE);

  const pick = Math.floor(cellNoise(c.variant + 3, floor, bay * 5 + side) * BALCONY_COLORS.length);
  let front = BALCONY_COLORS[pick];
  let guardKey: MaterialKey = 'solid';
  if (c.style === 'brezhnev') { front = c.color; guardKey = c.wall; }
  else if (c.style === 'panel-high') front = pick < 3 ? 0xc9c8c2 : pick < 5 ? 0x8a99a6 : shade(c.color, 0.2);
  else if (c.style === 'modern') front = pick < 3 ? 0x4d5359 : shade(c.color, -0.25);
  else if (c.style === 'stalin') front = shade(c.color, 0.25);

  const sideColor = shade(front, -0.18);
  const sides = (z0: number, z1: number, draw: (a: P3, b: P3, d: P3, e: P3) => void): void => {
    draw(at(f, u0, z0, 0), at(f, u0, z0, depth), at(f, u0, z1, depth), at(f, u0, z1, 0));
    draw(at(f, u1, z0, depth), at(f, u1, z0, 0), at(f, u1, z1, 0), at(f, u1, z1, depth));
  };
  if (guardKey === 'solid') rect(c, f, u0, u1, z, z + guard, depth, front);
  else wallQuad(c, f, u0, u1, z, z + guard, depth, bayW, front);
  sides(z, z + guard, (a, b, d, e) => c.m.quad('solid', a, b, d, e, guardKey === 'solid' ? sideColor : shade(c.color, -0.2)));
  rect(c, f, u0, u1, z + guard - 0.07, z + guard, depth + 0.02, shade(front, -0.3));
  if (glazed) {
    const top = z + c.fh - 0.14;
    const panes = Math.max(1, Math.round(w / 1.5));
    const frameTint = cellNoise(c.variant + 9, floor, bay) < 0.6 ? WHITE : 0xb39a82;
    for (let i = 0; i < panes; i++) tile(c, f, u0 + (w * i) / panes, u0 + (w * (i + 1)) / panes, z + guard, top, depth - 0.03, 'glazing', frameTint);
    sides(z + guard, top, (a, b, d, e) => c.m.quad('atlas', a, b, d, e, frameTint, tileUv('glazing')));
    ledge(c, f, u0, u1, top, top + 0.08, depth + 0.05, 0x77756f);
  }
}

interface BalconyRule { front: (bay: number, dist: number) => boolean; back: (bay: number) => boolean; end: boolean; firstFloor: number }

function balconyRule(style: FacadeStyle, step: number): BalconyRule {
  const side = step >= 4.5 ? 2 : 1;
  switch (style) {
    case 'khrushchev-brick':
    case 'khrushchev-panel':
    case 'panel-low':
      return { front: (_b, d) => d === side, back: (b) => b % 4 === 1, end: false, firstFloor: 1 };
    case 'brick-five':
      return { front: (_b, d) => d === side, back: (b) => b % 3 === 1, end: false, firstFloor: 1 };
    case 'stalin':
      return { front: (_b, d) => d === side, back: () => false, end: false, firstFloor: 2 };
    case 'panel-high':
    case 'brezhnev':
      return { front: (_b, d) => d === side, back: (b) => b % 3 === 1, end: false, firstFloor: 1 };
    default:
      return { front: (_b, d) => d === side, back: (b) => b % 3 === 1, end: false, firstFloor: 1 };
  }
}

const RED_BRICK_BAND = 0xb4623f;

/** Кирпичная девятиэтажка: чередуются широкие окна, одинарные и колонки маленьких окошек. */
function brickNineFacades(c: Ctx): void {
  const { front, back, left, right } = c.faces;
  for (const [f, side] of [[front, 0], [back, 2]] as const) {
    const n = baysOf(c, f.len);
    const bw = f.len / n;
    const ent = new Set(side === 0 ? entranceBays(n, c.entrances) : []);
    for (let b = 0; b < n; b++) {
      const kind = ent.has(b) ? 'small' : (['wide', 'one', 'wide', 'small'] as const)[b % 4];
      for (let fl = 0; fl < c.floors; fl++) {
        if (ent.has(b) && fl === 0) continue;
        const w = kind === 'wide' ? Math.min(2.7, bw * 0.88) : kind === 'one' ? Math.min(1.25, bw * 0.45) : Math.min(0.95, bw * 0.34);
        const h = kind === 'small' ? c.fh * 0.3 : c.fh * 0.53;
        const u = (b + 0.5) * bw - w / 2;
        const z = fl * c.fh + (kind === 'small' ? c.fh * 0.56 : (c.fh - h) * 0.58);
        if (hidden(c, f, u + w / 2, fl * c.fh + c.fh / 2)) continue;
        rect(c, f, u - 0.05, u + w + 0.05, z - 0.08, z, 0.07, 0xb9b6ae);
        const noise = cellNoise(c.variant * 5 + side, fl, b);
        tile(c, f, u, u + w, z, z + h, 0.04, kind === 'wide' ? (noise < 0.75 ? 'wide' : 'oldB') : kind === 'small' ? 'ribbon' : noise < 0.7 ? 'plasticA' : 'oldA');
        // белые межоконные вставки широких окон и кондиционеры
        if (kind === 'wide' && noise < 0.4) rect(c, f, u + w * 0.36, u + w * 0.62, z, z + h, 0.05, 0xd8d8d2);
        if (fl > 0 && kind !== 'small' && cellNoise(c.variant + 31, fl, b * 3 + side) < 0.07) ledge(c, f, u + w + 0.05, u + w + 0.75, z + 0.1, z + 0.6, 0.28, 0xd9dcdc);
      }
      if (!ent.has(b)) continue;
      const cu = (b + 0.5) * bw;
      rect(c, f, cu - bw * 0.62, cu + bw * 0.62, 0, c.fh * 0.98, 0.06, 0x8a3b2f);
      tile(c, f, cu - 0.75, cu + 0.75, 0.15, Math.min(2.35, c.fh * 0.82), 0.1, 'door');
      ledge(c, f, cu - bw * 0.72, cu + bw * 0.72, c.fh * 0.93, c.fh * 0.93 + 0.22, 1.5, 0x4a4844);
      ledge(c, f, cu - 1.5, cu + 1.5, 0, 0.16, 1.3, CONCRETE);
    }
    // продухи чердака под крышей
    for (let u = 2; u < f.len - 2; u += 6.2) if (!c.blankWalls.has(sideOf(c, f))) rect(c, f, u, u + 0.35, c.H - 0.45, c.H - 0.2, 0.03, 0x2e2b28);
  }
  endWallWindows(c, [[left, 3], [right, 1]]);
}

/** Обычные окна на торцах жилого дома (убираются «глухой стеной»). */
function endWallWindows(c: Ctx, ends: ReadonlyArray<readonly [Face, number]>): void {
  for (const [face, side] of ends) {
    const k = bayCount(face.len, 5.2 * c.bayScale);
    const w = face.len / k;
    for (let b = 0; b < k; b++) {
      for (let fl = 0; fl < c.floors; fl++) {
        const ww = Math.min(1.45, w * 0.5);
        const h = c.fh * c.spec.winH;
        const u = (b + 0.5) * w - ww / 2;
        const z = fl * c.fh + (c.fh - h) * 0.58;
        if (hidden(c, face, u + ww / 2, z + h / 2)) continue;
        rect(c, face, u - 0.06, u + ww + 0.06, z - 0.08, z, 0.07, 0x8c8982);
        tile(c, face, u, u + ww, z, z + h, 0.04, windowTile(c, side, fl, b));
      }
    }
  }
}

/** Рыжие пояса из красного кирпича на уровне перекрытий (кирпичная пятиэтажка). */
function brickBands(c: Ctx): void {
  for (const f of allFaces(c)) {
    for (let fl = 1; fl <= c.floors; fl++) rect(c, f, 0, f.len, fl * c.fh - 0.12, fl * c.fh + 0.16, 0.025, RED_BRICK_BAND);
    for (const u of [0.18, f.len - 0.18]) rect(c, f, u - 0.18, u + 0.18, 0, c.H, 0.02, shade(RED_BRICK_BAND, -0.08));
  }
}

/** Жёлтая газовая труба вдоль первого этажа. */
function gasPipe(c: Ctx): void {
  const z = c.fh * 0.98;
  for (const f of [c.faces.front, c.faces.right]) ledge(c, f, 0.1, f.len - 0.1, z, z + 0.09, 0.2, 0xc7a032);
}

/** Кирпичная многоэтажка: красный низ и полосы, остеклённые эркеры, фигурный верх. */
function brickTowerFacades(c: Ctx): void {
  const red = 0xb0573c;
  const { front, back, left, right } = c.faces;
  const low = Math.min(2, c.floors) * c.fh;
  const wallBlank = (f: Face): boolean => c.blankWalls.has(sideOf(c, f));
  for (const f of allFaces(c)) {
    wallQuad(c, f, 0, f.len, 0, low, 0.03, 3, red);
    for (const u of [0, f.len]) wallQuad(c, f, Math.max(0, u - 2.2), Math.min(f.len, u + 2.2), low, c.H - c.fh * 2, 0.04, 3, red);
    rect(c, f, 0, f.len, low - 0.08, low + 0.14, 0.09, TRIM);
  }
  for (const [f, side] of [[front, 0], [back, 2]] as const) {
    const n = baysOf(c, f.len);
    const bw = f.len / n;
    const ent = new Set(side === 0 ? entranceBays(n, c.entrances) : []);
    for (let b = 0; b < n; b++) {
      const bayWindow = n > 4 && b % 4 === 2 && !ent.has(b);
      if (b % 8 === 4 && !ent.has(b)) wallQuad(c, f, b * bw, (b + 1) * bw, low, c.H, 0.035, 3, red);
      for (let fl = 0; fl < c.floors; fl++) {
        if (ent.has(b) && fl === 0) continue;
        if (!bayWindow || fl === 0 || wallBlank(f)) { windowCell(c, f, side, fl, b, bw); continue; }
        if (hidden(c, f, (b + 0.5) * bw, (fl + 0.5) * c.fh)) continue;
        // эркер из трёх граней
        const u0 = b * bw + bw * 0.06; const u1 = (b + 1) * bw - bw * 0.06;
        const z0 = fl * c.fh + 0.05; const z1 = (fl + 1) * c.fh - 0.05;
        const zw = z0 + c.fh * 0.3;
        const d = 0.7;
        const outline = [[u0, 0], [u0 + (u1 - u0) * 0.25, d], [u1 - (u1 - u0) * 0.25, d], [u1, 0]] as const;
        for (let i = 0; i < 3; i++) {
          const [ua, da] = outline[i]; const [ub, db] = outline[i + 1];
          c.m.quad('solid', at(f, ua, z0, da), at(f, ub, z0, db), at(f, ub, zw, db), at(f, ua, zw, da), i === 1 ? 0xe6d9b8 : 0xd5c7a4);
          c.m.quad('atlas', at(f, ua, zw, da), at(f, ub, zw, db), at(f, ub, z1, db), at(f, ua, z1, da), WHITE, tileUv('glazing'));
        }
        c.m.quad('solid', at(f, u0, z1, 0), at(f, outline[1][0], z1, d), at(f, outline[2][0], z1, d), at(f, u1, z1, 0), 0x8d8678);
      }
      if (bayWindow) {
        // фигурное завершение над эркером
        const um = (b + 0.5) * bw; const w = bw * 0.62; const top = c.H + 1.9;
        wallQuad(c, f, um - w, um + w, c.H, top, 0.2, 3, c.color);
        rect(c, f, um - w - 0.1, um + w + 0.1, top, top + 0.22, 0.24, red);
        c.m.tri('solid', at(f, um - w * 0.7, top + 0.22, 0.2), at(f, um + w * 0.7, top + 0.22, 0.2), at(f, um, top + 1.1, 0.2), red);
        rect(c, f, um - 0.5, um + 0.5, c.H + 0.4, c.H + 1.4, 0.22, 0x3b4854);
      }
      if (!ent.has(b)) continue;
      const cu = (b + 0.5) * bw;
      const h = Math.min(3, c.fh);
      tile(c, f, cu - 0.8, cu + 0.8, 0.2, 2.5, 0.1, 'door');
      ledge(c, f, cu - 2.4, cu + 2.4, h + 0.1, h + 0.7, 2.6, 0xe0cd9a);
      for (const du of [-2.1, -0.9, 0.9, 2.1]) {
        const p = at(f, cu + du, 0, 2.3);
        c.m.box(p[0] - 0.22, p[1] - 0.22, 0, p[0] + 0.22, p[1] + 0.22, h + 0.1, 0xe0cd9a);
      }
      ledge(c, f, cu - 2.4, cu + 2.4, 0, 0.2, 2.6, CONCRETE);
    }
  }
  endWallWindows(c, [[left, 3], [right, 1]]);
}

/** Жилой дом: подъезды с козырьками и лестничными окнами, балконы, торцы. */
function residentialFacades(c: Ctx): void {
  const { front, back, left, right } = c.faces;
  const n = baysOf(c, c.L);
  const bw = c.L / n;
  const ent = entranceBays(n, c.entrances);
  const entSet = new Set(ent);
  const rule = balconyRule(c.style, n / ent.length);
  const hasBalconies = c.spec.balconies !== 'none';
  const oldStair = OLD_STYLES.includes(c.style);

  for (let b = 0; b < n; b++) {
    const isEntrance = entSet.has(b);
    const dist = Math.min(...ent.map((e) => Math.abs(e - b)));
    for (let fl = 0; fl < c.floors; fl++) {
      if (isEntrance) {
        if (!oldStair && fl > 0) windowCell(c, front, 0, fl, b, bw);
      } else if (hasBalconies && fl >= rule.firstFloor && bw > 1.6 && rule.front(b, dist)) balcony(c, front, 0, fl, b, bw);
      else windowCell(c, front, 0, fl, b, bw);
      if (hasBalconies && fl >= rule.firstFloor && bw > 1.6 && rule.back(b)) balcony(c, back, 2, fl, b, bw);
      else windowCell(c, back, 2, fl, b, bw);
    }
    if (!isEntrance) continue;

    const cu = (b + 0.5) * bw;
    const doorW = Math.min(1.6, bw * 0.62);
    const doorH = Math.min(2.35, c.fh * 0.82);
    tile(c, front, cu - doorW / 2, cu + doorW / 2, 0, doorH, 0.1, 'door');
    ledge(c, front, cu - doorW * 0.95, cu + doorW * 0.95, doorH + 0.08, doorH + 0.22, 1.35, 0x6b6963);
    ledge(c, front, cu - doorW * 0.8, cu + doorW * 0.8, 0, 0.14, 1.1, CONCRETE);
    if (oldStair) {
      const sw = Math.min(1.35, bw * 0.5);
      for (let fl = 1; fl < c.floors; fl++) {
        const zc = fl * c.fh + c.fh * 0.08;
        tile(c, front, cu - sw / 2, cu + sw / 2, zc - c.fh * 0.28, zc + c.fh * 0.36, 0.04, 'stair');
      }
    }
  }

  for (const [face, side] of [[left, 3], [right, 1]] as const) {
    // у хрущёвок и панельных домов на торцах по две оси окон
    const k = bayCount(face.len, 5.2 * c.bayScale);
    const w = face.len / k;
    for (let b = 0; b < k; b++) {
      for (let fl = 0; fl < c.floors; fl++) {
        const ww = Math.min(1.45, w * 0.5);
        const h = c.fh * c.spec.winH;
        const u = (b + 0.5) * w - ww / 2;
        const z = fl * c.fh + (c.fh - h) * 0.58;
        if (hidden(c, face, u + ww / 2, z + h / 2)) continue;
        if (c.spec.window === 'wide' && c.style === 'tower') windowCell(c, face, side, fl, b, w);
        else {
          rect(c, face, u - 0.06, u + ww + 0.06, z - 0.08, z, 0.07, 0x8c8982);
          tile(c, face, u, u + ww, z, z + h, 0.04, windowTile(c, side, fl, b));
        }
      }
    }
  }
}

interface GridOpts {
  faces?: Array<keyof Ctx['faces']>;
  firstFloor?: number;
  skip?: (face: keyof Ctx['faces'], bay: number, floor: number, bays: number) => boolean;
}

/** Равномерная сетка окон по фасадам. */
function windowGrid(c: Ctx, o: GridOpts = {}): void {
  const names = o.faces ?? (['front', 'back', 'left', 'right'] as const);
  names.forEach((name, side) => {
    const f = c.faces[name];
    const n = baysOf(c, f.len);
    const bw = f.len / n;
    for (let b = 0; b < n; b++) {
      for (let fl = o.firstFloor ?? 0; fl < c.floors; fl++) {
        if (!o.skip?.(name, b, fl, n)) windowCell(c, f, side, fl, b, bw);
      }
    }
  });
}

/** Сплошная лента остекления на этаже. */
function ribbon(c: Ctx, f: Face, z0: number, z1: number, margin: number, t: AtlasTile = 'ribbon', tint = WHITE): void {
  const len = f.len - margin * 2;
  if (len <= 0) return;
  const n = bayCount(len, 2.2 * c.bayScale);
  for (let i = 0; i < n; i++) tile(c, f, margin + (len * i) / n, margin + (len * (i + 1)) / n, z0, z1, 0.05, t, tint);
}

const allFaces = (c: Ctx): Face[] => [c.faces.front, c.faces.back, c.faces.left, c.faces.right];

/** Парадный вход по центру главного фасада. */
function mainEntrance(c: Ctx, width: number): void {
  const f = c.faces.front;
  const w = Math.min(width, f.len * 0.6);
  const u0 = (f.len - w) / 2;
  const h = Math.min(3, c.fh * 0.85);
  const doors = Math.max(1, Math.round(w / 1.7));
  for (let i = 0; i < doors; i++) tile(c, f, u0 + (w * i) / doors + 0.08, u0 + (w * (i + 1)) / doors - 0.08, 0.3, h, 0.1, 'door');
  ledge(c, f, u0 - 0.8, u0 + w + 0.8, 0, 0.15, 2.2, CONCRETE);
  ledge(c, f, u0 - 0.4, u0 + w + 0.4, 0.15, 0.3, 1.5, CONCRETE);
  ledge(c, f, u0 - 0.5, u0 + w + 0.5, h + 0.15, h + 0.4, 1.7, TRIM);
}

/** Портик с колоннами и фронтоном. */
function portico(c: Ctx, width: number, columns: number): void {
  const f = c.faces.front;
  const w = Math.min(width, f.len * 0.8);
  const u0 = (f.len - w) / 2;
  const top = c.H * 0.86;
  const depth = Math.min(2.6, c.W * 0.25);
  const r = Math.min(0.42, w / columns / 5);
  for (let i = 0; i < columns; i++) {
    const u = u0 + r * 1.6 + ((w - r * 3.2) * i) / Math.max(1, columns - 1);
    const p = at(f, u, 0, depth - r * 1.4);
    cylinder(c.m, p[0], p[1], 0.4, top, r, r, r * 0.86, r * 0.86, TRIM, 10);
    c.m.box(p[0] - r * 1.25, p[1] - r * 1.25, top - 0.25, p[0] + r * 1.25, p[1] + r * 1.25, top, TRIM);
  }
  ledge(c, f, u0 - 0.6, u0 + w + 0.6, 0, 0.2, depth + 1.2, CONCRETE);
  ledge(c, f, u0 - 0.3, u0 + w + 0.3, 0.2, 0.4, depth + 0.6, CONCRETE);
  const eTop = top + Math.max(0.5, c.H * 0.09);
  ledge(c, f, u0 - 0.2, u0 + w + 0.2, top, eTop, depth, TRIM);
  const peak = eTop + Math.min(3.2, w * 0.16);
  const um = u0 + w / 2;
  c.m.tri('solid', at(f, u0 - 0.2, eTop, depth), at(f, u0 + w + 0.2, eTop, depth), at(f, um, peak, depth), shade(c.color, 0.18));
  const roof = hexColor(c.spec.roofColor);
  c.m.quad('solid', at(f, u0 - 0.4, eTop, depth + 0.15), at(f, um, peak + 0.12, depth + 0.15), at(f, um, peak + 0.12, -0.2), at(f, u0 - 0.4, eTop, -0.2), roof);
  c.m.quad('solid', at(f, um, peak + 0.12, depth + 0.15), at(f, u0 + w + 0.4, eTop, depth + 0.15), at(f, u0 + w + 0.4, eTop, -0.2), at(f, um, peak + 0.12, -0.2), shade(roof, -0.15));
  const h = Math.min(3.4, c.fh * 0.75);
  const doors = 3;
  const dw = Math.min(1.8, w / 5);
  for (let i = 0; i < doors; i++) tile(c, f, um + (i - 1) * dw * 1.35 - dw / 2, um + (i - 1) * dw * 1.35 + dw / 2, 0.4, h, 0.1, 'door');
}

function gates(c: Ctx, f: Face, count: number, maxW: number, maxH: number, tint: number): void {
  const slot = f.len / Math.max(1, count);
  const w = Math.min(maxW, slot * 0.7);
  const h = Math.min(maxH, c.H * 0.78);
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) * slot - w / 2;
    rect(c, f, u - 0.18, u + w + 0.18, 0, h + 0.18, 0.09, 0x6d6a65);
    tile(c, f, u, u + w, 0, h, 0.12, 'gate', tint);
  }
}

function cylinder(
  m: MeshBuilder, cx: number, cy: number, z0: number, z1: number,
  rx0: number, ry0: number, rx1: number, ry1: number, color: number, seg = 20, k: MaterialKey = 'solid',
): void {
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const b = ((i + 1) / seg) * Math.PI * 2;
    m.quad(k,
      [cx + Math.cos(a) * rx0, cy + Math.sin(a) * ry0, z0], [cx + Math.cos(b) * rx0, cy + Math.sin(b) * ry0, z0],
      [cx + Math.cos(b) * rx1, cy + Math.sin(b) * ry1, z1], [cx + Math.cos(a) * rx1, cy + Math.sin(a) * ry1, z1],
      color, { u0: i, u1: i + 1, v0: z0 / 1.2, v1: z1 / 1.2 });
  }
}

function disc(m: MeshBuilder, cx: number, cy: number, z: number, rx: number, ry: number, color: number, seg = 20, peak = 0): void {
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const b = ((i + 1) / seg) * Math.PI * 2;
    m.tri('solid', [cx, cy, z + peak], [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z], [cx + Math.cos(b) * rx, cy + Math.sin(b) * ry, z], color);
  }
}

// ---------------------------------------------------------------- крыши

/**
 * Скатная крыша. Построена в системе «a — вдоль конька, b — поперёк»; конёк идёт по длинной стороне.
 * hip — вальмовая (скаты со всех сторон), иначе двускатная с фронтонами.
 */
function pitchedRoof(c: Ctx, hip: boolean, chimneys: boolean): void {
  const alongX = c.L >= c.W;
  const A = (alongX ? c.L : c.W) / 2;
  const B = (alongX ? c.W : c.L) / 2;
  const P = (a: number, b: number, z: number): P3 => (alongX ? [a, b, z] : [-b, a, z]);
  const over = Math.min(0.55, B * 0.12);
  const rise = Math.max(0.6, Math.min(B * 2 * (hip ? 0.22 : 0.18), 5));
  const z0 = c.H + 0.12;
  const zr = z0 + rise;
  const ea = A + over;
  const eb = B + over;
  const ra = hip ? Math.max(0, A - B) : ea;
  const roof = hexColor(c.spec.roofColor);
  const slope = Math.hypot(eb, rise);
  for (const s of [-1, 1]) {
    const p0 = P(-ea * -s, s * eb, z0);
    const p1 = P(ea * -s, s * eb, z0);
    const p2 = P(ra * -s, 0, zr);
    const p3 = P(-ra * -s, 0, zr);
    // обход против часовой снаружи для обоих скатов
    const uv = (a: number, v: number): [number, number] => [a / 3, v / 3];
    c.m.tri('roofSheet', p0, p1, p2, roof, uv(-ea, 0), uv(ea, 0), uv(ra, slope));
    c.m.tri('roofSheet', p0, p2, p3, roof, uv(-ea, 0), uv(ra, slope), uv(-ra, slope));
  }
  if (hip) {
    for (const s of [-1, 1]) {
      c.m.tri('roofSheet', P(s * ea, -s * eb, z0), P(s * ea, s * eb, z0), P(s * ra, 0, zr), shade(roof, -0.08), [-eb / 3, 0], [eb / 3, 0], [0, Math.hypot(ea - ra, rise) / 3]);
    }
  } else {
    for (const s of [-1, 1]) {
      c.m.tri(c.wall, P(s * A, -s * B, c.H), P(s * A, s * B, c.H), P(s * A, 0, zr - 0.08), c.color, [0, 0], [B, 0], [B / 2, rise / 1.2]);
    }
  }
  // свес: тёмный лобовой карниз по периметру
  const fascia = c.style === 'palace' || c.style === 'palace-empire' || c.style === 'stalin' || c.style === 'stalin-portico' ? TRIM : RUST_DARK;
  const edge = [P(-ea, -eb, 0), P(ea, -eb, 0), P(ea, eb, 0), P(-ea, eb, 0)];
  for (let i = 0; i < 4; i++) {
    const a = edge[i]; const b = edge[(i + 1) % 4];
    c.m.quad('solid', [a[0], a[1], c.H - 0.1], [b[0], b[1], c.H - 0.1], [b[0], b[1], z0], [a[0], a[1], z0], fascia);
    // нижняя плоскость свеса
    c.m.quad('solid', [a[0] * 0.97, a[1] * 0.97, c.H - 0.1], [b[0] * 0.97, b[1] * 0.97, c.H - 0.1], [b[0], b[1], c.H - 0.1], [a[0], a[1], c.H - 0.1], DARK);
    if (c.style === 'khrushchev-brick' && (hip || i % 2 === 0)) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / 2.5));
      const lerp = (t: number, z: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
      for (let k = 0; k < n; k++) c.m.quad('atlas', lerp(k / n, z0), lerp((k + 1) / n, z0), lerp((k + 1) / n, z0 + 0.55), lerp(k / n, z0 + 0.55), WHITE, tileUv('railing'));
    }
  }
  // конёк
  const ridge0 = P(-ra, -0.12, zr - 0.04); const ridge1 = P(ra, 0.12, zr + 0.08);
  c.m.box(Math.min(ridge0[0], ridge1[0]), Math.min(ridge0[1], ridge1[1]), ridge0[2], Math.max(ridge0[0], ridge1[0]), Math.max(ridge0[1], ridge1[1]), ridge1[2], shade(roof, -0.25));

  if (!chimneys) return;
  const count = Math.max(1, Math.min(24, Math.round((A * 2) / 12)));
  const span = Math.max(ra, A * 0.55);
  const brick = c.wall === 'brick' ? shade(BRICK_RED, -0.05) : 0x8a857c;
  for (let i = 0; i < count; i++) {
    const a = -span + ((i + 0.5) * span * 2) / count;
    const side = i % 2 === 0 ? 1 : -1;
    const b = side * B * 0.3;
    const zb = z0 + rise * (1 - Math.abs(b) / eb) - 0.35;
    const p = P(a, b, 0);
    const hx = alongX ? 0.55 : 0.35; const hy = alongX ? 0.35 : 0.55;
    c.m.box(p[0] - hx, p[1] - hy, zb, p[0] + hx, p[1] + hy, zr + 0.65, brick, 'solid');
    c.m.box(p[0] - hx - 0.08, p[1] - hy - 0.08, zr + 0.65, p[0] + hx + 0.08, p[1] + hy + 0.08, zr + 0.78, DARK);
    // слуховое окно на скате
    if (i % 3 === 1 && B > 3) {
      const d = P(a + 2.4, -side * B * 0.55, 0);
      const dz = z0 + rise * (1 - (B * 0.55) / eb) - 0.2;
      c.m.box(d[0] - 0.55, d[1] - 0.55, dz, d[0] + 0.55, d[1] + 0.55, dz + 0.75, 0x55504b);
      c.m.box(d[0] - 0.68, d[1] - 0.68, dz + 0.75, d[0] + 0.68, d[1] + 0.68, dz + 0.86, shade(roof, -0.3));
    }
  }
}

/** Плоская кровля с парапетом и надстройками. */
function flatRoof(c: Ctx, parapet: number, bayW: number): void {
  const { L, W, H } = c;
  const roof = hexColor(c.spec.roofColor);
  c.m.quad('roofFlat', [-L / 2, -W / 2, H + 0.02], [L / 2, -W / 2, H + 0.02], [L / 2, W / 2, H + 0.02], [-L / 2, W / 2, H + 0.02], roof,
    { u0: 0, v0: 0, u1: L / 6, v1: W / 6 });
  if (parapet <= 0) return;
  for (const f of allFaces(c)) {
    if (c.spec.window === 'curtain') rect(c, f, 0, f.len, H, H + parapet, 0, 0x4a525a);
    else wallQuad(c, f, 0, f.len, H, H + parapet, 0, bayW);
    // внутренняя сторона парапета
    c.m.quad('solid', at(f, f.len, H, -0.25), at(f, 0, H, -0.25), at(f, 0, H + parapet, -0.25), at(f, f.len, H + parapet, -0.25), 0x6d6c68);
    c.m.quad('solid', at(f, 0, H + parapet, 0.1), at(f, f.len, H + parapet, 0.1), at(f, f.len, H + parapet, -0.28), at(f, 0, H + parapet, -0.28), 0x8f8d87);
    rect(c, f, -0.1, f.len + 0.1, H + parapet - 0.12, H + parapet, 0.1, 0x7c7a75);
  }
}

function roofRailing(c: Ctx, z: number): void {
  for (const f of allFaces(c)) {
    const n = Math.max(1, Math.min(200, Math.round(f.len / 2.5)));
    for (let i = 0; i < n; i++) tile(c, f, (f.len * i) / n, (f.len * (i + 1)) / n, z, z + 0.7, -0.1, 'railing');
  }
}

/** Надстройки на плоской крыше: машинные помещения лифтов, выходы, вентиляция, антенны. */
function roofEquipment(c: Ctx): void {
  const { L, W, H } = c;
  if (L < 5 || W < 4) return;
  const residential = c.spec.residential;
  const count = Math.max(1, Math.min(30, residential ? c.entrances : Math.round(L / 30)));
  const lift = residential && c.floors >= 6;
  const hMain = lift ? 2.8 : 1.5;
  for (let i = 0; i < count; i++) {
    const x = -L / 2 + ((i + 0.5) * L) / count;
    const bw = Math.min(lift ? 4.5 : 2.4, (L / count) * 0.45);
    const bd = Math.min(lift ? 5 : 2.4, W * 0.5);
    if (residential || c.style === 'tower' || c.style === 'skyscraper') {
      c.m.box(x - bw / 2, -bd / 2, H, x + bw / 2, bd / 2, H + hMain, lift ? shade(c.color, -0.08) : 0x7d7a74);
      c.m.box(x - bw / 2 - 0.12, -bd / 2 - 0.12, H + hMain, x + bw / 2 + 0.12, bd / 2 + 0.12, H + hMain + 0.16, 0x55534f);
    } else {
      c.m.box(x - 1.4, -1, H, x + 1.4, 1, H + 1.1, 0x9a9fa3);
      c.m.box(x - 1.1, -0.7, H + 1.1, x - 0.2, 0.7, H + 1.35, 0x5e6368);
    }
    for (const dx of [-0.32, 0.3]) {
      const vx = x + (dx * L) / count;
      const vy = (i % 2 === 0 ? 1 : -1) * W * 0.2;
      c.m.box(vx - 0.35, vy - 0.35, H, vx + 0.35, vy + 0.35, H + 0.9, 0x77716a);
      c.m.box(vx - 0.45, vy - 0.45, H + 0.9, vx + 0.45, vy + 0.45, H + 1, 0x4c4a47);
    }
    if (residential && cellNoise(c.variant, i, 1) < 0.7) {
      const top = H + (lift ? hMain + 0.16 : 1.6);
      const ay = lift ? 0 : W * 0.15;
      c.m.box(x - 0.03, ay - 0.03, H, x + 0.03, ay + 0.03, top + 2.2, DARK);
      for (const dz of [1.4, 1.75, 2.1]) c.m.box(x - 0.55, ay - 0.02, top + dz, x + 0.55, ay + 0.02, top + dz + 0.04, DARK);
    }
  }
}

function archRoof(c: Ctx, base: number, rise: number): void {
  const alongX = c.L >= c.W;
  const A = (alongX ? c.L : c.W) / 2;
  const B = (alongX ? c.W : c.L) / 2;
  const P = (a: number, b: number, z: number): P3 => (alongX ? [a, b, z] : [-b, a, z]);
  const roof = hexColor(c.spec.roofColor);
  const seg = 18;
  let s = 0;
  for (let i = 0; i < seg; i++) {
    const t0 = Math.PI - (i / seg) * Math.PI;
    const t1 = Math.PI - ((i + 1) / seg) * Math.PI;
    const b0 = Math.cos(t0) * B; const z0 = base + Math.sin(t0) * rise;
    const b1 = Math.cos(t1) * B; const z1 = base + Math.sin(t1) * rise;
    const d = Math.hypot(b1 - b0, z1 - z0);
    c.m.quad('roofSheet', P(A, b0, z0), P(-A, b0, z0), P(-A, b1, z1), P(A, b1, z1), roof, { u0: 0, u1: (A * 2) / 3, v0: s / 3, v1: (s + d) / 3 });
    s += d;
    for (const side of [-1, 1]) {
      const a = side * A;
      const p0 = P(a, side > 0 ? b0 : b1, side > 0 ? z0 : z1);
      const p1 = P(a, side > 0 ? b1 : b0, side > 0 ? z1 : z0);
      c.m.tri(c.wall, P(a, 0, base), p0, p1, shade(c.color, -0.06), [0, 0], [1, 0.5], [0.5, 1]);
    }
  }
}

// ---------------------------------------------------------------- особые объекты

function buildChimney(c: Ctx): void {
  const rx = c.L / 2; const ry = c.W / 2;
  const H = c.H;
  const taper = (z: number): number => 1 - 0.34 * (z / H);
  const ring = (z0: number, z1: number, color: number, k: MaterialKey): void =>
    cylinder(c.m, 0, 0, z0, z1, rx * taper(z0), ry * taper(z0), rx * taper(z1), ry * taper(z1), color, 24, k);
  const banded = H * 0.72;
  ring(0, banded, c.color, c.wall);
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    ring(banded + ((H - banded) * i) / bands, banded + ((H - banded) * (i + 1)) / bands, i % 2 === 0 ? 0xc9c4b8 : 0x9a4136, 'solid');
  }
  disc(c.m, 0, 0, H - 0.05, rx * 0.66, ry * 0.66, 0x1d1b1a, 24);
  for (const z of [banded, H - 0.5]) cylinder(c.m, 0, 0, z, z + 0.4, rx * taper(z) * 1.1, ry * taper(z) * 1.1, rx * taper(z) * 1.1, ry * taper(z) * 1.1, DARK, 24);
  cylinder(c.m, 0, 0, 0, Math.min(1.2, H * 0.1), rx * 1.12, ry * 1.12, rx * 1.1, ry * 1.1, CONCRETE, 24);
}

function buildTank(c: Ctx): void {
  const rx = c.L / 2; const ry = c.W / 2;
  const H = c.H;
  cylinder(c.m, 0, 0, 0, H, rx, ry, rx, ry, c.color, 36, c.wall);
  disc(c.m, 0, 0, H, rx, ry, shade(c.color, -0.12), 36, Math.min(2, rx * 0.16));
  const rings = Math.max(1, Math.min(60, Math.round(H / 2.4)));
  for (let i = 0; i <= rings; i++) {
    const z = Math.min(H - 0.12, (H * i) / rings);
    cylinder(c.m, 0, 0, z, z + 0.12, rx * 1.012, ry * 1.012, rx * 1.012, ry * 1.012, shade(c.color, -0.28), 36);
  }
  cylinder(c.m, 0, 0, 0, 0.5, rx * 1.05, ry * 1.05, rx * 1.05, ry * 1.05, CONCRETE, 36);
  c.m.box(-0.4, -ry - 0.2, 0, -0.34, -ry - 0.14, H + 0.9, DARK);
  c.m.box(0.34, -ry - 0.2, 0, 0.4, -ry - 0.14, H + 0.9, DARK);
  for (let z = 0.5; z < H + 0.5; z += 0.6) c.m.box(-0.4, -ry - 0.2, z, 0.4, -ry - 0.15, z + 0.05, DARK);
}

function buildBusStop(c: Ctx): void {
  const { L, W, H } = c;
  const x = L / 2; const y = W / 2;
  c.m.box(-x, -y, 0, x, y, 0.12, CONCRETE);
  const wallY = y - 0.12;
  const panes = Math.max(1, Math.min(60, Math.round(L / 1.4)));
  for (let i = 0; i < panes; i++) {
    const a = -x + (L * i) / panes; const b = -x + (L * (i + 1)) / panes;
    c.m.quad('atlas', [a, wallY, 0.35], [b, wallY, 0.35], [b, wallY, H - 0.4], [a, wallY, H - 0.4], WHITE, tileUv('glazing'));
    c.m.quad('atlas', [b, wallY + 0.02, 0.35], [a, wallY + 0.02, 0.35], [a, wallY + 0.02, H - 0.4], [b, wallY + 0.02, H - 0.4], WHITE, tileUv('glazing'));
  }
  const posts = Math.max(2, Math.min(40, Math.round(L / 2.8) + 1));
  for (let i = 0; i < posts; i++) {
    const px = -x + 0.1 + ((L - 0.2) * i) / (posts - 1);
    for (const py of [-y + 0.25, wallY]) c.m.box(px - 0.05, py - 0.05, 0.1, px + 0.05, py + 0.05, H - 0.25, 0x454a4f);
  }
  c.m.box(-x - 0.25, -y - 0.2, H - 0.25, x + 0.25, y + 0.1, H - 0.05, c.color);
  c.m.box(-x - 0.28, -y - 0.23, H - 0.05, x + 0.28, y + 0.13, H, 0x4a5258);
  c.m.box(-x * 0.7, wallY - 0.55, 0.45, x * 0.7, wallY - 0.15, 0.53, 0x6e5a45);
  for (const px of [-x * 0.6, x * 0.6]) c.m.box(px - 0.06, wallY - 0.5, 0.12, px + 0.06, wallY - 0.2, 0.45, DARK);
}

function buildPlatform(c: Ctx): void {
  const { L, W, H } = c;
  const x = L / 2; const y = W / 2;
  c.wall = 'plaster';
  for (const f of allFaces(c)) wallQuad(c, f, 0, f.len, 0, H, -0.12, 5, shade(c.color, -0.3));
  c.m.box(-x, -y, H - 0.22, x, y, H, c.color);
  if (!c.cargo) {
    for (const s of [-1, 1]) {
      const edge = s * (y - 0.45);
      c.m.box(-x, edge - 0.09, H, x, edge + 0.09, H + 0.015, 0xc2a14a);
      c.m.box(-x, s * (y - 0.1) - 0.1, H, x, s * (y - 0.1) + 0.1, H + 0.02, 0xcfccc2);
    }
  }
  const lamps = Math.max(0, Math.min(80, Math.floor(L / 22)));
  for (let i = 0; i < lamps; i++) {
    const px = -x + ((i + 0.5) * L) / lamps;
    c.m.box(px - 0.06, -0.06, H, px + 0.06, 0.06, H + 4, 0x4b5055);
    c.m.box(px - 0.35, -0.12, H + 3.9, px + 0.35, 0.12, H + 4.08, 0x767b7f);
  }
}

// ---------------------------------------------------------------- общие детали

function plinth(c: Ctx): void {
  const h = Math.min(0.75, c.fh * 0.2);
  const color = hexColor(c.spec.plinth);
  for (const f of allFaces(c)) {
    rect(c, f, -0.06, f.len + 0.06, 0, h, 0.06, color);
    c.m.quad('solid', at(f, 0, h, 0.06), at(f, f.len, h, 0.06), at(f, f.len, h, 0), at(f, 0, h, 0), shade(color, 0.15));
  }
}

function drainpipes(c: Ctx): void {
  const sections = Math.max(1, Math.min(12, Math.round(c.L / 30)));
  for (const f of [c.faces.front, c.faces.back]) {
    for (let i = 0; i <= sections; i++) {
      const u = Math.min(f.len - 0.25, Math.max(0.25, (f.len * i) / sections));
      ledge(c, f, u - 0.07, u + 0.07, 0.2, c.H, 0.16, 0x6f7578);
      ledge(c, f, u - 0.16, u + 0.16, c.H - 0.35, c.H, 0.24, 0x6f7578);
    }
  }
}

function fireLadder(c: Ctx): void {
  const f = c.faces.left;
  const u = Math.min(f.len * 0.14, 1.4);
  ledge(c, f, u - 0.34, u - 0.29, 2.2, c.H + 1, 0.2, DARK);
  ledge(c, f, u + 0.29, u + 0.34, 2.2, c.H + 1, 0.2, DARK);
  for (let z = 2.4; z < c.H + 0.9; z += 0.5) rect(c, f, u - 0.32, u + 0.32, z, z + 0.05, 0.2, DARK);
}

function cornice(c: Ctx, z: number, height: number, depth: number, color: number): void {
  for (const f of allFaces(c)) ledge(c, f, -depth, f.len + depth, z, z + height, depth, color);
}

/** Мягкая «посадочная» тень: контакт с землёй и падающая тень в сторону от солнца. */
function groundShadow(c: Ctx): void {
  const x = c.L / 2 + 0.5; const y = c.W / 2 + 0.5;
  const z = 0.025;
  const d = Math.min(c.H * 0.32, 40);
  const dx = d * 0.55; const dy = d * 0.8;
  const pts: P3[] = [[-x, -y, z], [x, -y, z], [x + dx, -y + dy, z], [x + dx, y + dy, z], [-x + dx, y + dy, z], [-x, y, z]];
  for (let i = 1; i < pts.length - 1; i++) c.m.tri('shadow', pts[0], pts[i], pts[i + 1], 0x000000);
}

// ---------------------------------------------------------------- сборка

export type GeometrySource = Pick<BuildingObject,
  'templateId' | 'category' | 'material' | 'facadeColor' | 'length' | 'width' | 'floors' | 'floorHeight' | 'entrances' | 'facadeStyle' | 'blankWalls' | 'blankCells'>;

/** Ключ формы: здания с одинаковым ключом используют одну геометрию. */
export function geometryKey(b: GeometrySource, variant: number): string {
  return [resolveStyle(b), b.templateId === 'platform-cargo' ? 'c' : '', b.material, b.facadeColor, b.length, b.width, b.floors, b.floorHeight, facadeEntrances(b), variant, b.blankWalls?.join(',') ?? '', b.blankCells?.join(',') ?? ''].join('|');
}

export function buildGeometry(b: GeometrySource, variant: number): MeshBuilder {
  const style = resolveStyle(b);
  const spec = STYLE_SPECS[style];
  const m = new MeshBuilder();
  const H = b.floors * b.floorHeight;
  const cells = (2 * (b.length + b.width) / spec.bay) * b.floors;
  const c: Ctx = {
    m, style, spec, L: b.length, W: b.width, H, floors: b.floors, fh: b.floorHeight,
    color: hexColor(b.facadeColor), wall: wallTexture(b.material), entrances: facadeEntrances(b), variant,
    bayScale: Math.max(1, cells / MAX_CELLS), faces: makeFaces(b.length, b.width),
    cargo: b.templateId === 'platform-cargo',
    blankWalls: new Set(b.blankWalls ?? []), blankCells: new Set(b.blankCells ?? []),
  };

  groundShadow(c);
  if (style === 'chimney') { buildChimney(c); return m; }
  if (style === 'tank') { buildTank(c); return m; }
  if (style === 'bus-stop') { buildBusStop(c); return m; }
  if (style === 'platform') { buildPlatform(c); return m; }

  const { front, back, left, right } = c.faces;
  const nFront = baysOf(c, c.L);
  const bayW = c.L / nFront;
  // у ангара стены низкие, остальное — свод
  const wallTop = style === 'hangar' ? H * 0.35 : H;
  if (spec.window === 'curtain') {
    const tint = shade(c.color, 0.45);
    for (const f of allFaces(c)) {
      const n = baysOf(c, f.len);
      for (let i = 0; i < n; i++) {
        for (let fl = 0; fl < c.floors; fl++) {
          const z = fl * c.fh;
          if (hidden(c, f, (f.len * (i + 0.5)) / n, z + c.fh / 2)) wallQuad(c, f, (f.len * i) / n, (f.len * (i + 1)) / n, z, z + c.fh, 0, bayW);
          tile(c, f, (f.len * i) / n, (f.len * (i + 1)) / n, z, z + c.fh, 0, 'curtain', cellNoise(variant, fl, i) < 0.12 ? shade(tint, 0.25) : tint);
        }
      }
      for (const u of [0, f.len]) rect(c, f, Math.max(0, u - 0.35), Math.min(f.len, u + 0.35), 0, H, 0.08, shade(c.color, -0.2));
    }
  } else {
    for (const f of allFaces(c)) wallQuad(c, f, 0, f.len, 0, wallTop, 0, bayW);
  }

  if (style === 'brick-nine') brickNineFacades(c);
  else if (style === 'brick-tower') brickTowerFacades(c);
  else if (spec.residential) residentialFacades(c);

  switch (style) {
    case 'brick-five': {
      brickBands(c); gasPipe(c); drainpipes(c);
      // колонка остеклённых балконов на правом торце, ближе к фасаду
      if (c.W > 8) {
        const f = c.faces.right;
        for (let fl = 1; fl < c.floors; fl++) balcony(c, f, 1, fl, 0, Math.min(4, f.len * 0.34));
      }
      break;
    }
    case 'brick-nine':
      drainpipes(c);
      break;
    case 'khrushchev-brick':
      drainpipes(c); fireLadder(c);
      break;
    case 'khrushchev-panel':
    case 'panel-low':
      drainpipes(c); fireLadder(c);
      break;
    case 'stalin':
      cornice(c, H - 0.35, 0.35, 0.3, TRIM);
      if (c.floors > 2) cornice(c, c.fh - 0.12, 0.2, 0.14, TRIM);
      drainpipes(c);
      break;
    case 'house':
      drainpipes(c);
      break;
    case 'modern':
      for (const f of [front, back]) {
        const sections = Math.max(1, Math.round(f.len / 20));
        for (let i = 0; i <= sections; i++) {
          const u = Math.min(f.len - 0.5, Math.max(0.5, (f.len * i) / sections));
          rect(c, f, u - 0.45, u + 0.45, 0, H, 0.06, 0x7a5a48);
        }
      }
      cornice(c, c.fh - 0.18, 0.2, 0.12, 0x4b4f54);
      break;
    case 'tower':
      for (const f of allFaces(c)) {
        for (const u of [0.35, f.len / 2, f.len - 0.35]) ledge(c, f, u - 0.35, u + 0.35, 0, H, 0.18, shade(c.color, 0.18));
      }
      break;
    case 'skyscraper': {
      mainEntrance(c, 14);
      c.m.box(-c.L * 0.28, -c.W * 0.28, H, c.L * 0.28, c.W * 0.28, H + Math.min(8, H * 0.05), 0x59626b);
      c.m.box(-0.18, -0.18, H, 0.18, 0.18, H + Math.min(30, H * 0.14), 0x8d949b);
      break;
    }
    case 'school':
    case 'hospital': {
      const half = Math.max(1, Math.round(nFront * 0.06));
      const mid = (nFront - 1) / 2;
      windowGrid(c, { skip: (face, bay, fl) => face === 'front' && fl === 0 && Math.abs(bay - mid) <= half });
      mainEntrance(c, (half * 2 + 1) * bayW * 0.8);
      cornice(c, H - 0.2, 0.2, 0.15, TRIM);
      if (style === 'hospital') {
        const s = Math.min(1.1, c.fh * 0.35);
        const u = c.L / 2; const z = H + 0.55;
        rect(c, front, u - s, u + s, z - 0.1, z + s * 2 + 0.1, 0.12, 0xe6e3da);
        rect(c, front, u - s * 0.22, u + s * 0.22, z + s * 0.35, z + s * 1.65, 0.15, 0xa83c34);
        rect(c, front, u - s * 0.65, u + s * 0.65, z + s * 0.78, z + s * 1.22, 0.15, 0xa83c34);
      }
      break;
    }
    case 'civic': {
      const mid = (nFront - 1) / 2;
      windowGrid(c, { skip: (face, bay, fl) => face === 'front' && fl === 0 && Math.abs(bay - mid) < 1.6 });
      mainEntrance(c, bayW * 2.2);
      const u = c.L / 2;
      for (let i = -2; i <= 2; i++) ledge(c, front, u + i * bayW - 0.28, u + i * bayW + 0.28, Math.min(c.fh * 1.05, H * 0.35), H, 0.2, TRIM);
      cornice(c, H - 0.4, 0.4, 0.28, TRIM);
      c.m.box(-0.06, -0.06, H, 0.06, 0.06, H + 8, 0x777b7f);
      c.m.box(0.06, -0.02, H + 6.6, 2.1, 0.02, H + 7.27, 0xdedbd3);
      c.m.box(0.06, -0.025, H + 7.27, 2.1, 0.025, H + 7.94, 0x9d3b32);
      c.m.box(0.06, -0.015, H + 6.6, 2.1, 0.015, H + 6.61, 0x9d3b32);
      break;
    }
    case 'palace-empire': {
      // Дворец культуры: центральный портик из восьми колонн, пилястры на крыльях, аттик
      const pw = Math.min(c.L * 0.5, 34);
      windowGrid(c, { skip: (face, bay, _fl, n) => face === 'front' && Math.abs((bay + 0.5) * (c.L / n) - c.L / 2) < pw / 2 });
      portico(c, pw, 8);
      const n = baysOf(c, front.len); const bw = front.len / n;
      for (let b = 0; b <= n; b++) {
        const u = b * bw;
        if (Math.abs(u - c.L / 2) < pw / 2 + 0.5) continue;
        ledge(c, front, u - 0.25, u + 0.25, 0, H - 0.9, 0.18, TRIM);
      }
      for (let i = 0; i < 3; i++) {
        const u = c.L / 2 + (i - 1) * (pw / 4);
        tile(c, front, u - 1, u + 1, H * 0.48, H * 0.78, 0.05, 'tall');
      }
      cornice(c, H - 0.9, 0.9, 0.4, TRIM);
      break;
    }
    case 'stalin-portico': {
      // жилой дом с магазинами внизу: руст первого этажа, четырёхколонный портик с фронтоном
      const pw = Math.min(c.L * 0.3, 14);
      windowGrid(c, { skip: (face, bay, _fl, n) => face === 'front' && Math.abs((bay + 0.5) * (c.L / n) - c.L / 2) < pw / 2 });
      for (const f of [front, back, c.faces.left, c.faces.right]) rect(c, f, 0, f.len, 0, c.fh, 0.03, shade(c.color, -0.12), 'plaster');
      portico(c, pw, 4);
      cornice(c, H - 0.35, 0.35, 0.3, TRIM);
      if (c.floors > 2) cornice(c, c.fh - 0.12, 0.2, 0.14, TRIM);
      drainpipes(c);
      break;
    }
    case 'palace': {
      const pw = Math.min(c.L * 0.55, 28);
      windowGrid(c, { skip: (face, bay, _fl, n) => face === 'front' && Math.abs((bay + 0.5) * (c.L / n) - c.L / 2) < pw / 2 });
      portico(c, pw, 6);
      for (const f of [front]) {
        const n = 3;
        for (let i = 0; i < n; i++) {
          const u = c.L / 2 + (i - 1) * (pw / 4);
          tile(c, f, u - 1, u + 1, H * 0.48, H * 0.78, 0.05, 'tall');
        }
      }
      cornice(c, H - 0.45, 0.45, 0.32, TRIM);
      break;
    }
    case 'station': {
      const cw = Math.min(c.L * 0.3, 26);
      windowGrid(c, { skip: (face, bay, _fl, n) => face === 'front' && Math.abs((bay + 0.5) * (c.L / n) - c.L / 2) < cw / 2 + 1 });
      // центральный объём выше крыльев
      const top = H + Math.min(4, H * 0.28);
      const u0 = (c.L - cw) / 2;
      const d = 1.2;
      wallQuad(c, front, u0, u0 + cw, 0, top, d, bayW);
      for (const [u, dir] of [[u0, -1], [u0 + cw, 1]] as const) {
        const a = at(front, u, 0, dir < 0 ? 0 : d); const e = at(front, u, 0, dir < 0 ? d : 0);
        c.m.quad(c.wall, [a[0], a[1], 0], [e[0], e[1], 0], [e[0], e[1], top], [a[0], a[1], top], shade(c.color, -0.1), { u0: 0, u1: 0.5, v0: 0, v1: top / 1.2 });
      }
      const peak = top + Math.min(3.5, cw * 0.16);
      const um = c.L / 2;
      c.m.tri(c.wall, at(front, u0, top, d), at(front, u0 + cw, top, d), at(front, um, peak, d), shade(c.color, 0.1), [0, 0], [4, 0], [2, 1]);
      const roof = hexColor(spec.roofColor);
      const deep = -Math.min(c.W * 0.7, 10);
      c.m.quad('solid', at(front, u0 - 0.4, top, d + 0.25), at(front, um, peak + 0.15, d + 0.25), at(front, um, peak + 0.15, deep), at(front, u0 - 0.4, top, deep), roof);
      c.m.quad('solid', at(front, um, peak + 0.15, d + 0.25), at(front, u0 + cw + 0.4, top, d + 0.25), at(front, u0 + cw + 0.4, top, deep), at(front, um, peak + 0.15, deep), shade(roof, -0.15));
      ledge(c, front, u0 - 0.2, u0 + cw + 0.2, top - 0.35, top, d + 0.2, TRIM);
      const arches = 3;
      const aw = Math.min(3.4, cw / 4.4);
      for (let i = 0; i < arches; i++) {
        const u = um + (i - 1) * (cw / 3.4);
        tile(c, front, u - aw / 2, u + aw / 2, Math.min(3.6, top * 0.35), top * 0.82, d + 0.05, 'tall');
        tile(c, front, u - aw * 0.36, u + aw * 0.36, 0.2, Math.min(3, top * 0.28), d + 0.08, 'door');
        rect(c, front, u - aw / 2 - 0.2, u + aw / 2 + 0.2, top * 0.82, top * 0.82 + 0.28, d + 0.09, TRIM);
      }
      // часы
      const cz = top - 1.1;
      rect(c, front, um - 0.65, um + 0.65, cz - 0.65, cz + 0.65, d + 0.22, 0xe8e5db);
      rect(c, front, um - 0.05, um + 0.05, cz, cz + 0.5, d + 0.24, DARK);
      rect(c, front, um, um + 0.38, cz - 0.05, cz + 0.05, d + 0.24, DARK);
      cornice(c, H - 0.3, 0.3, 0.22, TRIM);
      break;
    }
    case 'cinema': {
      const gh = Math.min(3.8, c.fh * 0.7);
      ribbon(c, front, 0.2, gh, 1.5, 'shopfront');
      for (let fl = 1; fl < c.floors; fl++) ribbon(c, front, fl * c.fh + c.fh * 0.1, fl * c.fh + c.fh * 0.6, c.L * 0.12);
      ledge(c, front, 0.8, c.L - 0.8, gh + 0.25, gh + 0.65, 2.4, 0xb9b4a7);
      rect(c, front, c.L * 0.3, c.L * 0.7, H - c.fh * 0.3, H - c.fh * 0.08, 0.1, 0x7c3a34);
      for (const f of [left, right]) for (let fl = 1; fl < c.floors; fl++) ribbon(c, f, fl * c.fh + c.fh * 0.35, fl * c.fh + c.fh * 0.6, c.W * 0.2);
      break;
    }
    case 'mall': {
      const gh = Math.min(4, c.fh * 0.78);
      for (const f of allFaces(c)) {
        ribbon(c, f, 0.15, gh, 2, 'shopfront');
        for (let fl = 1; fl < c.floors; fl++) ribbon(c, f, fl * c.fh + c.fh * 0.38, fl * c.fh + c.fh * 0.68, 3);
        rect(c, f, 0, f.len, H - Math.min(1.6, c.fh * 0.3), H - 0.2, 0.07, 0x6a3f3a);
      }
      const ew = Math.min(16, c.L * 0.3);
      for (let fl = 0; fl < c.floors; fl++) {
        for (let i = 0; i < 6; i++) tile(c, front, (c.L - ew) / 2 + (ew * i) / 6, (c.L - ew) / 2 + (ew * (i + 1)) / 6, fl * c.fh, (fl + 1) * c.fh - 0.1, 0.3, 'curtain', 0xdbe6ee);
      }
      ledge(c, front, (c.L - ew) / 2 - 1, (c.L + ew) / 2 + 1, gh, gh + 0.4, 3, 0x55595e);
      break;
    }
    case 'sports':
      for (const f of allFaces(c)) ribbon(c, f, H * 0.6, H * 0.82, 2.5);
      mainEntrance(c, 8);
      cornice(c, H - 0.35, 0.35, 0.2, 0x6a7279);
      break;
    case 'fire': {
      const bays = Math.max(1, Math.min(14, Math.floor((c.L * 0.72) / 5)));
      const zone = bays * 5;
      const h = Math.min(4, c.fh * 0.9);
      for (let i = 0; i < bays; i++) {
        const u = 1 + i * 5;
        rect(c, front, u, u + 4.2, 0, h + 0.2, 0.08, 0xd8d4ca);
        tile(c, front, u + 0.2, u + 4, 0, h, 0.12, 'gate', 0xd0564a);
      }
      windowGrid(c, { skip: (face, bay, fl, n) => face === 'front' && fl === 0 && (bay + 0.5) * (c.L / n) < zone + 1.5 });
      cornice(c, H - 0.2, 0.2, 0.15, TRIM);
      const t = Math.min(4.5, c.W * 0.45, c.L * 0.3);
      const th = H + Math.max(5, c.fh * 1.8);
      const tx = c.L / 2 - t - 0.4;
      c.m.box(tx, -t / 2, H, tx + t, t / 2, th, shade(c.color, -0.06), 'solid');
      for (let z = H + 2.4; z < th - 1.4; z += 2.6) c.m.box(tx + t / 2 - 0.45, -t / 2 - 0.05, z, tx + t / 2 + 0.45, -t / 2, z + 1.4, 0x2f3a44);
      c.m.box(tx - 0.2, -t / 2 - 0.2, th, tx + t + 0.2, t / 2 + 0.2, th + 0.25, DARK);
      break;
    }
    case 'factory': {
      const entry = Math.max(1, Math.min(8, c.entrances));
      windowGrid(c, { skip: (face, bay, fl, n) => face === 'front' && fl === 0 && entranceBays(n, entry).includes(bay) });
      for (const e of entranceBays(nFront, entry)) {
        const u = (e + 0.5) * bayW; const w = Math.min(4, bayW * 0.7);
        tile(c, front, u - w / 2, u + w / 2, 0, Math.min(4.4, c.fh * 0.78), 0.1, 'gate');
      }
      for (const f of allFaces(c)) {
        const n = baysOf(c, f.len);
        for (let i = 0; i <= n; i++) {
          const u = Math.min(f.len - 0.3, Math.max(0.3, (f.len * i) / n));
          ledge(c, f, u - 0.3, u + 0.3, 0, H, 0.22, shade(c.color, -0.1));
        }
      }
      cornice(c, H - 0.5, 0.5, 0.35, shade(c.color, -0.18));
      break;
    }
    case 'chp': {
      windowGrid(c);
      for (const f of allFaces(c)) {
        const n = baysOf(c, f.len);
        for (let i = 0; i <= n; i++) {
          const u = Math.min(f.len - 0.4, Math.max(0.4, (f.len * i) / n));
          ledge(c, f, u - 0.4, u + 0.4, 0, H + 0.4, 0.3, shade(c.color, -0.12));
        }
      }
      gates(c, left, 1, 6, 6, WHITE);
      const r = Math.min(3.2, c.W * 0.09);
      for (const fx of [-0.28, 0.2]) {
        const top = H + Math.max(20, H * 0.75);
        cylinder(m, c.L * fx, c.W * 0.18, H, top - 6, r, r, r * 0.8, r * 0.8, 0x8c7d72, 20);
        for (let i = 0; i < 4; i++) cylinder(m, c.L * fx, c.W * 0.18, top - 6 + i * 1.5, top - 4.5 + i * 1.5, r * 0.8, r * 0.8, r * 0.78, r * 0.78, i % 2 === 0 ? 0xc9c4b8 : 0x9a4136, 20);
        disc(m, c.L * fx, c.W * 0.18, top - 0.05, r * 0.7, r * 0.7, 0x1d1b1a, 20);
      }
      break;
    }
    case 'boiler': {
      windowGrid(c, { skip: (face, bay, fl) => face === 'front' && fl === 0 && bay === 0 });
      gates(c, left, 1, 3.4, 4, WHITE);
      tile(c, front, bayW * 0.25, bayW * 0.75, 0, Math.min(2.5, c.fh * 0.8), 0.1, 'door');
      if (b.templateId !== 'pump-station') {
        const r = Math.min(1, c.W * 0.07);
        cylinder(m, c.L * 0.32, c.W * 0.2, H, H + Math.max(8, H * 1.3), r, r, r * 0.8, r * 0.8, 0x6e5a50, 14);
        cylinder(m, c.L * 0.32, c.W * 0.2, H + Math.max(8, H * 1.3), H + Math.max(8, H * 1.3) + 0.8, r * 0.85, r * 0.85, r * 0.85, r * 0.85, DARK, 14);
      }
      break;
    }
    case 'substation': {
      const n = Math.max(1, Math.min(10, Math.floor(c.L / 3)));
      gates(c, front, n, 1.8, 2.8, 0xb8bfae);
      for (const f of [left, right]) rect(c, f, f.len * 0.35, f.len * 0.65, c.H * 0.62, c.H * 0.76, 0.05, 0x44474a);
      cornice(c, H - 0.15, 0.25, 0.25, CONCRETE);
      break;
    }
    case 'workshop': {
      for (const f of allFaces(c)) {
        for (let fl = 0; fl < c.floors; fl++) ribbon(c, f, fl * c.fh + c.fh * 0.62, fl * c.fh + c.fh * 0.82, 1.5);
      }
      const n = Math.max(1, Math.min(20, Math.round(c.L / 30)));
      gates(c, front, n, 4.8, 4.8, WHITE);
      break;
    }
    case 'warehouse': {
      const n = Math.max(1, Math.min(40, Math.round(c.L / 16)));
      gates(c, front, n, 4.2, 4.2, 0xc9c2b4);
      const slot = c.L / n;
      for (let i = 0; i < n; i++) ledge(c, front, (i + 0.5) * slot - 2.8, (i + 0.5) * slot + 2.8, Math.min(4.7, H * 0.82), Math.min(4.9, H * 0.86), 1.4, 0x6c6e70);
      for (const f of [back, left, right]) ribbon(c, f, H * 0.76, H * 0.88, 3);
      break;
    }
    case 'logistics': {
      const n = Math.max(1, Math.min(60, Math.floor(c.L / 7)));
      gates(c, front, n, 3.6, 4.2, 0xd5d8da);
      ledge(c, front, 0, c.L, 4.6, 4.9, 2, 0x5d6266);
      for (const f of allFaces(c)) rect(c, f, 0, f.len, H - 1.4, H - 0.3, 0.07, 0x4f6c85);
      for (const f of [back, left, right]) ribbon(c, f, H * 0.62, H * 0.7, 6);
      break;
    }
    case 'hangar': {
      const gateFace = c.L >= c.W ? [left, right] : [front, back];
      for (const f of gateFace) {
        const w = f.len * 0.68;
        const h = H * 0.62;
        const n = Math.max(2, Math.round(w / 5));
        for (let i = 0; i < n; i++) tile(c, f, (f.len - w) / 2 + (w * i) / n, (f.len - w) / 2 + (w * (i + 1)) / n, 0, h, 0.14, 'gate', 0xaab3ba);
      }
      break;
    }
    case 'depot': {
      windowGrid(c, { faces: ['front', 'back'] });
      const ends = [left, right];
      for (const f of ends) gates(c, f, Math.max(1, Math.min(10, Math.floor(f.len / 7))), 4.6, 6, 0xb7a58c);
      cornice(c, H - 0.4, 0.4, 0.25, shade(c.color, -0.2));
      break;
    }
    case 'bus-station': {
      const gh = Math.min(3.8, c.fh * 0.82);
      ribbon(c, front, 0.15, gh, 1, 'shopfront');
      for (let fl = 1; fl < c.floors; fl++) for (const f of allFaces(c)) ribbon(c, f, fl * c.fh + c.fh * 0.22, fl * c.fh + c.fh * 0.76, 1.2);
      for (const f of [back, left, right]) ribbon(c, f, c.fh * 0.22, c.fh * 0.76, 1.2);
      ledge(c, front, -0.5, c.L + 0.5, gh + 0.15, gh + 0.45, 4, 0x6c747b);
      const posts = Math.max(2, Math.round(c.L / 8));
      for (let i = 0; i <= posts; i++) {
        const p = at(front, 0.2 + ((c.L - 0.4) * i) / posts, 0, 3.7);
        c.m.box(p[0] - 0.1, p[1] - 0.1, 0, p[0] + 0.1, p[1] + 0.1, gh + 0.2, 0x4b5258);
      }
      break;
    }
    default:
      break;
  }

  if (style !== 'hangar') plinth(c);

  switch (spec.roof) {
    case 'hip':
    case 'gable':
      pitchedRoof(c, spec.roof === 'hip', style !== 'depot' && style !== 'warehouse' && style !== 'workshop' && style !== 'station');
      break;
    case 'arch':
      archRoof(c, wallTop, style === 'hangar' ? H - wallTop : Math.min(Math.min(c.L, c.W) * 0.16, 7));
      break;
    default: {
      const parapet = style === 'skyscraper' ? 1.4 : Math.min(0.65, c.fh * 0.25);
      flatRoof(c, parapet, bayW);
      roofEquipment(c);
      if (style === 'brezhnev' || style === 'panel-high') roofRailing(c, H + parapet);
    }
  }
  return m;
}
