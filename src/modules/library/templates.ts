import type { FacadeStyle, WallSide } from '@/modules/buildings/facade';
import type { BuildingMaterial, ObjectCategory } from '@/types/objects';

export interface BuildingTemplate {
  id: string;
  name: string;
  category: ObjectCategory;
  length: number;
  width: number;
  floors: number;
  floorHeight: number;
  sections: number;
  entrances: number;
  material: BuildingMaterial;
  facadeColor: string;
  /** Тип фасада (у пользовательских шаблонов сохраняет внешний вид исходного здания). */
  facadeStyle?: FacadeStyle;
  blankWalls?: WallSide[];
  blankCells?: string[];
  yearBuilt: number | null;
  /** Пояснение (например, о приближении формы). */
  note?: string;
  /** Пользовательский шаблон (хранится в локальной базе, не встроенный). */
  user?: boolean;
  createdAt?: string;
  updatedAt?: string;
  /** Мягкое удаление пользовательского шаблона (для синхронизации); null или отсутствует — шаблон действует. */
  deletedAt?: string | null;
}

const tpl = (
  id: string, name: string, category: ObjectCategory, length: number, width: number, floors: number, floorHeight: number,
  sections: number, entrances: number, material: BuildingMaterial, facadeColor: string, yearBuilt: number | null, note?: string,
): BuildingTemplate => ({ id, name, category, length, width, floors, floorHeight, sections, entrances, material, facadeColor, yearBuilt, ...(note ? { note } : {}) });

const SHAPE_NOTE = 'Выделение и изменение размеров — по описанному прямоугольнику.';
const HEIGHT_NOTE = 'Высота задана как этажи × высота этажа (условно).';

/**
 * Встроенные шаблоны. Габариты — ориентировочные типовые значения, а не размеры конкретных серий;
 * любой параметр можно изменить после размещения. Платформы, мосты, путепроводы и подземные переходы
 * появятся вместе с дорогами и железными дорогами (Этап 5), составные и Г-/П-образные здания — позже.
 */
export const BUILDING_TEMPLATES: BuildingTemplate[] = [
  // ---- жилые ----
  tpl('khrushchevka-4', 'Хрущёвка, 4 этажа', 'residential', 60, 12, 4, 2.8, 4, 4, 'brick', '#b9a278', 1960),
  tpl('khrushchevka-5', 'Хрущёвка, 5 этажей', 'residential', 60, 12, 5, 2.8, 4, 4, 'panel', '#bdbcb4', 1962),
  tpl('panel-5', 'Панельный дом, 5 этажей', 'residential', 64, 12, 5, 2.8, 4, 4, 'panel', '#c3beb0', 1968),
  tpl('panel-9', 'Панельный дом, 9 этажей', 'residential', 70, 12, 9, 2.8, 4, 4, 'panel', '#b9bab6', 1975),
  tpl('panel-12', 'Панельный дом, 12 этажей', 'residential', 60, 12, 12, 2.8, 3, 3, 'panel', '#c2bcae', 1980),
  tpl('panel-16', 'Панельный дом, 16 этажей', 'residential', 48, 12, 16, 2.8, 3, 3, 'panel', '#b4b9bb', 1985),
  tpl('panel-17', 'Панельный дом, 17 этажей', 'residential', 48, 12, 17, 2.8, 3, 3, 'panel', '#bfbdb4', 1990),
  tpl('brick-five', 'Кирпичная пятиэтажка', 'residential', 64, 12, 5, 2.8, 4, 4, 'brick', '#d6ccb6', 1968),
  { ...tpl('brick-nine', 'Кирпичная девятиэтажка', 'residential', 96, 13, 9, 2.8, 5, 5, 'brick', '#b9a084', 1978, 'Торцы без окон; вернуть их можно в свойствах дома, в разделе «Окна и глухие стены».'), blankWalls: ['left', 'right'] },
  tpl('brick-tower-17', 'Кирпичная многоэтажка, 17 этажей', 'residential', 66, 16, 17, 2.9, 4, 4, 'brick', '#e0c68c', 2012),
  tpl('brick-residential', 'Кирпичный жилой дом', 'residential', 70, 14, 5, 3, 4, 5, 'brick', '#a8705a', 1955),
  tpl('stalin-portico', 'Сталинка с портиком и магазинами', 'residential', 60, 18, 5, 3.6, 3, 4, 'brick', '#8fa68a', 1953),
  tpl('brezhnevka', 'Брежневка', 'residential', 66, 13, 9, 2.8, 4, 4, 'brick', '#c9a165', 1972),
  tpl('modern-apartment', 'Современный многоквартирный дом', 'residential', 80, 18, 12, 3, 4, 4, 'monolith', '#d3cfc4', 2015),
  tpl('highrise', 'Высотное здание', 'residential', 45, 25, 25, 3, 1, 4, 'monolith', '#c5c8c9', 2010),
  tpl('skyscraper', 'Небоскрёб', 'residential', 50, 50, 60, 3.6, 1, 6, 'monolith', '#7f99ad', 2015),
  tpl('custom-rect', 'Произвольное здание (прямоугольник)', 'residential', 20, 10, 3, 3, 1, 1, 'brick', '#b4a695', null),
  // ---- общественные ----
  tpl('school', 'Школа', 'public', 70, 20, 3, 3.6, 1, 2, 'brick', '#c9ae86', 1975),
  tpl('kindergarten', 'Детский сад', 'public', 40, 14, 2, 3.3, 1, 2, 'panel', '#cfc3a0', 1978),
  tpl('hospital', 'Больница', 'public', 90, 20, 5, 3.6, 1, 2, 'brick', '#cfc8b6', 1970),
  tpl('polyclinic', 'Поликлиника', 'public', 60, 18, 4, 3.6, 1, 2, 'brick', '#c6bda9', 1975),
  tpl('culture-house', 'Дом культуры', 'public', 50, 30, 2, 5, 1, 3, 'other', '#d2bd8e', 1965),
  tpl('palace-empire', 'Дворец культуры (ампир)', 'public', 90, 32, 3, 5.5, 1, 3, 'other', '#e3c46a', 1954),
  tpl('cinema', 'Кинотеатр', 'public', 45, 30, 2, 5.5, 1, 2, 'other', '#c9bfa9', 1968),
  tpl('mall', 'Торговый центр', 'public', 120, 80, 3, 5, 1, 6, 'monolith', '#c4c5c3', 2005),
  tpl('administration', 'Здание администрации', 'public', 50, 18, 4, 3.6, 1, 2, 'other', '#cdb98f', 1962),
  tpl('sports-complex', 'Спортивный комплекс', 'public', 80, 50, 1, 10, 1, 4, 'metal', '#b4bcc1', 1985),
  tpl('fire-station', 'Пожарное депо', 'public', 40, 20, 2, 4, 1, 1, 'brick', '#a5604f', 1960),
  // ---- промышленные ----
  tpl('factory-building', 'Заводской корпус', 'industrial', 120, 40, 3, 6, 1, 2, 'brick', '#98705c', 1955),
  tpl('workshop', 'Производственный цех', 'industrial', 90, 30, 1, 10, 1, 2, 'metal', '#9aa0a3', 1970),
  tpl('warehouse', 'Склад', 'industrial', 80, 30, 1, 8, 1, 1, 'metal', '#a6a8a6', 1980),
  tpl('hangar', 'Ангар', 'industrial', 60, 40, 1, 10, 1, 1, 'metal', '#9ea4a8', 1985),
  tpl('boiler-house', 'Котельная', 'industrial', 24, 16, 1, 8, 1, 1, 'brick', '#9c7a66', 1968),
  tpl('chp', 'ТЭЦ', 'industrial', 150, 60, 4, 10, 1, 2, 'brick', '#99897a', 1960),
  tpl('substation', 'Трансформаторная подстанция', 'industrial', 8, 6, 1, 4, 1, 1, 'brick', '#a98a70', 1975),
  tpl('chimney', 'Заводская труба', 'industrial', 6, 6, 12, 5, 1, 1, 'brick', '#9a6553', 1960, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
  tpl('tank', 'Резервуар', 'industrial', 20, 20, 2, 6, 1, 1, 'metal', '#b2b6b6', 1975, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
  tpl('pump-station', 'Насосная станция', 'industrial', 15, 10, 1, 5, 1, 1, 'brick', '#a2907c', 1970),
  tpl('rail-warehouse', 'Железнодорожный склад', 'industrial', 100, 25, 1, 8, 1, 2, 'brick', '#94604e', 1950),
  tpl('logistics-complex', 'Логистический комплекс', 'industrial', 200, 100, 2, 6, 1, 4, 'metal', '#c2c5c6', 2012),
  // ---- транспортные (здания) ----
  tpl('railway-station', 'Железнодорожный вокзал', 'transport', 100, 30, 3, 6, 1, 4, 'other', '#cdb384', 1955),
  tpl('passenger-station', 'Станция (пассажирская)', 'transport', 40, 14, 2, 4, 1, 2, 'other', '#c9b795', 1960),
  tpl('depot', 'Депо', 'transport', 120, 30, 1, 10, 1, 2, 'brick', '#9b6f5b', 1958),
  tpl('bus-stop', 'Автобусная остановка', 'transport', 6, 2.5, 1, 3, 1, 1, 'metal', '#5f7686', 1980),
  tpl('platform-passenger', 'Пассажирская платформа', 'transport', 200, 5, 1, 1.1, 1, 1, 'monolith', '#9a9b99', null, 'Высота платформы 1,1 м. Ставьте рядом с путями; поворот — кнопкой или клавишей R.'),
  tpl('platform-island', 'Островная платформа', 'transport', 200, 9, 1, 1.1, 1, 1, 'monolith', '#949593', null, 'Между двумя путями; поворот — кнопкой или клавишей R.'),
  tpl('platform-cargo', 'Грузовая платформа', 'transport', 100, 12, 1, 1.2, 1, 1, 'monolith', '#8f908e', null),
  tpl('bus-station', 'Автовокзал', 'transport', 60, 25, 2, 4.5, 1, 3, 'other', '#c7bda8', 1972),
];

let userTemplates: BuildingTemplate[] = [];

/** Пользовательские шаблоны (загружаются из локальной базы хранилищем библиотеки). */
export function setUserTemplates(list: BuildingTemplate[]): void { userTemplates = [...list]; }
export function getUserTemplates(): BuildingTemplate[] { return userTemplates; }

export function getTemplate(id: string | null | undefined): BuildingTemplate | null {
  return BUILDING_TEMPLATES.find((t) => t.id === id) ?? userTemplates.find((t) => t.id === id) ?? null;
}
