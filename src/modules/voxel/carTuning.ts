/** Настройки вождения по моделям (общие для игры, админки и сервера рейтинга). */
export const CAR_DEFAULTS = { vaz2103: { max: 42, reverse: 7, accel: 4.2, brake: 10, grip: 8.5, base: 2.42, steer: 0.68, softness: 1, offSpeed: 0.75, offGrip: 0.65, handGrip: 0.35 } };
export type CarTuning = (typeof CAR_DEFAULTS)['vaz2103'];
/** Подпись, минимум, максимум. */
export const CAR_FIELDS: Record<Exclude<keyof CarTuning, 'base'>, [string, number, number]> = {
  max: ['Максимальная скорость, м/с (42 ≈ 150 км/ч)', 5, 90], reverse: ['Задний ход, м/с', 2, 20], accel: ['Разгон, м/с²', 1, 15], brake: ['Торможение, м/с²', 2, 20],
  grip: ['Сцепление на дороге', 2, 20], steer: ['Угол руля, рад', 0.2, 0.9], softness: ['Мягкость подвески', 0, 3], offSpeed: ['Скорость вне дороги, доля', 0.2, 1],
  offGrip: ['Сцепление вне дороги, доля', 0.1, 1], handGrip: ['Ручник: остаток сцепления (меньше — сильнее занос)', 0.02, 0.6],
};
/** Отбрасывает лишнее и держит значения в пределах. */
export function cleanCars(raw: unknown): Record<string, CarTuning> {
  const out: Record<string, CarTuning> = {};
  for (const [id, base] of Object.entries(CAR_DEFAULTS)) {
    const src = ((raw as Record<string, Record<string, unknown>> | null)?.[id] ?? {}) as Record<string, unknown>;
    const car = { ...base };
    for (const [k, [, min, max]] of Object.entries(CAR_FIELDS)) {
      const v = src[k];
      if (typeof v === 'number' && Number.isFinite(v)) car[k as keyof CarTuning] = Math.max(min, Math.min(max, v));
    }
    out[id] = car;
  }
  return out;
}
