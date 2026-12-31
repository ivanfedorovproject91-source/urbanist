/** Связь потока, пешеходов и ручного вождения (только в памяти). */
export interface Point { x: number; y: number }
export const street = {
  /** Люди на улице: машины их пропускают. */
  people: [] as Point[],
  /** Пути переходящих дорогу: от человека до другой стороны. */
  crossings: [] as Point[][],
  /** Машины потока — пешеходы смотрят на них перед переходом. */
  cars: [] as Array<{ x: number; y: number; yaw: number; v: number }>,
  /** Их корпуса (круги) — сквозь них нельзя пройти. */
  solids: [] as Array<{ x: number; y: number; r: number }>,
  /** Игрок в режиме кубиков: пешком или за рулём. */
  actor: null as null | { car: boolean; x: number; y: number; z: number; yaw: number; vx: number; vy: number },
  /** Фонари города и направление взгляда игрока. */
  lamps: [] as Array<{ x: number; y: number; z: number; r: number }>,
  view: { x: 0, y: 0, fx: 0, fy: 1, play: false, distance: 200 },
  /** Удар кулаком игрока. */
  punch: null as null | { t: number; x: number; y: number; yaw: number; done: boolean },
  /** Толчок игроку от столкновения или драки. */
  push: null as null | { x: number; y: number; damp: number },
  /** Машины, сдвинутые игроком: id объекта → где сейчас и курс. */
  userCars: new Map<string, { x: number; y: number; yaw: number }>(),
  /** Автобус у остановки: id остановки → где стоит и до какого времени (мс). */
  boarding: new Map<string, { x: number; y: number; until: number }>(),
};
