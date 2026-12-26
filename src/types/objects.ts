import type { FacadeStyle, WallSide } from '@/modules/buildings/facade';
import type { FeatureType } from '@/modules/features/catalog';
import type { Vec2 } from './project';

/**
 * Жизненный цикл объекта для хронологии: построен, реконструирован, закрыт (не используется),
 * снесён и свободная история изменений. null — год неизвестен или событие не происходило.
 */
export interface Lifecycle {
  yearBuilt: number | null;
  yearReconstructed: number | null;
  yearClosed: number | null;
  yearDemolished: number | null;
  history: string;
}

export type ObjectCategory = 'residential' | 'public' | 'industrial' | 'transport';
export type BuildingMaterial = 'panel' | 'brick' | 'monolith' | 'block' | 'metal' | 'other';

/**
 * Здание — прямоугольник в метрах: центр, длина (вдоль локальной оси X), ширина (вдоль Y)
 * и поворот в градусах против часовой стрелки (север — вверх). 2D и 3D читают эту же модель.
 * Объект хранится отдельной записью; удаление — «надгробие» (deletedAt) для будущей синхронизации.
 */
export interface BuildingObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'building';
  name: string;
  category: ObjectCategory;
  templateId: string | null;
  center: Vec2;
  rotation: number;
  length: number;
  width: number;
  floors: number;
  floorHeight: number;
  yearBuilt: number | null;
  material: BuildingMaterial;
  facadeColor: string;
  /** Тип фасада, выбранный вручную; нет или null — определяется по шаблону. */
  facadeStyle?: FacadeStyle | null;
  /** Стены без окон. */
  blankWalls?: WallSide[];
  /** Отдельно убранные окна: «стена:ось:этаж». */
  blankCells?: string[];
  /** Адресная табличка: улица, номер, сторона (front, back, left, right, none — без таблички). Нет — значения по умолчанию. */
  street?: string;
  houseNo?: string;
  plate?: string;
  /** Подсветка на крыше высотного дома: режим (2–6, нет — выключена), цвет, скорость и яркость. */
  fx?: number;
  fxColor?: string;
  fxSpeed?: number;
  fxInt?: number;
  sections: number;
  entrances: number;
  /** Число жителей вручную; null — расчёт по площади и плотности заселения. */
  residents: number | null;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

export type RoadCategory = 'yard' | 'street' | 'collector' | 'arterial' | 'highway';
export type RoadSurface = 'asphalt' | 'concrete' | 'cobble' | 'gravel' | 'dirt';
/** Уровень участка: на земле, мост/эстакада (приподнят) или подземный участок. */
export type LinearLevel = 'ground' | 'bridge' | 'tunnel';

/**
 * Автомобильная дорога: ось — ломаная (или сглаженная кривая через те же точки) в метрах.
 * Ширина проезжей части = полосы × ширина полосы + разделительная полоса, если не задана вручную.
 */
export interface RoadObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'road';
  name: string;
  category: RoadCategory;
  points: Vec2[];
  /** Замкнутая ось (кольцевой перекрёсток). */
  closed: boolean;
  /** Плавная кривая через точки (центрированный сплайн Катмулла — Рома). */
  curved: boolean;
  lanes: number;
  laneWidth: number;
  median: number;
  widthOverride: number | null;
  sidewalk: number;
  surface: RoadSurface;
  oneWay: boolean;
  lighting: boolean;
  /** Бордюр вдоль проезжей части (у старых дорог выключен). */
  curb: boolean;
  /** Фонарные столбы вдоль дороги: нет, с одной стороны, с обеих, по осевой (на разделительной полосе). */
  lamps: RoadLamps;
  /** Окраска бордюра: обычный или бело-серый чередующийся. */
  curbStyle: 'plain' | 'striped';
  /** Сплошная краевая линия 1.2.1 вдоль обочины. */
  edgeLine: boolean;
  /** Обочина, м (0 — нет). */
  shoulder: number;
  /** Металлический отбойник по краям дороги (за обочиной). */
  guardrail: 'none' | 'one' | 'both';
  /** Мост и эстакада: высота полотна над землёй, м, и наличие съездов на концах. */
  /** Скругление углов на перекрёстках, м (общее) и отдельно для примыкания в начале и в конце дороги (null — общее). */
  cornerRadius: number;
  cornerStart: number | null;
  cornerEnd: number | null;
  /** Вид отбойника у края дороги и бетонный отбойник на разделительной полосе. */
  guardType: 'metal' | 'concrete';
  medianGuard: boolean;
  deckHeight: number;
  rampStart: boolean;
  rampEnd: boolean;
  level: LinearLevel;
  yearBuilt: number | null;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

export type RoadLamps = 'none' | 'one' | 'both' | 'median';

export type RailPurpose = 'main' | 'station' | 'siding' | 'industrial' | 'yard' | 'depot';
export type Electrification = 'none' | 'dc3000' | 'ac25000';
export type RailType = 'R50' | 'R65' | 'R75';
export type SleeperType = 'concrete' | 'wood';

/**
 * Железнодорожный путь (или группа параллельных путей): ось группы — ломаная в метрах,
 * пути лежат параллельно с заданным расстоянием между осями (междупутье).
 */
export interface RailwayObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'railway';
  name: string;
  purpose: RailPurpose;
  points: Vec2[];
  curved: boolean;
  trackCount: number;
  /** Расстояние между осями соседних путей, м. */
  trackSpacing: number;
  /** Ширина колеи, мм. */
  gauge: number;
  railType: RailType;
  sleepers: SleeperType;
  electrification: Electrification;
  yearBuilt: number | null;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

export type DistrictType =
  | 'historic' | 'old-residential' | 'khrushchev' | 'modern' | 'industrial' | 'factory-zone'
  | 'private' | 'suburb' | 'dacha' | 'transport-hub' | 'warehouse';

/** Район: многоугольник границы. Показатели (площадь, число зданий и предприятий, население) считаются по объектам внутри. */
export interface DistrictObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'district';
  name: string;
  districtType: DistrictType;
  points: Vec2[];
  description: string;
  /** Население района вручную; null — сумма по жилым зданиям внутри. */
  residentsOverride: number | null;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

export type EnterpriseSignificance = 'local' | 'regional' | 'national';

/** Предприятие: территория (многоугольник) и карточка. Корпуса — здания внутри территории. */
export interface EnterpriseObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'enterprise';
  name: string;
  /** Тип производства (свободный текст: «машиностроение», «металлургия»…). */
  production: string;
  points: Vec2[];
  employees: number | null;
  products: string;
  /** Производственная мощность (свободный текст). */
  capacity: string;
  significance: EnterpriseSignificance;
  /** Пояснение к железнодорожным связям; наличие путей на территории определяется автоматически. */
  railNote: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

/**
 * Объект окружения (природа, двор, забор, вышка, столбы, промышленная конструкция).
 * Точечный: points[0] — центр, length/width — пятно, rotation — поворот. Линейный и площадной — по точкам.
 * Тип, его параметры и пределы описаны в modules/features/catalog.ts.
 */
export interface FeatureObject extends Lifecycle {
  id: string;
  projectId: string;
  kind: 'feature';
  type: FeatureType;
  variant: string;
  name: string;
  points: Vec2[];
  rotation: number;
  length: number;
  width: number;
  height: number;
  spacing: number;
  density: number;
  /** Ширина песчаного берега, м. */
  beach: number;
  tiers: number;
  curved: boolean;
  color: string;
  /** Надпись на объекте (название ТЦ, стадиона, станции…). */
  sign: string;
  /** Второй цвет (вывеска, отделка); '' — по умолчанию. */
  accent: string;
  /** Подсветка вывески ночью: '' | backlight | neon | letters. */
  signLight: string;
  signLightColor: string;
  /** Картинка игрока на тыльной стороне рекламного щита (JPEG, data-URL). */
  adImage: string;
  /** Ещё три картинки игрока (палатка с шаурмой: торцы, задняя стенка, нижние панели), их положение и подпись, меню. */
  adImage2: string;
  adImage3: string;
  adImage4: string;
  adFits: string;
  caption: string;
  /** надписи над окнами палатки */
  welcome: string;
  bye: string;
  menu: string;
  adZoom: number;
  adX: number;
  adY: number;
  /** Вид крыши у зданий-объектов; '' — по умолчанию для варианта. */
  roof: string;
  /** Глухие стены: перечень сторон через запятую. */
  blank: string;
  /** Адресная табличка: название улицы и номер дома. */
  street: string;
  houseNo: string;
  /** Сторона дома с адресной табличкой: front, back, left, right или none (без таблички). */
  plate: string;
  /** Стороны дома, на которых висит баннер с картинкой игрока (через запятую). */
  banner: string;
  seed: number;
  createdAt: string;
  updatedAt: string;
  rev: number;
  deletedAt: string | null;
}

export type PolygonObject = DistrictObject | EnterpriseObject;

export type LinearObject = RoadObject | RailwayObject;

/** Новые виды объектов (районы, предприятия…) добавляются в объединение. */
export type CityObject = BuildingObject | RoadObject | RailwayObject | DistrictObject | EnterpriseObject | FeatureObject;

/** Объекты, заданные списком точек (линии и многоугольники). */
export type PointsObject = RoadObject | RailwayObject | DistrictObject | EnterpriseObject | FeatureObject;

/** Частичное изменение объекта любого вида. */
export type ObjectPatch = Partial<BuildingObject> | Partial<RoadObject> | Partial<RailwayObject> | Partial<DistrictObject> | Partial<EnterpriseObject> | Partial<FeatureObject>;
