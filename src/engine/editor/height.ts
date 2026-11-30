import { roundTo } from '@/engine/geometry/rect';
import { LIMITS, totalHeight } from '@/modules/buildings/building';
import { specOf } from '@/modules/features/catalog';
import type { CityObject, ObjectPatch } from '@/types/objects';

/**
 * Изменение высоты стрелкой в 3D. Меняются параметры модели, а не масштаб сетки:
 * у здания и торгового центра добавляются этажи, у остальных объектов меняется их высота.
 */
export interface HeightControl {
  /** floors — шагами по этажу; meters — шагами по высоте. */
  kind: 'floors' | 'meters';
  /** Высота объекта над землёй, м (где стоит стрелка). */
  top: number;
  /** На сколько метров меняет высоту один шаг. */
  unit: number;
  label: string;
  /** Изменение на units шагов относительно этого состояния объекта. */
  patch: (units: number) => ObjectPatch;
}

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
const num = (v: number): string => String(roundTo(v, 1)).replace('.', ',');

export function heightControl(o: CityObject): HeightControl | null {
  if (o.kind === 'building') {
    const top = totalHeight(o);
    return {
      kind: 'floors', top, unit: o.floorHeight,
      label: `${o.floors} эт. · ${num(top)} м`,
      patch: (n) => ({ floors: clamp(o.floors + n, LIMITS.floorsMin, LIMITS.floorsMax) }),
    };
  }
  if (o.kind !== 'feature') return null;
  const { fields } = specOf(o.type);
  // у карьера «высота» — глубина ямы: стрелка вверх означала бы обратное
  if (!fields.height || o.type === 'quarry') return null;
  const [hMin, hMax] = [fields.height.min, fields.height.max];

  if (fields.tiers?.label === 'Этажей') {
    const perFloor = o.height / o.tiers;
    // этажи не выходят за пределы ни по числу, ни по общей высоте, чтобы этаж не сплющивался
    const lo = Math.max(fields.tiers.min, Math.ceil(hMin / perFloor - 1e-6));
    const hi = Math.max(lo, Math.min(fields.tiers.max, Math.floor(hMax / perFloor + 1e-6)));
    return {
      kind: 'floors', top: o.height, unit: perFloor,
      label: `${o.tiers} эт. · ${num(o.height)} м`,
      patch: (n) => {
        if (n === 0) return { tiers: o.tiers, height: o.height };
        const tiers = clamp(o.tiers + n, Math.min(lo, o.tiers), Math.max(hi, o.tiers));
        return { tiers, height: clamp(roundTo(perFloor * tiers, 3), hMin, hMax) };
      },
    };
  }

  const unit = o.height <= 3 ? 0.1 : o.height <= 20 ? 0.5 : 1;
  return {
    kind: 'meters', top: o.height, unit,
    label: `${num(o.height)} м`,
    patch: (n) => ({ height: n === 0 ? o.height : clamp(roundTo(o.height + n * unit, 3), hMin, hMax) }),
  };
}

/** Наименьший ход пальца на один шаг, пкс: этажи не должны мелькать от случайного дрожания. */
const MIN_PX_PER_FLOOR = 14;
const MIN_PX_PER_STEP = 3;

/**
 * Сколько пикселей по вертикали соответствует одному шагу.
 * pxPerMeter — видимая на экране длина вертикального метра у верха объекта;
 * при взгляде сверху она стремится к нулю, поэтому ограничена снизу.
 */
export function pixelsPerUnit(c: Pick<HeightControl, 'kind' | 'unit'>, pxPerMeter: number, zoom: number): number {
  const perMeter = Math.max(pxPerMeter, zoom * 0.35, 0.5);
  return Math.max(perMeter * c.unit, c.kind === 'floors' ? MIN_PX_PER_FLOOR : MIN_PX_PER_STEP);
}
