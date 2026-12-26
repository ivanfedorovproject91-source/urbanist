/** Вода, берега, поверхности и песчаный карьер. */
import { polygonCentroid, pointInPolygon } from '@/engine/geometry/polygon';
import { distanceToPolyline, offsetPolyline, polylineLength, samplePolyline } from '@/engine/geometry/polyline';
import { featureAxis } from '@/modules/features/feature';
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { shade, type MaterialKey } from '../facade/MeshBuilder';
import { ccwRing, earClip, fillPolygon, grow, Pen, ribbon, ringBand, rng, signedArea } from './kit';
import { dumpTruck, excavator } from './industry';

export const NATURE_COLORS = {
  waterShore: 0x6d8472, waterMid: 0x456672, waterDeep: 0x2f4e60,
  sand: 0xd5bf8e, sandWet: 0xa78f66, soil: 0x6a5a40,
} as const;

/** Высоты плоских слоёв над землёй: пески ниже воды, всё — ниже дорог (от 0,06 м). */
const Z = { field: 0.031, meadow: 0.033, sand: 0.04, wet: 0.043, water: 0.048, surface: 0.052, path: 0.056 };

/** Пучки камыша и травы вдоль берега. */
function reeds(pen: Pen, line: Vec2[], closed: boolean, seed: number, offset: number): void {
  const r = rng(seed);
  const len = polylineLength(line, closed);
  const step = Math.max(2.5, len / 500);
  for (const { p, tangent } of samplePolyline(line, step, closed)) {
    if (r() > 0.28) continue;
    const side = closed ? 1 : r() > 0.5 ? 1 : -1;
    const shift = side * (offset + (r() - 0.5) * 1.2);
    const cx = p.x - tangent.y * shift; const cy = p.y + tangent.x * shift;
    for (let i = 0; i < 9; i++) {
      const x = cx + (r() - 0.5) * 1.8; const y = cy + (r() - 0.5) * 1.8;
      const h = 0.5 + r() * 1.1; const a = r() * Math.PI; const w = 0.07;
      pen.tri([x - Math.cos(a) * w, y - Math.sin(a) * w, 0], [x + Math.cos(a) * w, y + Math.sin(a) * w, 0],
        [x + (r() - 0.5) * 0.5, y + (r() - 0.5) * 0.5, h], r() > 0.35 ? 0x75813f : 0xa79a5c);
    }
  }
}

export function buildRiver(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const half = o.width / 2;
  const c = NATURE_COLORS;
  if (o.beach > 0) {
    ribbon(pen, axis, half + o.beach, Z.sand, [[-1, shade(c.sand, -0.08)], [-0.9, c.sand], [0.9, c.sand], [1, shade(c.sand, -0.08)]], 'sand', 6);
    ribbon(pen, axis, half + Math.min(1.4, o.beach * 0.35), Z.wet, [[-1, c.sand], [-0.9, c.sandWet], [0.9, c.sandWet], [1, c.sand]], 'sand', 6);
  } else {
    ribbon(pen, axis, half + 0.9, Z.sand, [[-1, 0x66703f], [0, c.soil], [1, 0x66703f]], 'gravel', 5);
  }
  ribbon(pen, axis, half, Z.water, [[-1, c.waterShore], [-0.72, c.waterMid], [-0.25, c.waterDeep], [0.25, c.waterDeep], [0.72, c.waterMid], [1, c.waterShore]], 'water', 24);
  reeds(pen, axis, false, o.seed, half + (o.beach > 2 ? -0.4 : 0.4));
}

export function buildLake(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const ring = ccwRing(axis);
  if (ring.length < 3) return;
  const c = NATURE_COLORS;
  if (o.beach > 0) {
    const outer = grow(ring, o.beach);
    ringBand(pen, outer, ring, Z.sand, Z.sand, shade(c.sand, -0.1), c.sand, 'sand', 6);
    ringBand(pen, grow(ring, Math.min(1.4, o.beach * 0.35)), ring, Z.wet, Z.wet, c.sand, c.sandWet, 'sand', 6);
  } else {
    ringBand(pen, grow(ring, 1), ring, Z.sand, Z.sand, 0x66703f, c.soil, 'gravel', 5);
  }
  fillPolygon(pen, ring, Z.water, c.waterDeep, 'water', 24);
  // отмель: плавный переход от берега к глубине
  const size = Math.sqrt(Math.abs(polygonCentroidArea(ring)));
  const shallow = Math.min(14, Math.max(1, size * 0.12));
  ringBand(pen, ring, grow(ring, -shallow * 0.4), Z.water + 0.003, Z.water + 0.003, c.waterShore, c.waterMid, 'water', 24);
  ringBand(pen, grow(ring, -shallow * 0.4), grow(ring, -shallow), Z.water + 0.003, Z.water + 0.002, c.waterMid, c.waterDeep, 'water', 24);
  reeds(pen, ring, true, o.seed, o.beach > 2 ? 0.2 : -0.3);
}

function polygonCentroidArea(p: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) s += p[i].x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * p[i].y;
  return s / 2;
}

export function buildSand(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const ring = ccwRing(axis);
  fillPolygon(pen, ring, Z.sand, NATURE_COLORS.sand, 'sand', 6);
  ringBand(pen, grow(ring, 1.5), ring, Z.sand - 0.002, Z.sand - 0.002, 0xa59a70, NATURE_COLORS.sand, 'sand', 6);
  scatterInside(ring, o.seed, 40, (p, r) => { if (r() > 0.6) stone(pen, p.x, p.y, 0.05 + r() * 0.12, 0x9c9282, r); });
}

/** Случайные точки внутри контура: примерно одна на cell² метров, не больше max. */
export function scatterInside(ring: Vec2[], seed: number, max: number, put: (p: Vec2, r: () => number) => void): void {
  if (ring.length < 3) return;
  const r = rng(seed ^ 0x51);
  const xs = ring.map((p) => p.x); const ys = ring.map((p) => p.y);
  const minX = Math.min(...xs); const w = Math.max(...xs) - minX;
  const minY = Math.min(...ys); const h = Math.max(...ys) - minY;
  let placed = 0;
  for (let i = 0; i < max * 4 && placed < max; i++) {
    const p = { x: minX + r() * w, y: minY + r() * h };
    if (!pointInPolygon(p, ring)) continue;
    placed++;
    put(p, r);
  }
}

function stone(pen: Pen, x: number, y: number, s: number, color: number, r: () => number): void {
  const top: [number, number, number] = [x, y, s * 0.8];
  const base: Array<[number, number, number]> = [[x - s, y, 0.04], [x, y - s * (0.6 + r()), 0.04], [x + s * (0.8 + r()), y, 0.04], [x, y + s, 0.04]];
  for (let i = 0; i < 4; i++) pen.tri(base[i], base[(i + 1) % 4], top, shade(color, (r() - 0.5) * 0.2));
}

export function buildMeadow(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const ring = ccwRing(axis);
  const swamp = o.variant === 'swamp';
  fillPolygon(pen, ring, Z.meadow, swamp ? 0x59603c : o.variant === 'grass' ? 0x6a8244 : 0x748446, 'meadow', 16);
  ringBand(pen, grow(ring, 0.8), ring, Z.meadow - 0.001, Z.meadow - 0.001, 0x6b7452, swamp ? 0x59603c : 0x6e7f45, 'meadow', 16);
  const area = Math.abs(polygonCentroidArea(ring));
  if (!swamp) {
    // неровные пятна разнотравья
    const tones = o.variant === 'grass' ? [0x65803f, 0x6f8848] : [0x7e8a48, 0x697c3e, 0x858b50];
    scatterInside(ring, o.seed + 21, Math.min(90, Math.round(area / 220)), ({ x, y }, r) => {
      const rad = 1.5 + r() * 4;
      if (distanceToPolyline({ x, y }, ring, true) < rad) return;
      pen.disc(x, y, Z.meadow + 0.001 + r() * 0.001, rad, tones[Math.floor(r() * tones.length)], 11, 'meadow', 16);
    });
  }
  if (o.variant === 'flowers') {
    const colors = [0xe9e4cf, 0xd8c04a, 0xa98bbd, 0xc9674f];
    scatterInside(ring, o.seed, Math.min(1400, Math.round(area / 6)), ({ x, y }, r) => {
      const color = colors[Math.floor(r() * colors.length)];
      for (let i = 0; i < 4; i++) {
        const fx = x + (r() - 0.5) * 1.4; const fy = y + (r() - 0.5) * 1.4; const s = 0.07 + r() * 0.05; const z = 0.15 + r() * 0.15;
        pen.tri([fx - s, fy, z], [fx + s, fy - s, z], [fx + s, fy + s, z + 0.02], color);
      }
    });
  } else if (swamp) {
    scatterInside(ring, o.seed, Math.min(40, Math.round(area / 250) + 1), ({ x, y }, r) => {
      pen.disc(x, y, Z.meadow + 0.006, 1 + r() * 3.5, 0x44564a, 12, 'water', 24);
    });
    reeds(pen, grow(ring, -Math.sqrt(area) * 0.12), true, o.seed + 3, 0);
    reeds(pen, ring, true, o.seed + 5, -1);
  }
}

export function buildField(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const ring = ccwRing(axis);
  const k: MaterialKey = o.variant === 'plowed' ? 'plowed' : o.variant === 'beds' ? 'beds' : 'wheat';
  const color = o.variant === 'plowed' ? 0x6b523b : o.variant === 'beds' ? 0x7a6546 : 0xc3a55a;
  // борозды идут вдоль самой длинной стороны поля
  let best = 0; let angle = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]; const b = ring[(i + 1) % ring.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > best) { best = l; angle = Math.atan2(b.y - a.y, b.x - a.x); }
  }
  const deg = (angle * 180) / Math.PI;
  const local = ring.map((p) => ({ x: p.x * Math.cos(angle) + p.y * Math.sin(angle), y: -p.x * Math.sin(angle) + p.y * Math.cos(angle) }));
  const turned = pen.at(0, 0, deg);
  for (const [a, b, c] of earClip(local)) {
    const tile = 12;
    turned.tri([local[a].x, local[a].y, Z.field], [local[b].x, local[b].y, Z.field], [local[c].x, local[c].y, Z.field], color, k,
      [local[a].x / tile, local[a].y / tile], [local[b].x / tile, local[b].y / tile], [local[c].x / tile, local[c].y / tile]);
  }
  ringBand(pen, grow(ring, 1.2), ring, Z.field - 0.001, Z.field - 0.001, 0x6b7452, 0x80714a, 'gravel', 5);
}

const SURFACES: Record<string, [MaterialKey, number, number]> = {
  parking: ['asphalt', 0x3b3f44, 8], asphalt: ['asphalt', 0x55585c, 8], tile: ['tile', 0xa9a397, 3], dirt: ['gravel', 0x8a765a, 6], rubber: ['gravel', 0x9a5548, 3],
  grass: ['grass', 0x5f8738, 5], flowers: ['grass', 0x587c34, 5], sand: ['sand', 0xd6c08e, 6], mud: ['soil', 0x5d4a35, 5], cobble: ['cobble', 0x938c82, 2.4],
};
/** Покрытия с бортовым камнем по краю. */
const KERBED = new Set(['asphalt', 'tile', 'rubber', 'cobble']);

/** Случайные точки внутри контура (не дальше margin от него), не больше limit. */
function pointsInside(ring: Vec2[], per: number, limit: number, r: () => number): Vec2[] {
  const xs = ring.map((p) => p.x); const ys = ring.map((p) => p.y);
  const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0; const h = Math.max(...ys) - y0;
  const area = Math.abs(signedArea(ring));
  const want = Math.min(limit, Math.round(area * per));
  const out: Vec2[] = [];
  for (let i = 0; out.length < want && i < want * 6 + 20; i++) {
    const p = { x: x0 + r() * w, y: y0 + r() * h };
    if (pointInPolygon(p, ring)) out.push(p);
  }
  return out;
}

/** Расстояние до края контура — чтобы пятна и кустики не вылезали наружу. */
const edgeGap = (p: Vec2, ring: Vec2[]): number => distanceToPolyline(p, ring, true);

/** Неровное пятно внутри контура. */
function patch(pen: Pen, c: Vec2, radius: number, z: number, color: number, k: MaterialKey, tile: number, r: () => number): void {
  const n = 9;
  const rr = Array.from({ length: n }, () => radius * (0.65 + r() * 0.45));
  const at = (i: number): [number, number, number] => {
    const a = (i / n) * Math.PI * 2;
    return [c.x + Math.cos(a) * rr[i % n], c.y + Math.sin(a) * rr[i % n] * 0.75, z];
  };
  for (let i = 0; i < n; i++) pen.flat([c.x, c.y, z], at(i), at(i + 1), color, k, tile);
}

function patches(pen: Pen, ring: Vec2[], per: number, limit: number, size: [number, number], z: number, colors: number[], k: MaterialKey, tile: number, r: () => number): void {
  pointsInside(ring, per, limit, r).forEach((c, i) => {
    const radius = Math.min(size[0] + r() * (size[1] - size[0]), edgeGap(c, ring) * 0.9);
    if (radius > 0.15) patch(pen, c, radius, z + (i % 12) * 0.0003, colors[Math.floor(r() * colors.length)], k, tile, r);
  });
}

/** Травинки: пучок из трёх узких треугольников. */
function tufts(pen: Pen, ring: Vec2[], per: number, limit: number, r: () => number): void {
  for (const c of pointsInside(ring, per, limit, r)) {
    if (edgeGap(c, ring) < 0.15) continue;
    const color = shade(0x6a933c, (r() - 0.5) * 0.4);
    for (let k = 0; k < 3; k++) {
      const a = r() * 6.28; const h = 0.08 + r() * 0.16;
      const x = c.x + Math.cos(a) * 0.09; const y = c.y + Math.sin(a) * 0.09;
      pen.tri([x - 0.035, y, Z.surface], [x + 0.035, y, Z.surface], [x + Math.cos(a) * 0.07, y + Math.sin(a) * 0.07, Z.surface + h], color);
    }
  }
}

const FLOWERS = [0xd8434f, 0xe9b93a, 0xf1ede4, 0x9c5cc0, 0xe57aa6, 0xe8782f, 0x5c7fd6];

/** Цветы растут куртинами: у каждой свой цвет. */
function flowers(pen: Pen, ring: Vec2[], density: number, r: () => number): void {
  const clumps = pointsInside(ring, 0.1 + density * 0.45, 700, r);
  clumps.forEach((c) => {
    const color = FLOWERS[Math.floor(r() * FLOWERS.length)];
    const count = 4 + Math.floor(r() * 5);
    for (let i = 0; i < count; i++) {
      const x = c.x + (r() - 0.5) * 1.1; const y = c.y + (r() - 0.5) * 1.1;
      if (!pointInPolygon({ x, y }, ring)) continue;
      const s = 0.07 + r() * 0.08; const z = Z.surface + 0.08 + r() * 0.2;
      pen.quad([x - s, y, z], [x, y - s, z], [x + s, y, z], [x, y + s, z], shade(color, (r() - 0.5) * 0.18));
    }
  });
}

export function buildSurface(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const ring = ccwRing(axis);
  const [k, color, tile] = SURFACES[o.variant] ?? SURFACES.asphalt;
  const r = rng(o.seed + 101);
  const z = Z.surface + 0.002;
  fillPolygon(pen, ring, Z.surface, color, k, tile);
  if (KERBED.has(o.variant)) ringBand(pen, grow(ring, 0.18), ring, 0.12, 0.12, 0xb9b6ad, 0xa9a69d, 'concrete', 3);
  if (o.variant === 'grass' || o.variant === 'flowers') {
    patches(pen, ring, 0.02, 450, [0.8, 3.2], z, [shade(color, 0.05), shade(color, -0.07), shade(color, 0.02), 0x688337], 'grass', 4, r);
    tufts(pen, ring, 0.1 + o.density * 1.1, o.variant === 'flowers' ? 900 : 2600, r);
    if (o.variant === 'flowers') flowers(pen, ring, o.density, r);
  } else if (o.variant === 'sand') {
    patches(pen, ring, 0.025, 380, [0.5, 2.6], z, [shade(color, 0.05), shade(color, -0.05), shade(color, -0.025)], 'sand', 5, r);
  } else if (o.variant === 'mud') {
    patches(pen, ring, 0.05, 520, [0.4, 2.2], z, [0x4c3b2a, 0x6d583f, 0x544230], 'soil', 4, r);
    patches(pen, ring, 0.004 + o.density * 0.03, 220, [0.35, 1.9], z + 0.006, [0x56503f, 0x625a47], 'water', 5, r);
    patches(pen, ring, 0.01, 120, [0.2, 0.8], z + 0.002, [0x6b7a3a], 'grass', 3, r);
  } else if (o.variant === 'dirt') {
    patches(pen, ring, 0.015, 240, [0.5, 2.4], z, [shade(color, 0.1), shade(color, -0.12)], 'gravel', 5, r);
  }
  if (o.variant === 'parking') parkingLines(pen, ring);
}

/** Разметка стоянки: ряды мест 2,5 × 5 м вдоль самой длинной стороны. */
function parkingLines(pen: Pen, ring: Vec2[]): void {
  let best = 0; let angle = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]; const b = ring[(i + 1) % ring.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > best) { best = l; angle = Math.atan2(b.y - a.y, b.x - a.x); }
  }
  const cs = Math.cos(angle); const sn = Math.sin(angle);
  const local = ring.map((p) => ({ x: p.x * cs + p.y * sn, y: -p.x * sn + p.y * cs }));
  const xs = local.map((p) => p.x); const ys = local.map((p) => p.y);
  const t = pen.at(0, 0, (angle * 180) / Math.PI);
  let count = 0;
  // модуль: два ряда мест и проезд 6 м
  for (let y = Math.min(...ys) + 0.4; y + 5 <= Math.max(...ys) && count < 600; y += 16) {
    for (const row of [y, y + 11]) {
      if (row + 5 > Math.max(...ys)) continue;
      for (let x = Math.min(...xs) + 0.5; x <= Math.max(...xs) && count < 600; x += 2.5) {
        const inside = [row + 0.1, row + 4.9].every((yy) => pointInPolygon({ x: x - 0.4, y: yy }, local) && pointInPolygon({ x: x + 0.4, y: yy }, local));
        if (!inside) continue;
        t.box(x, row + 2.5, Z.surface, 0.14, 5, 0.03, 0xe9e9e2);
        if (pointInPolygon({ x: x + 2.4, y: row + 2.5 }, local)) t.box(x + 1.25, row === y ? row + 0.07 : row + 4.93, Z.surface, 2.5, 0.14, 0.03, 0xe9e9e2);
        count++;
      }
    }
  }
}

export function buildPath(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const half = o.width / 2;
  if (o.variant === 'dirt') {
    // натоптанная тропинка: светлая середина и рваные травяные края
    ribbon(pen, axis, half + 0.28, Z.path, [[-1, 0x647a38], [-0.68, 0x8a7a56], [-0.25, 0xa08c68], [0.25, 0x9a8662], [0.68, 0x877653], [1, 0x647a38]], 'gravel', 3);
    return;
  }
  const [k, color, tile]: [MaterialKey, number, number] = o.variant === 'tile' ? ['tile', 0xaaa398, 2] : o.variant === 'cobble' ? ['cobble', 0x948d82, 2.4] : ['asphalt', 0x66696e, 6];
  ribbon(pen, axis, half + 0.14, Z.path - 0.001, [[-1, 0xb4b1a8], [1, 0xb4b1a8]], 'concrete', 3);
  ribbon(pen, axis, half, Z.path + 0.002, [[-1, color], [1, color]], k, tile);
  if (o.variant === 'cobble' && o.width >= 2.5) for (const s of [-1, 1]) ribbon(pen, offsetPolyline(axis, s * (half - 0.3), false, 2), 0.09, Z.path + 0.006, [[-1, 0x6f6a63], [1, 0x6f6a63]], 'cobble', 1.2);
}

/** Куча песка или щебня: неровный конус. */
export function sandHeap(pen: Pen, cx: number, cy: number, z: number, radius: number, height: number, seed: number, color: number = NATURE_COLORS.sand): void {
  const r = rng(seed);
  const sides = 18;
  const jitter = Array.from({ length: sides }, () => 0.82 + r() * 0.3);
  const point = (i: number, k: number): [number, number, number] => {
    const a = (i / sides) * Math.PI * 2;
    const rr = radius * (1 - k) * jitter[i % sides];
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z + height * Math.pow(k, 0.92)];
  };
  const levels = [0, 0.4, 0.75, 0.97];
  for (let l = 0; l + 1 < levels.length; l++) {
    for (let i = 0; i < sides; i++) {
      const c = shade(color, -0.1 + l * 0.06 + (i % 3) * 0.015);
      pen.flat(point(i, levels[l]), point(i + 1, levels[l]), point(i + 1, levels[l + 1]), c, 'sand', 5);
      pen.flat(point(i, levels[l]), point(i + 1, levels[l + 1]), point(i, levels[l + 1]), c, 'sand', 5);
    }
  }
  for (let i = 0; i < sides; i++) pen.flat(point(i, 0.97), point(i + 1, 0.97), [cx, cy, z + height], shade(color, 0.08), 'sand', 5);
}

export interface QuarryPlan {
  /** Контуры сверху вниз: бровка, затем пары «подошва откоса — край площадки уступа». */
  rim: Vec2[];
  steps: Array<{ topScale: number; bottomScale: number; benchScale: number; z0: number; z1: number }>;
  center: Vec2;
  floor: Vec2[];
  depth: number;
}

/** Уступы карьера: контур постепенно сжимается к центру, каждый уступ — откос и площадка. */
export function quarryPlan(o: FeatureObject): QuarryPlan {
  const rim = ccwRing(featureAxis(o));
  const center = polygonCentroid(rim);
  const depth = o.height;
  const count = Math.max(1, Math.min(7, Math.round(depth / 5)));
  const shrink = 0.55 / count;
  const steps: QuarryPlan['steps'] = [];
  for (let i = 0; i < count; i++) {
    const topScale = 1 - i * shrink;
    steps.push({ topScale, bottomScale: topScale - shrink * 0.55, benchScale: topScale - shrink, z0: -(i * depth) / count, z1: -((i + 1) * depth) / count });
  }
  return { rim, steps, center, floor: scaleRing(rim, center, steps[steps.length - 1].benchScale), depth };
}

export const scaleRing = (ring: Vec2[], c: Vec2, k: number): Vec2[] => ring.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));

/** Высота поверхности карьера на «радиусе» k (1 — бровка). */
function quarryZ(plan: QuarryPlan, k: number): number {
  for (const s of plan.steps) {
    if (k >= s.bottomScale) return s.z0 + (s.z1 - s.z0) * Math.min(1, (s.topScale - k) / (s.topScale - s.bottomScale));
    if (k >= s.benchScale) return s.z1;
  }
  return -plan.depth;
}

export function buildQuarry(pen: Pen, o: FeatureObject): void {
  const plan = quarryPlan(o);
  const { rim, center } = plan;
  if (rim.length < 3) return;
  const strata = [0xc9a869, 0xdcc48c, 0xb78d58, 0xd2b67b, 0xa98356, 0xcbb084, 0x9d8460];
  plan.steps.forEach((s, i) => {
    const top = scaleRing(rim, center, s.topScale);
    const mid = scaleRing(rim, center, (s.topScale + s.bottomScale) / 2);
    const bottom = scaleRing(rim, center, s.bottomScale);
    const bench = scaleRing(rim, center, s.benchScale);
    const zm = (s.z0 + s.z1) / 2;
    const c0 = strata[(i * 2) % strata.length]; const c1 = strata[(i * 2 + 1) % strata.length];
    // откос из двух слоёв разного цвета и площадка уступа
    ringBand(pen, top, mid, s.z0, zm, shade(c0, 0.1), shade(c0, -0.12), 'sand', 7);
    ringBand(pen, mid, bottom, zm, s.z1, shade(c1, 0.04), shade(c1, -0.24), 'sand', 7);
    ringBand(pen, bottom, bench, s.z1, s.z1, shade(NATURE_COLORS.sand, -0.2), NATURE_COLORS.sand, 'sand', 7);
  });
  fillPolygon(pen, plan.floor, -plan.depth, shade(NATURE_COLORS.sand, -0.05), 'sand', 7);
  // вскрышной грунт вокруг бровки
  const apron = Math.min(12, Math.max(3, o.height * 0.5));
  ringBand(pen, grow(rim, apron), rim, Z.sand, 0.04, 0x8f8660, 0xbfa371, 'gravel', 6);

  quarryRamp(pen, plan, o.seed);

  // техника и отвалы на дне
  const floorSize = Math.sqrt(Math.abs(polygonCentroidArea(plan.floor)));
  const r = rng(o.seed ^ 0x9a);
  const used: Vec2[] = [];
  const spot = (clear: number): Vec2 | null => {
    const xs = plan.floor.map((p) => p.x); const ys = plan.floor.map((p) => p.y);
    for (let i = 0; i < 60; i++) {
      const p = { x: Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), y: Math.min(...ys) + r() * (Math.max(...ys) - Math.min(...ys)) };
      const inside = [[0, 0], [clear, 0], [-clear, 0], [0, clear], [0, -clear]].every(([dx, dy]) => pointInPolygon({ x: p.x + dx, y: p.y + dy }, plan.floor));
      if (inside && used.every((u) => Math.hypot(u.x - p.x, u.y - p.y) > clear * 2)) { used.push(p); return p; }
    }
    return null;
  };
  const machines = Math.max(1, Math.min(4, Math.round(floorSize / 40)));
  for (let i = 0; i < machines && floorSize > 16; i++) {
    const e = spot(6);
    if (e) excavator(pen.at(e.x, e.y, r() * 360, -plan.depth));
    const t = spot(5);
    if (t) dumpTruck(pen.at(t.x, t.y, r() * 360, -plan.depth), i % 2 ? 0xd08a2c : 0x4d6a82);
  }
  const heaps = Math.min(14, Math.round(floorSize / 14));
  for (let i = 0; i < heaps; i++) {
    const size = Math.min(8, 2 + r() * floorSize * 0.07);
    const p = spot(size);
    if (p) sandHeap(pen, p.x, p.y, -plan.depth, size, size * 0.55, o.seed + i);
  }
  // лужа на дне глубокого карьера
  if (o.height > 7 && floorSize > 30) {
    const p = spot(Math.min(12, floorSize * 0.12));
    if (p) pen.disc(p.x, p.y, -plan.depth + 0.05, Math.min(12, floorSize * 0.12), 0x4f7168, 20, 'water', 24);
  }
}

/** Съезд: укатанная дорога по уступам от бровки ко дну. */
function quarryRamp(pen: Pen, plan: QuarryPlan, seed: number): void {
  const n = plan.rim.length;
  const total = polylineLength(plan.rim, true);
  const samples = samplePolyline(plan.rim, Math.max(1, total / 420), true).map((s) => s.p);
  if (samples.length < 8 || n < 3) return;
  const turns = Math.min(0.8, 0.25 + plan.depth / 60);
  const endScale = plan.steps[plan.steps.length - 1].benchScale;
  const count = Math.round(samples.length * turns);
  const start = Math.floor(rng(seed)() * samples.length);
  const half = Math.min(5, Math.max(1.8, Math.sqrt(Math.abs(polygonCentroidArea(plan.rim))) * 0.025));
  const edge = (i: number): { a: [number, number, number]; b: [number, number, number] } => {
    const t = i / count;
    const k = 1.02 + (endScale - 0.04 - 1.02) * t;
    const base = samples[(start + i) % samples.length];
    const dx = base.x - plan.center.x; const dy = base.y - plan.center.y;
    const len = Math.hypot(dx, dy) || 1;
    const at = (offset: number): [number, number, number] => {
      const kk = k + offset / len;
      return [plan.center.x + dx * kk, plan.center.y + dy * kk, Math.max(quarryZ(plan, Math.min(1, kk)), -plan.depth) + 0.35];
    };
    return { a: at(half), b: at(-half) };
  };
  for (let i = 0; i < count; i++) {
    const p = edge(i); const q = edge(i + 1);
    pen.flat(p.a, q.a, q.b, 0xb29a70, 'gravel', 5);
    pen.flat(p.a, q.b, p.b, 0xb29a70, 'gravel', 5);
  }
}
