import { expect, it } from 'vitest';
import { FEATURE_PRESETS } from '@/modules/features/catalog';
import { scoreCity } from '@/modules/rating/score';

it('дома «Флагман», корабль и книга приносят баллы', () => {
  for (const id of ['ft:modelHouse:panel70', 'ft:refSeries:ship', 'ft:refSeries:book']) {
    const p = FEATURE_PRESETS.find((x) => x.id === id)!;
    const o = { ...p.params, id, kind: 'feature', type: p.type, variant: p.variant, points: [{ x: 0, y: 0 }], rotation: 0, deletedAt: null, yearDemolished: null };
    const r = scoreCity([o as never]);
    expect(r.metrics.buildings).toBe(1);
    expect(r.score).toBeGreaterThan(50);
  }
});
