import { getTemplate } from '@/modules/library/templates';
import type { BuildingMaterial, BuildingObject } from '@/types/objects';

/**
 * Архитектурный тип здания и его раскладка. Чистая логика без графики: 2D и 3D строят внешний вид
 * из этих правил и параметров самого здания. Ничего не растягивается: при изменении длины, ширины
 * или этажности меняется число осей окон, этажей, подъездов и балконов.
 */
export const FACADE_STYLES = [
  // жилые
  'khrushchev-brick', 'khrushchev-panel', 'brick-five', 'brick-nine', 'brick-tower', 'panel-low', 'panel-high', 'brezhnev', 'stalin', 'stalin-portico', 'modern', 'tower', 'skyscraper', 'house',
  // общественные
  'school', 'hospital', 'civic', 'palace', 'palace-empire', 'cinema', 'mall', 'sports', 'fire',
  // промышленные
  'factory', 'workshop', 'warehouse', 'logistics', 'hangar', 'chp', 'boiler', 'substation', 'chimney', 'tank',
  // транспортные
  'station', 'bus-station', 'depot', 'bus-stop', 'platform',
] as const;
export type FacadeStyle = (typeof FACADE_STYLES)[number];

export const FACADE_STYLE_NAMES: Record<FacadeStyle, string> = {
  'khrushchev-brick': 'Хрущёвка кирпичная (скатная крыша)',
  'khrushchev-panel': 'Хрущёвка панельная',
  'brick-five': 'Кирпичная пятиэтажка с поясами',
  'brick-nine': 'Кирпичная девятиэтажка',
  'brick-tower': 'Современная кирпичная многоэтажка',
  'panel-low': 'Панельный дом малоэтажный',
  'panel-high': 'Многоэтажная «панелька»',
  brezhnev: 'Брежневка с лоджиями',
  stalin: 'Сталинский кирпичный дом',
  'stalin-portico': 'Сталинка с колонным портиком',
  modern: 'Современный жилой дом',
  tower: 'Высотка',
  skyscraper: 'Небоскрёб (стекло)',
  house: 'Простой малоэтажный дом',
  school: 'Школа / детский сад',
  hospital: 'Больница / поликлиника',
  civic: 'Административное здание',
  palace: 'Дом культуры (колонны)',
  'palace-empire': 'Дворец культуры (сталинский ампир)',
  cinema: 'Кинотеатр',
  mall: 'Торговый центр',
  sports: 'Спортивный комплекс',
  fire: 'Пожарное депо',
  factory: 'Заводской корпус',
  workshop: 'Производственный цех',
  warehouse: 'Склад',
  logistics: 'Логистический комплекс',
  hangar: 'Ангар',
  chp: 'ТЭЦ',
  boiler: 'Котельная',
  substation: 'Трансформаторная подстанция',
  chimney: 'Заводская труба',
  tank: 'Резервуар',
  station: 'Вокзал',
  'bus-station': 'Автовокзал',
  depot: 'Депо',
  'bus-stop': 'Автобусная остановка',
  platform: 'Платформа',
};

export const isFacadeStyle = (v: unknown): v is FacadeStyle => typeof v === 'string' && (FACADE_STYLES as readonly string[]).includes(v);

const BY_TEMPLATE: Record<string, FacadeStyle> = {
  'brick-five': 'brick-five', 'brick-nine': 'brick-nine', 'brick-tower-17': 'brick-tower',
  'khrushchevka-4': 'khrushchev-brick', 'khrushchevka-5': 'khrushchev-panel',
  'panel-5': 'panel-low', 'panel-9': 'panel-high', 'panel-12': 'panel-high', 'panel-16': 'panel-high', 'panel-17': 'panel-high',
  'brick-residential': 'stalin', brezhnevka: 'brezhnev', 'modern-apartment': 'modern', highrise: 'tower', skyscraper: 'skyscraper',
  school: 'school', kindergarten: 'school', hospital: 'hospital', polyclinic: 'hospital', 'culture-house': 'palace', 'palace-empire': 'palace-empire', 'stalin-portico': 'stalin-portico', cinema: 'cinema',
  mall: 'mall', administration: 'civic', 'sports-complex': 'sports', 'fire-station': 'fire',
  'factory-building': 'factory', workshop: 'workshop', warehouse: 'warehouse', hangar: 'hangar', 'boiler-house': 'boiler', chp: 'chp',
  substation: 'substation', chimney: 'chimney', tank: 'tank', 'pump-station': 'boiler', 'rail-warehouse': 'warehouse', 'logistics-complex': 'logistics',
  'railway-station': 'station', 'passenger-station': 'station', depot: 'depot', 'bus-stop': 'bus-stop',
  'platform-passenger': 'platform', 'platform-island': 'platform', 'platform-cargo': 'platform', 'bus-station': 'bus-station',
};

type StyleSource = Pick<BuildingObject, 'templateId' | 'category' | 'material' | 'floors' | 'facadeStyle'>;

/** Тип фасада: выбранный вручную → по шаблону → по категории, материалу и этажности. */
export function resolveStyle(b: StyleSource): FacadeStyle {
  if (isFacadeStyle(b.facadeStyle)) return b.facadeStyle;
  const byId = b.templateId ? BY_TEMPLATE[b.templateId] : undefined;
  if (byId) return byId;
  if (b.category === 'public') return 'civic';
  if (b.category === 'industrial') return b.material === 'metal' ? 'workshop' : 'factory';
  if (b.category === 'transport') return b.material === 'metal' ? 'depot' : 'station';
  if (b.floors >= 30) return 'skyscraper';
  if (b.floors >= 18) return 'tower';
  if (b.material === 'panel') return b.floors >= 7 ? 'panel-high' : 'panel-low';
  if (b.material === 'monolith') return 'modern';
  return b.floors >= 7 ? 'brezhnev' : 'house';
}

export type WallTexture = 'brick' | 'panel' | 'plaster' | 'block' | 'metal';

/** Фактура стен определяется материалом, поэтому смена материала сразу видна на здании. */
export function wallTexture(material: BuildingMaterial): WallTexture {
  switch (material) {
    case 'brick': return 'brick';
    case 'panel': return 'panel';
    case 'block': return 'block';
    case 'metal': return 'metal';
    default: return 'plaster';
  }
}

export type RoofKind = 'hip' | 'gable' | 'flat' | 'arch' | 'canopy' | 'round' | 'none';
export type WindowKind = 'old' | 'plastic' | 'tall' | 'wide' | 'industrial' | 'curtain' | 'ribbon' | 'none';

export interface StyleSpec {
  roof: RoofKind;
  /** Цвет кровли. */
  roofColor: string;
  window: WindowKind;
  /** Желаемый шаг осей окон, м. */
  bay: number;
  /** Доля шага и высоты этажа, занятая окном. */
  winW: number;
  winH: number;
  /** Жилые подъезды с лестничными окнами. */
  residential: boolean;
  balconies: 'none' | 'balcony' | 'loggia';
  plinth: string;
}

const SLATE = '#8f9390';
const RUST = '#7d4a3c';
const BITUMEN = '#55585b';
const LIGHT_METAL = '#8d969c';

const spec = (
  roof: RoofKind, roofColor: string, window: WindowKind, bay: number, winW: number, winH: number,
  residential = false, balconies: StyleSpec['balconies'] = 'none', plinth = '#5f5a55',
): StyleSpec => ({ roof, roofColor, window, bay, winW, winH, residential, balconies, plinth });

export const STYLE_SPECS: Record<FacadeStyle, StyleSpec> = {
  'khrushchev-brick': spec('hip', SLATE, 'old', 3, 0.46, 0.52, true, 'balcony', '#7a4638'),
  'khrushchev-panel': spec('flat', BITUMEN, 'old', 3, 0.5, 0.52, true, 'balcony', '#6a655f'),
  'brick-five': spec('hip', '#4f4a46', 'plastic', 3.2, 0.44, 0.54, true, 'balcony', '#8a4a40'),
  'brick-nine': spec('flat', BITUMEN, 'plastic', 3.1, 0.5, 0.52, true, 'none', '#7c3f36'),
  'brick-tower': spec('flat', BITUMEN, 'plastic', 3.2, 0.42, 0.55, true, 'loggia', '#6f4438'),
  'panel-low': spec('flat', BITUMEN, 'old', 3.2, 0.52, 0.52, true, 'balcony'),
  'panel-high': spec('flat', BITUMEN, 'plastic', 3.2, 0.52, 0.54, true, 'loggia'),
  brezhnev: spec('flat', BITUMEN, 'plastic', 3.3, 0.42, 0.55, true, 'loggia', '#74604d'),
  stalin: spec('hip', RUST, 'tall', 3.5, 0.4, 0.62, true, 'balcony', '#6d625a'),
  'stalin-portico': spec('hip', RUST, 'tall', 3.6, 0.4, 0.62, true, 'none', '#6d625a'),
  modern: spec('flat', BITUMEN, 'wide', 3.6, 0.62, 0.66, true, 'loggia', '#46494d'),
  tower: spec('flat', BITUMEN, 'wide', 3.4, 0.68, 0.64, true, 'none', '#4a4d52'),
  skyscraper: spec('flat', BITUMEN, 'curtain', 2.4, 1, 1, false, 'none', '#3c4046'),
  house: spec('hip', RUST, 'old', 3.2, 0.42, 0.5, true, 'none'),
  school: spec('flat', BITUMEN, 'wide', 3.8, 0.74, 0.58),
  hospital: spec('flat', BITUMEN, 'plastic', 3.4, 0.54, 0.56),
  civic: spec('hip', LIGHT_METAL, 'tall', 3.6, 0.44, 0.62),
  'palace-empire': spec('flat', '#6b6f73', 'tall', 4.4, 0.4, 0.66, false, 'none', '#8a8174'),
  palace: spec('gable', RUST, 'tall', 4.2, 0.42, 0.64, false, 'none', '#7c746a'),
  cinema: spec('flat', BITUMEN, 'ribbon', 4, 1, 0.5),
  mall: spec('flat', '#6b6f73', 'ribbon', 6, 1, 0.3, false, 'none', '#45484c'),
  sports: spec('arch', LIGHT_METAL, 'ribbon', 4, 1, 0.22),
  fire: spec('hip', RUST, 'old', 3.4, 0.44, 0.52, false, 'none', '#58504b'),
  factory: spec('flat', BITUMEN, 'industrial', 6, 0.62, 0.66),
  workshop: spec('gable', LIGHT_METAL, 'ribbon', 6, 1, 0.2),
  warehouse: spec('gable', LIGHT_METAL, 'none', 8, 0, 0),
  logistics: spec('flat', '#8b9094', 'none', 8, 0, 0),
  hangar: spec('arch', LIGHT_METAL, 'none', 8, 0, 0),
  chp: spec('flat', BITUMEN, 'industrial', 7, 0.5, 0.8),
  boiler: spec('flat', BITUMEN, 'industrial', 5, 0.5, 0.55),
  substation: spec('flat', BITUMEN, 'none', 3, 0, 0),
  chimney: spec('round', '#4a4442', 'none', 3, 0, 0),
  tank: spec('round', '#8e979d', 'none', 3, 0, 0),
  station: spec('hip', LIGHT_METAL, 'tall', 4.2, 0.46, 0.66, false, 'none', '#6f675d'),
  'bus-station': spec('flat', BITUMEN, 'ribbon', 4, 1, 0.55),
  depot: spec('gable', SLATE, 'industrial', 6, 0.55, 0.6),
  'bus-stop': spec('canopy', '#5b6872', 'none', 3, 0, 0),
  platform: spec('none', '#8d9092', 'none', 5, 0, 0),
};

/** Максимум осей на одном фасаде: защита от гигантских объектов. */
const MAX_BAYS = 240;

export const bayCount = (side: number, bay: number): number => Math.min(MAX_BAYS, Math.max(1, Math.round(side / bay)));

type EntranceSource = Pick<BuildingObject, 'templateId' | 'entrances' | 'length'>;

/**
 * Число подъездов на фасаде. Пока число в карточке совпадает с шаблонным, подъезды добавляются
 * вместе с длиной (длина секции как в шаблоне). Заданное вручную значение соблюдается.
 */
export function facadeEntrances(b: EntranceSource): number {
  const t = getTemplate(b.templateId);
  const wanted = t && t.entrances === b.entrances ? Math.round(b.length / (t.length / t.entrances)) : b.entrances;
  return Math.max(1, Math.min(wanted, Math.max(1, Math.floor(b.length / 6)), MAX_BAYS));
}

/** Оси (номера пролётов) подъездов на главном фасаде: равномерно, в середине каждой секции. */
export function entranceBays(bays: number, entrances: number): number[] {
  const n = Math.max(1, Math.min(entrances, bays));
  return Array.from({ length: n }, (_, i) => Math.min(bays - 1, Math.floor(((i + 0.5) * bays) / n)));
}

/** Детерминированный «случай»: одинаковый для одной и той же ячейки, поэтому надстройка этажей не меняет нижние. */
export function cellNoise(a: number, b: number, c: number): number {
  let h = (Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263) + Math.imul(c + 1, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const VARIANTS = 6;

/** Вариант отделки (остекление балконов и т. п.) по идентификатору здания. */
export function variantOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) >>> 0;
  return h % VARIANTS;
}

// ---------------------------------------------------------------- глухие стены и убранные окна

export const WALL_SIDES = ['front', 'back', 'left', 'right'] as const;
export type WallSide = (typeof WALL_SIDES)[number];
export const WALL_SIDE_NAMES: Record<WallSide, string> = { front: 'Фасад (с подъездами)', back: 'Задняя стена', left: 'Левый торец', right: 'Правый торец' };

/** Предел отдельно убранных окон на здание. */
export const MAX_BLANK_CELLS = 4000;
const CELL = /^(front|back|left|right):(\d{1,3}):(\d{1,3})$/;

export const isWallSide = (v: unknown): v is WallSide => typeof v === 'string' && (WALL_SIDES as readonly string[]).includes(v);
export const cellKey = (side: WallSide, bay: number, floor: number): string => `${side}:${bay}:${floor}`;

export const cleanBlankWalls = (v: unknown): WallSide[] => (Array.isArray(v) ? WALL_SIDES.filter((s) => v.includes(s)) : []);
export const cleanBlankCells = (v: unknown): string[] =>
  (Array.isArray(v) ? [...new Set(v.filter((c): c is string => typeof c === 'string' && CELL.test(c)))].slice(0, MAX_BLANK_CELLS) : []);

/** Сколько осей окон на стене — по этой же сетке убираются отдельные окна. */
export function wallBays(b: StyleSource & Pick<BuildingObject, 'length' | 'width'>, side: WallSide): number {
  const style = resolveStyle(b);
  const along = side === 'front' || side === 'back' ? b.length : b.width;
  // на торцах жилых домов окна стоят реже, чем на фасаде
  const endWall = STYLE_SPECS[style].residential && (side === 'left' || side === 'right');
  return bayCount(along, endWall ? 5.2 : STYLE_SPECS[style].bay);
}
