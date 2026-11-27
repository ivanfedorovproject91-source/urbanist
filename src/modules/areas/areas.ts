import { dedupePoints } from '@/engine/geometry/polyline';
import { roundTo } from '@/engine/geometry/rect';
import { emptyLifecycle, parseLifecycle, sanitizeLifecycle } from '@/modules/city/lifecycle';
import type { DistrictObject, DistrictType, EnterpriseObject, EnterpriseSignificance } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export const DISTRICT_TYPES: DistrictType[] = [
  'historic', 'old-residential', 'khrushchev', 'modern', 'industrial', 'factory-zone', 'private', 'suburb', 'dacha', 'transport-hub', 'warehouse',
];
export const SIGNIFICANCES: EnterpriseSignificance[] = ['local', 'regional', 'national'];

export const AREA_LIMITS = { maxPoints: 5000, coordMax: 1_000_000, countMax: 100_000_000, textMax: 5000 } as const;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Цвета районов на карте (приглушённые; заливка полупрозрачная). */
export const DISTRICT_COLORS: Record<DistrictType, number> = {
  historic: 0xb59b6a, 'old-residential': 0x9a8a78, khrushchev: 0x8a9aa6, modern: 0x6fa0b8, industrial: 0xa88a6a,
  'factory-zone': 0xb07a5a, private: 0x8aa078, suburb: 0x7f9a8a, dacha: 0x9ab07a, 'transport-hub': 0x9a8ab0, warehouse: 0xa0a07a,
};
export const ENTERPRISE_COLOR = 0xc08a4a;

function cleanPolygon(raw: Vec2[]): Vec2[] | null {
  const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, AREA_LIMITS.maxPoints);
  const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp(p.x, -AREA_LIMITS.coordMax, AREA_LIMITS.coordMax), 6), y: roundTo(clamp(p.y, -AREA_LIMITS.coordMax, AREA_LIMITS.coordMax), 6) })));
  if (pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-6) pts.pop();
  return pts.length >= 3 ? pts : null;
}

const count = (v: number | null | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), 0, AREA_LIMITS.countMax) : null);
const text = (v: string): string => v.slice(0, AREA_LIMITS.textMax);

export function sanitizeDistrictPatch(p: Partial<DistrictObject>): Partial<DistrictObject> {
  const out = sanitizeLifecycle({ ...p });
  if (out.points !== undefined) { const pts = cleanPolygon(out.points); if (pts) out.points = pts; else delete out.points; }
  if (out.residentsOverride !== undefined) out.residentsOverride = count(out.residentsOverride);
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120);
  if (out.description !== undefined) out.description = text(out.description);
  return out;
}

export function sanitizeEnterprisePatch(p: Partial<EnterpriseObject>): Partial<EnterpriseObject> {
  const out = sanitizeLifecycle({ ...p });
  if (out.points !== undefined) { const pts = cleanPolygon(out.points); if (pts) out.points = pts; else delete out.points; }
  if (out.employees !== undefined) out.employees = count(out.employees);
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120);
  for (const k of ['production', 'products', 'capacity', 'railNote', 'description'] as const) {
    if (out[k] !== undefined) out[k] = text(String(out[k]));
  }
  return out;
}

interface NewArea { projectId: string; points: Vec2[]; now?: string; id?: string }

export function createDistrict(p: NewArea & { districtType: DistrictType; name: string }): DistrictObject {
  const now = p.now ?? new Date().toISOString();
  return {
    id: p.id ?? crypto.randomUUID(),
    projectId: p.projectId,
    kind: 'district',
    name: p.name,
    districtType: p.districtType,
    points: cleanPolygon(p.points) ?? dedupePoints(p.points),
    description: '',
    residentsOverride: null,
    ...emptyLifecycle(),
    createdAt: now, updatedAt: now, rev: 0, deletedAt: null,
  };
}

export function createEnterprise(p: NewArea & { name: string }): EnterpriseObject {
  const now = p.now ?? new Date().toISOString();
  return {
    id: p.id ?? crypto.randomUUID(),
    projectId: p.projectId,
    kind: 'enterprise',
    name: p.name,
    production: '',
    points: cleanPolygon(p.points) ?? dedupePoints(p.points),
    employees: null,
    products: '',
    capacity: '',
    significance: 'local',
    railNote: '',
    description: '',
    ...emptyLifecycle(),
    createdAt: now, updatedAt: now, rev: 0, deletedAt: null,
  };
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

function readPolygon(raw: unknown): Vec2[] | null {
  if (!Array.isArray(raw)) return null;
  return cleanPolygon(raw.filter((p): p is { x: number; y: number } => isRec(p) && typeof p.x === 'number' && typeof p.y === 'number'));
}

const meta = (raw: Record<string, unknown>): { createdAt: string; updatedAt: string; rev: number; deletedAt: string | null } => {
  const now = new Date().toISOString();
  return {
    createdAt: str(raw.createdAt, now), updatedAt: str(raw.updatedAt, now),
    rev: Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  };
};

export function parseDistrict(raw: unknown, projectId: string): DistrictObject | null {
  if (!isRec(raw) || raw.kind !== 'district' || typeof raw.id !== 'string' || raw.id === '' || raw.projectId !== projectId) return null;
  const points = readPolygon(raw.points);
  if (!points) return null;
  return {
    id: raw.id, projectId, kind: 'district', name: str(raw.name, 'Район') || 'Район',
    districtType: oneOf(raw.districtType, DISTRICT_TYPES, 'old-residential'),
    points, description: text(str(raw.description, '')),
    residentsOverride: count(typeof raw.residentsOverride === 'number' ? raw.residentsOverride : null),
    ...parseLifecycle(raw), ...meta(raw),
  };
}

export function parseEnterprise(raw: unknown, projectId: string): EnterpriseObject | null {
  if (!isRec(raw) || raw.kind !== 'enterprise' || typeof raw.id !== 'string' || raw.id === '' || raw.projectId !== projectId) return null;
  const points = readPolygon(raw.points);
  if (!points) return null;
  return {
    id: raw.id, projectId, kind: 'enterprise', name: str(raw.name, 'Предприятие') || 'Предприятие',
    production: text(str(raw.production, '')), points,
    employees: count(typeof raw.employees === 'number' ? raw.employees : null),
    products: text(str(raw.products, '')), capacity: text(str(raw.capacity, '')),
    significance: oneOf(raw.significance, SIGNIFICANCES, 'local'),
    railNote: text(str(raw.railNote, '')), description: text(str(raw.description, '')),
    ...parseLifecycle(raw), ...meta(raw),
  };
}
