/** Адресные таблички обычных жилых домов: значения по умолчанию и положение таблички на стене. */
import type { BuildingObject } from '@/types/objects';

export const DEFAULT_STREET = 'ул. Центральная';
export const PLATE_SIDES = ['front', 'back', 'left', 'right', 'none'] as const;

/** Номер дома по умолчанию (1–120) из идентификатора: у соседних домов разный, у одного и того же — всегда один. */
export function defaultHouseNo(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 120) + 1;
}

export interface PlateSpot { x: number; y: number; z: number; /** Угол плоскости (рад): лицо смотрит наружу стены. */ angle: number; street: string; no: string }

/** Где на доме висит табличка (у угла выбранной стены), или null, если «без таблички» или дом не жилой. */
export function plateSpot(b: BuildingObject): PlateSpot | null {
  if (b.category !== 'residential') return null;
  const side = (b.plate ?? 'front') as (typeof PLATE_SIDES)[number];
  if (side === 'none') return null;
  const th = (b.rotation * Math.PI) / 180;
  const c = Math.cos(th); const s = Math.sin(th);
  const hl = b.length / 2; const hw = b.width / 2;
  // локальная точка у угла стены и направление наружу
  const table: Record<'front' | 'back' | 'left' | 'right', { lx: number; ly: number; a: number }> = { front: { lx: -hl + 1.1, ly: -hw, a: 0 }, back: { lx: hl - 1.1, ly: hw, a: Math.PI }, left: { lx: -hl, ly: hw - 1.1, a: -Math.PI / 2 }, right: { lx: hl, ly: -hw + 1.1, a: Math.PI / 2 } };
  const spec = table[side];
  const out = { x: Math.sin(spec.a), y: -Math.cos(spec.a) }; // направление наружу в локальных осях
  const px = spec.lx + out.x * 0.04; const py = spec.ly + out.y * 0.04;
  const z = Math.min(2.7, Math.max(1.2, b.floors * b.floorHeight - 1.2));
  return { x: b.center.x + px * c - py * s, y: b.center.y + px * s + py * c, z, angle: th + spec.a, street: b.street || DEFAULT_STREET, no: b.houseNo || String(defaultHouseNo(b.id)) };
}
