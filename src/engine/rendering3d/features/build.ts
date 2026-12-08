/** Построение геометрии объекта окружения по его параметрам. */
import * as army from './military';
import * as country from './dacha';
import * as stalin from './stalin';
import * as stacks from './containers';
import * as guard from './guard';
import { featureAxis, shapeOf } from '@/modules/features/feature';
import { treeRowSpots } from '@/modules/features/scatter';
import type { FeatureType } from '@/modules/features/catalog';
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { newScene, Pen, type FeatureScene } from './kit';
import * as nature from './nature';
import * as yard from './yard';
import * as towers from './towers';
import * as industry from './industry';
import { buildFence } from './fences';
import * as commerce from './commerce';
import * as sport from './sport';
import * as street from './street';
import { duga } from './duga';
import { dachaPlot, izba } from './village';
import * as zone from './zone';

type PointBuilder = (pen: Pen, o: FeatureObject) => void;
type LineBuilder = (pen: Pen, o: FeatureObject, axis: Vec2[]) => void;

const POINT: Partial<Record<FeatureType, PointBuilder>> = {
  sandPile: (p, o) => { nature.sandHeap(p, 0, 0, 0, o.length / 2, o.height, o.seed); },
  playgroundSoviet: yard.playgroundSoviet,
  playgroundModern: yard.playgroundModern,
  sandbox: (p, o) => yard.sandbox(p, o.length, o.width),
  mushroom: (p, o) => yard.mushroom(p, o.length, o.height),
  swing: (p, o) => yard.swing(p, o.length - 0.2),
  slide: (p, o) => yard.slide(p, o.length, o.height),
  carousel: (p, o) => yard.carousel(p, o.length),
  rocket: (p, o) => yard.rocket(p.at(-0.4, 0), o.length, o.height),
  climber: (p, o) => yard.climber(p, o.length),
  workout: yard.workout,
  hockey: yard.hockey,
  bench: yard.benches,
  carpetRack: yard.carpetRack,
  laundry: yard.laundry,
  domino: (p) => yard.domino(p),
  gazebo: yard.gazebo,
  flowerbed: yard.flowerbed,
  trash: street.trash,
  rakushka: yard.rakushka,
  garageRow: street.garageRow,
  garage: street.garage,
  garageCoop: street.garageCoop,
  kiosk: yard.kiosk,
  busStop: street.busStop,
  railStation: street.railStation,
  mall: commerce.mall,
  shop: commerce.shop,
  fastfood: commerce.fastfood,
  service: commerce.service,
  gasStation: commerce.gasStation,
  icePalace: sport.icePalace,
  yardField: sport.yardField,
  stadium: sport.stadium,
  car: yard.car,
  izba,
  dachaPlot,
  duga,
  pripyatPool: zone.pripyatPool,
  pripyatHotel: zone.pripyatHotel,
  pripyatPalace: zone.pripyatPalace,
  checkpoint: guard.checkpoint,
  barrierGate: guard.barrierGate,
  blockWall: guard.blockWall,
  guardTower: guard.guardTower,
  containers: stacks.containers,
  stalinTower: stalin.stalinTower,
  dacha: country.dacha,
  military: army.military,
  zoneHouse1: zone.house(zone.zoneHouse1),
  zoneSlab: zone.house(zone.zoneSlab),
  zoneRuin: zone.house(zone.zoneRuin),
  zoneWheel: zone.zoneWheel,
  zoneNpp: zone.zoneNpp,
  guyedMast: (p, o) => towers.guyedMast(p, o.height, o.length),
  latticeTower: towers.latticeTower,
  shukhov: towers.shukhov,
  tvTower: towers.tvTower,
  cellTower: towers.cellTower,
  lamp: (p, o) => towers.lampPost(p, o.variant, o.height),
  gantryCrane: industry.gantryCrane,
  towerCrane: industry.towerCrane,
  chimney: industry.chimney,
  coolingTower: industry.coolingTower,
  waterTower: industry.waterTower,
  silo: industry.silo,
  tank: industry.tank,
  excavator: (p) => industry.excavator(p),
  dumpTruck: (p, o) => industry.dumpTruck(p, o.color ? parseInt(o.color.slice(1), 16) : 0xc9822e),
};

const PATH: Partial<Record<FeatureType, LineBuilder>> = {
  river: nature.buildRiver,
  lake: nature.buildLake,
  sand: nature.buildSand,
  quarry: nature.buildQuarry,
  meadow: nature.buildMeadow,
  field: nature.buildField,
  surface: nature.buildSurface,
  path: nature.buildPath,
  fence: buildFence,
  radioCenter: towers.buildRadioCenter,
  lampLine: towers.buildLampLine,
  utilityLine: towers.buildUtilityLine,
  powerLine: towers.buildPowerLine,
  pipeRack: industry.buildPipeRack,
  heatPipe: industry.buildHeatPipe,
  conveyor: industry.buildConveyor,
  craneTrestle: industry.buildCraneTrestle,
};

/** Начало локальных координат: геометрия строится вокруг него, чтобы не терять точность далеко от нуля. */
export const originOf = (o: FeatureObject): Vec2 => o.points[0];

/**
 * Геометрия объекта в локальных координатах. Точечные объекты строятся без поворота (он задаётся группой сцены),
 * линии и площади — относительно первой точки. Деревья возвращаются отдельным списком мест: леса рассчитываются
 * в слое сцены (им нужно знать о соседних объектах).
 */
export function buildFeature(o: FeatureObject): FeatureScene {
  const scene = newScene();
  const pen = new Pen(scene);
  const origin = originOf(o);
  if (shapeOf(o) === 'point') {
    if (o.type === 'tree') scene.trees.push({ species: o.variant, x: 0, y: 0, z: 0, height: o.height, crown: o.length, rot: (o.seed % 628) / 100, tone: ((o.seed >> 8) % 100) / 100 });
    else POINT[o.type]?.(pen, o);
    return scene;
  }
  const axis = featureAxis(o).map((p) => ({ x: p.x - origin.x, y: p.y - origin.y }));
  if (o.type === 'treeRow') {
    for (const t of treeRowSpots(o)) scene.trees.push({ ...t, x: t.x - origin.x, y: t.y - origin.y });
  } else if (o.type === 'quarry') {
    nature.buildQuarry(pen, { ...o, curved: false, points: axis });
  } else {
    PATH[o.type]?.(pen, o, axis);
  }
  return scene;
}
