import type { Bounds } from '@/engine/camera/camera';
import { distanceToPolyline, dedupePoints, minCurveRadius, offsetPolyline, polylineBounds, polylineLength, smoothPolyline, translatePoints } from '@/engine/geometry/polyline';
import { roundTo } from '@/engine/geometry/rect';
import { emptyLifecycle, parseLifecycle, sanitizeLifecycle } from '@/modules/city/lifecycle';
import type { RailPreset, RoadPreset } from '@/modules/library/linearPresets';
import type {
  Electrification, LinearLevel, LinearObject, RailPurpose, RailType, RailwayObject, RoadCategory, RoadLamps, RoadObject, RoadSurface, SleeperType,
} from '@/types/objects';
import type { Vec2 } from '@/types/project';

export const ROAD_CATEGORIES: RoadCategory[] = ['yard', 'street', 'collector', 'arterial', 'highway'];
export const ROAD_SURFACES: RoadSurface[] = ['asphalt', 'concrete', 'cobble', 'gravel', 'dirt'];
export const LINEAR_LEVELS: LinearLevel[] = ['ground', 'bridge', 'tunnel'];
export const ROAD_LAMPS: RoadLamps[] = ['none', 'one', 'both', 'median'];
export const GUARDRAILS = ['none', 'one', 'both'] as const;
/** Краевая линия по умолчанию: на дорогах покрупнее и на мостах. */
export const autoEdgeLine = (category: RoadCategory, level: string): boolean => category === 'arterial' || category === 'highway' || category === 'collector' || level === 'bridge';
export const RAIL_PURPOSES: RailPurpose[] = ['main', 'station', 'siding', 'industrial', 'yard', 'depot'];
export const ELECTRIFICATIONS: Electrification[] = ['none', 'dc3000', 'ac25000'];
export const RAIL_TYPES: RailType[] = ['R50', 'R65', 'R75'];
export const SLEEPER_TYPES: SleeperType[] = ['concrete', 'wood'];
export const GAUGES = [1520, 1435, 1067, 1000, 750] as const;

export const LINEAR_LIMITS = {
  lanesMin: 1, lanesMax: 12,
  laneWidthMin: 2.5, laneWidthMax: 5,
  medianMax: 20, sidewalkMax: 15,
  widthMin: 1, widthMax: 150,
  tracksMin: 1, tracksMax: 12,
  spacingMin: 3.5, spacingMax: 15,
  maxPoints: 5000,
  coordMax: 1_000_000,
  yearMin: 1000, yearMax: 2200,
} as const;

/** Ширина полотна одного пути (балластная призма), м. */
export const BALLAST_WIDTH = 4.2;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Расстановка фонарей по умолчанию: у широких дорог с разделительной полосой — по оси, у остальных — с обеих сторон. */
export const defaultLamps = (lanes: number, median: number): RoadLamps => (median >= 2 && lanes >= 4 ? 'median' : lanes >= 2 ? 'both' : 'one');

/** Ширина проезжей части, м: задана вручную или рассчитана из полос и разделительной полосы. */
export function roadWidth(r: Pick<RoadObject, 'lanes' | 'laneWidth' | 'median' | 'widthOverride'>): number {
  return r.widthOverride !== null && r.widthOverride !== undefined ? r.widthOverride : roundTo(r.lanes * r.laneWidth + r.median, 2);
}

export const railBundleWidth = (r: Pick<RailwayObject, 'trackCount' | 'trackSpacing'>): number =>
  roundTo((r.trackCount - 1) * r.trackSpacing + BALLAST_WIDTH, 2);

/** Ось объекта с учётом сглаживания. */
export function centerline(o: LinearObject): Vec2[] {
  const closed = o.kind === 'road' && o.closed;
  return o.curved ? smoothPolyline(o.points, closed, 8) : o.points;
}

/** Смещения осей путей от оси группы, м (симметрично). */
export function trackOffsets(r: Pick<RailwayObject, 'trackCount' | 'trackSpacing'>): number[] {
  return Array.from({ length: r.trackCount }, (_, i) => roundTo((i - (r.trackCount - 1) / 2) * r.trackSpacing, 6));
}

export const trackCenterlines = (r: RailwayObject): Vec2[][] => {
  const c = centerline(r);
  return trackOffsets(r).map((off) => (off === 0 ? c : offsetPolyline(c, off)));
};

export const linearLength = (o: LinearObject): number => polylineLength(centerline(o), o.kind === 'road' && o.closed);

/** Наименьший радиус кривой оси, м (null — прямая). */
export const linearMinRadius = (o: LinearObject): number | null => minCurveRadius(centerline(o), o.kind === 'road' && o.closed);

/** Половина полной ширины объекта вместе с тротуарами, м. */
export function halfExtent(o: LinearObject): number {
  return o.kind === 'road' ? roadWidth(o) / 2 + o.sidewalk : railBundleWidth(o) / 2;
}

export function linearBounds(o: LinearObject): Bounds {
  return polylineBounds(centerline(o), halfExtent(o) + 1);
}

export function hitLinear(o: LinearObject, p: Vec2, tolerance: number): boolean {
  return distanceToPolyline(p, centerline(o), o.kind === 'road' && o.closed) <= halfExtent(o) + tolerance;
}

function cleanPoints(raw: Vec2[], closed: boolean): Vec2[] | null {
  const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, LINEAR_LIMITS.maxPoints);
  const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp(p.x, -LINEAR_LIMITS.coordMax, LINEAR_LIMITS.coordMax), 6), y: roundTo(clamp(p.y, -LINEAR_LIMITS.coordMax, LINEAR_LIMITS.coordMax), 6) })));
  return pts.length >= (closed ? 3 : 2) ? pts : null;
}

/** Приводит изменения дороги к допустимым значениям. Недопустимые точки отбрасываются. */
export function sanitizeRoadPatch(p: Partial<RoadObject>, closed = false): Partial<RoadObject> {
  const out: Partial<RoadObject> = { ...p };
  if (out.points !== undefined) {
    const pts = cleanPoints(out.points, out.closed ?? closed);
    if (pts) out.points = pts; else delete out.points;
  }
  if (out.lanes !== undefined) out.lanes = clamp(Math.round(out.lanes), LINEAR_LIMITS.lanesMin, LINEAR_LIMITS.lanesMax);
  if (out.laneWidth !== undefined) out.laneWidth = roundTo(clamp(out.laneWidth, LINEAR_LIMITS.laneWidthMin, LINEAR_LIMITS.laneWidthMax), 2);
  if (out.median !== undefined) out.median = roundTo(clamp(out.median, 0, LINEAR_LIMITS.medianMax), 2);
  if (out.sidewalk !== undefined) out.sidewalk = roundTo(clamp(out.sidewalk, 0, LINEAR_LIMITS.sidewalkMax), 2);
  if (out.widthOverride !== undefined && out.widthOverride !== null) out.widthOverride = roundTo(clamp(out.widthOverride, LINEAR_LIMITS.widthMin, LINEAR_LIMITS.widthMax), 2);
  if (out.yearBuilt !== undefined && out.yearBuilt !== null) out.yearBuilt = clamp(Math.round(out.yearBuilt), LINEAR_LIMITS.yearMin, LINEAR_LIMITS.yearMax);
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120);
  if (out.lamps !== undefined && !ROAD_LAMPS.includes(out.lamps)) delete out.lamps;
  if (out.shoulder !== undefined) out.shoulder = roundTo(clamp(out.shoulder, 0, 8), 2);
  for (const k of ['cornerRadius', 'cornerStart', 'cornerEnd'] as const) { const v = out[k]; if (v !== undefined && v !== null) out[k] = roundTo(clamp(v, 0, 12), 2); }
  if (out.deckHeight !== undefined) out.deckHeight = roundTo(clamp(out.deckHeight, 3, 24), 2);
  if (out.guardrail !== undefined && !GUARDRAILS.includes(out.guardrail)) delete out.guardrail;
  return sanitizeLifecycle(out);
}

export function sanitizeRailPatch(p: Partial<RailwayObject>): Partial<RailwayObject> {
  const out: Partial<RailwayObject> = { ...p };
  if (out.points !== undefined) {
    const pts = cleanPoints(out.points, false);
    if (pts) out.points = pts; else delete out.points;
  }
  if (out.trackCount !== undefined) out.trackCount = clamp(Math.round(out.trackCount), LINEAR_LIMITS.tracksMin, LINEAR_LIMITS.tracksMax);
  if (out.trackSpacing !== undefined) out.trackSpacing = roundTo(clamp(out.trackSpacing, LINEAR_LIMITS.spacingMin, LINEAR_LIMITS.spacingMax), 2);
  if (out.gauge !== undefined) out.gauge = (GAUGES as readonly number[]).includes(out.gauge) ? out.gauge : 1520;
  if (out.yearBuilt !== undefined && out.yearBuilt !== null) out.yearBuilt = clamp(Math.round(out.yearBuilt), LINEAR_LIMITS.yearMin, LINEAR_LIMITS.yearMax);
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120);
  return sanitizeLifecycle(out);
}

interface NewBase { projectId: string; points: Vec2[]; now?: string; id?: string }

export function createRoad(p: NewBase & { preset: RoadPreset; closed?: boolean; curved?: boolean }): RoadObject {
  const now = p.now ?? new Date().toISOString();
  const closed = p.closed ?? false;
  const pts = cleanPoints(p.points, closed) ?? dedupePoints(p.points);
  return {
    id: p.id ?? crypto.randomUUID(),
    projectId: p.projectId,
    kind: 'road',
    name: p.preset.name,
    category: p.preset.category,
    points: pts,
    closed,
    curved: p.curved ?? false,
    lanes: p.preset.lanes,
    laneWidth: p.preset.laneWidth,
    median: p.preset.median,
    widthOverride: null,
    sidewalk: p.preset.sidewalk,
    surface: p.preset.surface,
    oneWay: p.preset.oneWay,
    lighting: p.preset.lighting,
    curb: p.preset.curb,
    curbStyle: 'plain',
    edgeLine: autoEdgeLine(p.preset.category, p.preset.level),
    shoulder: p.preset.category === 'highway' ? 2.5 : 0,
    guardrail: 'none',
    deckHeight: 6, rampStart: true, rampEnd: true,
    cornerRadius: 1, cornerStart: null, cornerEnd: null, guardType: 'metal', medianGuard: false,
    lamps: p.preset.lighting ? defaultLamps(p.preset.lanes, p.preset.median) : 'none',
    level: p.preset.level,
    ...emptyLifecycle(),
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
}

export function createRailway(p: NewBase & { preset: RailPreset; curved?: boolean }): RailwayObject {
  const now = p.now ?? new Date().toISOString();
  const pts = cleanPoints(p.points, false) ?? dedupePoints(p.points);
  return {
    id: p.id ?? crypto.randomUUID(),
    projectId: p.projectId,
    kind: 'railway',
    name: p.preset.name,
    purpose: p.preset.purpose,
    points: pts,
    curved: p.curved ?? false,
    trackCount: p.preset.trackCount,
    trackSpacing: p.preset.trackSpacing,
    gauge: p.preset.gauge,
    railType: p.preset.railType,
    sleepers: p.preset.sleepers,
    electrification: p.preset.electrification,
    ...emptyLifecycle(),
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  };
}

export function cloneLinear<T extends LinearObject>(o: T, dx: number, dy: number, now: string = new Date().toISOString(), id: string = crypto.randomUUID()): T {
  return { ...o, id, points: translatePoints(o.points, dx, dy), createdAt: now, updatedAt: now, rev: 0, deletedAt: null };
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

function readPoints(raw: unknown, closed: boolean): Vec2[] | null {
  if (!Array.isArray(raw)) return null;
  return cleanPoints(raw.filter((p): p is { x: number; y: number } => isRec(p) && fin(p.x) && fin(p.y)), closed);
}

/** Запись дороги из хранилища; null — запись непригодна. */
export function parseRoad(raw: unknown, projectId: string): RoadObject | null {
  if (!isRec(raw) || raw.kind !== 'road' || typeof raw.id !== 'string' || raw.id === '' || raw.projectId !== projectId) return null;
  const closed = raw.closed === true;
  const points = readPoints(raw.points, closed);
  if (!points) return null;
  const now = new Date().toISOString();
  const base: RoadObject = {
    id: raw.id, projectId, kind: 'road', name: str(raw.name, 'Дорога') || 'Дорога',
    category: oneOf(raw.category, ROAD_CATEGORIES, 'street'),
    points, closed, curved: raw.curved === true,
    lanes: fin(raw.lanes) ? raw.lanes : 2, laneWidth: fin(raw.laneWidth) ? raw.laneWidth : 3.5, median: fin(raw.median) ? raw.median : 0,
    widthOverride: fin(raw.widthOverride) ? raw.widthOverride : null,
    sidewalk: fin(raw.sidewalk) ? raw.sidewalk : 0,
    surface: oneOf(raw.surface, ROAD_SURFACES, 'asphalt'),
    oneWay: raw.oneWay === true, lighting: raw.lighting === true,
    // у сохранённых до обновления дорог бордюра и столбов не было: они не появляются сами
    curb: raw.curb === true, lamps: oneOf(raw.lamps, ROAD_LAMPS, 'none'),
    curbStyle: raw.curbStyle === 'striped' ? 'striped' : 'plain',
    edgeLine: typeof raw.edgeLine === 'boolean' ? raw.edgeLine : autoEdgeLine(oneOf(raw.category, ROAD_CATEGORIES, 'street'), oneOf(raw.level, LINEAR_LEVELS, 'ground')),
    shoulder: fin(raw.shoulder) ? raw.shoulder : 0,
    guardrail: oneOf(raw.guardrail, GUARDRAILS, 'none'),
    cornerRadius: fin(raw.cornerRadius) ? Math.min(12, Math.max(0, raw.cornerRadius)) : 1,
    cornerStart: fin(raw.cornerStart) ? Math.min(12, Math.max(0, raw.cornerStart)) : null,
    cornerEnd: fin(raw.cornerEnd) ? Math.min(12, Math.max(0, raw.cornerEnd)) : null,
    guardType: raw.guardType === 'concrete' ? 'concrete' : 'metal',
    medianGuard: raw.medianGuard === true,
    deckHeight: fin(raw.deckHeight) ? raw.deckHeight : 6, rampStart: raw.rampStart !== false, rampEnd: raw.rampEnd !== false,
    level: oneOf(raw.level, LINEAR_LEVELS, 'ground'),
    ...parseLifecycle(raw),
    createdAt: str(raw.createdAt, now), updatedAt: str(raw.updatedAt, now),
    rev: Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  };
  return { ...base, ...sanitizeRoadPatch({ ...base, points: base.points }, closed) } as RoadObject;
}

export function parseRailway(raw: unknown, projectId: string): RailwayObject | null {
  if (!isRec(raw) || raw.kind !== 'railway' || typeof raw.id !== 'string' || raw.id === '' || raw.projectId !== projectId) return null;
  const points = readPoints(raw.points, false);
  if (!points) return null;
  const now = new Date().toISOString();
  const base: RailwayObject = {
    id: raw.id, projectId, kind: 'railway', name: str(raw.name, 'Путь') || 'Путь',
    purpose: oneOf(raw.purpose, RAIL_PURPOSES, 'main'),
    points, curved: raw.curved === true,
    trackCount: fin(raw.trackCount) ? raw.trackCount : 1, trackSpacing: fin(raw.trackSpacing) ? raw.trackSpacing : 4.1,
    gauge: fin(raw.gauge) ? raw.gauge : 1520,
    railType: oneOf(raw.railType, RAIL_TYPES, 'R65'),
    sleepers: oneOf(raw.sleepers, SLEEPER_TYPES, 'concrete'),
    electrification: oneOf(raw.electrification, ELECTRIFICATIONS, 'none'),
    ...parseLifecycle(raw),
    createdAt: str(raw.createdAt, now), updatedAt: str(raw.updatedAt, now),
    rev: Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  };
  return { ...base, ...sanitizeRailPatch({ ...base, points: base.points }) } as RailwayObject;
}
