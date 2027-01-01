/** Построение геометрии объекта окружения по его параметрам. */
import { modelBox } from './modelBox';
import * as army from './military';
import * as country from './dacha';
import * as stalin from './stalin';
import * as stacks from './containers';
import * as extras from './extras';
import * as landmarks from './landmarks';
import { moscowCity } from './moscowCity';
import * as obj2 from './objects2';
import { rt64 } from './rt64';
import { monument } from './monuments';
import { kgPavilion, schoolH } from './schools';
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
import * as gear from './roadgear';
import * as fuel from './fuel';
import * as kiosk from './kiosk';
import * as refHouses from './refHouses';
import { refSeries } from './seriesHouses';
import { specOf } from '@/modules/features/catalog';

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
  flowers: extras.flowers,
  ostankino: landmarks.ostankino,
  moscowCity,
  rt64,
  monument,
  trafficLight: gear.trafficLight,
  speedBump: gear.speedBump,
  parkingMark: gear.parkingMark,
  crosswalk: gear.crosswalk,
  townSign: gear.townSign,
  roadBoard: gear.roadBoard,
  refSeries,
  refBlock9: refHouses.refBlock9,
  refStalin3: refHouses.refStalin3,
  refStripe10: refHouses.refStripe10,
  schoolH,
  kgPavilion,
  well: obj2.well, manhole: obj2.manhole, gate: obj2.gate, house16: obj2.house16,
  billboard: extras.billboard,
  whiteHouse: landmarks.whiteHouse,
  newYearTree: extras.newYearTree,
  yardExtra: extras.yardExtra,
  roadSign: extras.roadSign,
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
  gasStationPro: fuel.gasStationPro,
  shawarmaTent: kiosk.shawarmaTent,
  icePalace: sport.icePalace,
  yardField: sport.yardField,
  stadium: sport.stadium,
  car: yard.car,
  izba,
  dachaPlot,
  duga,
  modelHouse: modelBox,
  modelCar: modelBox,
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
    else {
      try { POINT[o.type]?.(pen, o); } catch (e) { console.error('Не удалось построить объект', o.type, o.variant, e); }
    }
    // у достопримечательностей и новых объектов нет «фонарей» у земли и световых пятен вокруг
    if (['moscowCity', 'stalinTower', 'ostankino', 'whiteHouse', 'rt64', 'monument', 'schoolH', 'kgPavilion', 'newYearTree', 'billboard', 'trafficLight', 'townSign', 'roadBoard'].includes(o.type) || o.variant === 'shawarma') {
      scene.lights = scene.lights.filter((l) => l.z > 6 || l.r < 1);
      for (const l of scene.lights) l.air = true;
    }
    if (o.signLight && o.type !== 'moscowCity' && !specOf(o.type).ledSign) for (const s of scene.signs) { s.light = o.signLight; s.lightColor = o.signLightColor; }
    if (o.type === 'car') for (const l of scene.lights) (l as { car?: boolean }).car = true;
    // шаурма и АЗС: без фонарей и самосветящихся надписей
    if (['shawarmaTent', 'gasStation', 'gasStationPro'].includes(o.type)) { scene.lights = []; for (const s of scene.signs) s.dim = true; }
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
