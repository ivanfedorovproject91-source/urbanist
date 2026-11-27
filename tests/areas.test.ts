import { describe, expect, it } from 'vitest';
import { pointInPolygon, polygonArea, polygonBounds, polygonCentroid, polylineTouchesPolygon, segmentsIntersect } from '@/engine/geometry/polygon';
import { createDistrict, createEnterprise, parseDistrict, parseEnterprise, sanitizeDistrictPatch, sanitizeEnterprisePatch } from '@/modules/areas/areas';
import { createBuilding } from '@/modules/buildings/building';
import { CityModel } from '@/modules/city/model';
import { existsAtYear, parseLifecycle, sanitizeLifecycle, statusAtYear } from '@/modules/city/lifecycle';
import { hitTestObject, parseObjects } from '@/modules/city/objects';
import {
  buildingResidents, computeCityStats, computeDistrictStats, computeEnterpriseStats, countAtYear, DEFAULT_POPULATION, yearRange,
} from '@/modules/city/stats';
import { AREA_PRESETS, getAreaPreset, isAreaPreset } from '@/modules/library/areaPresets';
import { getRailPreset } from '@/modules/library/linearPresets';
import { getTemplate } from '@/modules/library/templates';
import { createRailway } from '@/modules/linear/linear';
import type { BuildingObject } from '@/types/objects';

const square = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const NOW = '2026-01-01T00:00:00.000Z';
const bld = (id: string, x: number, y: number, tpl = 'khrushchevka-5', extra: Partial<BuildingObject> = {}): BuildingObject =>
  ({ ...createBuilding({ projectId: 'p', template: getTemplate(tpl)!, center: { x, y }, id, now: NOW }), ...extra });

describe('геометрия многоугольников', () => {
  it('площадь, центр масс и границы', () => {
    expect(polygonArea(square(0, 0, 100))).toBe(10000);
    expect(polygonArea([...square(0, 0, 100), { x: 0, y: 0 }])).toBe(10000); // замыкающая точка не меняет площадь
    expect(polygonCentroid(square(10, 20, 100))).toEqual({ x: 60, y: 70 });
    expect(polygonBounds(square(10, 20, 100), 5)).toEqual({ minX: 5, minY: 15, maxX: 115, maxY: 125 });
    expect(polygonArea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])).toBe(50);
  });

  it('точка в многоугольнике, в том числе вогнутом', () => {
    const L = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 40 }, { x: 40, y: 40 }, { x: 40, y: 100 }, { x: 0, y: 100 }];
    expect(pointInPolygon({ x: 20, y: 80 }, L)).toBe(true);
    expect(pointInPolygon({ x: 80, y: 20 }, L)).toBe(true);
    expect(pointInPolygon({ x: 80, y: 80 }, L)).toBe(false); // вырез буквы Г
    expect(pointInPolygon({ x: -5, y: 5 }, L)).toBe(false);
  });

  it('пересечение отрезков и касание многоугольника ломаной', () => {
    expect(segmentsIntersect({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(true);
    expect(segmentsIntersect({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(false);
    const poly = square(0, 0, 100);
    expect(polylineTouchesPolygon([{ x: -50, y: 50 }, { x: 150, y: 50 }], poly)).toBe(true); // проходит насквозь
    expect(polylineTouchesPolygon([{ x: 20, y: 20 }, { x: 30, y: 30 }], poly)).toBe(true); // целиком внутри
    expect(polylineTouchesPolygon([{ x: -50, y: -50 }, { x: -10, y: -10 }], poly)).toBe(false);
  });
});

describe('жизненный цикл и хронология', () => {
  it('существование в году и статус', () => {
    const o = { yearBuilt: 1960, yearReconstructed: 1985, yearClosed: 1998, yearDemolished: 2005, history: '' };
    expect(existsAtYear(o, 1959)).toBe(false);
    expect(existsAtYear(o, 1960)).toBe(true);
    expect(existsAtYear(o, 2004)).toBe(true);
    expect(existsAtYear(o, 2005)).toBe(false);
    expect(existsAtYear({ yearBuilt: null, yearDemolished: null }, 1500)).toBe(true);
    expect(statusAtYear(o, 1950)).toBe('planned');
    expect(statusAtYear(o, 1990)).toBe('active');
    expect(statusAtYear(o, 2000)).toBe('closed');
    expect(statusAtYear(o, 2010)).toBe('demolished');
  });

  it('годы и история приводятся к допустимым значениям', () => {
    expect(sanitizeLifecycle({ yearBuilt: 5, yearClosed: 99999, yearDemolished: null })).toEqual({ yearBuilt: 1000, yearClosed: 2200, yearDemolished: null });
    expect(parseLifecycle({ yearBuilt: 1970.4, history: 5 })).toEqual({ yearBuilt: 1970, yearReconstructed: null, yearClosed: null, yearDemolished: null, history: '' });
  });
});

describe('районы и предприятия', () => {
  it('профили районов соответствуют ТЗ: 11 типов и предприятие', () => {
    expect(AREA_PRESETS.filter((p) => p.kind === 'district')).toHaveLength(11);
    expect(getAreaPreset('enterprise:new')?.kind).toBe('enterprise');
    expect(isAreaPreset('district:dacha')).toBe(true);
    expect(isAreaPreset('road:yard')).toBe(false);
    expect(new Set(AREA_PRESETS.map((p) => p.id)).size).toBe(AREA_PRESETS.length);
  });

  it('границы приводятся к допустимым значениям; меньше трёх точек отбрасывается', () => {
    const d = createDistrict({ projectId: 'p', points: [...square(0, 0, 50), { x: 0, y: 0 }], districtType: 'historic', name: 'Центр', id: 'd', now: NOW });
    expect(d.points).toHaveLength(4); // замыкающая точка убрана
    expect(sanitizeDistrictPatch({ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }).points).toBeUndefined();
    expect(sanitizeDistrictPatch({ residentsOverride: -5, name: '  Р  ' })).toMatchObject({ residentsOverride: 0, name: 'Р' });
    expect(sanitizeEnterprisePatch({ employees: 1.6, yearBuilt: 12 })).toMatchObject({ employees: 2, yearBuilt: 1000 });
  });

  it('запись района и предприятия разбирается; повреждённые пропускаются', () => {
    const d = createDistrict({ projectId: 'p', points: square(0, 0, 50), districtType: 'dacha', name: 'Дачи', id: 'd', now: NOW });
    const e = createEnterprise({ projectId: 'p', points: square(0, 0, 50), name: 'Завод', id: 'e', now: NOW });
    expect(parseDistrict(JSON.parse(JSON.stringify(d)), 'p')).toEqual(d);
    expect(parseEnterprise(JSON.parse(JSON.stringify(e)), 'p')).toEqual(e);
    const res = parseObjects([d, e, { ...d, id: 'x', points: [{ x: 0, y: 0 }] }, { ...e, projectId: 'other' }].map((o) => JSON.parse(JSON.stringify(o))), 'p');
    expect(res.objects.map((o) => o.id)).toEqual(['d', 'e']);
    expect(res.skipped).toBe(2);
    expect(parseDistrict({ ...d, districtType: '???' }, 'p')?.districtType).toBe('old-residential');
  });

  it('выбор района и территории — только по границе, внутренняя область не перехватывает щелчки', () => {
    const d = createDistrict({ projectId: 'p', points: square(0, 0, 100), districtType: 'modern', name: 'Д', id: 'd', now: NOW });
    expect(hitTestObject(d, { x: 50, y: 50 }, 3)).toBe(false);
    expect(hitTestObject(d, { x: 50, y: 2 }, 3)).toBe(true);
    const m = new CityModel();
    m.add([d, bld('b', 50, 50)]);
    expect(m.pickAt({ x: 50, y: 50 })?.id).toBe('b'); // здание внутри района выбирается
    expect(m.pickAt({ x: 70, y: 90 }, 3)).toBeNull(); // пустое место внутри района
  });
});

describe('статистика', () => {
  it('жители здания: расчёт по площади и плотности, ручное значение приоритетнее, нежилые — ноль', () => {
    const b = bld('b', 0, 0); // 60 × 12 × 5 этажей = 3600 м²
    expect(buildingResidents(b, DEFAULT_POPULATION)).toBe(210); // 3600 × 0,7 / 12
    expect(buildingResidents(b, { livingShare: 0.5, areaPerPerson: 18 })).toBe(100);
    expect(buildingResidents({ ...b, residents: 333 }, DEFAULT_POPULATION)).toBe(333);
    expect(buildingResidents(bld('s', 0, 0, 'school'), DEFAULT_POPULATION)).toBe(0);
  });

  it('сводка по городу считается из объектов', () => {
    const objs = [
      bld('a', 0, 0), bld('b', 100, 0, 'panel-9'), bld('s', 200, 0, 'school'),
      createRailway({ projectId: 'p', preset: getRailPreset('rail:double')!, points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }], id: 'w', now: NOW }),
      createDistrict({ projectId: 'p', points: square(0, 0, 1000), districtType: 'modern', name: 'Д', id: 'd', now: NOW }),
      createEnterprise({ projectId: 'p', points: square(0, 0, 100), name: 'З', id: 'e', now: NOW }),
    ];
    const st = computeCityStats(objs, DEFAULT_POPULATION);
    expect(st.buildings).toBe(3);
    expect(st.residentialBuildings).toBe(2);
    expect(st.footprintArea).toBe(60 * 12 + 70 * 12 + 70 * 20);
    expect(st.residents).toBe(210 + Math.round((70 * 12 * 9 * 0.7) / 12));
    expect(st.railAxisLength).toBe(1000);
    expect(st.railTrackLength).toBe(2000);
    expect(st.districtsArea).toBe(1_000_000);
    expect(st.enterprises).toBe(1);
  });

  it('хронология: год постройки и сноса, население нарастающим итогом', () => {
    const a = bld('a', 0, 0, 'khrushchevka-5', { yearBuilt: 1962 }); // 210 жителей
    const b = bld('b', 100, 0, 'khrushchevka-5', { yearBuilt: 1970, yearDemolished: 2000 });
    const c = bld('c', 200, 0, 'khrushchevka-5', { yearBuilt: null }); // без года — с самого начала
    const st = computeCityStats([a, b, c], DEFAULT_POPULATION);
    expect(st.chronology.map((e) => e.year)).toEqual([1962, 1970, 2000]);
    expect(st.chronology.map((e) => e.residentsTotal)).toEqual([420, 630, 420]);
    expect(st.chronology[0].built.building).toBe(1);
    expect(st.chronology[2].demolished).toBe(1);
  });

  it('показатели района: здания и жители внутри границы, ручное значение населения приоритетнее', () => {
    const m = new CityModel();
    const d = createDistrict({ projectId: 'p', points: square(0, 0, 200), districtType: 'khrushchev', name: 'Д', id: 'd', now: NOW });
    const e = createEnterprise({ projectId: 'p', points: square(20, 20, 40), name: 'З', id: 'e', now: NOW });
    m.add([d, e, bld('a', 50, 50), bld('b', 150, 150, 'school'), bld('far', 500, 500)]);
    const st = computeDistrictStats(m, d, DEFAULT_POPULATION);
    expect(st.area).toBe(40000);
    expect(st.buildings).toBe(2);
    expect(st.residentialBuildings).toBe(1);
    expect(st.residents).toBe(210);
    expect(st.enterprises).toBe(1);
    expect(computeDistrictStats(m, { ...d, residentsOverride: 5000 }, DEFAULT_POPULATION).residents).toBe(5000);
  });

  it('предприятие: корпуса на территории и железнодорожная связь определяются автоматически', () => {
    const m = new CityModel();
    const e = createEnterprise({ projectId: 'p', points: square(0, 0, 300), name: 'З', id: 'e', now: NOW });
    const w = createRailway({ projectId: 'p', preset: getRailPreset('rail:industrial')!, points: [{ x: -100, y: 150 }, { x: 100, y: 150 }], id: 'w', now: NOW });
    const far = createRailway({ projectId: 'p', preset: getRailPreset('rail:industrial')!, points: [{ x: 1000, y: 0 }, { x: 1100, y: 0 }], id: 'w2', now: NOW });
    m.add([e, w, far, bld('k1', 100, 100, 'factory-building'), bld('k2', 200, 200, 'workshop'), bld('out', 900, 900, 'warehouse')]);
    const st = computeEnterpriseStats(m, e);
    expect(st.buildings).toBe(2);
    expect(st.railLinked).toBe(true);
    expect(st.railLines).toBe(1);
    expect(st.area).toBe(90000);
    const lonely = createEnterprise({ projectId: 'p', points: square(5000, 5000, 50), name: 'Л', id: 'l', now: NOW });
    expect(computeEnterpriseStats(m, lonely).railLinked).toBe(false);
  });

  it('диапазон лет шкалы и число существующих объектов', () => {
    const objs = [bld('a', 0, 0, 'panel-9', { yearBuilt: 1975 }), bld('b', 1, 0, 'panel-9', { yearBuilt: 1990, yearDemolished: 2010 }), bld('c', 2, 0, 'panel-9')];
    expect(yearRange(objs, 1954, 2026)).toEqual({ min: 1950, max: 2026 });
    expect(yearRange([], null, 2026)).toEqual({ min: 1920, max: 2026 });
    expect(countAtYear(objs, 1980)).toBe(2);
    expect(countAtYear(objs, 1995)).toBe(3);
    expect(countAtYear(objs, 2012)).toBe(2);
  });
});

describe('видимость: слои и временная шкала', () => {
  it('скрытые объекты не выбираются и не попадают в видимый список; события фильтра отправляются', () => {
    const m = new CityModel();
    const a = bld('a', 0, 0, 'khrushchevka-5', { yearBuilt: 1962 });
    const b = bld('b', 100, 0, 'khrushchevka-5', { yearBuilt: 1990 });
    m.add([a, b]);
    const events: string[] = [];
    m.subscribe((e) => events.push(e.type));
    m.setFilter((o) => o.yearBuilt === null || o.yearBuilt <= 1980);
    expect(events).toEqual(['filter']);
    expect(m.visibleList().map((o) => o.id)).toEqual(['a']);
    expect(m.pickAt({ x: 100, y: 0 })).toBeNull();
    expect(m.pickAt({ x: 0, y: 0 })?.id).toBe('a');
    expect(m.size).toBe(2); // объекты не удалены, только скрыты
    m.setFilter(null);
    expect(m.visibleList()).toHaveLength(2);
  });
});
