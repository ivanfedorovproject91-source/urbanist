/**
 * Качество города и лайки: что делает рейтинг честным. Одних домов мало: итоговый рейтинг = баллы за застройку
 * × насыщение (лишние сотни одинаковых домов приносят всё меньше) × качество (инфраструктура, услуги, разнообразие,
 * зелень) × множитель лайков других игроков. Код общий для приложения и сервера рейтинга.
 */
import { centerline, linearLength } from '@/modules/linear/linear';
import type { BuildingObject, CityObject } from '@/types/objects';

/** Версия правил подсчёта: города, посчитанные по прежним правилам, пересчитываются администратором. */
export const RULES_VERSION = 2;

export const QUALITY = {
  /** Здания до этой отметки приносят баллы полностью, дальше — вдвое и вчетверо меньше. */
  saturationFull: 200, saturationHalf: 600,
  /** Здание «у дороги», если дорога не дальше этого (плюс половина размера дома), м. */
  accessDistance: 40,
  /** Нужно общественных зданий на жителей и метров дорог на здание. */
  peoplePerService: 1800, roadPerBuilding: 14,
  floor: 0.25,
  /** Малые города оцениваются мягче: качество вступает в силу с 40 зданий. */
  lenientUntil: 40,
  likesMax: 0.6, likesScale: 10,
};

export interface Quality {
  /** Итоговый множитель качества, 0.25–1. */
  value: number;
  /** Насыщение: доля баллов, которую приносят здания сверх «полных» (1 — без потерь). */
  saturation: number;
  access: number; services: number; variety: number; roads: number; green: number;
  tips: string[];
}

export interface QualityInput {
  buildings: BuildingObject[]; objects: CityObject[]; population: number; publicCount: number; roadKm: number; greenPoints: number; buildingBase: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Здания, засчитываемые в баллы, с учётом насыщения: первые 200 — полностью, до 600 — наполовину, дальше — на четверть. */
export function effectiveBuildings(n: number): number {
  if (n <= QUALITY.saturationFull) return n;
  if (n <= QUALITY.saturationHalf) return QUALITY.saturationFull + (n - QUALITY.saturationFull) * 0.5;
  return QUALITY.saturationFull + (QUALITY.saturationHalf - QUALITY.saturationFull) * 0.5 + (n - QUALITY.saturationHalf) * 0.25;
}
export const saturationOf = (n: number): number => (n <= 0 ? 1 : effectiveBuildings(n) / n);

const CELL = 64;

/** Доля зданий, стоящих у дороги или железной дороги. */
function accessShare(buildings: BuildingObject[], objects: CityObject[]): number {
  if (buildings.length === 0) return 1;
  const grid = new Map<string, Array<[number, number]>>();
  const put = (x: number, y: number): void => { const k = `${Math.floor(x / CELL)}:${Math.floor(y / CELL)}`; const l = grid.get(k); if (l) l.push([x, y]); else grid.set(k, [[x, y]]); };
  for (const o of objects) {
    if (o.kind !== 'road' && o.kind !== 'railway') continue;
    const line = centerline(o);
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]; const b = line[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(len / 20));
      for (let k = 0; k <= n; k++) put(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n);
    }
  }
  let near = 0;
  for (const b of buildings) {
    const reach = QUALITY.accessDistance + Math.max(b.length, b.width) / 2;
    const cx = Math.floor(b.center.x / CELL); const cy = Math.floor(b.center.y / CELL);
    let ok = false;
    for (let x = cx - 1; x <= cx + 1 && !ok; x++) for (let y = cy - 1; y <= cy + 1 && !ok; y++) {
      for (const [sx, sy] of grid.get(`${x}:${y}`) ?? []) if (Math.hypot(sx - b.center.x, sy - b.center.y) <= reach) { ok = true; break; }
    }
    if (ok) near++;
  }
  return near / buildings.length;
}

export function assessQuality(inp: QualityInput): Quality {
  const n = inp.buildings.length;
  const sat = saturationOf(n);
  if (n === 0) return { value: 1, saturation: 1, access: 1, services: 1, variety: 1, roads: 1, green: 1, tips: [] };
  const access = accessShare(inp.buildings, inp.objects);
  const need = inp.population > 300 ? inp.population / QUALITY.peoplePerService : 0;
  const services = need <= 1 ? 1 : clamp01(inp.publicCount / need);
  const kinds = new Map<string, number>();
  for (const b of inp.buildings) { const k = b.templateId ?? `custom:${b.category}`; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  const target = Math.min(14, 3 + n / 30);
  let variety = clamp01(kinds.size / target);
  const top = Math.max(...kinds.values());
  if (n >= 30 && top / n > 0.75) variety *= 0.6; // сплошь одинаковые дома
  const roads = clamp01((inp.roadKm * 1000) / (n * QUALITY.roadPerBuilding));
  const green = clamp01(inp.greenPoints / (0.06 * inp.buildingBase + 30));
  const raw = QUALITY.floor + (1 - QUALITY.floor) * (0.3 * access + 0.2 * services + 0.2 * variety + 0.15 * roads + 0.15 * green);
  const lenient = Math.min(1, n / QUALITY.lenientUntil) ** 2; // малые города почти не штрафуются
  const value = 1 - (1 - raw) * lenient;
  const tips: string[] = [];
  if (access < 0.8) tips.push('Подведите дороги к домам: часть зданий стоит далеко от дорог.');
  if (services < 0.7) tips.push('Мало школ, больниц и общественных зданий на число жителей.');
  if (variety < 0.6) tips.push('Разнообразьте застройку: разные типы домов, районы, объекты.');
  if (roads < 0.6) tips.push('Дорог мало для такого числа зданий.');
  if (green < 0.6) tips.push('Добавьте парки, деревья, дворы и благоустройство.');
  if (sat < 0.9) tips.push('Сотни однотипных домов приносят всё меньше баллов: ценится качество, а не количество.');
  return { value, saturation: sat, access, services, variety, roads, green, tips };
}

/** Множитель рейтинга от лайков других игроков: растёт быстро, потом замедляется; не больше +60 %. */
export const likeMultiplier = (likes: number): number => 1 + QUALITY.likesMax * (1 - Math.exp(-Math.max(0, likes) / QUALITY.likesScale));

export { linearLength };
