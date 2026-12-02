/**
 * Геометрия форм в единичной ячейке: многоугольники для отрисовки и параллелепипеды для столкновений и прицела.
 * Базовая ориентация — «лицом на север»: у ступеней и скатов высокая сторона на +Y.
 */
import { STATE, defOfValue, stateOfValue, type BlockDef } from './blocks';

export type V3 = [number, number, number];
/** [x0, y0, z0, x1, y1, z1] в долях ячейки. */
export type Box = [number, number, number, number, number, number];

/** Стороны ячейки: +X, −X, +Y, −Y, +Z, −Z. */
export const DIRS: readonly V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export interface Poly {
  /** Вершины против часовой стрелки, если смотреть снаружи (3 или 4). */
  pts: V3[];
  uv: Array<[number, number]>;
  /** Какой текстурой блока красить. */
  tex: 'top' | 'side' | 'bottom';
  /** Номер стороны ячейки, на которой лежит грань (её можно не рисовать, если там непрозрачный сосед); −1 — внутри. */
  cull: number;
}

/** Какие стороны соединяются с соседями (панели и заборы): север, восток, юг, запад. */
export type Links = [boolean, boolean, boolean, boolean];
const NO_LINKS: Links = [false, false, false, false];

const normalOf = (p: V3[]): V3 => {
  const [a, b, c] = p;
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
};

export const polyNormal = (p: Poly): V3 => normalOf(p.pts);

/** Проекция текстуры по преобладающей оси нормали: у неполных блоков рисунок не растягивается, а обрезается. */
function planarUv(pts: V3[]): Array<[number, number]> {
  const n = normalOf(pts);
  const ax = Math.abs(n[0]); const ay = Math.abs(n[1]); const az = Math.abs(n[2]);
  return pts.map((p) => {
    if (az >= ax && az >= ay) return [p[0], p[1]];
    if (ax >= ay) return [n[0] > 0 ? p[1] : 1 - p[1], p[2]];
    return [n[1] < 0 ? p[0] : 1 - p[0], p[2]];
  });
}

/** Наклонные грани освещаются сверху — у них верхняя текстура только у почти горизонтальных. */
function poly(pts: V3[], cull = -1): Poly {
  const n = normalOf(pts);
  const tex = n[2] > 0.95 ? 'top' : n[2] < -0.95 ? 'bottom' : 'side';
  return { pts, uv: planarUv(pts), tex, cull };
}

export function boxPolys(b: Box): Poly[] {
  const [x0, y0, z0, x1, y1, z1] = b;
  const edge = (v: number, at: number, side: number): number => (Math.abs(v - at) < 1e-6 ? side : -1);
  return [
    poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], edge(x1, 1, 0)),
    poly([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], edge(x0, 0, 1)),
    poly([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], edge(y1, 1, 2)),
    poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], edge(y0, 0, 3)),
    poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], edge(z1, 1, 4)),
    poly([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], edge(z0, 0, 5)),
  ];
}

/** Скат: треугольная призма, поднимается от южного края к северному. */
function wedgePolys(): Poly[] {
  return [
    poly([[0, 0, 0], [1, 0, 0], [1, 1, 1], [0, 1, 1]]),
    poly([[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], 2),
    poly([[1, 0, 0], [1, 1, 0], [1, 1, 1]], 0),
    poly([[0, 1, 0], [0, 0, 0], [0, 1, 1]], 1),
    poly([[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], 5),
  ];
}

/** Угол крыши: два ската сходятся к вершине над северо-восточным углом. */
function cornerPolys(): Poly[] {
  const top: V3 = [1, 1, 1];
  return [
    poly([[0, 0, 0], [1, 0, 0], top]),
    poly([[0, 1, 0], [0, 0, 0], top]),
    poly([[1, 0, 0], [1, 1, 0], top], 0),
    poly([[1, 1, 0], [0, 1, 0], top], 2),
    poly([[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], 5),
  ];
}

function pyramidPolys(): Poly[] {
  const top: V3 = [0.5, 0.5, 1];
  return [
    poly([[0, 0, 0], [1, 0, 0], top]),
    poly([[1, 0, 0], [1, 1, 0], top]),
    poly([[1, 1, 0], [0, 1, 0], top]),
    poly([[0, 1, 0], [0, 0, 0], top]),
    poly([[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]], 5),
  ];
}

/** Поворот точки вокруг вертикальной оси ячейки: 1 — на восток (по часовой стрелке сверху). */
function turn(p: V3, facing: number): V3 {
  const [x, y, z] = p;
  if (facing === 1) return [y, 1 - x, z];
  if (facing === 2) return [1 - x, 1 - y, z];
  if (facing === 3) return [1 - y, x, z];
  return [x, y, z];
}

const SIDE_TURN: number[][] = [
  [0, 1, 2, 3, 4, 5],
  [3, 2, 0, 1, 4, 5],
  [1, 0, 3, 2, 4, 5],
  [2, 3, 1, 0, 4, 5],
];

function orientPoly(p: Poly, facing: number, flip: boolean): Poly {
  let pts = p.pts.map((v) => turn(v, facing));
  let cull = p.cull < 0 ? -1 : SIDE_TURN[facing][p.cull];
  if (flip) {
    pts = pts.map(([x, y, z]) => [x, y, 1 - z] as V3).reverse();
    if (cull === 4) cull = 5; else if (cull === 5) cull = 4;
  }
  const n = normalOf(pts);
  const tex = n[2] > 0.95 ? 'top' : n[2] < -0.95 ? 'bottom' : 'side';
  return { pts, uv: planarUv(pts), tex, cull };
}

export function orientBox(b: Box, facing: number, flip = false): Box {
  const a = turn([b[0], b[1], b[2]], facing);
  const c = turn([b[3], b[4], b[5]], facing);
  const z0 = flip ? 1 - b[5] : b[2];
  const z1 = flip ? 1 - b[2] : b[5];
  return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), z0, Math.max(a[0], c[0]), Math.max(a[1], c[1]), z1];
}

const FULL: Box = [0, 0, 0, 1, 1, 1];
const PANE = 0.0625;
const DOOR = 0.1875;

/** Дверь стоит у ближней к игроку стороны ячейки; открытая поворачивается к боковой стороне. */
function doorBox(state: number): Box {
  const closed: Box = [0, 0, 0, 1, DOOR, 1];
  const opened: Box = [0, 0, 0, DOOR, 1, 1];
  return orientBox(state & STATE.open ? opened : closed, state & STATE.facing);
}

/** Стороны, в которые тянется панель: без соседей — сплошное полотно поперёк взгляда ставившего. */
function paneArms(state: number, links: Links): Links {
  if (links.some(Boolean)) return links;
  return (state & 1) === 0 ? [false, true, false, true] : [true, false, true, false];
}

function paneBoxes(state: number, links: Links, z1 = 1): Box[] {
  const [n, e, s, w] = paneArms(state, links);
  const a = 0.5 - PANE; const b = 0.5 + PANE;
  const out: Box[] = [];
  if (e || w) out.push([w ? 0 : a, a, 0, e ? 1 : b, b, z1]);
  if (n && s) out.push([a, 0, 0, b, 1, z1]);
  else if (n) out.push([a, e || w ? b : a, 0, b, 1, z1]);
  else if (s) out.push([a, 0, 0, b, e || w ? a : b, z1]);
  return out;
}

function fenceBoxes(links: Links): Box[] {
  const [n, e, s, w] = links;
  const out: Box[] = [[0.375, 0.375, 0, 0.625, 0.625, 1]];
  for (const z of [0.375, 0.75]) {
    const t = z + 0.1875;
    if (n) out.push([0.4375, 0.625, z, 0.5625, 1, t]);
    if (s) out.push([0.4375, 0, z, 0.5625, 0.375, t]);
    if (e) out.push([0.625, 0.4375, z, 1, 0.5625, t]);
    if (w) out.push([0, 0.4375, z, 0.375, 0.5625, t]);
  }
  return out;
}

const STAIR_BOXES: Box[] = [[0, 0, 0, 1, 1, 0.5], [0, 0.5, 0.5, 1, 1, 1]];

/** Скаты для столкновений — «лесенка» из четырёх уступов: по крыше можно подняться шагом. */
const WEDGE_BOXES: Box[] = [0, 1, 2, 3].map((s) => [0, s / 4, 0, 1, 1, (s + 1) / 4] as Box);
const CORNER_BOXES: Box[] = [0, 1, 2, 3].map((s) => [s / 4, s / 4, 0, 1, 1, (s + 1) / 4] as Box);
const PYRAMID_BOXES: Box[] = [[0.1, 0.1, 0, 0.9, 0.9, 0.25], [0.25, 0.25, 0.25, 0.75, 0.75, 0.5]];

const torchBox = (state: number): Box => {
  // на стене факел прижат к той стороне, куда «смотрит» направление
  if (!(state & STATE.flip)) return [0.4375, 0.4375, 0, 0.5625, 0.5625, 0.625];
  return orientBox([0.4375, 0.8, 0.2, 0.5625, 0.925, 0.825], state & STATE.facing);
};
const LANTERN_BOXES: Box[] = [[0.3125, 0.3125, 0, 0.6875, 0.6875, 0.4375], [0.375, 0.375, 0.4375, 0.625, 0.625, 0.5625]];
const ladderBox = (state: number): Box => orientBox([0, 0.9, 0, 1, 1, 1], state & STATE.facing);

/** Грани блока для отрисовки (в долях ячейки). */
export function shapePolys(def: BlockDef, state: number, links: Links = NO_LINKS): Poly[] {
  const facing = state & STATE.facing;
  const flip = (state & STATE.flip) !== 0;
  switch (def.shape) {
    case 'cube': return boxPolys(FULL);
    case 'slab': return boxPolys(flip ? [0, 0, 0.5, 1, 1, 1] : [0, 0, 0, 1, 1, 0.5]);
    case 'stairs': return STAIR_BOXES.flatMap((b) => boxPolys(orientBox(b, facing, flip)));
    case 'wedge': return wedgePolys().map((p) => orientPoly(p, facing, flip));
    case 'corner': return cornerPolys().map((p) => orientPoly(p, facing, flip));
    case 'pyramid': return pyramidPolys().map((p) => orientPoly(p, facing, flip));
    case 'pane': return paneBoxes(state, links).flatMap(boxPolys);
    case 'fence': return fenceBoxes(links).flatMap(boxPolys);
    case 'door': {
      // у двери две половины с разными рисунками
      const upper = (state & STATE.upper) !== 0;
      return boxPolys(doorBox(state)).map((p) => {
        const n = polyNormal(p);
        const uv = p.pts.map(([x, y, z]) => {
          const alongX = Math.abs(n[1]) > 0.5 || Math.abs(n[2]) > 0.5;
          return [alongX ? x : y, Math.abs(n[2]) > 0.5 ? y : z] as [number, number];
        });
        return { ...p, uv, tex: upper ? ('top' as const) : ('side' as const) };
      });
    }
    case 'ladder': {
      const quad: Poly = { pts: [[0, 0.94, 0], [1, 0.94, 0], [1, 0.94, 1], [0, 0.94, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], tex: 'side', cull: -1 };
      return [orientPoly(quad, facing, false)];
    }
    case 'torch': {
      const b = torchBox(state);
      const h = b[5] - b[2];
      return boxPolys(b).map((p) => ({
        ...p, cull: -1, tex: 'side' as const,
        // столбик факела берёт середину своей текстуры
        uv: p.pts.map(([x, y, z]) => {
          const n = polyNormal(p);
          if (Math.abs(n[2]) > 0.5) return [x === b[0] ? 0.44 : 0.56, y === b[1] ? 0.5 : 0.6] as [number, number];
          const u = Math.abs(n[1]) > 0.5 ? (x - b[0]) / (b[3] - b[0]) : (y - b[1]) / (b[4] - b[1]);
          return [0.4375 + u * 0.125, ((z - b[2]) / h) * 0.625] as [number, number];
        }),
      }));
    }
    case 'lantern': return LANTERN_BOXES.flatMap(boxPolys).map((p) => ({ ...p, cull: -1 }));
    case 'plant': {
      const diag = (a: V3, b: V3): Poly[] => {
        const front: V3[] = [a, b, [b[0], b[1], 1], [a[0], a[1], 1]];
        const uv: Array<[number, number]> = [[0, 0], [1, 0], [1, 1], [0, 1]];
        return [
          { pts: front, uv, tex: 'side', cull: -1 },
          { pts: [...front].reverse(), uv: [...uv].reverse(), tex: 'side', cull: -1 },
        ];
      };
      return [...diag([0.15, 0.15, 0], [0.85, 0.85, 0]), ...diag([0.15, 0.85, 0], [0.85, 0.15, 0])];
    }
  }
}

/** Что мешает движению. Забор выше блока — через него не перепрыгнуть, как и положено забору. */
export function collisionBoxes(value: number, links: Links = NO_LINKS): Box[] {
  const def = defOfValue(value);
  if (!def) return [];
  const state = stateOfValue(value);
  const facing = state & STATE.facing;
  const flip = (state & STATE.flip) !== 0;
  switch (def.shape) {
    case 'cube': return [FULL];
    case 'slab': return [flip ? [0, 0, 0.5, 1, 1, 1] : [0, 0, 0, 1, 1, 0.5]];
    case 'stairs': return STAIR_BOXES.map((b) => orientBox(b, facing, flip));
    case 'wedge': return flip ? [FULL] : WEDGE_BOXES.map((b) => orientBox(b, facing));
    case 'corner': return flip ? [FULL] : CORNER_BOXES.map((b) => orientBox(b, facing));
    case 'pyramid': return PYRAMID_BOXES.map((b) => orientBox(b, 0, flip));
    case 'pane': return paneBoxes(state, links);
    case 'fence': return fenceBoxes(links).map(([x0, y0, , x1, y1]) => [x0, y0, 0, x1, y1, 1.5] as Box);
    case 'door': return [doorBox(state)];
    case 'ladder': case 'torch': case 'lantern': case 'plant': return [];
  }
}

/** Во что можно попасть прицелом. */
export function targetBoxes(value: number, links: Links = NO_LINKS): Box[] {
  const def = defOfValue(value);
  if (!def) return [];
  switch (def.shape) {
    case 'torch': return [torchBox(stateOfValue(value))];
    case 'lantern': return [[0.3125, 0.3125, 0, 0.6875, 0.6875, 0.5625]];
    case 'plant': return [[0.2, 0.2, 0, 0.8, 0.8, 0.8]];
    case 'ladder': return [ladderBox(stateOfValue(value))];
    case 'fence': return fenceBoxes(links);
    default: return collisionBoxes(value, links);
  }
}

const OFFSETS: Array<[number, number]> = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** Соединения панели или забора с соседями: с такими же по виду и с полными непрозрачными блоками. */
export function linksAt(get: (i: number, j: number, k: number) => number, i: number, j: number, k: number, value: number): Links {
  const def = defOfValue(value);
  if (!def || (def.shape !== 'pane' && def.shape !== 'fence')) return NO_LINKS;
  return OFFSETS.map(([dx, dy]) => {
    const n = defOfValue(get(i + dx, j + dy, k));
    return !!n && (n.opaque || n.shape === def.shape || (def.shape === 'pane' && n.id === 'glass'));
  }) as Links;
}
