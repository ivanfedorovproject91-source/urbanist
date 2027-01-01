/** Дома по референсам. Фасад смотрит в −Y. */
import type { FeatureObject } from '@/types/objects';
import { bookHouse } from './bookHouse';
import type { Pen } from './kit';
import { shipHouse } from './shipHouse';

export function refSeries(p: Pen, o: FeatureObject): void {
  if (o.variant === 'book') bookHouse(p, o);
  else shipHouse(p, o);
}
