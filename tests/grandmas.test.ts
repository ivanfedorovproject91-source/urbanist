import { describe, expect, it } from 'vitest';
import { lifePace, placeGrandmas } from '@/modules/life/grandmas';
import { parseObject } from '@/modules/city/objects';
import type { CityObject } from '@/types/objects';

const houses = Array.from({ length: 12 }, (_, i) => parseObject({ kind: 'building', id: `h${i}`, projectId: 'p', category: 'residential', center: { x: 0, y: i * 40 }, length: 64, width: 12, floors: 5, entrances: 4 }, 'p') as CityObject);

describe('бабушки', () => {
  it('сидят у части подъездов, одинаково при каждом открытии, не больше предела', () => {
    const a = placeGrandmas(houses, { x: 0, y: 0 }, 12, () => true);
    expect(a.benches.length).toBeGreaterThan(0);
    expect(a.benches.length).toBeLessThan(48);
    expect(a.seats.length).toBeLessThanOrEqual(12);
    expect(placeGrandmas(houses, { x: 0, y: 0 }, 12, () => true)).toEqual(a);
  });
  it('темп следует ходу времени', () => {
    expect([0.02, 0.05, 0.12].map((speed) => lifePace({ on: true, auto: true, speed }))).toEqual([0.6, 1, 2.5]);
    expect(lifePace({ on: true, auto: false, speed: 0.12 })).toBe(1);
  });
});
