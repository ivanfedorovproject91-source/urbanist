import { CATEGORIES, LIMITS, MATERIALS } from '@/modules/buildings/building';
import { cleanBlankCells, cleanBlankWalls, isFacadeStyle, resolveStyle } from '@/modules/buildings/facade';
import type { BuildingTemplate } from '@/modules/library/templates';
import type { BuildingObject, BuildingMaterial, ObjectCategory } from '@/types/objects';

const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Шаблон из параметров здания (размеры, этажность, материал, цвет — без положения и поворота). */
export function templateFromBuilding(b: BuildingObject, name: string, id = `user:${crypto.randomUUID()}`, now = new Date().toISOString()): BuildingTemplate {
  return {
    id,
    name: name.trim().slice(0, 120) || b.name,
    category: b.category,
    length: b.length,
    width: b.width,
    floors: b.floors,
    floorHeight: b.floorHeight,
    sections: b.sections,
    entrances: b.entrances,
    material: b.material,
    facadeColor: b.facadeColor,
    facadeStyle: resolveStyle(b),
    ...(b.blankWalls?.length ? { blankWalls: [...b.blankWalls] } : {}),
    ...(b.blankCells?.length ? { blankCells: [...b.blankCells] } : {}),
    yearBuilt: b.yearBuilt,
    user: true,
    createdAt: now,
    updatedAt: now,
  };
}

/** Проверка записи пользовательского шаблона из хранилища или импорта; null — запись непригодна. */
export function parseTemplate(raw: unknown): BuildingTemplate | null {
  if (!isRec(raw) || typeof raw.id !== 'string' || raw.id === '' || typeof raw.name !== 'string') return null;
  if (!fin(raw.length) || !fin(raw.width) || raw.length <= 0 || raw.width <= 0) return null;
  const now = new Date().toISOString();
  return {
    id: raw.id,
    name: raw.name.trim().slice(0, 120) || 'Шаблон',
    category: CATEGORIES.includes(raw.category as ObjectCategory) ? (raw.category as ObjectCategory) : 'residential',
    length: clamp(raw.length, LIMITS.sideMin, LIMITS.sideMax),
    width: clamp(raw.width, LIMITS.sideMin, LIMITS.sideMax),
    floors: clamp(Math.round(fin(raw.floors) ? raw.floors : 1), LIMITS.floorsMin, LIMITS.floorsMax),
    floorHeight: clamp(fin(raw.floorHeight) ? raw.floorHeight : 2.8, LIMITS.floorHeightMin, LIMITS.floorHeightMax),
    sections: clamp(Math.round(fin(raw.sections) ? raw.sections : 1), 1, LIMITS.countMax),
    entrances: clamp(Math.round(fin(raw.entrances) ? raw.entrances : 1), 1, LIMITS.countMax),
    material: MATERIALS.includes(raw.material as BuildingMaterial) ? (raw.material as BuildingMaterial) : 'other',
    facadeColor: typeof raw.facadeColor === 'string' && HEX.test(raw.facadeColor) ? raw.facadeColor : '#a8a8a8',
    ...(isFacadeStyle(raw.facadeStyle) ? { facadeStyle: raw.facadeStyle } : {}),
    ...(cleanBlankWalls(raw.blankWalls).length ? { blankWalls: cleanBlankWalls(raw.blankWalls) } : {}),
    ...(cleanBlankCells(raw.blankCells).length ? { blankCells: cleanBlankCells(raw.blankCells) } : {}),
    yearBuilt: fin(raw.yearBuilt) ? clamp(Math.round(raw.yearBuilt), LIMITS.yearMin, LIMITS.yearMax) : null,
    user: true,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : now,
    ...(typeof raw.deletedAt === 'string' ? { deletedAt: raw.deletedAt } : {}),
  };
}
