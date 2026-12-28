import type { Bounds } from '@/engine/camera/camera';
import { pointInPolygon, polygonArea, polygonBounds } from '@/engine/geometry/polygon';
import { dedupePoints, distanceToPolyline, polylineBounds, polylineLength, smoothPolyline, translatePoints } from '@/engine/geometry/polyline';
import { normalizeAngle, pointInRect, rectBounds, roundTo, type RectGeom } from '@/engine/geometry/rect';
import { cleanBlankWalls } from '@/modules/buildings/facade';
import { emptyLifecycle, parseLifecycle, sanitizeLifecycle } from '@/modules/city/lifecycle';
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { isFeatureType, specOf, type FeaturePreset, type FeatureShape, type NumKey } from './catalog';

/** Операции над объектами окружения: создание, проверка, границы, попадание. */

export const FEATURE_LIMITS = { maxPoints: 2000, coordMax: 1_000_000 } as const;
const NUM_KEYS: NumKey[] = ['height', 'length', 'width', 'spacing', 'density', 'beach', 'tiers'];
/** Пределы параметров, для которых у типа нет редактируемого поля. */
const HARD: Record<NumKey, [number, number]> = { height: [0.1, 600], length: [0.2, 600], width: [0.1, 600], spacing: [0.5, 1000], density: [0.02, 1], beach: [0, 100], tiers: [1, 6] };

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

export const shapeOf = (o: Pick<FeatureObject, 'type'>): FeatureShape => specOf(o.type).shape;
export const minFeaturePoints = (shape: FeatureShape): number => (shape === 'area' ? 3 : shape === 'line' ? 2 : 1);

/** Пределы параметра для данного типа. */
export function limitsOf(type: FeatureObject['type'], key: NumKey): [number, number] {
  const s = specOf(type);
  const field = s.fields[key] ?? (s.square && key === 'width' ? s.fields.length : undefined);
  return field ? [field.min, field.max] : HARD[key];
}

/** Можно ли менять размер пятна перетаскиванием угла. */
export function isResizable(o: FeatureObject): boolean {
  const s = specOf(o.type);
  return !!(s.fields.length || s.fields.width);
}

function cleanPoints(raw: Vec2[], shape: FeatureShape): Vec2[] | null {
  const ok = raw.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).slice(0, FEATURE_LIMITS.maxPoints);
  const c = FEATURE_LIMITS.coordMax;
  const pts = dedupePoints(ok.map((p) => ({ x: roundTo(clamp(p.x, -c, c), 6), y: roundTo(clamp(p.y, -c, c), 6) })));
  if (shape === 'point') return pts.length >= 1 ? [pts[0]] : null;
  if (shape === 'area' && pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-6) pts.pop();
  return pts.length >= minFeaturePoints(shape) ? pts : null;
}

const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

/**
 * Изменение с допустимыми значениями. Смена варианта (порода, тип забора, класс ЛЭП) подставляет
 * типовые размеры варианта, если они не переданы явно.
 */
export function sanitizeFeaturePatch(o: FeatureObject, p: Partial<FeatureObject>): Partial<FeatureObject> {
  const s = specOf(o.type);
  let out: Partial<FeatureObject> = sanitizeLifecycle({ ...p });
  delete out.type;
  if (out.variant !== undefined) {
    const v = s.variants?.find((x) => x.id === out.variant);
    if (!v) delete out.variant;
    else {
      const set: Partial<FeatureObject> = { ...v.set };
      // надпись, исправленная вручную, при смене вида сохраняется
      const standard = s.variants?.find((x) => x.id === o.variant)?.set?.sign ?? s.defaults.sign;
      if (set.sign !== undefined && o.sign !== standard) delete set.sign;
      out = { ...set, ...out };
    }
  }
  // у квадратного пятна обе стороны всегда равны
  if (s.square) {
    const side = out.length !== undefined && out.length !== o.length ? out.length : out.width !== undefined && out.width !== o.width ? out.width : out.length ?? out.width;
    if (side !== undefined) { out.length = side; out.width = side; }
  }
  for (const k of NUM_KEYS) {
    const v = out[k];
    if (v === undefined) continue;
    if (!Number.isFinite(v)) { delete out[k]; continue; }
    const [min, max] = limitsOf(o.type, k);
    // при перетаскивании угла нельзя менять то, что у типа зафиксировано
    if ((k === 'length' || k === 'width') && s.shape === 'point' && !s.fields[k] && !(s.square && s.fields.length) && out.variant === undefined) { delete out[k]; continue; }
    out[k] = k === 'tiers' ? Math.round(clamp(v, min, max)) : roundTo(clamp(v, min, max), 3);
  }
  if (out.street !== undefined) out.street = cleanSign(out.street).slice(0, 40);
  if (out.houseNo !== undefined) out.houseNo = cleanSign(out.houseNo).slice(0, 8);
  if (out.banner !== undefined) out.banner = s.banner ? cleanBlankWalls(out.banner.split(',')).join(',') : '';
  if (out.rotation !== undefined) out.rotation = Number.isFinite(out.rotation) ? roundTo(normalizeAngle(out.rotation), 3) : o.rotation;
  if (out.points !== undefined) {
    const pts = cleanPoints(out.points, s.shape);
    if (pts) out.points = pts; else delete out.points;
  }
  if (out.name !== undefined) out.name = out.name.trim().slice(0, 120) || o.name;
  if (out.color !== undefined && out.color !== '' && !isColor(out.color)) delete out.color;
  if (out.sign !== undefined) out.sign = cleanSign(out.sign);
  if (out.adImage !== undefined) out.adImage = cleanAd(out.adImage);
  for (const k of ['adImage2', 'adImage3', 'adImage4'] as const) if (out[k] !== undefined) out[k] = cleanAd(out[k]);
  if (out.adFits !== undefined) out.adFits = cleanFits(out.adFits);
  if (out.welcome !== undefined) out.welcome = cleanSign(out.welcome).slice(0, 40);
  if (out.bye !== undefined) out.bye = cleanSign(out.bye).slice(0, 40);
  if (out.caption !== undefined) out.caption = cleanSign(out.caption).slice(0, 60);
  if (out.menu !== undefined) out.menu = cleanMenu(out.menu);
  if (out.adZoom !== undefined) out.adZoom = clampNum(out.adZoom, 0.2, 5, 1);
  if (out.adX !== undefined) out.adX = clampNum(out.adX, -1.5, 1.5, 0);
  if (out.adY !== undefined) out.adY = clampNum(out.adY, -1.5, 1.5, 0);
  if (out.accent !== undefined && out.accent !== '' && !isColor(out.accent)) delete out.accent;
  if (out.roof !== undefined) out.roof = cleanRoof(o.type, out.roof);
  if (out.blank !== undefined) out.blank = s.walls ? cleanBlankWalls(String(out.blank).split(',')).join(',') : '';
  if (out.curved !== undefined) out.curved = !!out.curved && !!s.canCurve;
  return out;
}

export const MAX_SIGN = 48;
/** Картинка щита: только JPEG в data-URL и не больше ~100 КБ, чтобы город оставался лёгким для рейтинга. */
export const MAX_AD_CHARS = 100_000;
const cleanAd = (v: unknown): string => (typeof v === 'string' && v.length <= MAX_AD_CHARS && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');
const clampNum = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const cleanSign = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX_SIGN) : '');
const cleanRoof = (type: FeatureObject['type'], v: unknown): string => (typeof v === 'string' && specOf(type).roofs?.some((r) => r.id === v) ? v : '');

/** Зерно случайности из идентификатора: у каждого объекта свой рисунок, не меняющийся при правках. */
/** Меню: до 14 строк по 60 знаков, переводы строк сохраняются. */
export function cleanMenu(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\r/g, '').split('\n').map((l) => l.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 14).join('\n');
}

/** Положение картинок 2–4 (приближение, сдвиг по x и по y через «;»). */
export function cleanFits(v: unknown): string {
  return typeof v === 'string' && v.length <= 160 && /^[-0-9.,;]*$/.test(v) ? v : '';
}

export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function createFeature(p: { projectId: string; preset: FeaturePreset; points: Vec2[]; rotation?: number; curved?: boolean; now?: string; id?: string }): FeatureObject {
  const now = p.now ?? new Date().toISOString();
  const s = specOf(p.preset.type);
  const id = p.id ?? crypto.randomUUID();
  return {
    id, projectId: p.projectId, kind: 'feature', type: p.preset.type, variant: p.preset.variant,
    name: p.preset.name.replace(/ \(ряд мачт\)$/, ''),
    points: cleanPoints(p.points, s.shape) ?? dedupePoints(p.points),
    rotation: normalizeAngle(p.rotation ?? 0),
    ...p.preset.params,
    curved: !!s.canCurve && (p.curved ?? p.preset.params.curved),
    seed: seedOf(id),
    ...emptyLifecycle(),
    createdAt: now, updatedAt: now, rev: 0, deletedAt: null,
  };
}

/** Пятно точечного объекта (для ручек поворота и размера); null — у линий и площадей. */
export function featureRect(o: FeatureObject): RectGeom | null {
  return shapeOf(o) === 'point' ? { center: o.points[0], length: o.length, width: o.width, rotation: o.rotation } : null;
}

const axisCache = new WeakMap<FeatureObject, Vec2[]>();
/** Ось или контур с учётом сглаживания (для отрисовки и выбора). */
export function featureAxis(o: FeatureObject): Vec2[] {
  let a = axisCache.get(o);
  if (!a) {
    a = o.curved && o.points.length >= 3 ? smoothPolyline(o.points, shapeOf(o) === 'area', 8) : o.points;
    axisCache.set(o, a);
  }
  return a;
}

/** Половина ширины полосы линейного объекта (вместе с берегом). */
export const featureHalfWidth = (o: FeatureObject): number => o.width / 2 + (o.type === 'river' ? o.beach : 0);

/** Запас вокруг пятна на то, что выступает за него: оттяжки, стрела крана, крона. */
export function featureOverhang(o: FeatureObject): number {
  switch (o.type) {
    case 'guyedMast': case 'radioCenter': return o.height * 0.5;
    case 'towerCrane': return o.length;
    case 'chimney': return o.variant === 'steel' ? o.height * 0.4 : 2;
    case 'powerLine': return o.width / 2 + 3;
    case 'treeRow': return o.height * 0.4;
    case 'lake': return o.beach + 2;
    case 'river': return 2;
    default: return 2;
  }
}

export function featureBounds(o: FeatureObject): Bounds {
  const pad = featureOverhang(o);
  const rect = featureRect(o);
  if (rect) {
    const b = rectBounds(rect);
    return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
  }
  return shapeOf(o) === 'area' ? polygonBounds(featureAxis(o), pad) : polylineBounds(featureAxis(o), featureHalfWidth(o) + pad);
}

export function hitFeature(o: FeatureObject, p: Vec2, tolerance: number): boolean {
  const rect = featureRect(o);
  if (rect) return pointInRect(rect, p, tolerance);
  const axis = featureAxis(o);
  if (shapeOf(o) === 'area') return pointInPolygon(p, axis) || distanceToPolyline(p, axis, true) <= tolerance;
  const half = o.type === 'powerLine' || o.type === 'craneTrestle' ? o.width / 2 : o.type === 'treeRow' ? 2 : featureHalfWidth(o);
  return distanceToPolyline(p, axis) <= Math.max(half, 0.8) + tolerance;
}

export const featureLength = (o: FeatureObject): number => polylineLength(featureAxis(o));
export const featureArea = (o: FeatureObject): number => polygonArea(featureAxis(o));

export function cloneFeature(o: FeatureObject, dx: number, dy: number, now: string, id: string): FeatureObject {
  return { ...o, id, seed: seedOf(id), points: translatePoints(o.points, dx, dy), createdAt: now, updatedAt: now, rev: 0, deletedAt: null };
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);

export function parseFeature(raw: unknown, projectId: string): FeatureObject | null {
  if (!isRec(raw) || raw.kind !== 'feature' || typeof raw.id !== 'string' || raw.id === '' || raw.projectId !== projectId) return null;
  if (!isFeatureType(raw.type)) return null;
  const type = raw.type;
  const s = specOf(type);
  if (!Array.isArray(raw.points)) return null;
  const points = cleanPoints(raw.points.filter((p): p is Vec2 => isRec(p) && typeof p.x === 'number' && typeof p.y === 'number'), s.shape);
  if (!points) return null;
  const variant = s.variants?.find((v) => v.id === raw.variant) ?? s.variants?.[0];
  const base = { ...s.defaults, ...variant?.set };
  const nums = {} as Record<NumKey, number>;
  for (const k of NUM_KEYS) {
    const v = raw[k];
    const [min, max] = limitsOf(type, k);
    nums[k] = typeof v === 'number' && Number.isFinite(v) ? (s.fields[k] ? clamp(v, min, max) : clamp(v, HARD[k][0], HARD[k][1])) : base[k];
  }
  // у машины размеры постоянные
  if (type === 'modelCar') for (const k of ['length', 'width', 'height'] as const) nums[k] = base[k];
  const now = new Date().toISOString();
  return {
    id: raw.id, projectId, kind: 'feature', type, variant: variant?.id ?? '',
    name: str(raw.name, s.name).slice(0, 120) || s.name,
    points,
    rotation: typeof raw.rotation === 'number' && Number.isFinite(raw.rotation) ? normalizeAngle(raw.rotation) : 0,
    ...nums,
    curved: raw.curved === true && !!s.canCurve,
    color: isColor(raw.color) ? raw.color : '',
    sign: typeof raw.sign === 'string' ? cleanSign(raw.sign) : base.sign,
    accent: isColor(raw.accent) ? raw.accent : '',
    signLight: ['backlight', 'neon', 'letters'].includes(raw.signLight as string) ? (raw.signLight as string) : '',
    signLightColor: isColor(raw.signLightColor) ? raw.signLightColor : '',
    street: typeof raw.street === 'string' ? cleanSign(raw.street).slice(0, 40) : base.street,
    houseNo: typeof raw.houseNo === 'string' ? cleanSign(raw.houseNo).slice(0, 8) : base.houseNo,
    plate: s.address && typeof raw.plate === 'string' && ['front', 'back', 'left', 'right', 'none'].includes(raw.plate) ? raw.plate : 'front',
    banner: s.banner && typeof raw.banner === 'string' ? cleanBlankWalls(raw.banner.split(',')).join(',') : '',
    adImage: cleanAd(raw.adImage),
    adImage2: cleanAd(raw.adImage2), adImage3: cleanAd(raw.adImage3), adImage4: cleanAd(raw.adImage4),
    adFits: cleanFits(raw.adFits),
    welcome: typeof raw.welcome === 'string' ? cleanSign(raw.welcome).slice(0, 40) : base.welcome,
    bye: typeof raw.bye === 'string' ? cleanSign(raw.bye).slice(0, 40) : base.bye,
    caption: typeof raw.caption === 'string' ? cleanSign(raw.caption).slice(0, 60) : base.caption,
    menu: typeof raw.menu === 'string' ? cleanMenu(raw.menu) : base.menu,
    adZoom: clampNum(raw.adZoom, 0.2, 5, 1),
    adX: clampNum(raw.adX, -1.5, 1.5, 0),
    adY: clampNum(raw.adY, -1.5, 1.5, 0),
    roof: cleanRoof(type, raw.roof),
    blank: s.walls && typeof raw.blank === 'string' ? cleanBlankWalls(raw.blank.split(',')).join(',') : '',
    seed: typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? raw.seed >>> 0 : seedOf(raw.id),
    ...parseLifecycle(raw),
    createdAt: str(raw.createdAt, now), updatedAt: str(raw.updatedAt, now),
    rev: Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? (raw.rev as number) : 0,
    deletedAt: typeof raw.deletedAt === 'string' ? raw.deletedAt : null,
  };
}
