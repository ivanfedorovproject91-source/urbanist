import { polygonArea, polygonBounds, polylineTouchesPolygon, pointInPolygon } from '@/engine/geometry/polygon';
import type { CityModel } from '@/modules/city/model';
import { existsAtYear } from '@/modules/city/lifecycle';
import { centerline, linearLength } from '@/modules/linear/linear';
import type { BuildingObject, CityObject, DistrictObject, EnterpriseObject } from '@/types/objects';

/** Статистика города и районов. Все показатели вычисляются из реальных объектов, а не хранятся. */

export interface PopulationSettings {
  /** Доля площади здания (контур × этажи), пригодная для проживания. */
  livingShare: number;
  /** Площадь на одного жителя, м². */
  areaPerPerson: number;
}

export const DEFAULT_POPULATION: PopulationSettings = { livingShare: 0.7, areaPerPerson: 12 };

export const buildingFloorArea = (b: Pick<BuildingObject, 'length' | 'width' | 'floors'>): number => b.length * b.width * b.floors;

/** Жители здания: заданное вручную число или расчёт по площади, этажности и плотности заселения (только жилые). */
export function buildingResidents(b: BuildingObject, s: PopulationSettings): number {
  if (b.residents !== null) return b.residents;
  if (b.category !== 'residential') return 0;
  return Math.round((buildingFloorArea(b) * s.livingShare) / s.areaPerPerson);
}

export interface ChronologyEntry {
  year: number;
  built: { building: number; road: number; railway: number; district: number; enterprise: number; feature: number };
  reconstructed: number;
  demolished: number;
  /** Население на конец года по зданиям, существовавшим к этому году. */
  residentsTotal: number;
}

export interface CityStats {
  buildings: number;
  residentialBuildings: number;
  footprintArea: number;
  floorArea: number;
  residents: number;
  roads: number;
  roadLength: number;
  railways: number;
  railAxisLength: number;
  railTrackLength: number;
  districts: number;
  districtsArea: number;
  enterprises: number;
  enterprisesArea: number;
  employees: number;
  features: number;
  chronology: ChronologyEntry[];
}

export function computeCityStats(objects: CityObject[], s: PopulationSettings): CityStats {
  const st: CityStats = {
    buildings: 0, residentialBuildings: 0, footprintArea: 0, floorArea: 0, residents: 0, roads: 0, roadLength: 0,
    railways: 0, railAxisLength: 0, railTrackLength: 0, districts: 0, districtsArea: 0, enterprises: 0, enterprisesArea: 0, employees: 0, features: 0, chronology: [],
  };
  const entries = new Map<number, ChronologyEntry>();
  const entry = (year: number): ChronologyEntry => {
    let e = entries.get(year);
    if (!e) {
      e = { year, built: { building: 0, road: 0, railway: 0, district: 0, enterprise: 0, feature: 0 }, reconstructed: 0, demolished: 0, residentsTotal: 0 };
      entries.set(year, e);
    }
    return e;
  };
  const delta = new Map<number, number>();
  let baseResidents = 0;
  const addDelta = (year: number, v: number): void => { delta.set(year, (delta.get(year) ?? 0) + v); };

  for (const o of objects) {
    const res = o.kind === 'building' ? buildingResidents(o, s) : 0;
    switch (o.kind) {
      case 'building':
        st.buildings++;
        if (o.category === 'residential') st.residentialBuildings++;
        st.footprintArea += o.length * o.width;
        st.floorArea += buildingFloorArea(o);
        st.residents += res;
        break;
      case 'road': st.roads++; st.roadLength += linearLength(o); break;
      case 'railway': {
        st.railways++;
        const len = linearLength(o);
        st.railAxisLength += len;
        st.railTrackLength += len * o.trackCount;
        break;
      }
      case 'district': st.districts++; st.districtsArea += polygonArea(o.points); break;
      case 'enterprise': st.enterprises++; st.enterprisesArea += polygonArea(o.points); st.employees += o.employees ?? 0; break;
      case 'feature': st.features++; break;
    }
    if (o.yearBuilt !== null) { entry(o.yearBuilt).built[o.kind]++; if (res) addDelta(o.yearBuilt, res); }
    else if (res) baseResidents += res;
    if (o.yearReconstructed !== null) entry(o.yearReconstructed).reconstructed++;
    if (o.yearDemolished !== null) { entry(o.yearDemolished).demolished++; if (res) addDelta(o.yearDemolished, -res); }
  }

  const years = [...new Set([...entries.keys(), ...delta.keys()])].sort((a, b) => a - b);
  let total = baseResidents;
  for (const y of years) {
    total += delta.get(y) ?? 0;
    entry(y).residentsTotal = total;
  }
  st.chronology = years.map((y) => entries.get(y)!);
  return st;
}

function insideBuildings(model: CityModel, poly: { x: number; y: number }[]): BuildingObject[] {
  const out: BuildingObject[] = [];
  for (const o of model.query(polygonBounds(poly))) {
    if (o.kind === 'building' && pointInPolygon(o.center, poly)) out.push(o);
  }
  return out;
}

export interface DistrictStats {
  area: number;
  buildings: number;
  residentialBuildings: number;
  footprintArea: number;
  floorArea: number;
  residentsCalculated: number;
  residents: number;
  enterprises: number;
}

export function computeDistrictStats(model: CityModel, d: DistrictObject, s: PopulationSettings): DistrictStats {
  const blds = insideBuildings(model, d.points);
  const calc = blds.reduce((sum, b) => sum + buildingResidents(b, s), 0);
  const enterprises = model.query(polygonBounds(d.points)).filter((o) => o.kind === 'enterprise' && pointInPolygon(polygonCentroidOf(o as EnterpriseObject), d.points)).length;
  return {
    area: polygonArea(d.points),
    buildings: blds.length,
    residentialBuildings: blds.filter((b) => b.category === 'residential').length,
    footprintArea: blds.reduce((sum, b) => sum + b.length * b.width, 0),
    floorArea: blds.reduce((sum, b) => sum + buildingFloorArea(b), 0),
    residentsCalculated: calc,
    residents: d.residentsOverride !== null ? d.residentsOverride : calc,
    enterprises,
  };
}

function polygonCentroidOf(e: { points: { x: number; y: number }[] }): { x: number; y: number } {
  const n = e.points.length;
  return { x: e.points.reduce((s, p) => s + p.x, 0) / n, y: e.points.reduce((s, p) => s + p.y, 0) / n };
}

export interface EnterpriseStats {
  area: number;
  buildings: number;
  footprintArea: number;
  floorArea: number;
  railLines: number;
  railLinked: boolean;
}

export function computeEnterpriseStats(model: CityModel, e: EnterpriseObject): EnterpriseStats {
  const blds = insideBuildings(model, e.points);
  const rails = model.query(polygonBounds(e.points, 5)).filter((o) => o.kind === 'railway' && polylineTouchesPolygon(centerline(o), e.points));
  return {
    area: polygonArea(e.points),
    buildings: blds.length,
    footprintArea: blds.reduce((sum, b) => sum + b.length * b.width, 0),
    floorArea: blds.reduce((sum, b) => sum + buildingFloorArea(b), 0),
    railLines: rails.length,
    railLinked: rails.length > 0,
  };
}

/** Диапазон лет для временной шкалы: от самого раннего события до текущего года. */
export function yearRange(objects: CityObject[], foundedYear: number | null, thisYear: number): { min: number; max: number } {
  let min = Infinity;
  let max = thisYear;
  const take = (y: number | null): void => { if (y !== null) { min = Math.min(min, y); max = Math.max(max, y); } };
  take(foundedYear);
  for (const o of objects) { take(o.yearBuilt); take(o.yearReconstructed); take(o.yearClosed); take(o.yearDemolished); }
  if (!Number.isFinite(min)) min = thisYear - 100;
  return { min: Math.floor(min / 10) * 10, max };
}

/** Сколько объектов существует в указанном году. */
export function countAtYear(objects: CityObject[], year: number): number {
  let n = 0;
  for (const o of objects) if (existsAtYear(o, year)) n++;
  return n;
}
