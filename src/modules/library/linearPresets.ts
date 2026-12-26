import { dedupePoints } from '@/engine/geometry/polyline';
import { localToWorld } from '@/engine/geometry/rect';
import type { CityObject, Electrification, LinearLevel, RailPurpose, RailType, RoadCategory, RoadSurface, SleeperType } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { createRailway, createRoad, railBundleWidth, roadWidth } from '@/modules/linear/linear';

export interface RoadPreset {
  id: string;
  name: string;
  category: RoadCategory;
  lanes: number;
  laneWidth: number;
  median: number;
  sidewalk: number;
  surface: RoadSurface;
  oneWay: boolean;
  lighting: boolean;
  /** Бордюр вдоль проезжей части. */
  curb: boolean;
  level: LinearLevel;
}

export interface RailPreset {
  id: string;
  name: string;
  purpose: RailPurpose;
  trackCount: number;
  /** Расстояние между осями путей, м. */
  trackSpacing: number;
  gauge: number;
  railType: RailType;
  sleepers: SleeperType;
  electrification: Electrification;
}

/**
 * Типовые профили дорог. Ширина = полосы × ширина полосы + разделительная полоса; после построения
 * ширину можно задать вручную. Значения ориентировочные.
 */
export const ROAD_PRESETS: RoadPreset[] = [
  { id: 'road:yard', name: 'Дворовой проезд', category: 'yard', lanes: 1, laneWidth: 3.5, median: 0, sidewalk: 0, surface: 'asphalt', oneWay: false, lighting: false, curb: false, level: 'ground' },
  { id: 'road:oneway', name: 'Однополосная дорога', category: 'street', lanes: 1, laneWidth: 3.5, median: 0, sidewalk: 1.5, surface: 'asphalt', oneWay: true, lighting: true, curb: true, level: 'ground' },
  { id: 'road:street2', name: 'Улица, 2 полосы', category: 'street', lanes: 2, laneWidth: 3.5, median: 0, sidewalk: 2, surface: 'asphalt', oneWay: false, lighting: true, curb: true, level: 'ground' },
  { id: 'road:arterial4', name: 'Магистраль, 4 полосы', category: 'arterial', lanes: 4, laneWidth: 3.5, median: 3, sidewalk: 3, surface: 'asphalt', oneWay: false, lighting: true, curb: true, level: 'ground' },
  { id: 'road:arterial6', name: 'Магистраль, 6 полос', category: 'arterial', lanes: 6, laneWidth: 3.5, median: 4, sidewalk: 3, surface: 'asphalt', oneWay: false, lighting: true, curb: true, level: 'ground' },
  { id: 'road:bridge', name: 'Мост / эстакада, 2 полосы', category: 'arterial', lanes: 2, laneWidth: 3.75, median: 0, sidewalk: 0, surface: 'asphalt', oneWay: false, lighting: true, curb: true, level: 'bridge' },
  { id: 'road:tunnel', name: 'Подземный участок, 2 полосы', category: 'arterial', lanes: 2, laneWidth: 3.5, median: 0, sidewalk: 0, surface: 'asphalt', oneWay: false, lighting: true, curb: false, level: 'tunnel' },
];

/** Типовые группы путей. Междупутье: 4,1 м на перегонах, 5,3 м на станциях (ориентировочно). */
export const RAIL_PRESETS: RailPreset[] = [
  { id: 'rail:single', name: 'Однопутная линия', purpose: 'main', trackCount: 1, trackSpacing: 4.1, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'none' },
  { id: 'rail:double', name: 'Двухпутная линия', purpose: 'main', trackCount: 2, trackSpacing: 4.1, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'ac25000' },
  { id: 'rail:triple', name: 'Трёхпутная линия', purpose: 'main', trackCount: 3, trackSpacing: 4.1, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'ac25000' },
  { id: 'rail:quad', name: 'Четырёхпутная линия', purpose: 'main', trackCount: 4, trackSpacing: 4.1, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'ac25000' },
  { id: 'rail:station', name: 'Станционные пути (3)', purpose: 'station', trackCount: 3, trackSpacing: 5.3, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'none' },
  { id: 'rail:siding', name: 'Обгонный путь', purpose: 'siding', trackCount: 1, trackSpacing: 5.3, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'none' },
  { id: 'rail:industrial', name: 'Подъездной путь, промышленная ветка', purpose: 'industrial', trackCount: 1, trackSpacing: 5.3, gauge: 1520, railType: 'R50', sleepers: 'wood', electrification: 'none' },
  { id: 'rail:yard', name: 'Сортировочный парк (8 путей)', purpose: 'yard', trackCount: 8, trackSpacing: 5.3, gauge: 1520, railType: 'R65', sleepers: 'concrete', electrification: 'none' },
];

export const getRoadPreset = (id: string | null | undefined): RoadPreset | null => ROAD_PRESETS.find((p) => p.id === id) ?? null;
export const getRailPreset = (id: string | null | undefined): RailPreset | null => RAIL_PRESETS.find((p) => p.id === id) ?? null;

/** Ширина профиля в метрах (для предпросмотра при рисовании). */
export function presetWidth(id: string | null | undefined): number {
  const road = getRoadPreset(id);
  if (road) return roadWidth({ lanes: road.lanes, laneWidth: road.laneWidth, median: road.median, widthOverride: null }) + 2 * road.sidewalk;
  const rail = getRailPreset(id);
  return rail ? railBundleWidth(rail) : 0;
}

/** Размещаемая одним щелчком заготовка из нескольких линейных объектов. */
export interface PlaceMacro {
  id: string;
  name: string;
  kind: 'road' | 'railway';
  note: string;
  build: (at: Vec2, rotationDeg: number, projectId: string, now?: string) => CityObject[];
}

const TURNOUT_LENGTH = 33; // м
const TURNOUT_RADIUS = 165; // м: отклонение конца ответвления ≈ 3,3 м (марка около 1/9)

/** Прямой путь и ответвление стрелочного перевода в локальных осях (ход вдоль +X; side: +1 влево, −1 вправо). */
export function turnoutLocalPoints(side: 1 | -1): { straight: Vec2[]; branch: Vec2[] } {
  const straight = [{ x: 0, y: 0 }, { x: TURNOUT_LENGTH, y: 0 }];
  const branch: Vec2[] = [];
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const x = (TURNOUT_LENGTH * i) / n;
    const y = side * (TURNOUT_RADIUS - Math.sqrt(TURNOUT_RADIUS * TURNOUT_RADIUS - x * x));
    branch.push({ x, y: y === 0 ? 0 : y }); // без «минус нуля» в сохраняемых координатах
  }
  return { straight, branch };
}

function turnout(side: 1 | -1, id: string, name: string): PlaceMacro {
  return {
    id,
    name,
    kind: 'railway',
    note: 'Прямой путь и ответвление (ориентировочно марка 1/9). Направление задаётся поворотом перед размещением; после размещения вершины можно править.',
    build: (at, rot, projectId, now) => {
      const preset = getRailPreset('rail:station')!;
      const frame = { center: at, length: 0, width: 0, rotation: rot };
      const place = (pts: Vec2[]): Vec2[] => pts.map((p) => localToWorld(frame, p));
      const { straight, branch } = turnoutLocalPoints(side);
      const a = createRailway({ projectId, preset: { ...preset, trackCount: 1 }, points: place(straight), now });
      const b = createRailway({ projectId, preset: { ...preset, trackCount: 1 }, points: place(branch), now });
      return [{ ...a, name: 'Стрелочный перевод: прямой путь' }, { ...b, name: 'Стрелочный перевод: ответвление' }];
    },
  };
}

export const PLACE_MACROS: PlaceMacro[] = [
  {
    id: 'macro:roundabout',
    name: 'Кольцевой перекрёсток',
    kind: 'road',
    note: 'Замкнутая односторонняя дорога радиусом оси 22 м; примыкающие дороги подводятся к кольцу (привязка к вершинам).',
    build: (at, _rot, projectId, now) => {
      const preset = getRoadPreset('road:street2')!;
      const R = 22;
      const n = 24;
      const pts = Array.from({ length: n }, (_, i) => ({ x: at.x + R * Math.cos((2 * Math.PI * i) / n), y: at.y + R * Math.sin((2 * Math.PI * i) / n) }));
      const r = createRoad({ projectId, preset: { ...preset, oneWay: true, sidewalk: 2 }, points: pts, closed: true, now });
      return [{ ...r, name: 'Кольцевой перекрёсток' }];
    },
  },
  turnout(-1, 'macro:turnout-right', 'Стрелочный перевод, правый'),
  turnout(1, 'macro:turnout-left', 'Стрелочный перевод, левый'),
];

export const getMacro = (id: string | null | undefined): PlaceMacro | null => PLACE_MACROS.find((m) => m.id === id) ?? null;

export { dedupePoints };
