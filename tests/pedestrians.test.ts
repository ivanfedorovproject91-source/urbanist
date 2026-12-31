import { describe, expect, it } from 'vitest';
import { buildWalkGraph } from '@/modules/life/walkGraph';
import { spawnWalker, stepWalker } from '@/modules/life/walkers';
import { parseObject } from '@/modules/city/objects';
import type { CityObject } from '@/types/objects';

const road = parseObject({ kind: 'road', id: 'r', projectId: 'p', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], sidewalk: 2 }, 'p') as CityObject;
const house = parseObject({ kind: 'building', id: 'b', projectId: 'p', center: { x: 50, y: 5 }, length: 10, width: 8 }, 'p') as CityObject;

describe('пешеходы', () => {
  const g = buildWalkGraph([road, house], { x: 50, y: 0 }, 400);

  it('строит тротуары и не заходит в здания', () => {
    expect(g.nodes.length).toBeGreaterThan(40);
    expect(g.nodes.every((n) => Math.abs(n.y) > 3)).toBe(true);
    expect(g.nodes.some((n) => Math.abs(n.x - 50) < 5 && n.y > 1 && n.y < 9)).toBe(false);
  });

  it('пешеход ходит по сети и остаётся на свободном месте', () => {
    const w = spawnWalker(g, 0);
    let walked = 0;
    for (let i = 0; i < 3000; i++) {
      const x = w.x, y = w.y;
      stepWalker(g, w, [w], 0.05);
      walked += Math.hypot(w.x - x, w.y - y);
      expect(Number.isFinite(w.x + w.y)).toBe(true);
      expect(Math.abs(w.x - 50) < 4.5 && w.y > 1.5 && w.y < 8.5).toBe(false);
    }
    expect(walked).toBeGreaterThan(20);
  });

  it('вокруг жилого дома есть дворовые дорожки, и житель двора с них не уходит', () => {
    const yard = g.nodes.findIndex((n) => n.yard && n.next.some((j) => g.nodes[j].yard));
    expect(yard).toBeGreaterThanOrEqual(0);
    const w = spawnWalker(g, yard);
    for (let i = 0; i < 1500; i++) { stepWalker(g, w, [w], 0.05); expect(g.nodes[w.to].yard).toBe(true); }
  });

  it('в пустом городе путей нет', () => {
    expect(buildWalkGraph([], { x: 0, y: 0 }, 400).nodes).toHaveLength(0);
  });
});
