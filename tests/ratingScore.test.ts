import { describe, expect, it } from 'vitest';
import { getRoadPreset } from '@/modules/library/linearPresets';
import { createRoad } from '@/modules/linear/linear';
import { getFeaturePreset } from '@/modules/features/catalog';
import { createFeature } from '@/modules/features/feature';
import { RANKS, rankOf, scoreCity } from '@/modules/rating/score';
import { house, row } from './helpers/cityFixtures';

const road = (id: string, km: number, y = 100) =>
  createRoad({ projectId: 'p1', preset: getRoadPreset('road:street2')!, points: [{ x: 0, y }, { x: km * 1000, y }], id });

describe('баллы города', () => {
  it('пустой город — ноль', () => {
    expect(scoreCity([]).score).toBe(0);
  });

  it('больше и выше — больше баллов', () => {
    const small = scoreCity(row(5));
    const big = scoreCity(row(20));
    const tall = scoreCity(row(20).map((b) => ({ ...b, floors: 16 })));
    expect(big.score).toBeGreaterThan(small.score * 3);
    expect(tall.score).toBeGreaterThan(big.score);
    expect(big.metrics.population).toBeGreaterThan(0);
  });

  it('здания друг в друге не прибавляют объём', () => {
    const one = scoreCity([house('a', 0)]);
    const stack = scoreCity(Array.from({ length: 50 }, (_, i) => house(`s${i}`, 0)));
    expect(stack.score).toBe(one.score);
    expect(stack.metrics.buildings).toBe(1);
  });

  it('накрутка размерами ограничена', () => {
    const huge = scoreCity([{ ...house('a', 0), length: 2000, width: 2000, floors: 200, floorHeight: 10 }]);
    expect(huge.metrics.volume).toBe(20_000 * 600);
  });

  it('население не зависит от числа жителей, заданного вручную', () => {
    expect(scoreCity([{ ...house('a', 0), residents: 100_000 }]).metrics.population).toBe(scoreCity([house('a', 0)]).metrics.population);
  });

  it('длинная дорога без зданий упирается в потолок, одинаковые дороги считаются один раз', () => {
    const long = scoreCity([road('r1', 100)]);
    expect(long.parts.roads).toBe(40);
    expect(long.capped).toContain('roads');
    expect(scoreCity([road('r1', 1), road('r2', 1)]).parts.roads).toBe(scoreCity([road('r1', 1)]).parts.roads);
  });

  it('деревья без зданий ограничены запасом', () => {
    const preset = getFeaturePreset('ft:tree:birch') ?? getFeaturePreset('ft:tree:linden')!;
    const trees = Array.from({ length: 1000 }, (_, i) => createFeature({ projectId: 'p1', preset, points: [{ x: i * 10, y: 500 }], id: `t${i}` }));
    const s = scoreCity(trees);
    expect(s.parts.green).toBe(100);
    expect(s.capped).toContain('green');
  });

  it('гармония даёт бонус за достижения', () => {
    const s = scoreCity([...row(10), road('r', 2)]);
    expect(s.achievements.filter((a) => a.done).map((a) => a.id)).toEqual(['housing', 'transport']);
    expect(s.parts.bonus).toBeGreaterThan(0);
  });

  it('снесённые здания не считаются, порядок записей не влияет', () => {
    const objects = row(8);
    expect(scoreCity([...objects].reverse(), 2026).score).toBe(scoreCity(objects, 2026).score);
    expect(scoreCity(objects.map((b) => ({ ...b, yearDemolished: 2000 })), 2026).score).toBe(0);
  });

  it('звания растут по порогам', () => {
    expect(rankOf(0).rank).toBe(RANKS[0]);
    expect(rankOf(300).rank.name).toBe('Деревня');
    expect(rankOf(10_000_000).next).toBeNull();
    expect(rankOf(900).progress).toBeCloseTo(0.5);
  });
});
