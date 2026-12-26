import { describe, expect, it } from 'vitest';
import { scoreCity } from '@/modules/rating/score';
import { parseObject } from '@/modules/city/objects';
import type { CityObject } from '@/types/objects';

const house = (i: number, floors: number): CityObject => parseObject({ id: `b${floors}-${i}`, projectId: 'p', kind: 'building', category: 'residential', center: { x: (i % 10) * 90, y: Math.floor(i / 10) * 90 }, length: 50, width: 50, floors, floorHeight: 3 }, 'p')!;

describe('рейтинг против спама', () => {
  it('сотня одинаковых небоскрёбов даёт меньше, чем втрое от десяти', () => {
    const few = scoreCity(Array.from({ length: 10 }, (_, i) => house(i, 60)));
    const spam = scoreCity(Array.from({ length: 100 }, (_, i) => house(i, 60)));
    expect(spam.score).toBeLessThan(few.score * 3);
  });
});
