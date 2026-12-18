/** Расстановка деревьев: аллеи и леса. Расчёт детерминированный — деревья не «прыгают» при правках. */
import type { Bounds } from '@/engine/camera/camera';
import { pointInPolygon, polygonBounds, polygonArea } from '@/engine/geometry/polygon';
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
    return { bounds: grow(pad + 3), test: (p, r) => pointInPolygon(p, axis) || distanceToPolyline(p, axis, true) <= pad + r * 0.4 };
  }
  const half = o.type === 'river' ? o.width / 2 + o.beach + 0.8 : o.type === 'craneTrestle' || o.type === 'pipeRack' ? o.width / 2 + 2 : o.type === 'radioCenter' ? 10 : o.width / 2 + 0.6;
  return { bounds: grow(half + 3), test: (p, r) => distanceToPolyline(p, axis) <= half + r * 0.4 };
}

/** Деревья леса. cap ограничивает число деревьев (на очень больших лесах шаг посадки растёт). */
/**
 * Порционная генерация деревьев леса. Один вызов next() проверяет ограниченное число ячеек,
 * поэтому большой лес не блокирует главный поток одним длинным циклом.
 */
export function* forestTreeBatches(model: CityModel, o: FeatureObject, cap = MAX_TREES_PER_FOREST, scanBatch = 512): Generator<TreeSpot[], void, unknown> {
  const ring = featureAxis(o);
  if (ring.length < 3) return;
  const bush = o.variant === 'bush';
  const scale = bush ? 0.32 : Math.max(0.45, Math.min(1.5, o.height / 17));
  let cell = (13 - 9 * Math.sqrt(Math.min(1, o.density))) * scale;
  const area = polygonArea(ring);
  cell = Math.max(cell, Math.sqrt(area / cap), 0.8);
  const b = polygonBounds(ring);
  const blockers = model.query(b).filter((x) => x.id !== o.id && model.isVisible(x)).map(blockerOf).filter((x): x is Blocker => !!x);
  const mix = MIXES[o.variant] ?? MIXES.mixed;
  const salt = Math.round(cell * 100);
  let out: TreeSpot[] = [];
  let scanned = 0;
  let count = 0;
  for (let j = Math.floor(b.minY / cell); j <= Math.ceil(b.maxY / cell) && count < cap; j++) {
    for (let i = Math.floor(b.minX / cell); i <= Math.ceil(b.maxX / cell) && count < cap; i++) {
      const p = { x: (i + 0.12 + hash(i, j, salt) * 0.76) * cell, y: (j + 0.12 + hash(i, j, salt + 1) * 0.76) * cell };
      if (pointInPolygon(p, ring)) {
        let pick = hash(i, j, salt + 2) < 0.6 ? hash(Math.floor(i / 4), Math.floor(j / 4), salt + 7) : hash(i, j, salt + 3);
        let species = mix[0][0];
        for (const [name, share] of mix) { if (pick < share) { species = name; break; } pick -= share; }
        const spot = treeAt(species, p.x, p.y, species === 'bush' && !bush ? 2 : o.height, [hash(i, j, 11), hash(i, j, 12), hash(i, j, 13), hash(i, j, 14)]);
        const radius = Math.min(3, spot.crown * 0.3);
        if (!blockers.some((k) => p.x >= k.bounds.minX && p.x <= k.bounds.maxX && p.y >= k.bounds.minY && p.y <= k.bounds.maxY && k.test(p, radius))) {
          out.push(spot);
          count++;
        }
      }
      scanned++;
      if (scanned >= scanBatch) {
        yield out;
        out = [];
        scanned = 0;
      }
    }
  }
  if (out.length > 0) yield out;
}

/** Совместимый синхронный интерфейс для генераторов и тестов, которым нужен полный массив. */
export function forestTrees(model: CityModel, o: FeatureObject, cap = MAX_TREES_PER_FOREST): TreeSpot[] {
  const out: TreeSpot[] = [];
  for (const batch of forestTreeBatches(model, o, cap, 4096)) out.push(...batch);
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

