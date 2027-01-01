/**
 * Праздничная подсветка высотных объектов (Останкино, небоскрёбы, сталинские высотки, высокие дома):
 * где стоят огни и какие режимы есть. Всё в метрах и в системе координат объекта; без графики.
 */
import type { BuildingObject, FeatureObject } from '@/types/objects';

export const FX_MODES = [
  { id: 2, name: 'Страбоскопы (яркие вспышки)', color: '#d8ecff' },
  { id: 3, name: 'Бегущие огни', color: '#ffb347' },
  { id: 4, name: 'Радуга', color: '#ffffff' },
  { id: 5, name: 'Пульсация', color: '#ff5a5a' },
  { id: 6, name: 'Авиационные огни (красные)', color: '#ff2a1a' },
] as const;

export const FX_TYPES = new Set(['ostankino', 'moscowCity', 'stalinTower', 'refSeries']);
export const fxDefaultColor = (mode: number): string => FX_MODES.find((m) => m.id === mode)?.color ?? '#ffffff';

export interface Emitter { x: number; y: number; z: number; /** Положение по высоте объекта, 0..1: по нему строятся бегущие огни, радуга и триколор. */ h: number }
export interface FxSettings { mode: number; color: string; speed: number; intensity: number }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Настройки подсветки объекта: у объектов-ориентиров это режим (tiers), цвет (accent), скорость (spacing) и яркость (density). */
export function fxOfFeature(o: FeatureObject): FxSettings | null {
  if (!FX_TYPES.has(o.type) || o.tiers < 2 || o.tiers > 6) return null;
  return { mode: o.tiers, color: o.accent || fxDefaultColor(o.tiers), speed: clamp(o.spacing, 0.3, 4), intensity: clamp(o.density, 0.1, 1) };
}

export function fxOfBuilding(b: BuildingObject): FxSettings | null {
  if (!b.fx || b.fx < 2 || b.fx > 6) return null;
  return { mode: b.fx, color: b.fxColor || fxDefaultColor(b.fx), speed: clamp(b.fxSpeed ?? 1, 0.3, 4), intensity: clamp(b.fxInt ?? 0.7, 0.1, 1) };
}

const ring = (out: Emitter[], z: number, r: number, n: number, top: number): void => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z, h: z / top }); } };

/** Огни на Останкинской башне: кольца на опорах, у конуса, на смотровых площадках, на мачте и на шпиле. */
export function ostankinoEmitters(height: number): Emitter[] {
  const k = height / 540; const out: Emitter[] = [];
  const rings: Array<[number, number, number]> = [[24, 21, 10], [36, 16.5, 10], [63, 9.5, 8], [300, 14, 12], [337, 17, 14], [365, 13, 10], [400, 3.6, 4], [450, 2.4, 3], [500, 1.6, 3]];
  for (const [z, r, n] of rings) ring(out, z * k, r * k, n, height);
  for (const z of [520, 535, 540]) out.push({ x: 0, y: 0, z: z * k, h: z / 540 });
  return out;
}

/** Огни по углам и рёбрам башни: крыша и каждые ~20 м вниз по четырём углам. */
export function cornerEmitters(length: number, width: number, height: number, from = 0.45): Emitter[] {
  const out: Emitter[] = [];
  const hx = length / 2; const hy = width / 2;
  const step = Math.max(14, height / 9);
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    for (let z = height; z >= height * from; z -= step) out.push({ x: sx * (hx + 0.5), y: sy * (hy + 0.5), z: z + (z === height ? 0.5 : 0), h: z / height });
  }
  return out;
}

/**
 * Огни по настоящей геометрии модели: берутся уступы и крыши (уровни, на которых много вершин) и крайние точки каждого уровня
 * по восьми направлениям. Так огни стоят на самой башне, а не рядом с ней. Каждый огонь слегка вынесен наружу и вверх,
 * чтобы не тонуть в стене.
 */
export function emittersFromPositions(buckets: Iterable<ArrayLike<number>>, height: number, maxLevels = 6): Emitter[] {
  const levels = new Map<number, Array<[number, number, number]>>();
  let zMax = 0;
  for (const pos of buckets) {
    for (let i = 0; i + 2 < pos.length; i += 3) {
      const z = pos[i + 2];
      if (z > zMax) zMax = z;
      const key = Math.round(z * 2);
      const list = levels.get(key);
      if (list) list.push([pos[i], pos[i + 1], z]); else levels.set(key, [[pos[i], pos[i + 1], z]]);
    }
  }
  if (zMax < 5) return [];
  const cand = [...levels.entries()].filter(([, v]) => v.length >= 6 && v[0][2] >= zMax * 0.2).sort((a, b) => b[0] - a[0]);
  const chosen: Array<Array<[number, number, number]>> = [];
  for (const [, v] of cand) {
    if (chosen.length >= maxLevels) break;
    if (chosen.some((c) => Math.abs(c[0][2] - v[0][2]) < Math.max(3, zMax * 0.05))) continue;
    chosen.push(v);
  }
  const out: Emitter[] = [];
  for (const v of chosen) {
    let cx = 0; let cy = 0;
    for (const p of v) { cx += p[0]; cy += p[1]; }
    cx /= v.length; cy /= v.length;
    const z = v[0][2];
    const picked: Emitter[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2; const dx = Math.cos(a); const dy = Math.sin(a);
      let best = v[0]; let bd = -Infinity;
      for (const p of v) { const d = (p[0] - cx) * dx + (p[1] - cy) * dy; if (d > bd) { bd = d; best = p; } }
      const len = Math.hypot(best[0] - cx, best[1] - cy) || 1;
      const e: Emitter = { x: best[0] + ((best[0] - cx) / len) * 0.5, y: best[1] + ((best[1] - cy) / len) * 0.5, z: z + 0.5, h: Math.min(1, z / Math.max(1, height)) };
      if (!picked.some((q) => Math.hypot(q.x - e.x, q.y - e.y) < 1.2)) picked.push(e);
    }
    out.push(...picked);
  }
  return out.slice(0, 48);
}

/** Огни здания-прямоугольника: по углам крыши (с небольшим выносом) и по рёбрам вниз. */
/** Дом-книга: много огней, каждый на поверхности стены крыла (спереди, сзади) и на торцах. */
export function bookEmitters(length: number, width: number, height: number): Emitter[] {
  const out: Emitter[] = [];
  const a = (17 * Math.PI) / 180, half = length * 0.35, d = Math.min(16, width * 0.45);
  for (const k of [-1, 1]) {
    const cx = (k * half * Math.cos(a)) / 2, cy = width * 0.2 - (half * Math.sin(a)) / 2;
    const put = (u: number, v: number, z: number): void => {
      const t = -k * a;
      out.push({ x: cx + u * Math.cos(t) - v * Math.sin(t), y: cy + u * Math.sin(t) + v * Math.cos(t), z, h: z / height });
    };
    for (let j = 0; j < 5; j++) {
      const z = 13 + ((height - 14) * j) / 4;
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) put(half * (-0.4 + 0.2 * i), s * (d / 2 + 0.45), z);
      put(k * (half / 2 + 0.6), 0, z);
    }
  }
  return out;
}

export function emittersOfFeature(o: FeatureObject): Emitter[] {
  return cornerEmitters(o.length * 0.9, o.width * 0.9, o.height);
}

export function emittersOfBuilding(b: BuildingObject): Emitter[] {
  return cornerEmitters(b.length, b.width, b.floors * b.floorHeight, 0.6);
}
