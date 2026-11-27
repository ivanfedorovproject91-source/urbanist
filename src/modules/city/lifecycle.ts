import type { Lifecycle } from '@/types/objects';

export const YEAR_MIN = 1000;
export const YEAR_MAX = 2200;
const HISTORY_MAX = 5000;

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const year = (v: unknown): number | null => (fin(v) ? Math.min(YEAR_MAX, Math.max(YEAR_MIN, Math.round(v))) : null);

/** Приводит поля жизненного цикла в изменении к допустимым значениям (присутствующие ключи). */
export function sanitizeLifecycle<T extends Partial<Lifecycle>>(p: T): T {
  const out: T = { ...p };
  for (const k of ['yearBuilt', 'yearReconstructed', 'yearClosed', 'yearDemolished'] as const) {
    if (out[k] !== undefined) (out as Partial<Lifecycle>)[k] = year(out[k]);
  }
  if (out.history !== undefined) out.history = String(out.history).slice(0, HISTORY_MAX);
  return out;
}

/** Поля жизненного цикла из записи хранилища (отсутствующие — значения по умолчанию). */
export function parseLifecycle(raw: Record<string, unknown>): Lifecycle {
  return {
    yearBuilt: year(raw.yearBuilt),
    yearReconstructed: year(raw.yearReconstructed),
    yearClosed: year(raw.yearClosed),
    yearDemolished: year(raw.yearDemolished),
    history: typeof raw.history === 'string' ? raw.history.slice(0, HISTORY_MAX) : '',
  };
}

export const emptyLifecycle = (yearBuilt: number | null = null): Lifecycle => ({
  yearBuilt, yearReconstructed: null, yearClosed: null, yearDemolished: null, history: '',
});

/** Существует ли объект в указанном году: уже построен и ещё не снесён (год сноса — первый год без объекта). */
export function existsAtYear(o: Pick<Lifecycle, 'yearBuilt' | 'yearDemolished'>, y: number): boolean {
  if (o.yearBuilt !== null && y < o.yearBuilt) return false;
  if (o.yearDemolished !== null && y >= o.yearDemolished) return false;
  return true;
}

export type LifeStatus = 'planned' | 'active' | 'closed' | 'demolished';

export function statusAtYear(o: Lifecycle, y: number): LifeStatus {
  if (o.yearBuilt !== null && y < o.yearBuilt) return 'planned';
  if (o.yearDemolished !== null && y >= o.yearDemolished) return 'demolished';
  if (o.yearClosed !== null && y >= o.yearClosed) return 'closed';
  return 'active';
}
