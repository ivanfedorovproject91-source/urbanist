import type { DistrictType } from '@/types/objects';

export interface AreaPreset {
  id: string;
  name: string;
  kind: 'district' | 'enterprise';
  districtType?: DistrictType;
  note: string;
}

const district = (type: DistrictType, name: string): AreaPreset => ({
  id: `district:${type}`, name, kind: 'district', districtType: type,
  note: 'Обведите территорию многоугольником (не меньше трёх точек). Показатели района считаются по объектам внутри границы.',
});

/** Типы районов из технического задания. Каждый — профиль для рисования границы. */
export const AREA_PRESETS: AreaPreset[] = [
  district('historic', 'Исторический центр'),
  district('old-residential', 'Старый жилой район'),
  district('khrushchev', 'Хрущёвская застройка'),
  district('modern', 'Современный микрорайон'),
  district('industrial', 'Промышленный район'),
  district('factory-zone', 'Заводская зона'),
  district('private', 'Частный сектор'),
  district('suburb', 'Пригород'),
  district('dacha', 'Дачный район'),
  district('transport-hub', 'Транспортный узел'),
  district('warehouse', 'Складская зона'),
  {
    id: 'enterprise:new', name: 'Предприятие (территория)', kind: 'enterprise',
    note: 'Обведите территорию предприятия. Корпуса — здания внутри границы; железнодорожные пути на территории определяются автоматически.',
  },
];

export const getAreaPreset = (id: string | null | undefined): AreaPreset | null => AREA_PRESETS.find((p) => p.id === id) ?? null;
export const isAreaPreset = (id: string | null | undefined): boolean => getAreaPreset(id) !== null;
