import { describe, expect, it } from 'vitest';
import { gridLines, gridSpec, niceLength } from '@/engine/grid/grid';

describe('grid', () => {
  it('шаг — степень десяти, не плотнее 10 пкс', () => {
    expect(gridSpec(1)).toEqual({ minor: 10, major: 100 });
    expect(gridSpec(100)).toEqual({ minor: 1, major: 10 });
    for (const z of [0.005, 0.02, 0.3, 1, 7, 100]) {
      const g = gridSpec(z);
      expect(g.minor * z).toBeGreaterThanOrEqual(10);
      expect(g.major).toBe(g.minor * 10);
    }
  });

  it('линии кратны шагу и лежат в диапазоне', () => {
    expect(gridLines(-25, 31, 10)).toEqual([-20, -10, 0, 10, 20, 30]);
    expect(gridLines(0.5, 0.9, 1)).toEqual([]);
  });

  it('масштабная линейка: 1/2/5 × 10^n и не длиннее лимита', () => {
    for (const z of [0.01, 0.07, 0.5, 1, 3.3, 40]) {
      const { meters, px } = niceLength(z, 140);
      expect(px).toBeLessThanOrEqual(140 + 1e-9);
      expect(px).toBeGreaterThan(140 / 10);
      const mant = meters / Math.pow(10, Math.floor(Math.log10(meters)));
      expect([1, 2, 5]).toContain(Math.round(mant));
    }
    expect(niceLength(1, 140).meters).toBe(100);
  });
});
