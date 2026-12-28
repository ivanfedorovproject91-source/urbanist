/** Вид модели на плане и пока она загружается в 3D: простой объём по её размерам. */
import type { FeatureObject } from '@/types/objects';
import type { Pen } from './kit';

export function modelBox(p: Pen, o: FeatureObject): void {
  const car = o.type === 'modelCar';
  const color = o.color ? parseInt(o.color.slice(1), 16) : car ? 0x00a0d5 : o.variant === 'brick9' ? 0x8a5348 : 0xb9bab2;
  p.box(0, 0, 0, o.length, o.width, o.height * 0.96, color);
  p.box(0, 0, o.height * 0.96, o.length * (car ? 0.5 : 0.98), o.width * (car ? 0.9 : 0.96), o.height * 0.04, car ? 0x2a3340 : 0x66676a);
}
