/**
 * Баллы города для общего рейтинга. Один и тот же код работает в приложении (показывает прогресс игроку)
 * и на сервере рейтинга (сервер считает баллы сам и не принимает готовое число от клиента).
 *
 * Принципы:
 *  - основа — объём застройки: чем больше и выше город, тем больше баллов;
 *  - здания, поставленные друг в друга, не удваивают объём;
 *  - дороги, пути, благоустройство и озеленение ценятся, пока соразмерны застройке: поле деревьев или
 *    одна дорога на сто километров не заменяют город;
 *  - разнообразный город получает бонус «гармонии» — до +30 %.
 */
import { pointInPolygon } from '@/engine/geometry/polygon';
import { pointInRect, rectCorners } from '@/engine/geometry/rect';
import { buildingResidents, DEFAULT_POPULATION } from '@/modules/city/stats';
import { specOf } from '@/modules/features/catalog';
import { featureArea, featureLength, shapeOf } from '@/modules/features/feature';
import { linearLength } from '@/modules/linear/linear';
import { assessQuality, type Quality } from './quality';
import type { BuildingObject, CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export const SCORE_VERSION = 1;

export const RULES = {
  /** 1 балл за столько кубометров застройки. */
  m3PerPoint: 100,
  pointsPerBuilding: 8,
  /** Пределы одного здания, учитываемые в объёме: площадь пятна, м², и высота этажа, м. */
  maxFootprint: 20_000,
  maxFloorHeight: 6,
  maxHeight: 600,
  roadPointsPerKm: 40,
  railPointsPerKm: 60,
  /** Без зданий засчитывается столько километров дорог и путей, дальше — по километру на каждые 10 зданий. */
  freeRoadKm: 2,
  freeRailKm: 1,
  buildingsPerKm: 10,
  /** Озеленение и сооружения: не больше доли от очков застройки плюс стартовый запас. */
  greenShare: 1,
  greenFree: 300,
  structuresShare: 0.6,
  structuresFree: 300,
  districtPoints: 100,
  districtMinBuildings: 5,
  enterprisePoints: 150,
  maxZones: 30,
  bonusPerAchievement: 0.05,
} as const;

export type AchievementId = 'housing' | 'public' | 'industry' | 'transport' | 'green' | 'planning';

export interface Achievement { id: AchievementId; name: string; hint: string; done: boolean }

export interface CityScore {
  score: number;
  parts: { volume: number; buildings: number; roads: number; rail: number; green: number; structures: number; zones: number; bonus: number; /** Поправка на насыщение и качество города (обычно отрицательная). */ balance: number };
  /** Качество города: инфраструктура, услуги, разнообразие, зелень и насыщение однотипной застройкой. */
  quality: Quality;
  /** Баллы до поправки на качество. */
  rawScore: number;
  metrics: { volume: number; population: number; buildings: number; roadKm: number; railKm: number; maxHeight: number; greenPoints: number; objects: number };
  achievements: Achievement[];
  /** Что сейчас «упёрлось в потолок» и не приносит баллов, пока не появится больше зданий. */
  capped: Array<'roads' | 'rail' | 'green' | 'structures'>;
}

const CELL = 64;

/** Сетка уже учтённых пятен: по ней вычисляется, какая часть нового здания не накрыта другими. */
class Footprints {
  private cells = new Map<string, BuildingObject[]>();

  private keys(b: BuildingObject): string[] {
    const c = rectCorners(b);
    const xs = c.map((p) => p.x);
    const ys = c.map((p) => p.y);
    const out: string[] = [];
    // пятно ограничено по размеру, поэтому число ячеек конечно даже для испорченных данных
    const x0 = Math.floor(Math.min(...xs) / CELL);
    const x1 = Math.min(x0 + 64, Math.floor(Math.max(...xs) / CELL));
    const y0 = Math.floor(Math.min(...ys) / CELL);
    const y1 = Math.min(y0 + 64, Math.floor(Math.max(...ys) / CELL));
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(`${x}:${y}`);
    return out;
  }

  /** Доля пятна, свободная от ранее учтённых зданий (по контрольным точкам). */
  freeShare(b: BuildingObject): number {
    const near = new Set<BuildingObject>();
    for (const k of this.keys(b)) for (const o of this.cells.get(k) ?? []) near.add(o);
    if (near.size === 0) return 1;
    const a = (b.rotation * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const n = 6;
    let free = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const lx = ((i + 0.5) / n - 0.5) * b.length;
        const ly = ((j + 0.5) / n - 0.5) * b.width;
        const p: Vec2 = { x: b.center.x + lx * cos - ly * sin, y: b.center.y + lx * sin + ly * cos };
        let covered = false;
        for (const o of near) if (pointInRect(o, p, 0)) { covered = true; break; }
        if (!covered) free++;
      }
    }
    return free / (n * n);
  }

  add(b: BuildingObject): void {
    for (const k of this.keys(b)) {
      const list = this.cells.get(k);
      if (list) list.push(b); else this.cells.set(k, [b]);
    }
  }
}

const standing = (o: CityObject, year: number): boolean =>
  o.deletedAt === null && (o.yearDemolished === null || o.yearDemolished > year);

const round1 = (v: number): number => Math.round(v * 10) / 10;

export function scoreCity(all: CityObject[], year: number = new Date().getFullYear()): CityScore {
  const objects = all.filter((o) => standing(o, year));
  // дома-модели («Флагман») приносят баллы как обычные жилые пятиэтажки
  const models = objects.flatMap((o) => (o.kind === 'feature' && (o.type === 'modelHouse' || o.type === 'refSeries') ? [{ ...o, kind: 'building', category: 'residential', templateId: 'panel-5', center: o.points[0], floors: Math.max(1, Math.round(o.height / 3.2)), floorHeight: o.height / Math.max(1, Math.round(o.height / 3.2)), residents: null } as unknown as BuildingObject] : []));
  const buildings = objects
    .filter((o): o is BuildingObject => o.kind === 'building')
    // высокие здания учитываются первыми; порядок не зависит от порядка записей
    .concat(models).sort((a, b) => b.floors * b.floorHeight - a.floors * a.floorHeight || (a.id < b.id ? -1 : 1));

  const taken = new Footprints();
  let volume = 0;
  let counted = 0;
  let weighted = 0;
  let scored = 0; // «полные здания» с учётом перекрытий
  let population = 0;
  let maxHeight = 0;
  let residential = 0;
  let publicCount = 0;
  let industrial = 0;
  const standingBuildings: BuildingObject[] = [];
  // против спама: копии одного дома и лишние высотки приносят всё меньше, объём одного здания ограничен
  const copies = new Map<string, number>();
  let towers = 0;
  const freeTowers = Math.max(3, buildings.length * 0.05);
  for (const b of buildings) {
    const share = taken.freeShare(b);
    if (share < 0.25) continue; // здание почти целиком внутри другого
    taken.add(b);
    const area = Math.min(RULES.maxFootprint, b.length * b.width);
    const height = Math.min(RULES.maxHeight, b.floors * Math.min(RULES.maxFloorHeight, b.floorHeight));
    const key = `${b.templateId ?? b.category}|${b.floors}|${Math.round(b.length)}|${Math.round(b.width)}`;
    const k = (copies.get(key) ?? 0) + 1;
    copies.set(key, k);
    let worth = k <= 20 ? 1 : Math.max(0.15, Math.sqrt(20 / k));
    if (b.floors > 16 && ++towers > freeTowers) worth *= 0.2;
    const v = area * height;
    volume += v * share;
    scored += (v <= 15000 ? v : 15000 + (v - 15000) * 0.15) * share * worth;
    counted += share;
    weighted += share * worth;
    maxHeight = Math.max(maxHeight, Math.min(RULES.maxHeight, b.floors * b.floorHeight));
    // население — по стандартным настройкам: параметры паспорта и ручное число жителей на рейтинг не влияют
    population += Math.round(buildingResidents({ ...b, length: area, width: 1, residents: null }, DEFAULT_POPULATION) * share);
    if (b.category === 'residential') residential++;
    else if (b.category === 'public') publicCount++;
    else if (b.category === 'industrial') industrial++;
    standingBuildings.push(b);
  }

  const volumePoints = scored / RULES.m3PerPoint;
  const buildingPoints = weighted * RULES.pointsPerBuilding;
  const base = volumePoints + buildingPoints;

  // дороги и пути: одинаковые оси засчитываются один раз
  const seen = new Set<string>();
  const once = (key: string): boolean => (seen.has(key) ? false : (seen.add(key), true));
  const axisKey = (points: Vec2[]): string => {
    const f = points.map((p) => `${Math.round(p.x / 4)},${Math.round(p.y / 4)}`);
    const r = [...f].reverse();
    return f.join(';') < r.join(';') ? f.join(';') : r.join(';');
  };
  let roadKm = 0;
  let railKm = 0;
  let green = 0;
  let structures = 0;
  const perType = new Map<string, number>();
  const districts: Vec2[][] = [];
  const enterprises: Vec2[][] = [];
  for (const o of objects) {
    if (o.kind === 'road') {
      if (once(`road:${axisKey(o.points)}`)) roadKm += linearLength(o) / 1000;
    } else if (o.kind === 'railway') {
      if (once(`rail:${axisKey(o.points)}`)) railKm += linearLength(o) / 1000;
    } else if (o.kind === 'district') districts.push(o.points);
    else if (o.kind === 'enterprise') enterprises.push(o.points);
    else if (o.kind === 'feature' && o.type !== 'modelHouse' && o.type !== 'refSeries') {
      const shape = shapeOf(o);
      if (!once(`f:${o.type}:${axisKey(o.points)}`)) continue;
      const layer = specOf(o.type).layer;
      const nth = (perType.get(o.type) ?? 0) + 1;
      perType.set(o.type, nth);
      let pts: number;
      if (shape === 'point') pts = layer === 'commerce' ? 25 : layer === 'structures' ? 10 : layer === 'yards' ? 2 : 1;
      else if (shape === 'line') pts = (Math.min(5000, featureLength(o)) / 100) * (layer === 'nature' ? 3 : 1);
      else pts = (Math.min(100_000, featureArea(o)) / 1000) * (layer === 'nature' ? 3 : 2);
      if (nth > 30) pts *= Math.sqrt(30 / nth);
      if (layer === 'nature' || layer === 'yards') green += pts; else structures += pts;
    }
  }

  const capped: CityScore['capped'] = [];
  const cap = (value: number, limit: number, id: CityScore['capped'][number]): number => {
    if (value > limit + 1e-9) { capped.push(id); return limit; }
    return value;
  };
  const kmByBuildings = counted / RULES.buildingsPerKm;
  const roadPoints = cap(roadKm, RULES.freeRoadKm + kmByBuildings, 'roads') * RULES.roadPointsPerKm;
  const railPoints = cap(railKm, RULES.freeRailKm + kmByBuildings, 'rail') * RULES.railPointsPerKm;
  const greenPoints = cap(green, RULES.greenFree + base * RULES.greenShare, 'green');
  const structurePoints = cap(structures, RULES.structuresFree + base * RULES.structuresShare, 'structures');

  // районы и предприятия засчитываются, только если внутри действительно есть застройка
  const countZones = (zones: Vec2[][], min: number, usedZones: Set<string>): number => {
    let n = 0;
    for (const poly of zones.slice(0, 500)) {
      if (n >= RULES.maxZones) break;
      let inside = 0;
      const members: string[] = [];
      for (const b of standingBuildings) {
        if (!usedZones.has(b.id) && pointInPolygon(b.center, poly)) { inside++; members.push(b.id); if (inside >= min) break; }
      }
      // одни и те же здания не засчитывают несколько районов, нарисованных друг поверх друга
      if (inside >= min) { n++; for (const id of members) usedZones.add(id); }
    }
    return n;
  };
  const goodDistricts = countZones(districts, RULES.districtMinBuildings, new Set());
  const goodEnterprises = countZones(enterprises, 1, new Set());
  const zonePoints = goodDistricts * RULES.districtPoints + goodEnterprises * RULES.enterprisePoints;

  const achievements: Achievement[] = [
    { id: 'housing', name: 'Жильё', hint: '10 жилых зданий', done: residential >= 10 },
    { id: 'public', name: 'Общественный центр', hint: '3 общественных здания', done: publicCount >= 3 },
    { id: 'industry', name: 'Рабочие места', hint: '2 промышленных здания или предприятие с корпусом', done: industrial >= 2 || goodEnterprises >= 1 },
    { id: 'transport', name: 'Транспорт', hint: '1 км дорог или железнодорожных путей', done: roadKm + railKm >= 1 },
    { id: 'green', name: 'Зелёный город', hint: 'озеленение и дворы: не меньше 30 баллов', done: greenPoints >= 30 },
    { id: 'planning', name: 'Планировка', hint: 'район, внутри которого 5 зданий', done: goodDistricts >= 1 },
  ];

  const subtotal = base + roadPoints + railPoints + greenPoints + structurePoints + zonePoints;
  const bonus = subtotal * achievements.filter((a) => a.done).length * RULES.bonusPerAchievement;

  // за разнообразие: разные типы домов и объектов
  const kinds = new Set(standingBuildings.map((b) => b.templateId ?? b.category)).size;
  const variety = Math.min(20, Math.max(0, kinds - 1)) * 30 + Math.min(60, perType.size) * 15;
  const rawScore = Math.round(subtotal + bonus + variety);
  const quality = assessQuality({ buildings: standingBuildings, objects, population, publicCount, roadKm, greenPoints, buildingBase: base });
  const score = Math.round(rawScore * quality.saturation * quality.value);
  const parts = {
    volume: Math.round(volumePoints), buildings: Math.round(buildingPoints), roads: Math.round(roadPoints), rail: Math.round(railPoints),
    green: Math.round(greenPoints), structures: Math.round(structurePoints), zones: Math.round(zonePoints), bonus: Math.round(bonus + variety), balance: 0,
  };
  parts.balance = score - (parts.volume + parts.buildings + parts.roads + parts.rail + parts.green + parts.structures + parts.zones + parts.bonus);
  return {
    score,
    rawScore,
    quality,
    parts,
    metrics: {
      volume: Math.round(volume), population, buildings: standingBuildings.length, roadKm: round1(roadKm), railKm: round1(railKm),
      maxHeight: round1(maxHeight), greenPoints: Math.round(greenPoints), objects: objects.length,
    },
    achievements,
    capped,
  };
}

export interface Rank { min: number; name: string; icon: string }

/** Звания города по сумме баллов. */
export const RANKS: Rank[] = [
  { min: 0, name: 'Хутор', icon: '🌱' },
  { min: 300, name: 'Деревня', icon: '🏡' },
  { min: 1_500, name: 'Село', icon: '🌾' },
  { min: 5_000, name: 'Посёлок', icon: '🏘️' },
  { min: 15_000, name: 'Городок', icon: '⛪' },
  { min: 50_000, name: 'Город', icon: '🏙️' },
  { min: 150_000, name: 'Большой город', icon: '🏢' },
  { min: 500_000, name: 'Мегаполис', icon: '🌆' },
  { min: 1_500_000, name: 'Столица мира', icon: '👑' },
];

export function rankOf(score: number): { rank: Rank; next: Rank | null; progress: number } {
  let i = 0;
  while (i + 1 < RANKS.length && score >= RANKS[i + 1].min) i++;
  const rank = RANKS[i];
  const next = RANKS[i + 1] ?? null;
  return { rank, next, progress: next ? Math.max(0, Math.min(1, (score - rank.min) / (next.min - rank.min))) : 1 };
}
