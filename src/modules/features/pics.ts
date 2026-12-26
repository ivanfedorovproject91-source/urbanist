/** Картинки игрока на объекте: у щита и домов — одна, у палатки с шаурмой — четыре (торцы, задняя стенка, нижние панели). */
import type { FeatureObject } from '@/types/objects';

export const PIC_KEYS = ['adImage', 'adImage2', 'adImage3', 'adImage4'] as const;
export type PicKey = (typeof PIC_KEYS)[number];
export type Fit = [number, number, number];

const num = (v: string | undefined, d: number): number => { const n = Number(v); return Number.isFinite(n) ? n : d; };

/** Приближение и сдвиги картинки номер slot (0–3): у первой — отдельные поля, у остальных — строка «z,x,y;z,x,y;z,x,y». */
export function fitOf(o: Pick<FeatureObject, 'adZoom' | 'adX' | 'adY' | 'adFits'>, slot: number): Fit {
  if (slot === 0) return [o.adZoom, o.adX, o.adY];
  const part = (o.adFits || '').split(';')[slot - 1]?.split(',') ?? [];
  return [Math.min(5, Math.max(0.2, num(part[0], 1))), Math.min(1.5, Math.max(-1.5, num(part[1], 0))), Math.min(1.5, Math.max(-1.5, num(part[2], 0)))];
}

/** Патч объекта для новых приближения и сдвигов картинки номер slot. */
export function fitPatch(o: Pick<FeatureObject, 'adFits'>, slot: number, fit: Fit): Partial<FeatureObject> {
  if (slot === 0) return { adZoom: fit[0], adX: fit[1], adY: fit[2] };
  const parts = (o.adFits || '').split(';');
  while (parts.length < 3) parts.push('');
  parts[slot - 1] = fit.map((v) => Math.round(v * 100) / 100).join(',');
  return { adFits: parts.join(';') };
}

export const imageOf = (o: FeatureObject, slot: number): string => o[PIC_KEYS[slot]];
