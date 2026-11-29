import { createBuilding } from '@/modules/buildings/building';
import { createDistrict, createEnterprise, DISTRICT_TYPES } from '@/modules/areas/areas';
import { getRailPreset, getRoadPreset } from '@/modules/library/linearPresets';
import { getTemplate } from '@/modules/library/templates';
import { createRailway, createRoad } from '@/modules/linear/linear';
import type { CityObject } from '@/types/objects';

/**
 * Синтетический город для проверки производительности: сетка кварталов по 12 жилых зданий, улицы и магистрали
 * отрезками по 8 кварталов, двухпутные железные дороги, районы по 8×8 кварталов и территории предприятий.
 * Детерминирован (одно зерно — один и тот же город). Идентификаторы имеют формат UUID, поэтому город можно
 * синхронизировать с облаком, как обычный.
 */

export const BLOCK_W = 180; // м
export const BLOCK_H = 140; // м
const PER_BLOCK = 12;
const RUN = 8; // кварталов в одном отрезке улицы

const TEMPLATES = ['khrushchevka-4', 'khrushchevka-5', 'panel-5', 'panel-9', 'panel-12', 'panel-16', 'brezhnevka', 'brick-residential'] as const;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uuid(rng: () => number): string {
  const h = (n: number): string => Array.from({ length: n }, () => Math.floor(rng() * 16).toString(16)).join('');
  return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(rng() * 4)]}${h(3)}-${h(12)}`;
}

export interface SyntheticSummary { buildings: number; roads: number; railways: number; districts: number; enterprises: number; total: number; sideBlocks: number }

export function summarize(objects: CityObject[], sideBlocks: number): SyntheticSummary {
  const c = { building: 0, road: 0, railway: 0, district: 0, enterprise: 0, feature: 0 };
  for (const o of objects) c[o.kind]++;
  return { buildings: c.building, roads: c.road, railways: c.railway, districts: c.district, enterprises: c.enterprise, total: objects.length, sideBlocks };
}

export function generateSyntheticCity(projectId: string, buildings: number, seed = 1, now = '2026-01-01T00:00:00.000Z'): { objects: CityObject[]; sideBlocks: number } {
  const rng = mulberry32(seed);
  const objects: CityObject[] = [];
  const blocks = Math.ceil(buildings / PER_BLOCK);
  const B = Math.max(1, Math.ceil(Math.sqrt(blocks)));
  const cityW = B * BLOCK_W;
  const cityH = B * BLOCK_H;

  // здания: два столбца по шесть в каждом квартале
  let made = 0;
  for (let i = 0; i < blocks && made < buildings; i++) {
    const bx = (i % B) * BLOCK_W;
    const by = Math.floor(i / B) * BLOCK_H;
    for (let k = 0; k < PER_BLOCK && made < buildings; k++) {
      const tpl = getTemplate(TEMPLATES[Math.floor(rng() * TEMPLATES.length)])!;
      const b = createBuilding({ projectId, template: tpl, center: { x: bx + 45 + (k % 2) * 85, y: by + 15 + Math.floor(k / 2) * 22 }, id: uuid(rng), now });
      const built = rng() < 0.9 ? 1950 + Math.floor(rng() * 70) : null;
      objects.push({ ...b, yearBuilt: built, yearDemolished: built !== null && rng() < 0.02 ? built + 30 + Math.floor(rng() * 20) : null });
      made++;
    }
  }

  // улицы: каждая четвёртая линия — магистраль; отрезки по RUN кварталов
  const street = getRoadPreset('road:street2')!;
  const arterial = getRoadPreset('road:arterial4')!;
  for (let line = 0; line <= B; line++) {
    const preset = line % 4 === 0 ? arterial : street;
    for (let from = 0; from < B; from += RUN) {
      const to = Math.min(B, from + RUN);
      objects.push(createRoad({ projectId, preset, points: [{ x: from * BLOCK_W, y: line * BLOCK_H - 8 }, { x: to * BLOCK_W, y: line * BLOCK_H - 8 }], id: uuid(rng), now }));
      objects.push(createRoad({ projectId, preset, points: [{ x: line * BLOCK_W - 8, y: from * BLOCK_H }, { x: line * BLOCK_W - 8, y: to * BLOCK_H }], id: uuid(rng), now }));
    }
  }

  // железные дороги: по две линии вдоль и поперёк города
  const rail = getRailPreset('rail:double')!;
  for (const k of [-1, 0]) {
    objects.push(createRailway({ projectId, preset: rail, points: [{ x: -400, y: k * 300 - 250 }, { x: cityW * 0.5, y: k * 300 - 230 }, { x: cityW + 400, y: k * 300 - 250 }], curved: true, id: uuid(rng), now }));
    objects.push(createRailway({ projectId, preset: rail, points: [{ x: cityW + 300 + k * 300, y: -400 }, { x: cityW + 320 + k * 300, y: cityH + 400 }], id: uuid(rng), now }));
  }

  // районы по 8×8 кварталов и территории предприятий южнее города
  let d = 0;
  for (let r = 0; r < B; r += 8) {
    for (let c = 0; c < B; c += 8) {
      const x0 = c * BLOCK_W; const y0 = r * BLOCK_H;
      const x1 = Math.min(B, c + 8) * BLOCK_W; const y1 = Math.min(B, r + 8) * BLOCK_H;
      objects.push(createDistrict({ projectId, points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], districtType: DISTRICT_TYPES[d++ % DISTRICT_TYPES.length], name: `Район ${d}`, id: uuid(rng), now }));
    }
  }
  const enterprises = Math.max(4, Math.round(B / 2));
  for (let e = 0; e < enterprises; e++) {
    const x0 = e * 340;
    objects.push(createEnterprise({ projectId, points: [{ x: x0, y: -900 }, { x: x0 + 300, y: -900 }, { x: x0 + 300, y: -700 }, { x: x0, y: -700 }], name: `Предприятие ${e + 1}`, id: uuid(rng), now }));
  }
  return { objects, sideBlocks: B };
}
