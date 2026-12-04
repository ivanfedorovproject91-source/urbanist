import { describe, expect, it } from 'vitest';
import { dugaLayout } from '@/engine/rendering3d/features/duga';
import { FEATURE_SPECS } from '@/modules/features/catalog';

describe('Дуга', () => {
  it('число колонн растёт с длиной, второе полотно ниже первого', () => {
    const a = dugaLayout({ length: 300, width: 100, height: 100, tiers: 1 });
    const b = dugaLayout({ length: 900, width: 100, height: 100, tiers: 1 });
    expect(b.arrays[0].masts.length).toBeGreaterThan(a.arrays[0].masts.length);
    const two = dugaLayout({ length: 700, width: 150, height: 150, tiers: 2 });
    expect(two.arrays).toHaveLength(2);
    expect(two.arrays[1].h).toBeLessThan(two.arrays[0].h);
  });
});

describe('каталог: избы, участки, Дуга', () => {
  it('типы зарегистрированы', () => {
    for (const t of ['izba', 'dachaPlot', 'duga']) expect(FEATURE_SPECS[t as keyof typeof FEATURE_SPECS]).toBeTruthy();
  });
});
