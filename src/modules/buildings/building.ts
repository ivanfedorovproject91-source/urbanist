import { normalizeAngle, roundTo } from '@/engine/geometry/rect';
import { cleanBlankCells, cleanBlankWalls, isFacadeStyle } from '@/modules/buildings/facade';
import { parseLifecycle, sanitizeLifecycle } from '@/modules/city/lifecycle';
import type { BuildingMaterial, BuildingObject, ObjectCategory } from '@/types/objects';
import type { BuildingTemplate } from '@/modules/library/templates';

export const LIMITS = {
  sideMin: 0.5,
  sideMax: 2000,
  floorsMin: 1,
  floorsMax: 200,
  floorHeightMin: 0.5,
  floorHeightMax: 10,
  countMax: 100,
  yearMin: 1000,
  yearMax: 2200,
  coordMax: 1_000_000,
} as const;

export const CATEGORIES: ObjectCategory[] = ['residential', 'public', 'industrial', 'transport'];
export const MATERIALS: BuildingMaterial[] = ['panel', 'brick', 'monolith', 'block', 'metal', 'other'];
const HEX = /^#[0-9a-fA-F]{6}$/;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Общая высота без крыши, м. */
export const totalHeight = (b: Pick<BuildingObject, 'floors' | 'floorHeight'>): number => roundTo(b.floors * b.floorHeight, 2);
/** Площадь застройки, м². */
export const footprintArea = (b: Pick<BuildingObject, 'length' | 'width'>): number => roundTo(b.length * b.width, 2);

/** Приводит изменения к допустимым значениям (диапазоны, округление, нормализация угла). */
export function sanitizePatch(p: Partial<BuildingObject>): Partial<BuildingObject> {
  const out: Partial<BuildingObject> = { ...p };
  if (out.length !== undefined) out.length = roundTo(clamp(out.length, LIMITS.sideMin, LIMITS.sideMax), 3);
  if (out.width !== undefined) out.width = roundTo(clamp(out.width, LIMITS.sideMin, LIMITS.sideMax), 3);
  if (out.floors !== undefined) out.floors = clamp(Math.round(out.floors), LIMITS.floorsMin, LIMITS.floorsMax);
  if (out.floorHeight !== undefined) out.floorHeight = roundTo(clamp(out.floorHeight, LIMITS.floorHeightMin, LIMITS.floorHeightMax), 2);
  if (out.rotation !== undefined) out.rotation = normalizeAngle(roundTo(out.rotation, 3));
  if (out.sections !== undefined) out.sections = clamp(Math.round(out.sections), 1, LIMITS.countMax);
  if (out.entrances !== undefined) out.entrances = clamp(Math.round(out.entrances), 1, LIMITS.countMax);
  if (out.yearBuilt !== undefined && out.yearBuilt !== null) {
    out.yearBuilt = clamp(Math.round(out.yearBuilt), LIMITS.yearMin, LIMITS.yearMax);
  }
  if (out.center !== undefined) {
    const { x, y } = out.center;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      out.center = { x: roundTo(clamp(x, -LIMITS.coordMax, LIMITS.coordMax), 6), y: roundTo(clamp(y, -LIMITS.coordMax, LIMITS.coordMax), 6) };
    } else {
      delete out.center;
    }
  }
  if (out.residents !== undefined && out.residents !== null) out.residents = Math.min(100_000, Math.max(0, Math.round(out.residents)));
  if (out.blankWalls !== undefined) out.blankWalls = cleanBlankWalls(out.blankWalls);
  if (out.street !== undefined) out.street = out.street.replace(/\s+/g, ' ').trim().slice(0, 40);
  if (out.houseNo !== undefined) out.houseNo = out.houseNo.replace(/\s+/g, ' ').trim().slice(0, 8);
  if (out.fx !== undefined && (out.fx < 2 || out.fx > 6)) delete out.fx;
  if (out.fxColor !== undefined && !HEX.test(out.fxColor)) delete out.fxColor;
  if (out.fxSpeed !== undefined) out.fxSpeed = Math.min(4, Math.max(0.3, out.fxSpeed));
  if (out.fxInt !== undefined) out.fxInt = Math.min(1, Math.max(0.1, out.fxInt));
  if (out.plate !== undefined && !['front', 'back', 'left', 'right', 'none'].includes(out.plate)) delete out.plate;
  if (out.blankCells !== undefined) out.blankCells = cleanBlankCells(out.blankCells);
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120);
  if (out.facadeColor !== undefined && !HEX.test(out.facadeColor)) delete out.facadeColor;
  return sanitizeLifecycle(out);
}

export interface NewBuildingParams {
  projectId: string;
  template: BuildingTemplate;
  center: { x: number; y: number };
  rotation?: number;
  now?: string;
  id?: string;
}

export function createBuilding(p: NewBuildingParams): BuildingObject {
  const now = p.now ?? new Date().toISOString();
  const t = p.template;
  return {
    id: p.id ?? crypto.randomUUID(),
    projectId: p.projectId,
    kind: 'building',
    name: t.name,
    category: t.category,
    templateId: t.id,
    center: { x: roundTo(p.center.x, 6), y: roundTo(p.center.y, 6) },
    rotation: normalizeAngle(p.rotation ?? 0),
    length: t.length,
    width: t.width,
    floors: t.floors,
    floorHeight: t.floorHeight,
    yearBuilt: t.yearBuilt,
    yearReconstructed: null,
    yearClosed: null,
    yearDemolished: null,
    history: '',
    residents: null,
    material: t.material,
    facadeColor: t.facadeColor,
    ...(t.facadeStyle ? { facadeStyle: t.facadeStyle } : {}),
    ...(t.blankWalls?.length ? { blankWalls: [...t.blankWalls] } : {}),
    ...(t.blankCells?.length ? { blankCells: [...t.blankCells] } : {}),
    sections: t.sections,
    entrances: t.entrances,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
}

/** Копия здания со смещением (дублирование, вставка). */
export function cloneBuilding(b: BuildingObject, dx: number, dy: number, now: string = new Date().toISOString(), id: string = crypto.randomUUID()): BuildingObject {
  return {
    ...b,
    id,
    center: { x: roundTo(b.center.x + dx, 6), y: roundTo(b.center.y + dy, 6) },
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const s = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);

/** Проверяет запись из хранилища. Возвращает null, если запись непригодна (повреждена). */
export function parseBuilding(raw: unknown, projectId: string): BuildingObject | null {
  if (!isRec(raw) || raw.kind !== 'building' || typeof raw.id !== 'string' || raw.id === '') return null;
  if (raw.projectId !== projectId) return null;
  const c = raw.center;
  if (!isRec(c) || !fin(c.x) || !fin(c.y) || !fin(raw.length) || !fin(raw.width) || raw.length <= 0 || raw.width <= 0) return null;
  const now = new Date().toISOString();
  const base: BuildingObject = {
    id: raw.id,
    projectId,
    kind: 'building',
    name: s(raw.name, 'Здание'),
    category: CATEGORIES.includes(raw.category as ObjectCategory) ? (raw.category as ObjectCategory) : 'residential',
    templateId: typeof raw.templateId === 'string' ? raw.templateId : null,
    center: { x: c.x, y: c.y },
    rotation: fin(raw.rotation) ? raw.rotation : 0,
    length: raw.length,
    width: raw.width,
    floors: fin(raw.floors) ? raw.floors : 1,
    floorHeight: fin(raw.floorHeight) ? raw.floorHeight : 2.8,
    ...parseLifecycle(raw),
    residents: fin(raw.residents) ? raw.residents : null,
    material: MATERIALS.includes(raw.material as BuildingMaterial) ? (raw.material as BuildingMaterial) : 'other',
    facadeColor: typeof raw.facadeColor === 'string' && HEX.test(raw.facadeColor) ? raw.facadeColor : '#a8a8a8',
    ...(isFacadeStyle(raw.facadeStyle) ? { facadeStyle: raw.facadeStyle } : {}),
    ...(cleanBlankWalls(raw.blankWalls).length ? { blankWalls: cleanBlankWalls(raw.blankWalls) } : {}),
    ...(cleanBlankCells(raw.blankCells).length ? { blankCells: cleanBlankCells(raw.blankCells) } : {}),
    ...(typeof raw.street === 'string' && raw.street.trim() ? { street: raw.street.replace(/\s+/g, ' ').trim().slice(0, 40) } : {}),
    ...(typeof raw.houseNo === 'string' && raw.houseNo.trim() ? { houseNo: raw.houseNo.replace(/\s+/g, ' ').trim().slice(0, 8) } : {}),
    ...(fin(raw.fx) && raw.fx >= 2 && raw.fx <= 6 ? { fx: Math.round(raw.fx) } : {}),
    ...(typeof raw.fxColor === 'string' && HEX.test(raw.fxColor) ? { fxColor: raw.fxColor } : {}),
    ...(fin(raw.fxSpeed) ? { fxSpeed: Math.min(4, Math.max(0.3, raw.fxSpeed)) } : {}),
    ...(fin(raw.fxInt) ? { fxInt: Math.min(1, Math.max(0.1, raw.fxInt)) } : {}),
    ...(typeof raw.plate === 'string' && ['front', 'back', 'left', 'right', 'none'].includes(raw.plate) ? { plate: raw.plate } : {}),
    sections: fin(raw.sections) ? raw.sections : 1,
    entrances: fin(raw.entrances) ? raw.entrances : 1,
    createdAt: s(raw.createdAt, now),
    updatedAt: s(raw.updatedAt, now),
    rev: Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  };
  return { ...base, ...sanitizePatch({ ...base, name: base.name || 'Здание' }) } as BuildingObject;
}
