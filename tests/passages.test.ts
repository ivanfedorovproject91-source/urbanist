import { expect, it } from 'vitest';
import { withPassages } from '@/modules/voxel/city';

it('через дом-корабль и дом с аркой можно пройти понизу', () => {
  for (const variant of ['ship', 'arch']) {
    const parts = withPassages({ kind: 'feature', type: 'refSeries', variant, height: 48 } as never, { center: { x: 0, y: 0 }, length: 120, width: 18, rotation: 0, height: 48, name: 'д' });
    expect(parts.some((p) => (p.bottom ?? 0) > 2)).toBe(true);
    expect(parts.reduce((n, p) => n + p.length, 0)).toBeCloseTo(120);
  }
});
