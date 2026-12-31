/** «Жизнь города»: настройки пешеходов. Хранятся на устройстве и не входят в сохранения городов. */
import { create } from 'zustand';

export const PEDESTRIAN_COUNTS = [5, 10, 20, 30, 50] as const;
/** Предел для телефонов и планшетов. */
export const MOBILE_MAX = 30;
export const isMobile = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

export const INTENSITY: Array<[number, string]> = [[0.6, 'Спокойно'], [1.5, 'Обычно'], [3, 'Час пик']];

const KEY = 'urbanist.life';
interface Life { pedestrians: boolean; count: number; traffic: boolean; carCount: number; intensity: number }

function load(): Life {
  const def = { traffic: false, carCount: 20, intensity: 1.5, pedestrians: true, count: isMobile() ? 5 : 10 };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return {
      traffic: raw?.traffic === true,
      carCount: (PEDESTRIAN_COUNTS as readonly number[]).includes(raw?.carCount) ? raw.carCount : def.carCount,
      intensity: INTENSITY.some(([v]) => v === raw?.intensity) ? raw.intensity : 1.5,
      pedestrians: typeof raw?.pedestrians === 'boolean' ? raw.pedestrians : def.pedestrians,
      count: (PEDESTRIAN_COUNTS as readonly number[]).includes(raw?.count) ? raw.count : def.count,
    };
  } catch { return def; }
}

export const useLifeStore = create<Life & { set: (p: Partial<Life>) => void }>()((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    const { pedestrians, count, traffic, carCount, intensity } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ pedestrians, count, traffic, carCount, intensity })); } catch { /* не критично */ }
  },
}));
