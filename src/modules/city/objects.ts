import type { Bounds } from '@/engine/camera/camera';
import { rectBounds, pointInRect, type RectGeom } from '@/engine/geometry/rect';
import { distanceToPolyline, translatePoints } from '@/engine/geometry/polyline';
import { polygonArea, polygonBounds } from '@/engine/geometry/polygon';
import { parseDistrict, parseEnterprise } from '@/modules/areas/areas';
import { cloneFeature, featureArea, featureBounds, featureLength, featureRect, hitFeature, minFeaturePoints, parseFeature, shapeOf } from '@/modules/features/feature';
import { cloneBuilding, parseBuilding, totalHeight } from '@/modules/buildings/building';
import { cloneLinear, hitLinear, linearBounds, linearLength, parseRailway, parseRoad, railBundleWidth, roadWidth } from '@/modules/linear/linear';
import type { CityObject, ObjectPatch, PointsObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

/** Операции над объектами любого вида: границы, попадание, смещение, копирование, разбор из хранилища. */

export function boundsOfObject(o: CityObject): Bounds {
  switch (o.kind) {
    case 'building': return rectBounds(o);
    case 'road': case 'railway': return linearBounds(o);
    case 'district': case 'enterprise': return polygonBounds(o.points, 1);
    case 'feature': return featureBounds(o);
  }
}

/**
 * Попадание точки. У районов и территорий предприятий выбор — только по границе: внутренняя область
 * не перехватывает щелчки, поэтому границы не мешают редактировать здания и дороги.
 */
export function hitTestObject(o: CityObject, p: Vec2, tolerance: number): boolean {
  switch (o.kind) {
    case 'building': return pointInRect(o, p, tolerance);
    case 'road': case 'railway': return hitLinear(o, p, tolerance);
    case 'district': case 'enterprise': return distanceToPolyline(p, o.points, true) <= tolerance;
    case 'feature': return hitFeature(o, p, tolerance);
  }
}

/** Порядок «по высоте» при выборе: районы и территории — внизу, затем дороги, пути, здания. */
export function kindRank(o: CityObject): number {
  switch (o.kind) {
    case 'district': return 0;
    case 'enterprise': return 1;
    case 'road': return 2;
    case 'railway': return 3;
    case 'building': return 4;
    case 'feature': {
      const s = shapeOf(o);
      // поверхности лежат под дорогами, линии (заборы, ЛЭП) — под зданиями, отдельные предметы — сверху
      return s === 'area' ? 1.5 : s === 'line' ? (o.type === 'river' || o.type === 'path' ? 1.7 : 3.5) : 4.5;
    }
  }
}

export const hasPoints = (o: CityObject): o is PointsObject => o.kind !== 'building' && !(o.kind === 'feature' && shapeOf(o) === 'point');

/** Прямоугольное пятно объекта (здание или точечный объект окружения) для ручек поворота и размера. */
export function rectOf(o: CityObject): RectGeom | null {
  if (o.kind === 'building') return o;
  return o.kind === 'feature' ? featureRect(o) : null;
}

/** Замкнутая ли фигура (многоугольник или кольцевая дорога). */
export const isClosedShape = (o: PointsObject): boolean => o.kind === 'district' || o.kind === 'enterprise' || (o.kind === 'road' && o.closed) || (o.kind === 'feature' && shapeOf(o) === 'area');
export const minPointsOf = (o: PointsObject): number => (o.kind === 'feature' ? minFeaturePoints(shapeOf(o)) : isClosedShape(o) ? 3 : 2);

/** Опорная точка объекта: центр здания или первая вершина. */
export function anchorOf(o: CityObject): Vec2 {
  return o.kind === 'building' ? o.center : o.points[0];
}

/** Изменение, смещающее объект на (dx, dy) метров. */
export function translatePatch(o: CityObject, dx: number, dy: number): ObjectPatch {
  return o.kind === 'building'
    ? { center: { x: o.center.x + dx, y: o.center.y + dy } }
    : { points: translatePoints(o.points, dx, dy) };
}

export function cloneObject(o: CityObject, dx: number, dy: number, now: string = new Date().toISOString(), id: string = crypto.randomUUID()): CityObject {
  switch (o.kind) {
    case 'building': return cloneBuilding(o, dx, dy, now, id);
    case 'road': case 'railway': return cloneLinear(o, dx, dy, now, id);
    case 'district': case 'enterprise':
      return { ...o, id, points: translatePoints(o.points, dx, dy), createdAt: now, updatedAt: now, rev: 0, deletedAt: null };
    case 'feature': return cloneFeature(o, dx, dy, now, id);
  }
}

const n1 = (v: number): string => String(Math.round(v * 10) / 10).replace('.', ',');

const area = (m2: number): string => (m2 >= 10000 ? `${n1(m2 / 10000)} га` : `${n1(m2)} м²`);

/** Краткое описание для строки состояния. */
export function describeObject(o: CityObject): string {
  switch (o.kind) {
    case 'building': return `${o.name}: ${n1(o.length)}×${n1(o.width)} м, ${n1(o.rotation)}°, высота ${n1(totalHeight(o))} м`;
    case 'road': return `${o.name}: ширина ${n1(roadWidth(o))} м, длина ${n1(linearLength(o))} м`;
    case 'railway': return `${o.name}: путей ${o.trackCount}, ширина ${n1(railBundleWidth(o))} м, длина ${n1(linearLength(o))} м`;
    case 'district': return `${o.name}: район, площадь ${area(polygonArea(o.points))}`;
    case 'enterprise': return `${o.name}: территория ${area(polygonArea(o.points))}`;
    case 'feature': {
      const s = shapeOf(o);
      if (s === 'area') return `${o.name}: площадь ${area(featureArea(o))}`;
      if (s === 'line') return `${o.name}: длина ${n1(featureLength(o))} м`;
      return `${o.name}: ${n1(o.length)}×${n1(o.width)} м, высота ${n1(o.height)} м`;
    }
  }
}

export function parseObject(raw: unknown, projectId: string): CityObject | null {
  const kind = typeof raw === 'object' && raw !== null ? (raw as { kind?: unknown }).kind : undefined;
  if (kind === 'building') return parseBuilding(raw, projectId);
  if (kind === 'road') return parseRoad(raw, projectId);
  if (kind === 'railway') return parseRailway(raw, projectId);
  if (kind === 'district') return parseDistrict(raw, projectId);
  if (kind === 'enterprise') return parseEnterprise(raw, projectId);
  if (kind === 'feature') return parseFeature(raw, projectId);
  return null;
}

export interface ParsedObjects { objects: CityObject[]; skipped: number }

/** Разбор записей проекта: удалённые («надгробия») пропускаются, повреждённые считаются. */
export function parseObjects(raw: unknown[], projectId: string): ParsedObjects {
  const objects: CityObject[] = [];
  let skipped = 0;
  for (const r of raw) {
    const o = parseObject(r, projectId);
    if (!o) { skipped++; continue; }
    if (o.deletedAt === null) objects.push(o);
  }
  return { objects, skipped };
}
