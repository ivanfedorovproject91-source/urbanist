/**
 * Логика светофорных объектов: расположение голов на столбах и фазы сигналов.
 * Работа по российским правилам: зелёный → мигающий зелёный (3 с) → жёлтый (3 с) → красный;
 * перед зелёным на 2 с загорается красный с жёлтым. Фазы двух дорог сдвинуты на полцикла, поэтому
 * пока на одной дороге зелёный, на другой красный. Для пешеходов горит зелёный, когда у машин «их» дороги красный.
 */
import type { FeatureObject } from '@/types/objects';

export type CarState = 'green' | 'greenBlink' | 'yellow' | 'redYellow' | 'red' | 'yellowBlink' | 'off';
export type PedState = 'walk' | 'walkBlink' | 'stop' | 'off';
export interface Head { x: number; y: number; face: number; kind: 'car' | 'ped'; /** Дорога, которую обслуживает столб: 0 — по оси X, 1 — по оси Y. */ axis: 0 | 1 }

export const BLINK_S = 3; export const YELLOW_S = 3; export const CLEAR_S = 2;
export const trafficMode = (o: Pick<FeatureObject, 'tiers'>): 1 | 2 | 3 => (o.tiers === 2 ? 2 : o.tiers === 3 ? 3 : 1);
export const cycleLength = (green: number): number => 2 * (green + BLINK_S + YELLOW_S + CLEAR_S);

/** Состояние сигнала для машин дороги axis в момент t (секунды). */
export function carState(o: Pick<FeatureObject, 'spacing' | 'beach' | 'tiers'>, axis: 0 | 1, t: number): CarState {
  const mode = trafficMode(o);
  if (mode === 3) return 'off';
  if (mode === 2) return Math.floor(t) % 2 === 0 ? 'yellowBlink' : 'off';
  const G = Math.max(5, o.spacing); const T = cycleLength(G);
  const u = (((t + o.beach - (axis * T) / 2) % T) + T) % T;
  if (u < G) return 'green';
  if (u < G + BLINK_S) return Math.floor(t * 2) % 2 === 0 ? 'green' : 'greenBlink';
  if (u < G + BLINK_S + YELLOW_S) return 'yellow';
  if (u >= T - CLEAR_S) return 'redYellow';
  return 'red';
}

/** Сигнал пешеходам, пересекающим дорогу axis: можно идти, пока у машин встречной дороги горит зелёный. */
export function pedState(o: Pick<FeatureObject, 'spacing' | 'beach' | 'tiers'>, axis: 0 | 1, t: number): PedState {
  if (trafficMode(o) !== 1) return 'off';
  const other: 0 | 1 = axis === 0 ? 1 : 0;
  const c = carState(o, other, t);
  if (c !== 'green') return 'stop';
  // в конце зелёной фазы встречной дороги зелёный человечек мигает: пешеходам пора заканчивать переход
  const G = Math.max(5, o.spacing); const T = cycleLength(G);
  const u = (((t + o.beach - (other * T) / 2) % T) + T) % T;
  return u >= G ? (Math.floor(t * 2) % 2 === 0 ? 'walk' : 'walkBlink') : 'walk';
}

export const isLit = {
  car: (s: CarState): { r: boolean; y: boolean; g: boolean } => ({
    r: s === 'red' || s === 'redYellow',
    y: s === 'yellow' || s === 'redYellow' || s === 'yellowBlink',
    g: s === 'green',
  }),
};

/** Расстановка голов: у перекрёстка — по углам, у одиночного — один столб, у пешеходного — два на разных сторонах дороги. */
export function trafficHeads(o: Pick<FeatureObject, 'variant' | 'length' | 'width'>): Head[] {
  const hx = o.length / 2; const hy = o.width / 2;
  if (o.variant === 'single') return [{ x: 0, y: 0, face: Math.PI, kind: 'car', axis: 0 }];
  if (o.variant === 'ped') return [
    { x: 0, y: -hx, face: Math.PI / 2, kind: 'ped', axis: 0 },
    { x: 0, y: hx, face: -Math.PI / 2, kind: 'ped', axis: 0 },
  ];
  return [
    { x: -hx, y: -hy, face: Math.PI, kind: 'car', axis: 0 }, { x: -hx, y: -hy, face: Math.PI / 2, kind: 'ped', axis: 0 },
    { x: hx, y: hy, face: 0, kind: 'car', axis: 0 }, { x: hx, y: hy, face: -Math.PI / 2, kind: 'ped', axis: 0 },
    { x: hx, y: -hy, face: -Math.PI / 2, kind: 'car', axis: 1 }, { x: hx, y: -hy, face: Math.PI, kind: 'ped', axis: 1 },
    { x: -hx, y: hy, face: Math.PI / 2, kind: 'car', axis: 1 }, { x: -hx, y: hy, face: 0, kind: 'ped', axis: 1 },
  ];
}
