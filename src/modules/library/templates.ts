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

const SHAPE_NOTE = 'Круглая в плане форма пока представлена прямоугольником.';
const HEIGHT_NOTE = 'Высота задана как этажи × высота этажа (условно).';

/**
 * Встроенные шаблоны. Габариты — ориентировочные типовые значения, а не размеры конкретных серий;
 * любой параметр можно изменить после размещения. Платформы, мосты, путепроводы и подземные переходы
 * появятся вместе с дорогами и железными дорогами (Этап 5), составные и Г-/П-образные здания — позже.
 */
export const BUILDING_TEMPLATES: BuildingTemplate[] = [
  // ---- жилые ----
  tpl('khrushchevka-4', 'Хрущёвка, 4 этажа', 'residential', 60, 12, 4, 2.8, 4, 4, 'brick', '#a39a8c', 1960),
  tpl('khrushchevka-5', 'Хрущёвка, 5 этажей', 'residential', 60, 12, 5, 2.8, 4, 4, 'panel', '#aeb1b3', 1962),
  tpl('panel-5', 'Панельный дом, 5 этажей', 'residential', 64, 12, 5, 2.8, 4, 4, 'panel', '#b1b3b0', 1968),
  tpl('panel-9', 'Панельный дом, 9 этажей', 'residential', 70, 12, 9, 2.8, 4, 4, 'panel', '#a9acaf', 1975),
  tpl('panel-12', 'Панельный дом, 12 этажей', 'residential', 60, 12, 12, 2.8, 3, 3, 'panel', '#a4a8ac', 1980),
  tpl('panel-16', 'Панельный дом, 16 этажей', 'residential', 48, 12, 16, 2.8, 3, 3, 'panel', '#9fa4a9', 1985),
  tpl('panel-17', 'Панельный дом, 17 этажей', 'residential', 48, 12, 17, 2.8, 3, 3, 'panel', '#9ba1a6', 1990),
  tpl('brick-residential', 'Кирпичный жилой дом', 'residential', 70, 14, 5, 3, 4, 5, 'brick', '#a0705f', 1955),
  tpl('brezhnevka', 'Брежневка', 'residential', 66, 13, 9, 2.8, 4, 4, 'brick', '#b0a08a', 1972),
  tpl('modern-apartment', 'Современный многоквартирный дом', 'residential', 80, 18, 12, 3, 4, 4, 'monolith', '#c2c0b8', 2015),
  tpl('highrise', 'Высотное здание', 'residential', 45, 25, 25, 3, 1, 4, 'monolith', '#b4b8bb', 2010),
  tpl('skyscraper', 'Небоскрёб', 'residential', 50, 50, 60, 3.6, 1, 6, 'monolith', '#8a9aa8', 2015),
  tpl('custom-rect', 'Произвольное здание (прямоугольник)', 'residential', 20, 10, 3, 3, 1, 1, 'brick', '#a89f94', null),
  // ---- общественные ----
  tpl('school', 'Школа', 'public', 70, 20, 3, 3.6, 1, 2, 'brick', '#b0a58f', 1975),
  tpl('kindergarten', 'Детский сад', 'public', 40, 14, 2, 3.3, 1, 2, 'panel', '#b9b4a4', 1978),
  tpl('hospital', 'Больница', 'public', 90, 20, 5, 3.6, 1, 2, 'brick', '#b6b0a2', 1970),
  tpl('polyclinic', 'Поликлиника', 'public', 60, 18, 4, 3.6, 1, 2, 'brick', '#b2ad9f', 1975),
  tpl('culture-house', 'Дом культуры', 'public', 50, 30, 2, 5, 1, 3, 'brick', '#c0b8a6', 1965),
  tpl('cinema', 'Кинотеатр', 'public', 45, 30, 2, 5.5, 1, 2, 'brick', '#b9b1a0', 1968),
  tpl('mall', 'Торговый центр', 'public', 120, 80, 3, 5, 1, 6, 'monolith', '#bdbfc0', 2005),
  tpl('administration', 'Здание администрации', 'public', 50, 18, 4, 3.6, 1, 2, 'brick', '#b5ad9c', 1962),
  tpl('sports-complex', 'Спортивный комплекс', 'public', 80, 50, 1, 10, 1, 4, 'metal', '#a9afb3', 1985),
  tpl('fire-station', 'Пожарное депо', 'public', 40, 20, 2, 4, 1, 1, 'brick', '#a8786a', 1960),
  // ---- промышленные ----
  tpl('factory-building', 'Заводской корпус', 'industrial', 120, 40, 3, 6, 1, 2, 'brick', '#8f8579', 1955),
  tpl('workshop', 'Производственный цех', 'industrial', 90, 30, 1, 10, 1, 2, 'metal', '#8c9094', 1970),
  tpl('warehouse', 'Склад', 'industrial', 80, 30, 1, 8, 1, 1, 'metal', '#9a9d9f', 1980),
  tpl('hangar', 'Ангар', 'industrial', 60, 40, 1, 10, 1, 1, 'metal', '#9ea2a5', 1985),
  tpl('boiler-house', 'Котельная', 'industrial', 24, 16, 1, 8, 1, 1, 'brick', '#8e7f74', 1968),
  tpl('chp', 'ТЭЦ', 'industrial', 150, 60, 4, 10, 1, 2, 'brick', '#857d74', 1960),
  tpl('substation', 'Трансформаторная подстанция', 'industrial', 8, 6, 1, 4, 1, 1, 'brick', '#8a857e', 1975),
  tpl('chimney', 'Заводская труба', 'industrial', 6, 6, 12, 5, 1, 1, 'brick', '#8d6f63', 1960, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
  tpl('tank', 'Резервуар', 'industrial', 20, 20, 2, 6, 1, 1, 'metal', '#a3a8ab', 1975, `${HEIGHT_NOTE} ${SHAPE_NOTE}`),
  tpl('pump-station', 'Насосная станция', 'industrial', 15, 10, 1, 5, 1, 1, 'brick', '#8f8a82', 1970),
  tpl('rail-warehouse', 'Железнодорожный склад', 'industrial', 100, 25, 1, 8, 1, 2, 'brick', '#8d857b', 1950),
  tpl('logistics-complex', 'Логистический комплекс', 'industrial', 200, 100, 2, 6, 1, 4, 'metal', '#a0a4a7', 2012),
  // ---- транспортные (здания) ----
  tpl('railway-station', 'Железнодорожный вокзал', 'transport', 100, 30, 3, 6, 1, 4, 'brick', '#b3a893', 1955),
  tpl('passenger-station', 'Станция (пассажирская)', 'transport', 40, 14, 2, 4, 1, 2, 'brick', '#b0a690', 1960),
  tpl('depot', 'Депо', 'transport', 120, 30, 1, 10, 1, 2, 'brick', '#8b8277', 1958),
  tpl('bus-stop', 'Автобусная остановка', 'transport', 6, 2.5, 1, 3, 1, 1, 'metal', '#9aa0a5', 1980),
  tpl('platform-passenger', 'Пассажирская платформа', 'transport', 200, 5, 1, 1.1, 1, 1, 'monolith', '#8f9396', null, 'Высота платформы 1,1 м. Ставьте рядом с путями; поворот — кнопкой или клавишей R.'),
  tpl('platform-island', 'Островная платформа', 'transport', 200, 9, 1, 1.1, 1, 1, 'monolith', '#8a8e91', null, 'Между двумя путями; поворот — кнопкой или клавишей R.'),
  tpl('platform-cargo', 'Грузовая платформа', 'transport', 100, 12, 1, 1.2, 1, 1, 'monolith', '#85898c', null),
  tpl('bus-station', 'Автовокзал', 'transport', 60, 25, 2, 4.5, 1, 3, 'brick', '#b4ab9a', 1972),
];

let userTemplates: BuildingTemplate[] = [];

/** Пользовательские шаблоны (загружаются из локальной базы хранилищем библиотеки). */
export function setUserTemplates(list: BuildingTemplate[]): void { userTemplates = [...list]; }
export function getUserTemplates(): BuildingTemplate[] { return userTemplates; }

export function getTemplate(id: string | null | undefined): BuildingTemplate | null {
  return BUILDING_TEMPLATES.find((t) => t.id === id) ?? userTemplates.find((t) => t.id === id) ?? null;
}
