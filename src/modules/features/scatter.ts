/** Расстановка деревьев: аллеи и леса. Расчёт детерминированный — деревья не «прыгают» при правках. */
import type { Bounds } from '@/engine/camera/camera';
import { cleanRing, pointInRing, polygonBounds, polygonArea } from '@/engine/geometry/polygon';
import { distanceToPolyline, samplePolyline } from '@/engine/geometry/polyline';
import { pointInRect } from '@/engine/geometry/rect';
import type { CityModel } from '@/modules/city/model';
import { boundsOfObject } from '@/modules/city/objects';
import { centerline, halfExtent } from '@/modules/linear/linear';
import type { CityObject, FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { TREE_SPECIES } from './catalog';
import { featureAxis, featureBounds, shapeOf } from './feature';

export interface TreeSpot { species: string; x: number; y: number; z: number; height: number; crown: number; rot: number; tone: number }

export const MAX_TREES_PER_FOREST = 7000;

/** Число 0..1 из двух целых координат ячейки и соли. */
function hash(i: number, j: number, salt: number): number {
  let h = Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(salt | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const typical = (species: string): { height: number; crown: number } => {
  const v = TREE_SPECIES.find((s) => s.id === species);
  return { height: v?.set?.height ?? 12, crown: v?.set?.length ?? 6 };
};

function treeAt(species: string, x: number, y: number, height: number, k: [number, number, number, number]): TreeSpot {
  const t = typical(species);
  const h = height * (0.72 + k[0] * 0.5);
  return { species, x, y, z: 0, height: h, crown: t.crown * (h / t.height) * (0.82 + k[1] * 0.34), rot: k[2] * Math.PI * 2, tone: k[3] };
}

export function treeRowSpots(o: FeatureObject): TreeSpot[] {
  const samples = samplePolyline(featureAxis(o), o.spacing).slice(0, 2000);
  return samples.map(({ p }, i) => {
    const k = (n: number): number => hash(i, n, o.seed);
    return treeAt(o.variant, p.x + (k(5) - 0.5) * 0.5, p.y + (k(6) - 0.5) * 0.5, o.height, [0.4 + k(1) * 0.25, k(2), k(3), k(4)]);
  });
}

/** Состав леса: доли пород. */
const MIXES: Record<string, Array<[string, number]>> = {
  mixed: [['birch', 0.34], ['spruce', 0.24], ['pine', 0.16], ['linden', 0.14], ['maple', 0.08], ['bush', 0.04]],
  birch: [['birch', 0.92], ['spruce', 0.04], ['bush', 0.04]],
  spruce: [['spruce', 0.93], ['birch', 0.04], ['pine', 0.03]],
  pine: [['pine', 0.9], ['spruce', 0.05], ['birch', 0.05]],
  park: [['linden', 0.4], ['maple', 0.25], ['birch', 0.2], ['poplar', 0.07], ['willow', 0.04], ['spruce', 0.04]],
  bush: [['bush', 1]],
};

type Blocker = { bounds: Bounds; test: (p: Vec2, r: number) => boolean };

/** Что не даёт расти деревьям: здания, дороги, пути, вода, покрытия, дворовые предметы. */
function blockerOf(o: CityObject): Blocker | null {
  const b = boundsOfObject(o);
  const grow = (pad: number): Bounds => ({ minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad });
  if (o.kind === 'building') return { bounds: grow(4), test: (p, r) => pointInRect(o, p, 1 + r) };
  if (o.kind === 'road' || o.kind === 'railway') {
    if (o.kind === 'road' && o.level === 'tunnel') return null;
    const line = centerline(o);
    const half = halfExtent(o) + (o.kind === 'railway' ? 2 : 0.5);
    const closed = o.kind === 'road' && o.closed;
    return { bounds: grow(8), test: (p, r) => distanceToPolyline(p, line, closed) <= half + r };
  }
  if (o.kind !== 'feature' || o.type === 'forest' || o.type === 'tree' || o.type === 'treeRow' || o.type === 'meadow' || o.type === 'powerLine' || o.type === 'utilityLine') return null;
  const shape = shapeOf(o);
  if (shape === 'point') {
    const rect = { center: o.points[0], length: o.length, width: o.width, rotation: o.rotation };
    // у мачт расчищается площадка вокруг основания
    const pad = o.type === 'guyedMast' ? 8 : 1;
    return { bounds: grow(pad + 3), test: (p, r) => pointInRect(rect, p, pad + r * 0.5) };
  }
  const axis = featureAxis(o);
  if (shape === 'area') {
    const pad = o.type === 'lake' ? o.beach + 1 : 1;
    const poly = cleanRing(axis);
    return { bounds: grow(pad + 3), test: (p, r) => pointInRing(p.x, p.y, poly) || distanceToPolyline(p, axis, true) <= pad + r * 0.4 };
  }
  const half = o.type === 'river' ? o.width / 2 + o.beach + 0.8 : o.type === 'craneTrestle' || o.type === 'pipeRack' ? o.width / 2 + 2 : o.type === 'radioCenter' ? 10 : o.width / 2 + 0.6;
  return { bounds: grow(half + 3), test: (p, r) => distanceToPolyline(p, axis) <= half + r * 0.4 };
}

/** Предел числа клеток сетки на один лес: тонкий длинный лес не должен перебирать огромный прямоугольник. */
const MAX_FOREST_CELLS = 2_000_000;

/** Сетка блокирующих объектов: у каждой клетки только ближайшие объекты, а не весь список. */
class BlockerGrid {
  private cells = new Map<number, Blocker[]>();
  private wide: Blocker[] = [];
  constructor(private size: number, list: Blocker[]) {
    for (const k of list) {
      const x0 = Math.floor(k.bounds.minX / size); const x1 = Math.floor(k.bounds.maxX / size);
      const y0 = Math.floor(k.bounds.minY / size); const y1 = Math.floor(k.bounds.maxY / size);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) { this.wide.push(k); continue; }
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const key = x * 100003 + y;
        const c = this.cells.get(key);
        if (c) c.push(k); else this.cells.set(key, [k]);
      }
    }
  }
  blocked(p: Vec2, r: number): boolean {
    const hit = (k: Blocker): boolean => p.x >= k.bounds.minX && p.x <= k.bounds.maxX && p.y >= k.bounds.minY && p.y <= k.bounds.maxY && k.test(p, r);
    for (const k of this.wide) if (hit(k)) return true;
    const c = this.cells.get(Math.floor(p.x / this.size) * 100003 + Math.floor(p.y / this.size));
    if (c) for (const k of c) if (hit(k)) return true;
    return false;
  }
}

/** Деревья леса. cap ограничивает число деревьев (на очень больших лесах шаг посадки растёт). */
export function forestTrees(model: CityModel, o: FeatureObject, cap = MAX_TREES_PER_FOREST): TreeSpot[] {
  const job = forestTreesJob(model, o, cap, Infinity);
  for (;;) { const r = job.next(); if (r.done) return r.value; }
}

/**
 * Тот же расчёт порциями: после каждой порции не дольше sliceMs генератор уступает управление, и вызывающий
 * продолжает его в следующем кадре. Результат совпадает с forestTrees до дерева.
 */
export function* forestTreesJob(model: CityModel, o: FeatureObject, cap = MAX_TREES_PER_FOREST, sliceMs = 4): Generator<void, TreeSpot[]> {
  const axis = featureAxis(o);
  if (axis.length < 3) return [];
  // контур готовится один раз: раньше он копировался при каждой проверке каждой клетки
  const ring = cleanRing(axis);
  if (ring.length < 3 || ring.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.y))) return [];
  const bush = o.variant === 'bush';
  // расстояние между деревьями зависит от густоты и размера деревьев
  const scale = bush ? 0.32 : Math.max(0.45, Math.min(1.5, o.height / 17));
  let cell = (13 - 9 * Math.sqrt(Math.min(1, o.density))) * scale;
  const area = polygonArea(ring);
  const b = polygonBounds(ring);
  cell = Math.max(cell, Math.sqrt(area / cap), 0.8, Math.sqrt(((b.maxX - b.minX) * (b.maxY - b.minY)) / MAX_FOREST_CELLS));
  if (!Number.isFinite(cell)) return [];
  const blockers = model.query(b).filter((x) => x.id !== o.id && model.isVisible(x)).map(blockerOf).filter((x): x is Blocker => !!x);
  const grid = new BlockerGrid(Math.max(16, cell * 4), blockers);
  const mix = MIXES[o.variant] ?? MIXES.mixed;
  const out: TreeSpot[] = [];
  const salt = Math.round(cell * 100);
  let sliceStart = performance.now();
  let visited = 0;
  for (let j = Math.floor(b.minY / cell); j <= Math.ceil(b.maxY / cell) && out.length < cap; j++) {
    for (let i = Math.floor(b.minX / cell); i <= Math.ceil(b.maxX / cell) && out.length < cap; i++) {
      if ((++visited & 255) === 0 && performance.now() - sliceStart > sliceMs) { yield; sliceStart = performance.now(); }
      const p = { x: (i + 0.12 + hash(i, j, salt) * 0.76) * cell, y: (j + 0.12 + hash(i, j, salt + 1) * 0.76) * cell };
      if (p.x < b.minX || p.x > b.maxX || p.y < b.minY || p.y > b.maxY || !pointInRing(p.x, p.y, ring)) continue;
      // породы растут группами: ближайшие деревья чаще одной породы
      let pick = hash(i, j, salt + 2) < 0.6 ? hash(Math.floor(i / 4), Math.floor(j / 4), salt + 7) : hash(i, j, salt + 3);
      let species = mix[0][0];
      for (const [name, share] of mix) { if (pick < share) { species = name; break; } pick -= share; }
      const spot = treeAt(species, p.x, p.y, species === 'bush' && !bush ? 2 : o.height, [hash(i, j, 11), hash(i, j, 12), hash(i, j, 13), hash(i, j, 14)]);
      const radius = Math.min(3, spot.crown * 0.3);
      if (grid.blocked(p, radius)) continue;
      out.push(spot);
    }
  }
  return out;
}

const overlaps = (a: Bounds, b: Bounds): boolean => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;

/**
 * Какие леса нужно пересчитать после изменения объектов: сами изменённые и те, рядом с которыми
 * объект появился, исчез или переместился (прежние границы запоминаются).
 */
export class ForestTracker {
  private last = new Map<string, Bounds>();

  reset(model: CityModel): void {
    this.last.clear();
    for (const o of model.list()) this.remember(model, o.id);
  }

  private remember(model: CityModel, id: string): void {
    const o = model.get(id);
    if (!o || !model.isVisible(o)) { this.last.delete(id); return; }
    this.last.set(id, o.kind === 'feature' ? featureBounds(o) : boundsOfObject(o));
  }

  affected(model: CityModel, ids: string[]): Set<string> {
    const out = new Set<string>();
    const forests = model.visibleKind('feature').filter((o) => o.kind === 'feature' && o.type === 'forest') as FeatureObject[];
    const areas: Bounds[] = [];
    for (const id of ids) {
      const o = model.get(id);
      if (o?.kind === 'feature' && o.type === 'forest') { out.add(id); this.remember(model, id); continue; }
      const before = this.last.get(id);
      if (before) areas.push(before);
      this.remember(model, id);
      const after = this.last.get(id);
      if (after) areas.push(after);
    }
    for (const f of forests) {
      const b = featureBounds(f);
      if (areas.some((a) => overlaps(a, b))) out.add(f.id);
    }
    return out;
  }
}

