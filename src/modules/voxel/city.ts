/**
 * Связь кубиков с городом конструктора. Здания и капитальные объекты в игре твёрдые (по крышам можно ходить,
 * к стенам — пристраивать блоки), но сломать их из игры нельзя. Под объектами, лежащими на земле, не копают:
 * иначе дорога или здание повисли бы над ямой. Модель города здесь только читается.
 */
import { worldToLocal, type RectGeom } from '@/engine/geometry/rect';
import { totalHeight } from '@/modules/buildings/building';
import type { CityModel } from '@/modules/city/model';
import { hitTestObject, rectOf } from '@/modules/city/objects';
import { shapeOf } from '@/modules/features/feature';
import type { FeatureType } from '@/modules/features/catalog';
import { DeckIndex } from '@/modules/linear/elevation';
import type { RoadObject } from '@/types/objects';
import type { CityObject } from '@/types/objects';
import { rayBox, type BoxHit } from './raycast';
import type { V3 } from './shapes';
import { columnKey } from './world';

/** Точечные объекты окружения со стенами: сквозь них не пройти. Площадки, стадионы, деревья — проходимы. */
const SOLID_FEATURES = new Set<FeatureType>([
  'garage', 'garageRow', 'garageCoop', 'rakushka', 'kiosk', 'shop', 'mall', 'fastfood', 'service', 'railStation',
  'modelHouse', 'modelCar', 'icePalace', 'izba', 'chimney', 'coolingTower', 'waterTower', 'silo', 'tank', 'car', 'dumpTruck', 'trash',
  'bench', 'swing', 'slide', 'rocket', 'carousel', 'climber', 'workout', 'gazebo', 'mushroom', 'laundry', 'carpetRack', 'domino', 'billboard', 'well', 'barrierGate', 'lamp', 'cellTower', 'guyedMast', 'latticeTower', 'shukhov', 'tvTower', 'towerCrane', 'gantryCrane', 'excavator', 'newYearTree', 'kgPavilion', 'refBlock9', 'refStalin3', 'refStripe10', 'refSeries', 'zoneWheel', 'duga', 'hockey', 
  'pripyatPool', 'pripyatHotel', 'pripyatPalace', 'zoneHouse1', 'zoneSlab', 'zoneRuin', 'zoneNpp', 'checkpoint', 'blockWall', 'stalinTower', 'dacha', 'military', 'guardTower', 'containers', 'ostankino', 'whiteHouse', 'moscowCity', 'rt64', 'house16', 'monument', 'schoolH',
]);

/** Площадные и линейные объекты без собственной поверхности на земле — под ними копать можно. */
const DIGGABLE = new Set<FeatureType>(['forest', 'fence', 'powerLine', 'utilityLine', 'lampLine', 'pipeRack', 'heatPipe', 'conveyor', 'craneTrestle', 'radioCenter']);

export interface CitySolid extends RectGeom { height: number; name: string; pole?: boolean; bottom?: number }

/** Разрезает дом с проходами: стены по бокам от проёма и верхняя часть над ним. Размеры совпадают с моделями. */
export function withPassages(o: CityObject, s: CitySolid): CitySolid[] {
  if (o.kind !== 'feature' || o.type !== 'refSeries') return [s];
  const L = s.length;
  let holes: [number, number][] = [];
  let top = 0;
  if (o.variant === 'ship') {
    const n = Math.max(6, Math.round(L / 4.4)), step = (L - 1) / n;
    const nb = o.height < 17 ? Math.max(1, Math.floor((o.height - 5) / 3.4)) : 3;
    top = nb * 3.4 + 0.1;
    holes = [0.25, 0.73].map((f) => { const x = -L / 2 + 0.5 + step * Math.round(n * f); return [x, x + step * 2]; });
  } else if (o.variant === 'arch') {
    top = 11;
    holes = [[L / 2 - 13, L / 2 - 4]];
  } else return [s];
  const a = (s.rotation * Math.PI) / 180;
  const part = (x0: number, x1: number, bottom?: number): CitySolid => {
    const x = (x0 + x1) / 2;
    return { ...s, center: { x: s.center.x + x * Math.cos(a), y: s.center.y + x * Math.sin(a) }, length: x1 - x0, bottom };
  };
  const out: CitySolid[] = [];
  let from = -L / 2;
  for (const [x0, x1] of holes) {
    out.push(part(from, x0), part(x0, x1, top));
    from = x1;
  }
  out.push(part(from, L / 2));
  return out;
}

export function solidOf(o: CityObject): CitySolid | null {
  if (o.kind === 'building') return { center: o.center, length: o.length, width: o.width, rotation: o.rotation, height: totalHeight(o), name: o.name };
  if (o.kind === 'feature' && SOLID_FEATURES.has(o.type)) {
    const r = rectOf(o);
    return r ? { ...r, height: o.type === 'containers' ? o.height * o.tiers : o.height, name: o.name } : null;
  }
  return null;
}

/** Мешает ли объект копать в этой точке. */
function coversGround(o: CityObject, x: number, y: number): boolean {
  if (o.kind === 'district' || o.kind === 'enterprise') return false;
  if ((o.kind === 'road' || o.kind === 'railway') && 'level' in o && o.level !== 'ground') return false;
  if (o.kind === 'feature' && DIGGABLE.has(o.type)) return false;
  // точечные мелочи (скамейка, фонарь) тоже стоят на земле
  const tolerance = o.kind === 'feature' && shapeOf(o) === 'point' ? 0.3 : 0.6;
  return hitTestObject(o, { x, y }, tolerance);
}

/** Линейные объекты со стенами: забор не пройти насквозь (разрыв между заборами остаётся проходом). */
const WALL_LINES = new Set<FeatureType>(['fence']);
const WALL_THICKNESS = 0.5;

export class CityColliders {
  /** Машины, на которых уже ездили: где они стоят сейчас. */
  readonly moved = new Map<string, CitySolid>();
  private covered = new Map<number, string | null>();
  readonly decks: DeckIndex;
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.decks = new DeckIndex(() => this.model.visibleKind('road').filter((r): r is RoadObject => r.kind === 'road'));
    this.unsubscribe = model.subscribe(() => { this.covered.clear(); this.decks.invalidate(); });
  }

  /** Высота полотна эстакады под точкой. */
  floorAt(x: number, y: number): number | null { return this.decks.at(x, y); }

  destroy(): void { this.unsubscribe(); }

  /** Твёрдые объекты рядом с точкой. */
  solidsNear(x: number, y: number, radius: number, skip?: string): CitySolid[] {
    const out: CitySolid[] = [];
    for (const o of this.model.query({ minX: x - radius, maxX: x + radius, minY: y - radius, maxY: y + radius })) {
      if (!this.model.isVisible(o) || this.moved.has(o.id)) continue;
      if (o.kind === 'feature' && WALL_LINES.has(o.type)) {
        // забор — набор тонких стенок по звеньям ломаной
        for (let i = 0; i + 1 < o.points.length; i++) {
          const a = o.points[i]; const b = o.points[i + 1];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (len < 0.05) continue;
          out.push({ center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, length: len, width: WALL_THICKNESS, rotation: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, height: o.height, name: o.name });
        }
        continue;
      }
      const s = solidOf(o);
      if (s) out.push(...(o.kind === 'feature' && o.type === 'lamp' ? [{ ...s, pole: true }] : withPassages(o, s)));
    }
    for (const [id, s] of this.moved) if (id !== skip && Math.hypot(s.center.x - x, s.center.y - y) < radius + s.length) out.push(s);
    return out;
  }

  /** Название объекта города, под которым находится столбец ячеек, или null. */
  coveredBy(i: number, j: number): string | null {
    const key = columnKey(i, j);
    let name = this.covered.get(key);
    if (name === undefined) {
      name = null;
      for (const o of this.model.query({ minX: i - 1, maxX: i + 2, minY: j - 1, maxY: j + 2 })) {
        if (this.model.isVisible(o) && coversGround(o, i + 0.5, j + 0.5)) { name = o.name; break; }
      }
      this.covered.set(key, name);
    }
    return name;
  }

  /** Ближайшее попадание луча в стену или крышу объекта города. */
  raycast(origin: V3, dir: V3, maxDistance: number): BoxHit | null {
    let best: BoxHit | null = null;
    for (const s of this.solidsNear(origin[0], origin[1], maxDistance + 1)) {
      const t = (s.rotation * Math.PI) / 180;
      const c = Math.cos(t); const sn = Math.sin(t);
      const lo = worldToLocal(s, { x: origin[0], y: origin[1] });
      const ld: V3 = [dir[0] * c + dir[1] * sn, -dir[0] * sn + dir[1] * c, dir[2]];
      const hit = rayBox([lo.x, lo.y, origin[2]], ld, [-s.length / 2, -s.width / 2, 0], [s.length / 2, s.width / 2, s.height]);
      if (!hit || hit.distance > maxDistance || (best && hit.distance >= best.distance)) continue;
      const [nx, ny, nz] = hit.normal;
      best = { distance: hit.distance, normal: [nx * c - ny * sn, nx * sn + ny * c, nz] };
    }
    return best;
  }
}

import type { PhysicsWorld } from './physics';
import type { VoxelWorld } from './world';

/** Мир для физики: кубики плюс твёрдые объекты города. */
export function physicsFor(world: VoxelWorld, city: CityColliders): PhysicsWorld {
  return {
    get: (i, j, k) => world.get(i, j, k),
    solids: (x, y, r) => city.solidsNear(x, y, r),
    lid: (i, j) => city.coveredBy(i, j) !== null,
    floor: (x, y) => city.floorAt(x, y),
  };
}
