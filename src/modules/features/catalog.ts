/**
 * Каталог объектов окружения: природа, дворы, заборы, вышки, столбы и промышленные конструкции.
 * Каждый тип — точечный (прямоугольное пятно), линейный (ломаная) или площадной (многоугольник).
 * Геометрия строится процедурно из этих параметров, поэтому изменение размеров достраивает объект, а не растягивает его.
 */

export type FeatureShape = 'point' | 'line' | 'area';
export type FeatureLayerKey = 'nature' | 'yards' | 'structures';
export type FeatureTab = 'nature' | 'yard' | 'fences' | 'towers' | 'industrial';
export type NumKey = 'height' | 'length' | 'width' | 'spacing' | 'density' | 'beach' | 'tiers';

export interface FeatureParams {
  length: number;
  width: number;
  height: number;
  spacing: number;
  density: number;
  beach: number;
  tiers: number;
  curved: boolean;
  /** '' — цвет по умолчанию. */
  color: string;
}

export interface NumField { label: string; min: number; max: number }

export interface FeatureVariant { id: string; name: string; set?: Partial<FeatureParams> }

export interface FeatureSpec {
  name: string;
  shape: FeatureShape;
  layer: FeatureLayerKey;
  tab: FeatureTab;
  defaults: FeatureParams;
  fields: Partial<Record<NumKey, NumField>>;
  variants?: FeatureVariant[];
  variantLabel?: string;
  /** Пятно всегда квадратное (диаметр кроны, башни). */
  square?: boolean;
  canCurve?: boolean;
  hasColor?: boolean;
  note?: string;
}

const P: FeatureParams = { length: 4, width: 4, height: 3, spacing: 10, density: 0.5, beach: 0, tiers: 1, curved: false, color: '' };
const f = (label: string, min: number, max: number): NumField => ({ label, min, max });
const height = (min: number, max: number, label = 'Высота, м'): NumField => f(label, min, max);

type SpecInput = Omit<FeatureSpec, 'defaults' | 'fields'> & { defaults?: Partial<FeatureParams>; fields?: FeatureSpec['fields'] };
const spec = (s: SpecInput): FeatureSpec => ({ ...s, defaults: { ...P, ...s.defaults }, fields: s.fields ?? {} });

/** Точечный объект с фиксированными или изменяемыми размерами пятна. */
const point = (
  name: string, layer: FeatureLayerKey, tab: FeatureTab, size: [number, number, number],
  lim: { l?: [number, number, string?]; w?: [number, number, string?]; h?: [number, number, string?] } = {},
  extra: Partial<SpecInput> = {},
): FeatureSpec => {
  const fields: FeatureSpec['fields'] = {};
  if (lim.l) fields.length = f(lim.l[2] ?? 'Длина, м', lim.l[0], lim.l[1]);
  if (lim.w) fields.width = f(lim.w[2] ?? 'Ширина, м', lim.w[0], lim.w[1]);
  if (lim.h) fields.height = height(lim.h[0], lim.h[1], lim.h[2]);
  return spec({ name, layer, tab, shape: 'point', defaults: { length: size[0], width: size[1], height: size[2] }, fields, ...extra });
};

export const TREE_SPECIES: FeatureVariant[] = [
  { id: 'birch', name: 'Берёза', set: { height: 16, length: 7, width: 7 } },
  { id: 'linden', name: 'Липа', set: { height: 14, length: 9, width: 9 } },
  { id: 'poplar', name: 'Тополь пирамидальный', set: { height: 20, length: 5, width: 5 } },
  { id: 'maple', name: 'Клён', set: { height: 12, length: 8, width: 8 } },
  { id: 'willow', name: 'Ива плакучая', set: { height: 11, length: 10, width: 10 } },
  { id: 'apple', name: 'Яблоня', set: { height: 5, length: 5, width: 5 } },
  { id: 'spruce', name: 'Ель', set: { height: 17, length: 6, width: 6 } },
  { id: 'pine', name: 'Сосна', set: { height: 20, length: 7, width: 7 } },
  { id: 'bush', name: 'Куст', set: { height: 1.8, length: 2.4, width: 2.4 } },
];

export const FEATURE_SPECS = {
  // ---------- природа ----------
  tree: spec({
    name: 'Дерево', shape: 'point', layer: 'nature', tab: 'nature', square: true, variantLabel: 'Порода', variants: TREE_SPECIES,
    defaults: { length: 7, width: 7, height: 16 }, fields: { height: height(0.5, 40), length: f('Диаметр кроны, м', 0.6, 25) },
  }),
  treeRow: spec({
    name: 'Аллея', shape: 'line', layer: 'nature', tab: 'nature', canCurve: true, variantLabel: 'Порода',
    variants: TREE_SPECIES.map((v) => ({ id: v.id, name: v.name, set: { height: v.set!.height } })),
    defaults: { height: 14, spacing: 8, width: 6 }, fields: { height: height(0.5, 35), spacing: f('Шаг посадки, м', 1, 40) },
  }),
  forest: spec({
    name: 'Лес', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true, variantLabel: 'Состав',
    variants: [
      { id: 'mixed', name: 'Смешанный лес', set: { height: 18, density: 0.65 } },
      { id: 'birch', name: 'Берёзовая роща', set: { height: 17, density: 0.5 } },
      { id: 'spruce', name: 'Ельник', set: { height: 18, density: 0.75 } },
      { id: 'pine', name: 'Сосновый бор', set: { height: 22, density: 0.6 } },
      { id: 'park', name: 'Парк', set: { height: 13, density: 0.25 } },
      { id: 'bush', name: 'Кустарник', set: { height: 2, density: 0.6 } },
    ],
    defaults: { height: 18, density: 0.65, curved: true }, fields: { height: height(1, 35, 'Высота деревьев, м'), density: f('Густота, %', 0.05, 1) },
    note: 'Деревья расставляются сами и не растут на зданиях, дорогах и в воде.',
  }),
  river: spec({
    name: 'Река', shape: 'line', layer: 'nature', tab: 'nature', canCurve: true,
    defaults: { width: 40, beach: 6, curved: true }, fields: { width: f('Ширина русла, м', 2, 600), beach: f('Песчаный берег, м (0 — без песка)', 0, 80) },
  }),
  lake: spec({
    name: 'Озеро', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true,
    defaults: { beach: 5, curved: true }, fields: { beach: f('Песчаный берег, м (0 — без песка)', 0, 100) },
  }),
  sand: spec({ name: 'Песчаный пляж', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true, defaults: { curved: true } }),
  quarry: spec({
    name: 'Песчаный карьер', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true,
    defaults: { height: 14, curved: true }, fields: { height: height(2, 80, 'Глубина, м') },
    note: 'Уступы, съезд, экскаватор, самосвалы и отвалы песка появляются сами, если хватает места.',
  }),
  meadow: spec({
    name: 'Луг', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true, variantLabel: 'Вид',
    variants: [{ id: 'flowers', name: 'Луг с цветами' }, { id: 'grass', name: 'Газон' }, { id: 'swamp', name: 'Болото' }], defaults: { curved: true },
  }),
  field: spec({
    name: 'Поле', shape: 'area', layer: 'nature', tab: 'nature', canCurve: true, variantLabel: 'Вид',
    variants: [{ id: 'wheat', name: 'Пшеничное поле' }, { id: 'plowed', name: 'Пашня' }, { id: 'beds', name: 'Огороды' }],
  }),
  sandPile: point('Отвал песка', 'nature', 'nature', [10, 10, 4], { l: [2, 80, 'Диаметр, м'], h: [0.5, 30] }, { square: true }),

  // ---------- покрытия и дорожки ----------
  surface: spec({
    name: 'Площадка', shape: 'area', layer: 'yards', tab: 'yard', canCurve: true, variantLabel: 'Покрытие',
    variants: [{ id: 'parking', name: 'Асфальт с разметкой стоянки' }, { id: 'asphalt', name: 'Асфальт' }, { id: 'tile', name: 'Тротуарная плитка' }, { id: 'dirt', name: 'Грунт' }, { id: 'rubber', name: 'Резиновое покрытие' }],
  }),
  path: spec({
    name: 'Дорожка', shape: 'line', layer: 'yards', tab: 'yard', canCurve: true, variantLabel: 'Покрытие',
    variants: [{ id: 'asphalt', name: 'Асфальтовый тротуар' }, { id: 'tile', name: 'Плиточная дорожка' }, { id: 'dirt', name: 'Тропинка' }],
    defaults: { width: 2.5 }, fields: { width: f('Ширина, м', 0.4, 30) },
  }),

  // ---------- заборы ----------
  fence: spec({
    name: 'Забор', shape: 'line', layer: 'yards', tab: 'fences', canCurve: true, hasColor: true, variantLabel: 'Тип забора',
    variants: [
      { id: 'po2', name: 'Бетонный ПО-2 («ромбы»)', set: { height: 2.2 } },
      { id: 'profnastil', name: 'Профнастил', set: { height: 2 } },
      { id: 'picket', name: 'Штакетник', set: { height: 1.4 } },
      { id: 'planks', name: 'Глухой дощатый', set: { height: 2 } },
      { id: 'rabitz', name: 'Сетка-рабица', set: { height: 1.8 } },
      { id: 'forged', name: 'Кованая ограда', set: { height: 1.8 } },
      { id: 'low', name: 'Дворовая оградка', set: { height: 0.5 } },
      { id: 'barbed', name: 'Бетонный с колючей проволокой', set: { height: 2.5 } },
    ],
    defaults: { height: 2.2, width: 0.3 }, fields: { height: height(0.2, 6) },
    note: 'Секции и столбы добавляются по длине забора. Ворота — это разрыв между двумя заборами.',
  }),

  // ---------- двор ----------
  playgroundSoviet: point('Детская площадка (советская)', 'yards', 'yard', [26, 18, 4], { l: [9, 70], w: [8, 50] }, {
    note: 'Чем больше площадка, тем больше на ней снарядов.',
  }),
  playgroundModern: point('Детская площадка (современная)', 'yards', 'yard', [24, 17, 4], { l: [9, 70], w: [8, 50] }, {
    note: 'Резиновое покрытие, игровой комплекс, качели и скамейки; на большой площадке снарядов больше.',
  }),
  sandbox: point('Песочница', 'yards', 'yard', [2.6, 2.6, 0.4], { l: [1.2, 8], w: [1.2, 8] }),
  mushroom: point('Грибок', 'yards', 'yard', [2.4, 2.4, 2.4], { l: [1, 6, 'Диаметр, м'] }, { square: true }),
  swing: point('Качели', 'yards', 'yard', [3.4, 2, 2.4], { l: [2, 16] }),
  slide: point('Горка', 'yards', 'yard', [5, 1.2, 2.2], { h: [1, 5] }),
  carousel: point('Карусель', 'yards', 'yard', [2.4, 2.4, 1], { l: [1.4, 6, 'Диаметр, м'] }, { square: true }),
  rocket: point('Горка-ракета', 'yards', 'yard', [3, 3, 6], { h: [3, 12] }),
  climber: point('Лестница-дуга', 'yards', 'yard', [4, 1.2, 2.2], { l: [2, 12] }),
  workout: point('Турники и брусья', 'yards', 'yard', [7, 3, 2.5], { l: [3, 30] }),
  hockey: point('Хоккейная коробка', 'yards', 'yard', [40, 20, 1.2], { l: [16, 70], w: [9, 35] }),
  bench: point('Скамейка', 'yards', 'yard', [1.8, 0.7, 0.9], { l: [1.2, 40] }),
  carpetRack: point('Стойка для выбивания ковров', 'yards', 'yard', [3, 0.4, 1.9], { l: [1.5, 10] }),
  laundry: point('Столбы для сушки белья', 'yards', 'yard', [8, 3, 2.1], { l: [3, 30] }),
  domino: point('Стол для домино', 'yards', 'yard', [2.4, 2.2, 0.8]),
  gazebo: point('Беседка', 'yards', 'yard', [4, 4, 3], { l: [2.5, 10], w: [2.5, 10] }),
  flowerbed: point('Клумба из покрышек', 'yards', 'yard', [4, 2, 0.6], { l: [1.5, 20], w: [1, 8] }),
  trash: point('Мусорная площадка', 'yards', 'yard', [6, 2.6, 1.8], { l: [2.5, 24] }),
  rakushka: point('Гараж-ракушка', 'yards', 'yard', [3, 4.8, 2], { l: [2.6, 60] }, { hasColor: true }),
  garageRow: point('Ряд гаражей', 'yards', 'yard', [28, 6.5, 2.7], { l: [3.4, 300], w: [4.5, 12], h: [2.2, 5] }, {
    variantLabel: 'Материал', variants: [{ id: 'brick', name: 'Кирпичные' }, { id: 'metal', name: 'Металлические' }],
  }),
  kiosk: point('Киоск', 'yards', 'yard', [4, 2.6, 2.8], { l: [2, 14], w: [1.8, 8] }, { hasColor: true }),
  busStop: point('Автобусная остановка', 'yards', 'yard', [5, 2.2, 2.7], { l: [3, 14] }),
  car: point('Легковой автомобиль', 'yards', 'yard', [4.2, 1.75, 1.5], {}, {
    hasColor: true, variantLabel: 'Кузов',
    variants: [
      { id: 'sedan', name: 'Седан', set: { length: 4.2, width: 1.75, height: 1.45 } },
      { id: 'hatch', name: 'Хэтчбек', set: { length: 3.9, width: 1.72, height: 1.5 } },
      { id: 'van', name: 'Микроавтобус', set: { length: 4.9, width: 2, height: 2.2 } },
      { id: 'bus', name: 'Автобус', set: { length: 11, width: 2.5, height: 3 } },
      { id: 'truck', name: 'Грузовик с фургоном', set: { length: 7, width: 2.4, height: 3 } },
    ],
  }),

  // ---------- вышки, столбы, ЛЭП ----------
  guyedMast: point('Радиомачта на растяжках', 'structures', 'towers', [3, 3, 215], { h: [20, 550], l: [0.8, 12, 'Сторона ствола, м'] }, {
    square: true, note: 'Решётчатый ствол в красно-белую полосу на оттяжках. Высота задаётся любая.',
  }),
  radioCenter: spec({
    name: 'Радиоцентр: ряд мачт', shape: 'line', layer: 'structures', tab: 'towers',
    defaults: { height: 215, spacing: 260, width: 3 }, fields: { height: height(20, 550, 'Высота мачт, м'), spacing: f('Расстояние между мачтами, м', 40, 1000) },
    note: 'Мачты с оттяжками и антенными полотнами между вершинами.',
  }),
  latticeTower: point('Телебашня решётчатая', 'structures', 'towers', [26, 26, 150], { h: [20, 450], l: [4, 90, 'Основание, м'] }, { square: true }),
  shukhov: point('Шуховская башня', 'structures', 'towers', [30, 30, 90], { h: [20, 200], l: [8, 70, 'Основание, м'] }, { square: true }),
  tvTower: point('Телебашня бетонная', 'structures', 'towers', [34, 34, 320], { h: [80, 560], l: [12, 80, 'Основание, м'] }, { square: true }),
  cellTower: point('Вышка сотовой связи', 'structures', 'towers', [4, 4, 40], { h: [10, 90] }, { square: true }),
  lamp: point('Фонарь', 'structures', 'towers', [1.6, 1.6, 9], { h: [2.5, 40] }, {
    square: true, variantLabel: 'Вид',
    variants: [{ id: 'cobra', name: 'Уличный на бетонной опоре', set: { height: 9 } }, { id: 'modern', name: 'Современный', set: { height: 8 } }, { id: 'park', name: 'Парковый', set: { height: 4 } }, { id: 'floodlight', name: 'Мачта освещения', set: { height: 24 } }],
  }),
  lampLine: spec({
    name: 'Ряд фонарей', shape: 'line', layer: 'structures', tab: 'towers', canCurve: true, variantLabel: 'Вид',
    variants: [{ id: 'cobra', name: 'Уличные на бетонных опорах', set: { height: 9, spacing: 30 } }, { id: 'modern', name: 'Современные', set: { height: 8, spacing: 28 } }, { id: 'park', name: 'Парковые', set: { height: 4, spacing: 14 } }],
    defaults: { height: 9, spacing: 30, width: 1.5 }, fields: { height: height(2.5, 40), spacing: f('Шаг опор, м', 5, 100) },
  }),
  utilityLine: spec({
    name: 'Столбы с проводами', shape: 'line', layer: 'structures', tab: 'towers', variantLabel: 'Опоры',
    variants: [{ id: 'wood', name: 'Деревянные столбы', set: { height: 8, spacing: 28 } }, { id: 'concrete', name: 'Бетонные опоры', set: { height: 10, spacing: 35 } }, { id: 'phone', name: 'Столбы связи (много проводов)', set: { height: 7, spacing: 30 } }],
    defaults: { height: 10, spacing: 35, width: 2 }, fields: { height: height(4, 25), spacing: f('Пролёт, м', 8, 120) },
  }),
  powerLine: spec({
    name: 'ЛЭП', shape: 'line', layer: 'structures', tab: 'towers', variantLabel: 'Класс линии',
    variants: [
      { id: 'kv35', name: 'ЛЭП 35 кВ', set: { height: 18, spacing: 150, width: 9 } },
      { id: 'kv110', name: 'ЛЭП 110 кВ', set: { height: 28, spacing: 220, width: 11 } },
      { id: 'kv330', name: 'ЛЭП 330 кВ («рюмка»)', set: { height: 38, spacing: 320, width: 22 } },
      { id: 'kv500', name: 'ЛЭП 500 кВ (портальные опоры)', set: { height: 32, spacing: 360, width: 30 } },
    ],
    defaults: { height: 28, spacing: 220, width: 11 }, fields: { height: height(10, 120, 'Высота опор, м'), spacing: f('Пролёт между опорами, м', 40, 600) },
    note: 'Опоры стоят в углах линии и через заданный пролёт; провода провисают.',
  }),

  // ---------- промышленные конструкции ----------
  pipeRack: spec({
    name: 'Эстакада с трубами', shape: 'line', layer: 'structures', tab: 'industrial',
    defaults: { height: 6, width: 4, spacing: 9, tiers: 2 },
    fields: { height: height(2.5, 25, 'Высота нижнего яруса, м'), width: f('Ширина, м', 1.2, 14), tiers: f('Ярусов труб', 1, 4), spacing: f('Шаг опор, м', 4, 24) },
  }),
  heatPipe: spec({
    name: 'Теплотрасса', shape: 'line', layer: 'structures', tab: 'industrial',
    defaults: { height: 1.2, width: 1.8, spacing: 70 },
    fields: { height: height(0.4, 8), width: f('Ширина (две трубы), м', 0.8, 5), spacing: f('Шаг П-образных компенсаторов, м', 25, 300) },
    note: 'Серебристые трубы на опорах с П-образными компенсаторами.',
  }),
  conveyor: spec({
    name: 'Конвейерная галерея', shape: 'line', layer: 'structures', tab: 'industrial',
    defaults: { height: 18, width: 3.6, spacing: 18 },
    fields: { height: height(3, 70, 'Высота в конце, м'), width: f('Ширина, м', 2, 8), spacing: f('Шаг опор, м', 8, 40) },
    note: 'Наклонная крытая галерея: поднимается от первой точки к последней.',
  }),
  craneTrestle: spec({
    name: 'Крановая эстакада', shape: 'line', layer: 'structures', tab: 'industrial',
    defaults: { height: 10, width: 20, spacing: 12 },
    fields: { height: height(4, 35), width: f('Пролёт крана, м', 6, 45), spacing: f('Шаг колонн, м', 6, 24) },
  }),
  gantryCrane: point('Козловой кран', 'structures', 'industrial', [26, 9, 14], { l: [10, 60, 'Пролёт, м'], h: [6, 40] }),
  towerCrane: point('Башенный кран', 'structures', 'industrial', [40, 6, 45], { l: [15, 80, 'Вылет стрелы, м'], h: [15, 120] }),
  chimney: point('Заводская труба', 'structures', 'industrial', [7, 7, 80], { h: [10, 420], l: [1.2, 30, 'Диаметр у земли, м'] }, {
    square: true, variantLabel: 'Материал', variants: [{ id: 'striped', name: 'Железобетонная полосатая' }, { id: 'brick', name: 'Кирпичная' }, { id: 'steel', name: 'Металлическая на растяжках' }],
  }),
  coolingTower: point('Градирня', 'structures', 'industrial', [50, 50, 70], { h: [20, 180], l: [20, 140, 'Диаметр основания, м'] }, { square: true }),
  waterTower: point('Водонапорная башня', 'structures', 'industrial', [5, 5, 22], { h: [8, 60] }, {
    square: true, variantLabel: 'Вид', variants: [{ id: 'rozhnovsky', name: 'Башня Рожновского (стальная)' }, { id: 'brick', name: 'Кирпичная с баком' }],
  }),
  silo: point('Силосы', 'structures', 'industrial', [24, 8, 24], { l: [6, 120], w: [3, 20, 'Диаметр силоса, м'], h: [5, 70] }, { note: 'Чем длиннее, тем больше силосов в ряду.' }),
  tank: point('Резервуар', 'structures', 'industrial', [20, 20, 12], { h: [2, 30], l: [4, 90, 'Диаметр, м'] }, { square: true }),
  excavator: point('Экскаватор', 'structures', 'industrial', [9, 3.4, 3.6]),
  dumpTruck: point('Самосвал', 'structures', 'industrial', [8, 2.8, 3.2], {}, { hasColor: true }),
} satisfies Record<string, FeatureSpec>;

export type FeatureType = keyof typeof FEATURE_SPECS;

export const isFeatureType = (v: unknown): v is FeatureType => typeof v === 'string' && Object.prototype.hasOwnProperty.call(FEATURE_SPECS, v);
export const specOf = (type: FeatureType): FeatureSpec => FEATURE_SPECS[type];

/** Позиция библиотеки: тип, вариант и стартовые параметры. */
export interface FeaturePreset {
  id: string;
  type: FeatureType;
  variant: string;
  name: string;
  tab: FeatureTab;
  shape: FeatureShape;
  params: FeatureParams;
  note?: string;
}

function preset(type: FeatureType, variant = '', over: { key?: string; name?: string; params?: Partial<FeatureParams>; note?: string } = {}): FeaturePreset {
  const s = specOf(type);
  const v = s.variants?.find((x) => x.id === variant) ?? s.variants?.[0];
  const key = over.key ?? variant;
  return {
    id: key ? `ft:${type}:${key}` : `ft:${type}`,
    type, variant: v?.id ?? '', tab: s.tab, shape: s.shape,
    name: over.name ?? (variant && v ? v.name : s.name),
    params: { ...s.defaults, ...v?.set, ...over.params },
    note: over.note ?? s.note,
  };
}

const each = (type: FeatureType, names?: (v: FeatureVariant) => string): FeaturePreset[] =>
  specOf(type).variants!.map((v) => preset(type, v.id, names ? { name: names(v) } : {}));

export const FEATURE_PRESETS: FeaturePreset[] = [
  ...each('tree'),
  ...each('forest'),
  preset('treeRow', 'linden', { name: 'Аллея (ряд деревьев)' }),
  preset('river'),
  preset('river', '', { key: 'creek', name: 'Речушка', params: { width: 8, beach: 1.5 } }),
  preset('lake'),
  preset('lake', '', { key: 'pond', name: 'Пруд без песка', params: { beach: 0 } }),
  preset('sand'),
  preset('quarry'),
  preset('sandPile'),
  ...each('meadow'),
  ...each('field'),

  preset('playgroundSoviet'),
  preset('playgroundModern'),
  ...(['sandbox', 'mushroom', 'swing', 'slide', 'rocket', 'carousel', 'climber', 'workout', 'hockey', 'bench', 'gazebo', 'domino', 'carpetRack', 'laundry', 'flowerbed', 'trash', 'rakushka'] as FeatureType[]).map((t) => preset(t)),
  ...each('garageRow', (v) => `Гаражи ${v.name.toLowerCase()}`),
  preset('kiosk'),
  preset('busStop'),
  ...each('car'),
  ...each('path'),
  ...each('surface'),

  ...each('fence'),

  preset('guyedMast', '', { key: 'rc9', name: 'Радиомачта типа РЦ-9', params: { height: 215 } }),
  preset('radioCenter', '', { key: 'rc9', name: 'Радиоцентр типа РЦ-9 (ряд мачт)' }),
  preset('latticeTower'),
  preset('shukhov'),
  preset('tvTower'),
  preset('cellTower'),
  ...each('lamp', (v) => `Фонарь: ${v.name.toLowerCase()}`),
  ...each('lampLine', (v) => `Ряд фонарей: ${v.name.toLowerCase()}`),
  ...each('utilityLine'),
  ...each('powerLine'),

  preset('pipeRack'),
  preset('heatPipe'),
  preset('conveyor'),
  preset('craneTrestle'),
  preset('gantryCrane'),
  preset('towerCrane'),
  ...each('chimney', (v) => `Труба: ${v.name.toLowerCase()}`),
  preset('coolingTower'),
  ...each('waterTower'),
  preset('silo'),
  preset('tank'),
  preset('excavator'),
  preset('dumpTruck'),
];

const BY_ID = new Map(FEATURE_PRESETS.map((p) => [p.id, p]));
export const getFeaturePreset = (id: string | null | undefined): FeaturePreset | undefined => (id ? BY_ID.get(id) : undefined);
