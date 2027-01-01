/**
 * Каталог объектов окружения: природа, дворы, заборы, вышки, столбы и промышленные конструкции.
 * Каждый тип — точечный (прямоугольное пятно), линейный (ломаная) или площадной (многоугольник).
 * Геометрия строится процедурно из этих параметров, поэтому изменение размеров достраивает объект, а не растягивает его.
 */

export type FeatureShape = 'point' | 'line' | 'area';
export type FeatureLayerKey = 'nature' | 'yards' | 'structures' | 'commerce';
export type FeatureTab = 'residential' | 'public' | 'nature' | 'surfaces' | 'yard' | 'fences' | 'towers' | 'industrial' | 'trade' | 'sport' | 'transport';
export type NumKey = 'height' | 'length' | 'width' | 'spacing' | 'density' | 'beach' | 'tiers';

export interface FeatureParams {
  /** Подсветка вывески ночью: '' | backlight | neon | letters. */
  signLight: string;
  /** Цвет подсветки, '' — автоматически. */
  signLightColor: string;
  adImage: string;
  adImage2: string;
  adImage3: string;
  adImage4: string;
  adFits: string;
  caption: string;
  welcome: string;
  bye: string;
  menu: string;
  street: string;
  houseNo: string;
  plate: string;
  banner: string;
  adZoom: number;
  adX: number;
  adY: number;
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
  /** Надпись на объекте; '' — без надписи. */
  sign: string;
  /** Второй цвет; '' — по умолчанию. */
  accent: string;
  /** Вид крыши; '' — по умолчанию для варианта. */
  roof: string;
  /** Глухие стены через запятую. */
  blank: string;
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
  colorLabel?: string;
  /** Подпись поля второго цвета; нет — второго цвета у типа нет. */
  accentLabel?: string;
  /** Подпись поля надписи; нет — надписи у типа нет. */
  signLabel?: string;
  roofs?: Array<{ id: string; name: string }>;
  /** Можно делать стены глухими (без окон и витрин). */
  walls?: boolean;
  /** При размещении объект сам встаёт передней стороной к дороге или к путям. */
  align?: 'road' | 'rail' | 'onRoad' | 'junction' | 'roadFacing';
  /** Начальная надпись при размещении: название города или имя игрока. */
  signDefault?: 'city' | 'player';
  /** Надпись есть только у этих видов (по умолчанию — у всех). */
  signVariants?: string[];
  /** Светодиодная бегущая строка: подсветка включена всегда, у надписи выбирается только цвет. */
  ledSign?: boolean;
  /** Объект получает синюю адресную табличку (улица и номер дома). */
  address?: boolean;
  /** На стенах можно повесить баннер с картинкой игрока (с проверкой модератором). */
  banner?: boolean;
}

const P: FeatureParams = { length: 4, width: 4, height: 3, spacing: 10, density: 0.5, beach: 0, tiers: 1, curved: false, color: '', sign: '', accent: '', roof: '', blank: '', signLight: '', signLightColor: '', adImage: '', adImage2: '', adImage3: '', adImage4: '', adFits: '', caption: '', welcome: '', bye: '', menu: '', street: '', houseNo: '', plate: 'front', banner: '', adZoom: 1, adX: 0, adY: 0 };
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
  // ---------- деревня и дачи ----------
  izba: spec({
    name: 'Изба', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Вид избы',
    variants: [
      { id: 'log', name: 'Рубленая изба (сруб в обло)', set: { length: 10, width: 6.4, height: 2.6, tiers: 1 } },
      { id: 'board', name: 'Изба, обшитая тёсом, с резными наличниками', set: { length: 9, width: 6, height: 2.6, tiers: 1 } },
      { id: 'merchant', name: 'Двухэтажный купеческий дом (низ оштукатурен)', set: { length: 15, width: 11, height: 6.4, tiers: 2 } },
    ],
    defaults: { length: 10, width: 6.4, height: 2.6, tiers: 1 },
    fields: { length: f('Длина дома, м', 4, 24), width: f('Ширина дома, м', 3.4, 16), height: height(2, 8, 'Высота стен, м'), tiers: f('Этажей', 1, 2) },
    roofs: [
      { id: 'slate', name: 'Шифер (серая)' }, { id: 'green', name: 'Металл зелёный' }, { id: 'red', name: 'Металл красный' },
      { id: 'brown', name: 'Металл коричневый' }, { id: 'tes', name: 'Тёс (старая доска)' },
    ],
    hasColor: true, colorLabel: 'Цвет стен (брёвна, обшивка)', accentLabel: 'Цвет наличников и резьбы', walls: true, align: 'road',
    note: 'Брёвна, окна и резьба достраиваются по размерам. Конёк идёт вдоль длины, крыльцо — на передней стороне.',
  }),
  dachaPlot: spec({
    name: 'Дачный участок', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Вид участка',
    variants: [
      { id: 'dacha', name: 'Дачный участок, 6 соток (домик, теплица, грядки)', set: { length: 24, width: 25, density: 0.6 } },
      { id: 'village', name: 'Деревенская усадьба (изба, баня, огород)', set: { length: 22, width: 38, density: 0.6 } },
      { id: 'izbaDacha', name: 'Дача в избе (обшитый дом, баня, сад)', set: { length: 28, width: 30, density: 0.6 } },
      { id: 'garden', name: 'Огородный участок (сарайчик, грядки)', set: { length: 16, width: 25, density: 0.7 } },
    ],
    defaults: { length: 24, width: 25, density: 0.6 },
    fields: { length: f('Ширина по улице, м', 8, 90), width: f('Глубина участка, м', 10, 120), density: f('Густота посадок, %', 0.1, 1) },
    roofs: [
      { id: 'slate', name: 'Шифер (серая)' }, { id: 'green', name: 'Металл зелёный' }, { id: 'red', name: 'Металл красный' },
      { id: 'brown', name: 'Металл коричневый' }, { id: 'tes', name: 'Тёс (старая доска)' },
    ],
    hasColor: true, colorLabel: 'Цвет ограды', align: 'road',
    note: 'Ограда с воротами и калиткой, дорожка к крыльцу, постройки, грядки и деревья. Передняя сторона — к дороге; чем больше участок, тем больше на нём всего.',
  }),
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
    name: 'Площадь с покрытием', shape: 'area', layer: 'yards', tab: 'surfaces', canCurve: true, variantLabel: 'Покрытие',
    variants: [
      { id: 'grass', name: 'Трава' }, { id: 'flowers', name: 'Цветы' }, { id: 'sand', name: 'Песок' }, { id: 'mud', name: 'Грязь' },
      { id: 'asphalt', name: 'Асфальт' }, { id: 'cobble', name: 'Брусчатка' }, { id: 'tile', name: 'Тротуарная плитка' },
      { id: 'parking', name: 'Асфальт с разметкой стоянки' }, { id: 'dirt', name: 'Грунт' }, { id: 'rubber', name: 'Резиновое покрытие' },
    ],
    defaults: { density: 0.6 }, fields: { density: f('Густота травы, цветов, луж, %', 0.05, 1) },
    note: 'Поставьте точки по краю площади. Покрытие можно поменять в любой момент.',
  }),
  path: spec({
    name: 'Дорожка', shape: 'line', layer: 'yards', tab: 'surfaces', canCurve: true, variantLabel: 'Покрытие',
    variants: [
      { id: 'dirt', name: 'Тропинка', set: { width: 1.2 } }, { id: 'asphalt', name: 'Пешеходная дорога (асфальт)', set: { width: 2.5 } },
      { id: 'cobble', name: 'Брусчатая дорога', set: { width: 4 } }, { id: 'tile', name: 'Плиточная дорожка', set: { width: 2.5 } },
    ],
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
  hockey: point('Советская дворовая «коробка»', 'yards', 'yard', [40, 20, 1.2], { l: [16, 70], w: [9, 35] }),
  bench: point('Скамейка', 'yards', 'yard', [1.8, 0.7, 0.9], { l: [1.2, 40] }),
  carpetRack: point('Стойка для выбивания ковров', 'yards', 'yard', [3, 0.4, 1.9], { l: [1.5, 10] }),
  laundry: point('Столбы для сушки белья', 'yards', 'yard', [8, 3, 2.1], { l: [3, 30] }),
  domino: point('Стол для домино', 'yards', 'yard', [2.4, 2.2, 0.8]),
  gazebo: point('Беседка', 'yards', 'yard', [4, 4, 3], { l: [2.5, 10], w: [2.5, 10] }),
  flowers: point('Цветы (аллея)', 'yards', 'yard', [8, 1, 0.4], { l: [1, 80], w: [0.4, 6], h: [0.2, 0.7] }, { hasColor: true, colorLabel: 'Цвет цветов' }),
  yardExtra: point('Дворовый инвентарь', 'yards', 'yard', [3, 2, 1], {}, { variantLabel: 'Предмет', variants: [
    { id: 'pingpong', name: 'Теннисный стол' }, { id: 'table', name: 'Стол с лавками' }, { id: 'pump', name: 'Водяная колонка' }, { id: 'bikes', name: 'Велопарковка' },
  ] }),
  roadSign: point('Дорожный знак', 'yards', 'yard', [0.8, 0.8, 2.6], {}, { variantLabel: 'Знак', variants: [
    { id: 'main', name: 'Главная дорога' }, { id: 'yield', name: 'Уступите дорогу' }, { id: 'stop', name: 'Стоп' }, { id: 'noentry', name: 'Въезд запрещён' },
    { id: 'limit40', name: 'Ограничение 40' }, { id: 'crossing', name: 'Пешеходный переход' }, { id: 'parking', name: 'Парковка' },
    { id: 'bump', name: 'Искусственная неровность (1.17)' }, { id: 'bump520', name: 'Искусственная неровность (5.20)' }, { id: 'settlement', name: 'Ограничение 60 в населённом пункте' },
  ] }),
  newYearTree: point('Новогодняя ёлка', 'yards', 'yard', [6, 6, 12], { h: [4, 40] }),
  ostankino: point('Останкинская телебашня', 'structures', 'towers', [70, 70, 540], { h: [135, 540] }, { signLabel: 'Бегущая строка на экране', defaults: { length: 70, width: 70, height: 540, sign: 'URBANIST' }, note: 'Декоративный объект.' }),
  whiteHouse: point('Белый дом', 'structures', 'public', [170, 110, 124], {}, { signLabel: 'Надпись на фасаде', defaults: { length: 170, width: 110, height: 124, sign: 'ДОМ ПРАВЛЕНИЯ URBANIST' }, note: 'Декоративный объект: население не считается.' }),
  moscowCity: point('Башня «Москва-Сити»', 'structures', 'public', [80, 55, 246], {}, { signLabel: 'Надпись на «Федерации»', defaults: { length: 80, width: 55, height: 246, sign: 'URBANIST', signLight: 'letters' }, variantLabel: 'Башня', variants: [
    { id: 'evolution', name: 'Башня «Эволюция»' }, { id: 'federation', name: 'Башни «Федерация»', set: { height: 374 } },
    { id: 'mercury', name: 'Башня «Меркурий»', set: { height: 339 } }, { id: 'oko', name: 'Башни «ОКО»', set: { height: 354 } },
    { id: 'capitals', name: 'Башни «Город Столиц»', set: { height: 302, length: 90 } }, { id: 'eurasia', name: 'Башня «Евразия»', set: { height: 309 } },
    { id: 'neva', name: 'Башни Neva Towers', set: { height: 345, length: 90 } }, { id: 'city', name: '«Москва-Сити»: весь комплекс', set: { length: 450, width: 210, height: 374 } },
  ], note: 'Декоративный объект: население не считается.' }),
  rt64: point('Радиотелескоп РТ-64', 'structures', 'towers', [64, 64, 79], {}, { note: 'Декоративный объект.' }),
  monument: point('Памятник', 'structures', 'public', [9, 9, 11], {}, { signLabel: 'Имя на памятнике', signVariants: ['bust'], variantLabel: 'Памятник', variants: [
    { id: 'lenin', name: 'Памятник Ленину' }, { id: 'pushkin', name: 'Памятник Пушкину' },
    { id: 'bust', name: 'Памятник', set: { length: 5, width: 5, height: 5.4, sign: 'ВВЕДИ СЛОВО' } },
    { id: 'gagarin', name: 'Памятник Гагарину', set: { length: 14, width: 14, height: 43 } },
    { id: 'worker', name: '«Рабочий и колхозница»', set: { length: 26, width: 18, height: 60 } },
    { id: 'motherland', name: '«Родина-мать зовёт!»', set: { length: 60, width: 60, height: 92 } },
  ], note: 'Декоративный объект.' }),
  schoolH: point('Школа и детский сад «Н»', 'structures', 'public', [60, 42, 11], {}, { hasColor: true, colorLabel: 'Цвет стен', signLabel: 'Надпись у входа', variantLabel: 'Здание',
    defaults: { length: 60, width: 42, height: 11, tiers: 3, sign: 'Школа №21' },
    fields: { length: f('Длина, м', 36, 110), width: f('Ширина, м', 24, 80), tiers: f('Этажей', 2, 6) }, variants: [
      { id: 'school', name: 'Школа типовая «Н»', set: { length: 60, width: 42, tiers: 3, sign: 'Школа №21' } },
      { id: 'kindergarten', name: 'Детский сад «Н»', set: { length: 46, width: 34, tiers: 2, sign: 'Детский сад №7' } },
      { id: 'panel', name: 'Старая панельная школа «Н»', set: { length: 60, width: 42, tiers: 3, sign: 'Школа №3' } },
    ], note: 'Декоративный объект: население не считается.' }),
  kgPavilion: point('Павильон детского сада (советский)', 'yards', 'yard', [7, 4, 3], {}, { hasColor: true, colorLabel: 'Цвет краски' }),
  billboard: point('Рекламный щит', 'yards', 'yard', [8, 1.2, 10], { l: [5, 14] }, { note: 'С одной стороны щит всегда показывает проект URBANIST, с другой — вашу картинку.' }),
  well: point('Колодец деревенский', 'yards', 'yard', [2.2, 2.2, 3.2], {}),
  manhole: point('Люк', 'yards', 'yard', [1, 0.8, 0.12], {}, { variantLabel: 'Вид', variants: [
    { id: 'round', name: 'Люк чугунный круглый', set: { length: 0.9, width: 0.9 } }, { id: 'hatch', name: 'Люк прямоугольный', set: { length: 1, width: 0.75 } }, { id: 'grate', name: 'Ливнёвка (решётка)', set: { length: 0.8, width: 0.55 } },
  ] }),
  gate: point('Ворота', 'yards', 'fences', [4.5, 0.6, 2.4], { l: [2, 16], h: [1, 7] }, { variantLabel: 'Вид ворот', variants: [
    { id: 'swing', name: 'Классические кованые (школы, дворы)' }, { id: 'industrial', name: 'Промышленные стальные (заводы)', set: { length: 6, height: 3.2 } }, { id: 'sliding', name: 'Откатные' }, { id: 'wood', name: 'Деревянные сельские' },
  ] }),
  house16: point('Дом 16 этажей (панельная башня)', 'yards', 'residential', [36, 13, 46], { l: [24, 60], w: [11, 16] }, { hasColor: true, colorLabel: 'Цвет панелей', defaults: { length: 36, width: 13, height: 46, tiers: 16 },
    fields: { length: f('Длина, м', 24, 60), width: f('Ширина, м', 11, 16), tiers: f('Этажей', 5, 25) }, note: 'Декоративный объект: население не считается.' }),
  flowerbed: point('Клумба из покрышек', 'yards', 'yard', [4, 2, 0.6], { l: [1.5, 20], w: [1, 8] }),
  trash: point('Дворовая помойка', 'yards', 'yard', [9, 3.6, 1.8], { l: [3, 30] }, {
    variantLabel: 'Вид', variants: [{ id: 'metal', name: 'Зелёные баки у ограждения' }, { id: 'euro', name: 'Евроконтейнеры на колёсах' }, { id: 'site', name: 'Крытая мусорная площадка' }],
    defaults: { length: 9, width: 3.6, height: 1.8, density: 0.8 },
    fields: { length: f('Длина, м', 3, 30), density: f('Захламлённость, %', 0.02, 1) },
    note: 'Чем длиннее площадка, тем больше баков.',
  }),
  rakushka: point('Гараж-ракушка', 'yards', 'yard', [3, 4.8, 2], { l: [2.6, 60] }, { hasColor: true }),
  garage: point('Гараж', 'yards', 'yard', [3.6, 6, 2.6], { l: [2.8, 9, 'Ширина по воротам, м'], w: [4, 12, 'Глубина, м'], h: [2, 4.5] }, {
    variantLabel: 'Вид', variants: [{ id: 'rusty', name: 'Железный ржавый' }, { id: 'metal', name: 'Железный крашеный' }, { id: 'brick', name: 'Кирпичный' }], hasColor: true,
  }),
  garageRow: point('Ряд гаражей', 'yards', 'yard', [28, 6.5, 2.7], { l: [3.4, 300], w: [4.5, 12], h: [2.2, 5] }, {
    variantLabel: 'Вид', variants: [{ id: 'brick', name: 'Кирпичные' }, { id: 'metal', name: 'Металлические' }, { id: 'rusty', name: 'Ржавые железные' }, { id: 'mixed', name: 'Разные (самострой)' }],
  }),
  garageCoop: point('Гаражный кооператив', 'yards', 'yard', [60, 34, 2.7], { l: [18, 300], w: [18, 150], h: [2.2, 4.5] }, {
    variantLabel: 'Боксы', variants: [{ id: 'mixed', name: 'Разные' }, { id: 'brick', name: 'Кирпичные' }, { id: 'rusty', name: 'Ржавые железные' }],
    signLabel: 'Название на воротах', defaults: { length: 60, width: 34, height: 2.7, sign: 'ГСК «МОТОР»' },
    note: 'Ряды боксов с проездами, ограда, ворота и будка сторожа. Чем больше участок, тем больше рядов.',
  }),
  kiosk: point('Киоск', 'yards', 'yard', [4, 2.6, 2.8], { l: [2, 14], w: [1.8, 8] }, { hasColor: true }),
  busStop: point('Автобусная остановка', 'yards', 'transport', [5.4, 2.4, 2.7], { l: [3, 14] }, {
    variantLabel: 'Вид', variants: [{ id: 'arch', name: 'С арочной крышей' }, { id: 'soviet', name: 'Бетонная советская' }, { id: 'modern', name: 'Современный павильон' }],
    signLabel: 'Название остановки', hasColor: true, colorLabel: 'Цвет крыши', align: 'road', defaults: { length: 5.4, width: 2.4, height: 2.7, sign: 'УЛ. МИРА' },
    note: 'Рядом с дорогой сама разворачивается к проезжей части.',
  }),
  duga: spec({
    name: 'Загоризонтная РЛС «Дуга»', shape: 'point', layer: 'structures', tab: 'towers', variantLabel: 'Состояние',
    variants: [
      { id: 'rusty', name: 'Заброшенная, ржавая (как в Чернобыле-2)' },
      { id: 'galv', name: 'Действующая, оцинкованная' },
    ],
    defaults: { length: 780, width: 100, height: 150, tiers: 2 },
    fields: {
      length: f('Общая длина, м', 160, 1500), width: f('Глубина с контрфорсами, м', 40, 300),
      height: height(40, 220, 'Высота большого полотна, м'), tiers: f('Полотен (1 или 2)', 1, 2),
    },
    hasColor: true, colorLabel: 'Цвет стали', accentLabel: 'Цвет изоляторов',
    note: 'Стальные решётчатые колонны, ригели, ряды проводов с изоляторами и тыловые контрфорсы; второе полотно ниже и короче, рядом — отдельная мачта.',
  }),
  // ---------- Припять и Чернобыль: заброшенные здания Зоны отчуждения ----------
  pripyatPool: spec({
    name: 'Бассейн «Лазурный»', shape: 'point', layer: 'commerce', tab: 'sport', variantLabel: 'Вид',
    variants: [
      { id: 'glass', name: 'Бассейн «Лазурный»: с остеклённой стеной' },
      { id: 'plain', name: 'Бассейн «Лазурный»: глухой корпус с ленточными окнами', set: { length: 36, width: 26 } },
    ],
    defaults: { length: 44, width: 30, height: 9, sign: 'БАССЕЙН «ЛАЗУРНЫЙ»' },
    fields: { length: f('Длина, м', 20, 120), width: f('Ширина, м', 14, 80), height: height(5, 20, 'Высота стен, м') },
    signLabel: 'Название на крыше', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет букв', walls: true,
    note: 'Заброшенный бассейн: бетонный корпус, выбитые окна и остекление, вентшахты и ржавые буквы на крыше. Название можно изменить.',
  }),
  pripyatHotel: spec({
    name: 'Гостиница «Полесье»', shape: 'point', layer: 'commerce', tab: 'trade', variantLabel: 'Вид',
    variants: [
      { id: 'tower', name: 'Гостиница «Полесье»: девять этажей с входным корпусом' },
      { id: 'compact', name: 'Гостиница «Полесье»: пониже и короче', set: { length: 38, width: 20, height: 18 } },
    ],
    defaults: { length: 54, width: 26, height: 30, sign: 'ГОСТИНИЦА «ПОЛЕСЬЕ»' },
    fields: { length: f('Длина, м', 24, 130), width: f('Ширина, м', 16, 70), height: height(10, 70, 'Высота здания, м') },
    signLabel: 'Название на крыше', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет букв', walls: true,
    note: 'Рифлёные бетонные панели, низкий входной корпус с козырьком, выбитые окна и обвалившиеся секции верхнего этажа.',
  }),
  pripyatPalace: spec({
    name: 'ДК «Энергетик»', shape: 'point', layer: 'commerce', tab: 'public', variantLabel: 'Состояние',
    variants: [
      { id: 'abandoned', name: 'ДК «Энергетик»: заброшенный, терраса заросла деревьями' },
      { id: 'worn', name: 'ДК «Энергетик»: обшарпанный, остекление частично цело' },
    ],
    defaults: { length: 62, width: 34, height: 14, sign: 'ЭНЕРГЕТИК' },
    fields: { length: f('Длина, м', 30, 140), width: f('Ширина, м', 20, 70), height: height(8, 30, 'Высота здания, м') },
    signLabel: 'Название на фризе', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет букв', walls: true,
    note: 'Дворец культуры с колоннадой верхнего этажа, террасой и крупной надписью на кровле. Название можно изменить.',
  }),
  zoneHouse1: spec({
    name: 'Дом из Чернобыля 1', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Вид',
    variants: [
      { id: 'emblem', name: 'Дом из Чернобыля 1: 16 этажей с гербом на крыше' }, { id: 'emblem-live', name: 'Дом из Чернобыля 1: 16 этажей с гербом на крыше, жилой' },
      { id: 'plain', name: 'Дом из Чернобыля 1: 16 этажей с антенной', set: { length: 42 } }, { id: 'plain-live', name: 'Дом из Чернобыля 1: 16 этажей с антенной, жилой', set: { length: 42 } },
    ],
    defaults: { length: 48, width: 12.6, height: 45 },
    fields: { length: f('Длина, м', 18, 140), width: f('Ширина, м', 10, 24), height: height(10, 75, 'Высота, м (около 2,8 м на этаж)') },
    hasColor: true, colorLabel: 'Цвет панелей', accentLabel: 'Цвет герба', walls: true,
    note: 'Заброшенная панельная высотка: лоджии, окна в ленточной разбивке, подтёки, осыпавшаяся штукатурка. Жильцов нет: население не считается.',
  }),
  zoneSlab: spec({
    name: 'Дом из Чернобыля', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Этажность',
    variants: [
      { id: 'slab16', name: 'Дом из Чернобыля: плита, 16 этажей' }, { id: 'slab16-live', name: 'Дом из Чернобыля: плита, 16 этажей, жилой' },
      { id: 'slab9', name: 'Дом из Чернобыля: плита, 9 этажей', set: { length: 70, height: 25.2 } }, { id: 'slab9-live', name: 'Дом из Чернобыля: плита, 9 этажей, жилой', set: { length: 70, height: 25.2 } },
    ],
    defaults: { length: 64, width: 12, height: 45 },
    fields: { length: f('Длина, м', 18, 160), width: f('Ширина, м', 10, 24), height: height(8, 75, 'Высота, м (около 2,8 м на этаж)') },
    hasColor: true, colorLabel: 'Цвет бетона', walls: true,
    note: 'Заброшенная плита с рядами лоджий, торцом из бетонных блоков и наружной лестницей с площадками. Жильцов нет: население не считается.',
  }),
  zoneRuin: spec({
    name: 'Заброшка', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Вид',
    variants: [
      { id: 'block9', name: 'Заброшка: девятиэтажка с магазинами внизу' },
      { id: 'block5', name: 'Заброшка: пятиэтажка с магазинами', set: { length: 60, width: 13, height: 17 } },
      { id: 'shop', name: 'Заброшка: магазин в один этаж', set: { length: 24, width: 14, height: 5 } },
    ],
    defaults: { length: 40, width: 16, height: 27 },
    fields: { length: f('Длина, м', 12, 120), width: f('Ширина, м', 8, 40), height: height(3, 60, 'Высота, м') },
    hasColor: true, colorLabel: 'Цвет стен', walls: true,
    note: 'Заброшенный дом: сорванный жестяной навес, телефонные будки, берёзы и рябины на балконах, груды кирпича.',
  }),
  zoneWheel: spec({
    name: 'Колесо обозрения', shape: 'point', layer: 'structures', tab: 'public', variantLabel: 'Вид',
    variants: [
      { id: 'park', name: 'Колесо обозрения: как в Припяти, жёлтые кабинки' },
      { id: 'small', name: 'Колесо обозрения: малое, парковое', set: { length: 16, width: 5, height: 19 } },
    ],
    defaults: { length: 26, width: 7, height: 31 },
    fields: { length: f('Диаметр колеса, м', 8, 70), width: f('Глубина опор, м', 3, 14) },
    hasColor: true, colorLabel: 'Цвет обода и опор', accentLabel: 'Цвет кабинок',
    note: 'Ржавое колесо на А-образных опорах с жёлтыми кабинками. Число кабинок и спиц растёт вместе с диаметром.',
  }),
  checkpoint: spec({"name": "Блокпост", "shape": "point", "layer": "structures", "tab": "transport", "defaults": {"length": 14, "width": 5, "height": 3}, "fields": {"length": {"label": "Длина, м", "min": 11, "max": 24}}, "note": "Будка охраны и защита из бетонных блоков.", "variantLabel": "Вид", "variants": [{"id": "gate", "name": "Блокпост со шлагбаумом"}, {"id": "open", "name": "Блокпост без шлагбаума"}]}),
  barrierGate: spec({"name": "Шлагбаум", "shape": "point", "layer": "structures", "tab": "fences", "defaults": {"length": 6, "width": 1, "height": 1.2}, "fields": {"length": {"label": "Длина, м", "min": 3, "max": 12}}, "note": "Красно-белая стрела с тумбой."}),
  blockWall: spec({"name": "Бетонное ограждение", "shape": "point", "layer": "structures", "tab": "fences", "defaults": {"length": 12, "width": 1, "height": 2.8}, "fields": {"length": {"label": "Длина, м", "min": 2.4, "max": 60}}, "note": "", "variantLabel": "Вид", "variants": [{"id": "panel", "name": "Забор ПО-2 с колючей проволокой"}, {"id": "fbs", "name": "Бетонные блоки"}]}),
  guardTower: spec({"name": "Вышка наблюдения", "shape": "point", "layer": "structures", "tab": "towers", "defaults": {"length": 4, "width": 4, "height": 7}, "fields": {"height": {"label": "Высота площадки, м", "min": 4, "max": 14}}, "note": "", "variantLabel": "Вид", "variants": [{"id": "steel", "name": "Вышка охраны: стальная"}, {"id": "wood", "name": "Вышка охраны: деревянная"}]}),
  containers: spec({"name": "Контейнеры", "shape": "point", "layer": "structures", "tab": "industrial", "variantLabel": "Тип", "variants": [{"id": "c40", "name": "Контейнеры 40 футов"}, {"id": "c20", "name": "Контейнеры 20 футов"}, {"id": "mix", "name": "Терминал: стопки разной высоты"}, {"id": "reefer", "name": "Рефрижераторные контейнеры"}, {"id": "tank", "name": "Танк-контейнеры"}], "defaults": {"length": 12.2, "width": 2.5, "height": 2.6, "tiers": 1}, "fields": {"tiers": {"label": "Ярусов", "min": 1, "max": 6}, "length": {"label": "Длина площадки, м", "min": 6.1, "max": 80}, "width": {"label": "Ширина площадки, м", "min": 2.5, "max": 30}}, "hasColor": true, "colorLabel": "Единый цвет", "note": "Увеличьте площадку, чтобы собрать терминал."}),
  stalinTower: spec({"name": "Сталинская высотка", "shape": "point", "layer": "structures", "tab": "public", "variantLabel": "Здание", "variants": [{"id": "mgu", "name": "Сталинская высотка: главное здание МГУ"}, {"id": "kotel", "name": "Сталинская высотка: на Котельнической", "set": {"length": 120, "height": 165}}, {"id": "mid", "name": "Сталинская высотка: МИД", "set": {"length": 100, "height": 160}}], "defaults": {"length": 180, "width": 60, "height": 220}, "fields": {"length": {"label": "Длина, м", "min": 70, "max": 300}, "width": {"label": "Ширина, м", "min": 30, "max": 100}, "height": {"label": "Высота, м", "min": 80, "max": 260}}, "hasColor": true, "colorLabel": "Цвет стен", "note": "Декоративный объект: население не считается."}),
  dacha: spec({"name": "Дача", "shape": "point", "layer": "yards", "tab": "residential", "variantLabel": "Вид", "variants": [{"id": "board", "name": "Дача: щитовой домик"}, {"id": "frame", "name": "Дача: дом-шалаш", "set": {"length": 7, "width": 6}}, {"id": "wagon", "name": "Дача из вагончика", "set": {"length": 8, "width": 3}}, {"id": "modern", "name": "Дача: современный дом", "set": {"length": 10, "width": 7}}, {"id": "greenhouse", "name": "Дачная теплица", "set": {"length": 6, "width": 3}}], "defaults": {"length": 7, "width": 5, "height": 5}, "fields": {"length": {"label": "Длина, м", "min": 4, "max": 16}, "width": {"label": "Ширина, м", "min": 2.5, "max": 10}}, "hasColor": true, "colorLabel": "Цвет стен", "accentLabel": "Цвет крыши", "note": "Дачные постройки: население не считается."}),
  military: spec({"name": "Военный объект", "shape": "point", "layer": "structures", "tab": "public", "variantLabel": "Вид", "variants": [{"id": "barracks", "name": "Военная казарма", "set": {"length": 36, "width": 12}}, {"id": "gate", "name": "Ворота воинской части", "set": {"length": 8, "width": 1.2}}, {"id": "hangar", "name": "Арочный ангар", "set": {"length": 30, "width": 18}}, {"id": "tent", "name": "Армейская палатка", "set": {"length": 9, "width": 5}}, {"id": "truck", "name": "Армейский грузовик", "set": {"length": 8.6, "width": 2.8}}], "defaults": {"length": 36, "width": 12, "height": 8}, "fields": {"length": {"label": "Длина, м", "min": 4, "max": 80}, "width": {"label": "Ширина, м", "min": 1, "max": 40}}, "hasColor": true, "colorLabel": "Цвет", "note": "Декоративный объект: население не считается."}),
  zoneNpp: spec({
    name: 'Чернобыльская АЭС', shape: 'point', layer: 'structures', tab: 'industrial', variantLabel: 'Вид',
    variants: [
      { id: 'shelter', name: 'Чернобыльская АЭС: объект «Укрытие» и труба ВТ-2' },
      { id: 'blocks', name: 'Чернобыльская АЭС: энергоблоки без укрытия' },
    ],
    defaults: { length: 260, width: 150, height: 70 },
    fields: { length: f('Длина площадки, м', 120, 600), width: f('Ширина площадки, м', 70, 400), height: height(30, 120, 'Высота реакторного здания, м') },
    hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет полос трубы',
    note: 'Длинный машинный зал, реакторный блок, красно-белая труба (в два с лишним раза выше здания), галереи, резервуары и открытое распредустройство.',
  }),

  // ---------- обновление 1.4: дорожное оборудование ----------
  parkingMark: spec({
    name: 'Разметка стоянки', shape: 'point', layer: 'structures', tab: 'transport', variantLabel: 'Вид',
    variants: [
      { id: 'perp', name: 'Разметка стоянки: поперёк' },
      { id: 'angled', name: 'Разметка стоянки: ёлочкой' },
      { id: 'parallel', name: 'Разметка стоянки: вдоль бордюра', set: { length: 30, width: 2.5 } },
      { id: 'disabled', name: 'Разметка стоянки: для инвалидов', set: { length: 7.2 } },
    ],
    defaults: { length: 15.6, width: 5, height: 0.1 },
    fields: { length: f('Длина ряда, м', 3, 200), width: f('Глубина места, м', 2, 8) },
    note: 'Ставится на дорогу или площадку. Поворот — кнопкой или клавишей R.',
  }),
  trafficLight: spec({
    name: 'Светофор', shape: 'point', layer: 'structures', tab: 'transport', variantLabel: 'Вид',
    variants: [
      { id: 'cross4', name: 'Светофор: перекрёсток (4 стороны)', set: { length: 22, width: 22 } },
      { id: 'single', name: 'Светофор: одиночный на столбе', set: { length: 1.2, width: 1.2 } },
      { id: 'ped', name: 'Светофор: пешеходный переход', set: { length: 14, width: 1.2, height: 3.2 } },
    ],
    defaults: { length: 22, width: 22, height: 4.5, spacing: 25, beach: 0, tiers: 1 },
    fields: { length: f('Размер по оси X между столбами, м', 1, 60), width: f('Размер по оси Y между столбами, м', 1, 60), height: height(3, 8, 'Высота столба, м'), spacing: f('Зелёный сигнал, с', 5, 120), beach: f('Сдвиг цикла, с (для «зелёной волны»)', 0, 100) },
    align: 'junction',
    note: 'Поставьте рядом с перекрёстком: светофор сам встанет в его центр и развернётся по главной дороге. Две фазы: пока на одной дороге зелёный, на другой красный; зелёный мигает, затем жёлтый; перед включением зелёного — красный с жёлтым. Для пешеходов горит встречная фаза.',
  }),
  speedBump: point('Лежачий полицейский', 'structures', 'transport', [7, 0.9, 0.1], { l: [2, 30, 'Длина поперёк дороги, м'], w: [0.5, 3, 'Ширина, м'] }, {
    align: 'onRoad', note: 'Ставится на дорогу, сам разворачивается поперёк и растягивается на ширину проезжей части. Рядом поставьте знак «Искусственная неровность».',
  }),
  crosswalk: spec({
    name: 'Пешеходный переход', shape: 'point', layer: 'structures', tab: 'transport', variantLabel: 'Вид',
    variants: [
      { id: 'zebra', name: 'Пешеходный переход: «зебра» (разметка 1.14.1)' },
      { id: 'signed', name: 'Пешеходный переход: «зебра» со знаками 5.19.1 и 5.19.2' },
      { id: 'raised', name: 'Пешеходный переход: приподнятый («лежачий полицейский»)' },
    ],
    defaults: { length: 7, width: 4, height: 2.6 },
    fields: { length: f('Ширина дороги, м', 2, 40), width: f('Ширина перехода, м', 2.5, 8) },
    align: 'onRoad', note: 'Ставится на дорогу, сам разворачивается поперёк и растягивается на ширину проезжей части.',
  }),
  townSign: spec({
    name: 'Знак въезда в населённый пункт', shape: 'point', layer: 'structures', tab: 'transport', variantLabel: 'Вид',
    variants: [
      { id: 'white', name: 'Знак «Начало населённого пункта» (белый, 5.22)' },
      { id: 'blue', name: 'Знак «Начало населённого пункта» (синий, 5.23.1)' },
      { id: 'stela', name: 'Въездная стела с названием', set: { length: 9, width: 1.4, height: 5 } },
    ],
    defaults: { length: 2.6, width: 0.5, height: 3.4, sign: '' },
    fields: { height: height(2.5, 8, 'Высота знака, м') },
    signLabel: 'Название населённого пункта', signDefault: 'city', align: 'roadFacing',
    note: 'Ставится у дороги и поворачивается к едущим по ней; с обратной стороны — знак окончания населённого пункта. Название берётся из названия вашего города.',
  }),
  roadBoard: spec({
    name: 'Дорожная вывеска (указатель)', shape: 'point', layer: 'structures', tab: 'transport', variantLabel: 'Вид',
    variants: [
      { id: 'green', name: 'Указатель на магистрали (зелёный)' },
      { id: 'blue', name: 'Указатель в населённом пункте (синий)' },
    ],
    defaults: { length: 5, width: 0.5, height: 6, sign: 'МОСКВА 120 КМ' },
    fields: { length: f('Ширина щита, м', 2, 16), height: height(3, 9, 'Высота установки, м') },
    signLabel: 'Текст на указателе', align: 'roadFacing',
    note: 'Щит на двух стойках, повёрнут к едущим по дороге.',
  }),
  // ---------- обновление 1.4: дома по референсам ----------
  refBlock9: spec({
    name: 'Дом с надписью', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Состояние дома',
    variants: [
      { id: 'worn-live', name: 'Дом с надписью' },
      { id: 'worn', name: 'Дом с надписью: заброшенный' },
    ],
    defaults: { length: 48, width: 13, height: 25.2, sign: 'ВСЁ БУДЕТ ХОРОШО!', street: 'ул. Центральная', houseNo: '1', spacing: 12, beach: 4, density: 0.5 },
    fields: { length: f('Длина, м', 12, 300), width: f('Ширина, м', 9, 30), height: height(6, 120, 'Высота, м (около 2,8 м на этаж)'), spacing: f('Ширина баннера, м', 1, 300), beach: f('Высота баннера, м', 1, 120), density: f('Положение баннера по высоте, %', 0.1, 0.95) },
    hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет акцентных вставок', walls: true, signLabel: 'Светодиодная надпись на крыше', ledSign: true, address: true, banner: true,
    note: 'Девятиэтажка: этажи, окна, балконы и подъезды растут вместе с размерами. Новый жилой вид — чистый фасад; заброшенный — мрачный, облупленный, с заколоченными окнами. Декоративный объект: население не считается.',
  }),
  refStalin3: spec({
    name: 'Шлаковый дом', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Состояние дома',
    variants: [
      { id: 'ruin-live', name: 'Шлаковый дом' },
      { id: 'ruin', name: 'Шлаковый дом: заброшенный' },
    ],
    defaults: { length: 36, width: 14, height: 11.4, sign: '', street: 'ул. Центральная', houseNo: '2', spacing: 10, beach: 3.5, density: 0.5 },
    fields: { length: f('Длина, м', 14, 200), width: f('Ширина, м', 10, 24), height: height(4, 60, 'Высота стен, м (около 3,8 м на этаж)'), spacing: f('Ширина баннера, м', 1, 300), beach: f('Высота баннера, м', 1, 120), density: f('Положение баннера по высоте, %', 0.1, 0.95) },
    hasColor: true, colorLabel: 'Цвет штукатурки', accentLabel: 'Цвет кровли', walls: true, signLabel: 'Светодиодная надпись на крыше', ledSign: true, address: true, banner: true,
    note: 'Дом из шлакоблоков с вальмовой крышей, подъездами и балконами. Этажи, окна и подъезды растут вместе с размерами. Декоративный объект: население не считается.',
  }),
  refStripe10: spec({
    name: 'Панельная девятиэтажка с полосами', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Состояние дома',
    variants: [
      { id: 'stripe-live', name: 'Панельная девятиэтажка с полосами' },
      { id: 'stripe', name: 'Панельная девятиэтажка с полосами: заброшенная' },
    ],
    defaults: { length: 66, width: 12, height: 25.2, sign: '', street: 'ул. Центральная', houseNo: '3', spacing: 14, beach: 4.5, density: 0.5 },
    fields: { length: f('Длина, м', 12, 300), width: f('Ширина, м', 9, 30), height: height(6, 120, 'Высота, м (около 2,8 м на этаж)'), spacing: f('Ширина баннера, м', 1, 300), beach: f('Высота баннера, м', 1, 120), density: f('Положение баннера по высоте, %', 0.1, 0.95) },
    hasColor: true, colorLabel: 'Цвет панелей', accentLabel: 'Цвет полос', walls: true, signLabel: 'Светодиодная надпись на крыше', ledSign: true, address: true, banner: true,
    note: 'Типовая российская панелька: полосы, остеклённые лоджии, подъезды с козырьками. Этажи, окна и подъезды растут вместе с размерами. Баннеры можно повесить с любой стороны. Декоративный объект: население не считается.',
  }),
  // ---------- модели домов и машины из файлов ----------
  refSeries: spec({
      name: 'Дома по референсам',
      shape: 'point',
      layer: 'yards',
      tab: 'residential',
      variantLabel: 'Дом',
      variants: [
        { id: 'book', name: 'Дом-книга', set: { length: 110, width: 34, height: 60, beach: 0 } },
        { id: 'ship', name: 'Дом-корабль', set: { length: 120, width: 18, height: 48, beach: 4 } },
      ],
      defaults: { length: 120, width: 18, height: 48, sign: '' },
      fields: { length: f('Длина, м', 20, 400), width: f('Ширина, м', 10, 60), height: height(12, 200), beach: f('Подъезды дома-корабля (0 — убрать)', 0, 8) },
      signLabel: 'Вывеска (дом-книга)',
      hasColor: true,
      colorLabel: 'Цвет стен',
      accentLabel: 'Цвет огней',
      walls: true,
      note: 'При растягивании добавляются этажи и окна. Приносит баллы в рейтинге как жилой дом.',
    }),

  modelHouse: spec({
    name: 'Дом «Флагман»', shape: 'point', layer: 'yards', tab: 'residential', variantLabel: 'Модель',
    variants: [
      { id: 'panel70', name: 'Панельный дом 1970-х, 5 этажей «Флагман»', set: { length: 70.5, width: 15, height: 16 } },
    ],
    defaults: { length: 70.5, width: 15, height: 16 },
    fields: { length: f('Длина, м', 10, 500), width: f('Ширина, м', 6, 40), height: height(8, 90) },
    hasColor: true, colorLabel: 'Цвет стен',
    note: 'При изменении размеров добавляются или убираются этажи и секции. Декоративный объект: население не считается.',
  }),
  modelCar: spec({
    name: 'Автомобиль «Флагман»', shape: 'point', layer: 'yards', tab: 'transport', variantLabel: 'Модель',
    variants: [{ id: 'vaz2103', name: 'ВАЗ-2103 «Жигули» «Флагман»' }],
    defaults: { length: 4.12, width: 1.62, height: 1.44, sign: 'А000АА78' },
    fields: {},
    signLabel: 'Госномер (буква, 3 цифры, 2 буквы, регион): А123ВС78',
    hasColor: true, colorLabel: 'Цвет кузова',
  }),
  car: point('Автомобиль', 'yards', 'transport', [4.2, 1.75, 1.5], {}, {
    hasColor: true, variantLabel: 'Кузов',
    variants: [
      { id: 'sedan', name: 'ВАЗ-2101 «Копейка»', set: { length: 4.07, width: 1.61, height: 1.44 } },
      { id: 'hatch', name: 'ВАЗ-2109 «Девятка»', set: { length: 4, width: 1.65, height: 1.4 } },
      { id: 'van', name: 'УАЗ-452 «Буханка»', set: { length: 4.4, width: 1.95, height: 2.1 } },
      { id: 'bus', name: 'Автобус ПАЗ («Пазик»)', set: { length: 7, width: 2.5, height: 2.95 } },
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

  // ---------- торговля и услуги ----------
  mall: spec({
    name: 'Торговый центр', shape: 'point', layer: 'commerce', tab: 'trade', variantLabel: 'Архитектура',
    variants: [
      { id: 'modern', name: 'Современный из фасадных панелей' }, { id: 'glass', name: 'Стеклянный' }, { id: 'wave', name: 'С волнистой крышей' },
      { id: 'hyper', name: 'Гипермаркет-«коробка»' }, { id: 'brick', name: 'Кирпичный в стиле лофт' },
    ],
    defaults: { length: 80, width: 45, height: 15, tiers: 3, density: 0.55, sign: 'ТЦ «РАДУГА»' },
    fields: {
      length: f('Длина, м', 14, 400), width: f('Ширина, м', 10, 250), height: height(4, 80, 'Высота стен, м'),
      tiers: f('Этажей', 1, 12), density: f('Остекление фасада, %', 0.05, 1),
    },
    roofs: [{ id: 'flat', name: 'Плоская' }, { id: 'wave', name: 'Волна' }, { id: 'arch', name: 'Арочная' }, { id: 'gable', name: 'Двускатная' }, { id: 'skylight', name: 'Плоская со стеклянными фонарями' }],
    signLabel: 'Название на фасаде', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет отделки и кровли', walls: true,
    note: 'Меняйте архитектуру, крышу, этажность, остекление и цвета. Сложную форму соберите из нескольких корпусов.',
  }),
  shop: spec({
    name: 'Магазин', shape: 'point', layer: 'commerce', tab: 'trade', variantLabel: 'Вид магазина',
    variants: [
      { id: 'grocery', name: 'Продуктовый у дома', set: { sign: 'ПРОДУКТЫ «РОДНОЙ»' } },
      { id: 'discounter', name: 'Дискаунтер', set: { sign: 'КОПИЛКА · ДИСКАУНТЕР' } },
      { id: 'super', name: 'Супермаркет', set: { sign: 'СУПЕРМАРКЕТ «КАЛИНКА»' } },
      { id: 'gastronom', name: 'Советский гастроном', set: { sign: 'ГАСТРОНОМ' } },
      { id: 'pharmacy', name: 'Аптека', set: { sign: 'АПТЕКА' } },
      { id: 'bakery', name: 'Пекарня', set: { sign: 'ПЕКАРНЯ «КАРАВАЙ»' } },
      { id: 'flowers', name: 'Цветы', set: { sign: 'ЦВЕТЫ 24' } },
      { id: 'hardware', name: 'Стройматериалы', set: { sign: 'СТРОЙМАТЕРИАЛЫ' } },
    ],
    defaults: { length: 26, width: 15, height: 4.8, density: 0.7, sign: 'ПРОДУКТЫ «РОДНОЙ»' },
    fields: { length: f('Длина, м', 6, 120), width: f('Ширина, м', 5, 70), height: height(3, 14), density: f('Витрины, %', 0.05, 1) },
    roofs: [{ id: 'flat', name: 'Плоская' }, { id: 'gable', name: 'Двускатная' }],
    signLabel: 'Вывеска', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет вывески', walls: true, align: 'road',
  }),
  fastfood: spec({
    name: 'Быстрое питание', shape: 'point', layer: 'commerce', tab: 'trade', variantLabel: 'Заведение',
    variants: [
      { id: 'burger', name: 'Бургерная', set: { sign: 'БУРГЕРНАЯ «БУЛКА»' } },
      { id: 'chicken', name: 'Ресторан «курочка»', set: { sign: 'ХРУСТЯЩАЯ КУРОЧКА' } },
      { id: 'grill', name: 'Придорожный гриль', set: { sign: 'ГРИЛЬ-ЭКСПРЕСС' } },
      { id: 'coffee', name: 'Кофейня', set: { sign: 'КОФЕЙНЯ «ЗЁРНЫШКО»' } },
      { id: 'shawarma', name: 'Шаурма', set: { sign: 'ШАУРМА' } },
    ],
    defaults: { length: 24, width: 18, height: 4.6, sign: 'БУРГЕРНАЯ «БУЛКА»' },
    fields: { length: f('Длина участка, м', 7, 60), width: f('Глубина участка, м', 6, 45), height: height(2.8, 10) },
    signLabel: 'Вывеска', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Фирменный цвет', walls: true, align: 'road',
    note: 'На большом участке появляются летняя веранда, рекламная стела и окно выдачи для машин.',
  }),
  service: spec({
    name: 'Услуги', shape: 'point', layer: 'commerce', tab: 'trade', variantLabel: 'Вид',
    variants: [
      { id: 'tire', name: 'Шиномонтаж', set: { sign: 'ШИНОМОНТАЖ 24' } },
      { id: 'auto', name: 'Автосервис', set: { sign: 'АВТОСЕРВИС' } },
      { id: 'wash', name: 'Автомойка', set: { sign: 'АВТОМОЙКА' } },
      { id: 'parts', name: 'Автозапчасти', set: { sign: 'АВТОЗАПЧАСТИ' } },
      { id: 'repair', name: 'Мелкий ремонт', set: { sign: 'РЕМОНТ ОБУВИ · КЛЮЧИ' } },
      { id: 'market', name: 'Торговые павильоны', set: { sign: 'МИНИ-РЫНОК' } },
    ],
    defaults: { length: 18, width: 13, height: 4.2, sign: 'ШИНОМОНТАЖ 24' },
    fields: { length: f('Длина, м', 5, 80), width: f('Глубина участка, м', 5, 40), height: height(2.6, 9) },
    signLabel: 'Вывеска', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет вывески', align: 'road',
    note: 'Чем длиннее здание, тем больше боксов или павильонов.',
  }),
  shawarmaTent: spec({
    name: 'Палатка с шаурмой',
    shape: 'point',
    layer: 'commerce',
    tab: 'trade',
    variantLabel: 'Вид',
    variants: [
      { id: 'classic', name: 'Палатка с шаурмой: арочный навес, окно выдачи, меню' },
      { id: 'small', name: 'Палатка с шаурмой: малая', set: { length: 4.8, width: 2.8, height: 2.5 } },
    ],
    defaults: { length: 7.2, width: 3.6, height: 2.6, sign: 'ШАУРМА', welcome: 'Добро пожаловать!', bye: 'Приятного аппетита!', caption: 'БУРГЕРЫ · СВЕЖАЯ ВЫПЕЧКА · НАПИТКИ', menu: 'Шаурма свиная — 220\nШаурма куриная — 170\nЛюля-кебаб — 180\nГиро — 150\nХачапури — 70\nСамса — 70\nХот-дог — 80\nГамбургер — 80\nЧай — 30\nКофе — 35' },
    fields: { length: f('Длина, м', 3.6, 14), width: f('Ширина, м', 2.4, 6), height: height(2.2, 3.6, 'Высота стен, м') },
    signLabel: 'Название на вывеске',
    hasColor: true,
    colorLabel: 'Цвет стен',
    accentLabel: 'Цвет навеса',
    align: 'road',
    note: 'Своё название, подпись и меню с ценами; картинки на торцах, задней стенке и нижних панелях (проходят проверку модератором). Ставится у дороги: окнами к проезжей части.',
  }),
  gasStationPro: spec({
    name: 'АЗС улучшенная',
    shape: 'point',
    layer: 'commerce',
    tab: 'trade',
    variantLabel: 'Вид',
    variants: [
      { id: 'modern', name: 'АЗС улучшенная: навес, магазин, ценовая стела' },
      { id: 'compact', name: 'АЗС улучшенная: малая', set: { length: 44, width: 34 } },
    ],
    defaults: { length: 64, width: 46, height: 5.6, sign: 'АЗС' },
    fields: { length: f('Длина участка, м', 30, 150), width: f('Глубина участка, м', 24, 100), height: height(4.5, 8, 'Высота навеса, м') },
    signLabel: 'Название',
    hasColor: true,
    colorLabel: 'Цвет здания',
    accentLabel: 'Фирменный цвет',
    align: 'road',
    note: 'Навес с подсвеченной кромкой, острова с колонками, магазин со стеклянным фасадом, ценовая стела, резервуары и фонари. Ставится рядом с дорогой: сама разворачивается и встаёт въездами к проезжей части. Машин на участке нет.',
  }),
  gasStation: spec({
    name: 'Заправка (АЗС)', shape: 'point', layer: 'commerce', tab: 'trade',
    defaults: { length: 44, width: 28, height: 5.6, sign: 'АЗС «СЕВЕРНАЯ»' },
    fields: { length: f('Длина участка, м', 26, 90), width: f('Глубина участка, м', 20, 60), height: height(4.2, 9, 'Высота навеса, м') },
    signLabel: 'Название', accentLabel: 'Цвет навеса', align: 'road',
    note: 'Поставьте рядом с дорогой: заправка сама развернётся и пристроится въездами к проезжей части.',
  }),

  // ---------- спорт ----------
  icePalace: spec({
    name: 'Хоккейный дворец', shape: 'point', layer: 'commerce', tab: 'sport', variantLabel: 'Архитектура',
    variants: [{ id: 'classic', name: 'Советский с пилонами' }, { id: 'vault', name: 'С арочной крышей' }, { id: 'glass', name: 'С остеклённым фойе' }],
    defaults: { length: 84, width: 54, height: 15, sign: 'ЛЕДОВЫЙ ДВОРЕЦ «КРИСТАЛЛ»' },
    fields: { length: f('Длина, м', 36, 220), width: f('Ширина, м', 24, 140), height: height(8, 45) },
    roofs: [{ id: 'flat', name: 'Плоская с карнизом' }, { id: 'arch', name: 'Арочная' }, { id: 'wave', name: 'Волна' }],
    signLabel: 'Название на здании', hasColor: true, colorLabel: 'Цвет стен', accentLabel: 'Цвет отделки', walls: true,
  }),
  yardField: spec({
    name: 'Дворовый стадион', shape: 'point', layer: 'commerce', tab: 'sport', variantLabel: 'Вид',
    variants: [{ id: 'dirt', name: 'Грунтовое поле с сеткой' }, { id: 'boards', name: 'Коробка с деревянными бортами' }, { id: 'turf', name: 'Искусственный газон' }],
    defaults: { length: 32, width: 19, height: 3 },
    fields: { length: f('Длина, м', 14, 70), width: f('Ширина, м', 9, 45), height: height(0.8, 6, 'Высота ограждения, м') },
    signLabel: 'Табличка у входа',
  }),
  stadium: spec({
    name: 'Футбольный стадион', shape: 'point', layer: 'commerce', tab: 'sport', variantLabel: 'Вид',
    variants: [{ id: 'city', name: 'Городской с беговыми дорожками' }, { id: 'arena', name: 'Футбольная арена под крышей' }, { id: 'small', name: 'Малый с одной трибуной' }],
    defaults: { length: 170, width: 125, height: 9, sign: 'СТАДИОН «ТРУД»' },
    fields: { length: f('Длина, м', 70, 340), width: f('Ширина, м', 50, 260), height: height(2.5, 45, 'Высота трибун, м') },
    signLabel: 'Название над входом', hasColor: true, colorLabel: 'Цвет стен и конструкций', accentLabel: 'Цвет сидений',
  }),

  // ---------- железнодорожная станция ----------
  railStation: spec({
    name: 'Станция ЖД (платформа)', shape: 'point', layer: 'commerce', tab: 'transport', variantLabel: 'Вид',
    variants: [{ id: 'pavilion', name: 'С навесом и павильоном кассы' }, { id: 'canopy', name: 'С длинным навесом' }, { id: 'bare', name: 'Только платформа' }],
    defaults: { length: 200, width: 6, height: 1.1, sign: 'БЕРЁЗКИ' },
    fields: { length: f('Длина платформы, м', 40, 600), width: f('Ширина платформы, м', 3.5, 16), height: height(0.3, 1.6, 'Высота платформы, м') },
    signLabel: 'Название станции', align: 'rail',
    note: 'Поставьте рядом с путями: платформа сама встанет вдоль них. Название появляется на табличках по всей длине.',
  }),
} satisfies Record<string, FeatureSpec>;

export type FeatureType = keyof typeof FEATURE_SPECS;

/** Объекты Припяти и Зоны: показываются и в своих разделах, и во вкладке «Чернобыль». */
export const ZONE_TYPES: readonly FeatureType[] = ['pripyatPool', 'pripyatHotel', 'pripyatPalace', 'zoneHouse1', 'zoneSlab', 'zoneRuin', 'zoneWheel', 'zoneNpp', 'duga'];

// праздничная подсветка высотных ориентиров: режим (tiers), цвет (accent), скорость (spacing), яркость (density)
for (const t of ['ostankino', 'moscowCity', 'stalinTower', 'refSeries'] as const) {
  const s = FEATURE_SPECS[t];
  s.defaults = { ...s.defaults, spacing: 1, density: 0.7, tiers: 1 };
  s.fields = { ...s.fields, spacing: f('Скорость подсветки', 0.3, 4), density: f('Яркость подсветки', 0.1, 1) };
}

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
  specOf(type).variants!.filter((v) => !v.id.endsWith('-live')).map((v) => preset(type, v.id, names ? { name: names(v) } : {}));

export const FEATURE_PRESETS: FeaturePreset[] = [
  ...each('izba'),
  ...each('zoneHouse1'),
  ...each('zoneSlab'),
  ...each('zoneRuin'),
  ...each('dachaPlot'),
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

  ...each('surface'),
  ...each('path'),

  preset('playgroundSoviet'),
  preset('playgroundModern'),
  ...(['sandbox', 'mushroom', 'swing', 'slide', 'rocket', 'carousel', 'climber', 'workout', 'hockey', 'bench', 'gazebo', 'domino', 'carpetRack', 'laundry', 'flowerbed', 'rakushka'] as FeatureType[]).map((t) => preset(t)),
  preset('newYearTree'),
  preset('kgPavilion'),
  preset('billboard'),
  preset('well'),
  ...each('manhole'),
  ...each('gate'),
  preset('house16'),
  preset('flowers'),
  ...each('yardExtra'),
  ...each('roadSign', (v) => `Знак «${v.name}»`),
  ...each('trash', (v) => (v.id === 'site' ? v.name : `Помойка: ${v.name.toLowerCase()}`)),
  ...each('garage', (v) => `Гараж ${v.name.toLowerCase()}`),
  ...each('garageRow', (v) => `Гаражи ${v.name.toLowerCase()}`),
  preset('kiosk'),
  preset('garageCoop'),
  ...each('refSeries'),
  ...each('modelHouse'),
  ...each('modelCar'),
  ...each('car'),

  ...each('fence'),

  preset('guyedMast', '', { key: 'rc9', name: 'Радиомачта типа РЦ-9', params: { height: 215 } }),
  preset('radioCenter', '', { key: 'rc9', name: 'Радиоцентр типа РЦ-9 (ряд мачт)' }),
  preset('latticeTower'),
  preset('shukhov'),
  preset('tvTower'),
  preset('cellTower'),
  ...each('duga', (v) => (v.id === 'rusty' ? 'Дуга: заброшенная РЛС (Чернобыль-2)' : 'Дуга: действующая РЛС')),
  preset('duga', 'rusty', { key: 'single', name: 'Дуга: одно полотно', params: { length: 520, tiers: 1 } }),
  ...each('lamp', (v) => `Фонарь: ${v.name.toLowerCase()}`),
  ...each('lampLine', (v) => `Ряд фонарей: ${v.name.toLowerCase()}`),
  ...each('utilityLine'),
  ...each('powerLine'),

  preset('pipeRack'),
  preset('heatPipe'),
  preset('conveyor'),
  ...each('checkpoint'), preset('barrierGate'), ...each('blockWall'), ...each('guardTower'), 
  ...each('containers'),
  ...each('stalinTower'),
  ...each('schoolH'),
  preset('whiteHouse'),
  preset('ostankino'),
  preset('rt64'),
  ...each('monument'),
  ...each('moscowCity'),
  ...each('dacha'),
  ...each('military'),
  ...each('zoneNpp'),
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

  ...each('mall', (v) => (v.id === 'hyper' ? v.name : `ТЦ: ${v.name.toLowerCase()}`)),
  preset('gasStation'),
  ...each('gasStationPro'),
  preset('shawarmaTent', 'classic', { key: '' , name: 'Палатка с шаурмой' }),
  preset('shawarmaTent', 'small', { key: 'small', name: 'Палатка с шаурмой: малая' }),
  ...each('shop'),
  ...each('fastfood'),
  ...each('service'),
  ...each('pripyatHotel'),

  preset('icePalace'),
  ...each('yardField'),
  ...each('stadium'),

  ...each('pripyatPool'),
  ...each('pripyatPalace'),

  ...each('zoneWheel'),
  preset('railStation'),
  preset('trafficLight', 'cross4'), preset('trafficLight', 'single'), preset('trafficLight', 'ped'),
  preset('speedBump'),
  ...each('parkingMark'),
  ...each('crosswalk'),
  ...each('townSign'),
  ...each('roadBoard'),
  preset('refBlock9', 'worn-live', { key: 'live', name: 'Дом с надписью' }), preset('refBlock9', 'worn', { key: 'ruin', name: 'Дом с надписью: заброшенный' }),
  preset('refStalin3', 'ruin-live', { key: 'live', name: 'Шлаковый дом' }), preset('refStalin3', 'ruin', { key: 'ruin', name: 'Шлаковый дом: заброшенный' }),
  preset('refStripe10', 'stripe-live', { key: 'live', name: 'Панельная девятиэтажка с полосами' }),
  preset('refStripe10', 'stripe', { key: 'ruin', name: 'Панельная девятиэтажка с полосами: заброшенная' }),
  ...each('busStop', (v) => `Остановка: ${v.name.toLowerCase()}`),
];

const BY_ID = new Map(FEATURE_PRESETS.map((p) => [p.id, p]));
export const getFeaturePreset = (id: string | null | undefined): FeaturePreset | undefined => (id ? BY_ID.get(id) : undefined);
