import { describe, expect, it } from 'vitest';
import { houseRepeats } from '@/modules/models';
import { FEATURE_PRESETS } from '@/modules/features/catalog';

describe('3D-модели домов и машины', () => {
  it('есть в библиотеке в своих разделах', () => {
    const tabs = FEATURE_PRESETS.filter((p) => p.type === 'modelHouse' || p.type === 'modelCar').map((p) => p.tab);
    expect(tabs).toEqual(['residential', 'transport']);
  });
  it('размеры меняют число этажей и секций', () => {
    expect(houseRepeats('panel70', [70.5, 15, 16])).toEqual([3, 1, 4]); // 5 подъездов
    expect(houseRepeats('panel70', [84.3, 15, 18.5])).toEqual([4, 1, 5]);
  });
});
