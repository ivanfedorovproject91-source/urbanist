/** Мировые координаты: метры. X — на восток, Y — на север. */
export interface Vec2 { x: number; y: number }

export type CityKind = 'city' | 'urbanSettlement' | 'town' | 'village';

export interface CityPassport {
  name: string;
  region: string;
  country: string;
  foundedYear: number | null;
  kind: CityKind;
  history: string;
  initialPopulation: number | null;
  description: string;
  /** Доля площади здания (контур × этажи), пригодная для проживания: параметр расчёта населения. */
  livingShare: number;
  /** Площадь на одного жителя, м²: параметр расчёта населения. */
  areaPerPerson: number;
}

export type ViewMode = '2d' | '3d';

export interface ProjectView {
  center: Vec2;
  /** пикселей экрана на метр */
  zoom: number;
  showGrid: boolean;
  /** «Зелёное поле» вместо тёмного рабочего фона. */
  greenGround: boolean;
  mode: ViewMode;
  /** направление взгляда в 3D, градусы по часовой стрелке от севера */
  azimuth: number;
  /** наклон камеры в 3D, градусы от вертикали (0 — строго сверху) */
  tilt: number;
}

export interface CityProject {
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Номер ревизии: растёт при каждой записи; основа будущей синхронизации. */
  rev: number;
  /** Владелец в облаке (Этап 7); null — локальный проект. */
  ownerId: string | null;
  passport: CityPassport;
  view: ProjectView;
}
