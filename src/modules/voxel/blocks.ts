/**
 * Каталог блоков кубического режима. Блок = материал + форма. Идентификатор блока — строка (она и попадает
 * в сохранение), поэтому новые блоки можно добавлять в любое место списка, не ломая старые миры.
 * Переименовывать и удалять уже выпущенные идентификаторы нельзя.
 */

export type ShapeKind =
  | 'cube' | 'slab' | 'stairs' | 'wedge' | 'corner' | 'pyramid'
  | 'pane' | 'fence' | 'door' | 'ladder' | 'torch' | 'lantern' | 'plant';

export type BlockCategory = 'build' | 'nature' | 'stairs' | 'roof' | 'objects' | 'light';

export const CATEGORY_NAMES: Record<BlockCategory, string> = {
  build: 'Блоки',
  stairs: 'Ступени',
  roof: 'Крыши',
  objects: 'Окна и двери',
  light: 'Свет',
  nature: 'Природа',
};

export const CATEGORY_ORDER: BlockCategory[] = ['build', 'stairs', 'roof', 'objects', 'light', 'nature'];

export interface BlockTextures { top: string; side: string; bottom: string }

export interface BlockDef {
  id: string;
  name: string;
  shape: ShapeKind;
  category: BlockCategory;
  tex: BlockTextures;
  /** Полный непрозрачный куб: закрывает соседние грани и не пропускает свет. */
  opaque: boolean;
  /** Уровень собственного света 0–15. */
  light: number;
  unbreakable?: boolean;
}

const all = (t: string): BlockTextures => ({ top: t, side: t, bottom: t });

const defs: BlockDef[] = [];

function add(id: string, name: string, shape: ShapeKind, category: BlockCategory, tex: BlockTextures | string, extra: Partial<BlockDef> = {}): void {
  defs.push({
    id, name, shape, category,
    tex: typeof tex === 'string' ? all(tex) : tex,
    opaque: shape === 'cube',
    light: 0,
    ...extra,
  });
}

// ---------- строительные кубы ----------
add('brick', 'Кирпич красный', 'cube', 'build', 'brick');
add('brick_white', 'Кирпич белый', 'cube', 'build', 'brick_white');
add('brick_yellow', 'Кирпич жёлтый', 'cube', 'build', 'brick_yellow');
add('concrete', 'Бетон серый', 'cube', 'build', 'concrete');
add('concrete_white', 'Бетон белый', 'cube', 'build', 'concrete_white');
add('concrete_black', 'Бетон чёрный', 'cube', 'build', 'concrete_black');
add('concrete_red', 'Бетон красный', 'cube', 'build', 'concrete_red');
add('concrete_yellow', 'Бетон жёлтый', 'cube', 'build', 'concrete_yellow');
add('concrete_green', 'Бетон зелёный', 'cube', 'build', 'concrete_green');
add('concrete_blue', 'Бетон синий', 'cube', 'build', 'concrete_blue');
add('panel', 'Панель', 'cube', 'build', 'panel');
add('plaster', 'Штукатурка бежевая', 'cube', 'build', 'plaster');
add('planks', 'Доски светлые', 'cube', 'build', 'planks');
add('planks_dark', 'Доски тёмные', 'cube', 'build', 'planks_dark');
add('log', 'Бревно', 'cube', 'build', { top: 'log_top', side: 'log_side', bottom: 'log_top' });
add('cobble', 'Булыжник', 'cube', 'build', 'cobble');
add('stone_brick', 'Каменный кирпич', 'cube', 'build', 'stone_brick');
add('metal', 'Металл', 'cube', 'build', 'metal');
add('asphalt', 'Асфальт', 'cube', 'build', 'asphalt');
add('tiles', 'Плитка', 'cube', 'build', 'tiles');
add('bookshelf', 'Книжный шкаф', 'cube', 'build', { top: 'planks', side: 'bookshelf', bottom: 'planks' });
add('crate', 'Ящик', 'cube', 'build', 'crate');

// ---------- природа и подземные породы ----------
add('grass', 'Дёрн', 'cube', 'nature', { top: 'grass_top', side: 'grass_side', bottom: 'dirt' });
add('dirt', 'Земля', 'cube', 'nature', 'dirt');
add('stone', 'Камень', 'cube', 'nature', 'stone');
add('sand', 'Песок', 'cube', 'nature', 'sand');
add('gravel', 'Гравий', 'cube', 'nature', 'gravel');
add('coal_ore', 'Угольная руда', 'cube', 'nature', 'coal_ore');
add('iron_ore', 'Железная руда', 'cube', 'nature', 'iron_ore');
add('gold_ore', 'Золотая руда', 'cube', 'nature', 'gold_ore');
add('leaves', 'Листва', 'cube', 'nature', 'leaves', { opaque: false });
add('flower_red', 'Красный цветок', 'plant', 'nature', 'flower_red', { opaque: false });
add('flower_yellow', 'Жёлтый цветок', 'plant', 'nature', 'flower_yellow', { opaque: false });
add('tall_grass', 'Трава', 'plant', 'nature', 'tall_grass', { opaque: false });
add('bedrock', 'Коренная порода', 'cube', 'nature', 'bedrock', { unbreakable: true });

// ---------- ступени и плиты ----------
const STEP_MATERIALS: Array<[string, string, string]> = [
  ['brick', 'кирпич', 'brick'],
  ['concrete', 'бетон', 'concrete'],
  ['planks', 'дерево', 'planks'],
  ['planks_dark', 'тёмное дерево', 'planks_dark'],
  ['cobble', 'булыжник', 'cobble'],
  ['stone_brick', 'каменный кирпич', 'stone_brick'],
];
for (const [id, name, tex] of STEP_MATERIALS) add(`${id}_stairs`, `Ступени: ${name}`, 'stairs', 'stairs', tex, { opaque: false });
for (const [id, name, tex] of STEP_MATERIALS) add(`${id}_slab`, `Плита: ${name}`, 'slab', 'stairs', tex, { opaque: false });

// ---------- треугольные элементы крыш ----------
const ROOF_MATERIALS: Array<[string, string, string]> = [
  ['roof_red', 'красная черепица', 'roof_red'],
  ['roof_dark', 'тёмная черепица', 'roof_dark'],
  ['roof_green', 'зелёный металл', 'roof_green'],
  ['roof_wood', 'дерево', 'planks_dark'],
];
for (const [id, name, tex] of ROOF_MATERIALS) {
  add(`${id}_wedge`, `Скат: ${name}`, 'wedge', 'roof', tex, { opaque: false });
  add(`${id}_corner`, `Угол крыши: ${name}`, 'corner', 'roof', tex, { opaque: false });
  add(`${id}_pyramid`, `Шатёр: ${name}`, 'pyramid', 'roof', tex, { opaque: false });
  add(`${id}_block`, `Блок: ${name}`, 'cube', 'roof', tex);
  add(`${id}_slab`, `Плита: ${name}`, 'slab', 'roof', tex, { opaque: false });
}

// ---------- окна, двери и прочие объекты ----------
add('glass', 'Стеклянный блок', 'cube', 'objects', 'glass', { opaque: false });
add('glass_pane', 'Стеклянная панель', 'pane', 'objects', 'glass', { opaque: false });
add('window_white', 'Окно белое', 'pane', 'objects', 'window_white', { opaque: false });
add('window_wood', 'Окно деревянное', 'pane', 'objects', 'window_wood', { opaque: false });
add('bars', 'Решётка', 'pane', 'objects', 'bars', { opaque: false });
add('door_wood', 'Дверь деревянная', 'door', 'objects', { top: 'door_wood_top', side: 'door_wood_bottom', bottom: 'door_wood_bottom' }, { opaque: false });
add('door_white', 'Дверь белая', 'door', 'objects', { top: 'door_white_top', side: 'door_white_bottom', bottom: 'door_white_bottom' }, { opaque: false });
add('door_metal', 'Дверь металлическая', 'door', 'objects', { top: 'door_metal_top', side: 'door_metal_bottom', bottom: 'door_metal_bottom' }, { opaque: false });
add('ladder', 'Лестница-стремянка', 'ladder', 'objects', 'ladder', { opaque: false });
add('fence_wood', 'Забор деревянный', 'fence', 'objects', 'planks', { opaque: false });
add('fence_dark', 'Забор тёмный', 'fence', 'objects', 'planks_dark', { opaque: false });
add('fence_metal', 'Забор металлический', 'fence', 'objects', 'metal', { opaque: false });

// ---------- свет ----------
add('torch', 'Факел', 'torch', 'light', 'torch', { opaque: false, light: 14 });
add('lantern', 'Фонарь', 'lantern', 'light', 'lantern', { opaque: false, light: 15 });
add('lamp', 'Светящийся блок', 'cube', 'light', 'lamp', { light: 15 });

export const BLOCKS: readonly BlockDef[] = defs;

/** Номер 0 зарезервирован для воздуха. Номера живут только в памяти. */
const byIndex: Array<BlockDef | null> = [null, ...defs];
const indexById = new Map<string, number>(defs.map((d, i) => [d.id, i + 1]));

export const AIR = 0;

/**
 * Значение ячейки: номер блока в старших разрядах и состояние в младших 8:
 * биты 0–1 — направление (0 — север/+Y, 1 — восток/+X, 2 — юг, 3 — запад),
 * бит 2 — перевёрнут (верхняя плита, ступени и скаты вверх ногами; у факела — «на стене»),
 * бит 3 — открыт (дверь), бит 4 — верхняя половина двери.
 */
export const STATE = { facing: 3, flip: 4, open: 8, upper: 16 } as const;

export const makeValue = (index: number, state = 0): number => (index << 8) | (state & 255);
export const indexOfValue = (v: number): number => v >> 8;
export const stateOfValue = (v: number): number => v & 255;
export const defOfValue = (v: number): BlockDef | null => byIndex[v >> 8] ?? null;
export const blockIndex = (id: string): number => indexById.get(id) ?? 0;
export const blockById = (id: string): BlockDef | null => byIndex[blockIndex(id)] ?? null;
export const valueOf = (id: string, state = 0): number => {
  const i = blockIndex(id);
  return i === 0 ? AIR : makeValue(i, state);
};

export const isOpaqueValue = (v: number): boolean => defOfValue(v)?.opaque === true;
export const lightOfValue = (v: number): number => defOfValue(v)?.light ?? 0;

export const DEFAULT_HOTBAR: readonly string[] = ['brick', 'concrete', 'planks', 'glass_pane', 'door_wood', 'brick_stairs', 'roof_red_wedge', 'torch', 'lantern'];
