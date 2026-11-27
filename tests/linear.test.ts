import { describe, expect, it } from 'vitest';
import { polylineLength } from '@/engine/geometry/polyline';
import { CityModel } from '@/modules/city/model';
import { anchorOf, boundsOfObject, describeObject, hitTestObject, parseObjects, translatePatch } from '@/modules/city/objects';
import { findSnapVertex, snapPoint } from '@/modules/city/snap';
import { createBuilding } from '@/modules/buildings/building';
import { getMacro, getRailPreset, getRoadPreset, PLACE_MACROS, presetWidth, RAIL_PRESETS, ROAD_PRESETS, turnoutLocalPoints } from '@/modules/library/linearPresets';
import { getTemplate } from '@/modules/library/templates';
import {
  centerline, createRailway, createRoad, GAUGES, hitLinear, linearBounds, linearLength, linearMinRadius, LINEAR_LIMITS, parseRailway, parseRoad,
  railBundleWidth, roadWidth, sanitizeRailPatch, sanitizeRoadPatch, trackCenterlines, trackOffsets,
} from '@/modules/linear/linear';
import type { CityObject, RailwayObject, RoadObject } from '@/types/objects';

const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
const road = (id = 'r1', preset = 'road:street2', p = pts): RoadObject => createRoad({ projectId: 'p1', preset: getRoadPreset(preset)!, points: p, id, now: '2026-01-01T00:00:00.000Z' });
const rail = (id = 'w1', preset = 'rail:double', p = pts): RailwayObject => createRailway({ projectId: 'p1', preset: getRailPreset(preset)!, points: p, id, now: '2026-01-01T00:00:00.000Z' });

describe('дороги', () => {
  it('ширина рассчитывается из полос и разделительной полосы, но может быть задана вручную', () => {
    expect(roadWidth(road('a', 'road:street2'))).toBe(7); // 2 × 3,5
    expect(roadWidth(road('a', 'road:arterial4'))).toBe(17); // 4 × 3,5 + 3
    expect(roadWidth(road('a', 'road:arterial6'))).toBe(25); // 6 × 3,5 + 4
    expect(roadWidth(road('a', 'road:yard'))).toBe(3.5);
    expect(roadWidth({ ...road(), widthOverride: 9 })).toBe(9);
  });

  it('все профили допустимы, идентификаторы уникальны', () => {
    const ids = [...ROAD_PRESETS, ...RAIL_PRESETS, ...PLACE_MACROS].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of ROAD_PRESETS) {
      expect(p.lanes).toBeGreaterThanOrEqual(LINEAR_LIMITS.lanesMin);
      expect(p.lanes).toBeLessThanOrEqual(LINEAR_LIMITS.lanesMax);
      expect(p.laneWidth).toBeGreaterThanOrEqual(LINEAR_LIMITS.laneWidthMin);
      expect(roadWidth({ lanes: p.lanes, laneWidth: p.laneWidth, median: p.median, widthOverride: null })).toBeGreaterThan(0);
    }
    expect(presetWidth('road:street2')).toBe(11); // покрытие 7 м + тротуары 2 × 2 м
    expect(presetWidth('nope')).toBe(0);
  });

  it('изменения приводятся к допустимым значениям; недопустимые точки отбрасываются', () => {
    const p = sanitizeRoadPatch({ lanes: 99, laneWidth: 1, median: -4, sidewalk: 99, widthOverride: 0, name: ' X ', points: [{ x: 1, y: 1 }] });
    expect(p.lanes).toBe(LINEAR_LIMITS.lanesMax);
    expect(p.laneWidth).toBe(LINEAR_LIMITS.laneWidthMin);
    expect(p.median).toBe(0);
    expect(p.sidewalk).toBe(LINEAR_LIMITS.sidewalkMax);
    expect(p.widthOverride).toBe(LINEAR_LIMITS.widthMin);
    expect(p.name).toBe('X');
    expect(p.points).toBeUndefined();
    expect(sanitizeRoadPatch({ points: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: NaN, y: 1 }, { x: 5, y: 0 }] }).points).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0 }]);
  });

  it('длина, границы и попадание учитывают ширину и тротуары', () => {
    const r = road();
    expect(linearLength(r)).toBe(200);
    const b = linearBounds(r);
    expect(b.minX).toBeLessThan(-4);
    expect(b.maxX).toBeGreaterThan(104);
    expect(hitLinear(r, { x: 50, y: 5 }, 0)).toBe(true); // 3,5 м покрытие + 2 м тротуар = 5,5
    expect(hitLinear(r, { x: 50, y: 6 }, 0)).toBe(false);
    expect(hitLinear(r, { x: 50, y: 6 }, 1)).toBe(true);
  });

  it('кривая проходит через точки управления и удлиняет путь', () => {
    const r = { ...road(), curved: true };
    const c = centerline(r);
    expect(c.length).toBeGreaterThan(r.points.length);
    expect(c[0]).toEqual(r.points[0]);
    expect(linearMinRadius(r)).not.toBeNull();
    expect(linearLength({ ...r, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }] })).toBeCloseTo(20, 6);
  });

  it('кольцевой перекрёсток: замкнутая дорога радиуса оси 22 м', () => {
    const [ring] = getMacro('macro:roundabout')!.build({ x: 500, y: -300 }, 0, 'p1') as RoadObject[];
    expect(ring.closed).toBe(true);
    expect(ring.oneWay).toBe(true);
    expect(ring.points).toHaveLength(24);
    for (const p of ring.points) expect(Math.hypot(p.x - 500, p.y + 300)).toBeCloseTo(22, 6);
    expect(linearLength(ring)).toBeCloseTo(2 * 24 * 22 * Math.sin(Math.PI / 24), 3);
    expect(hitLinear(ring, { x: 500, y: -300 }, 0)).toBe(false); // середина кольца — не дорога
    expect(hitLinear(ring, { x: 522, y: -300 }, 0)).toBe(true);
  });
});

describe('железные дороги', () => {
  it('ширина группы путей и смещения осей симметричны; междупутье задаёт параллельные линии', () => {
    const w = rail('w', 'rail:double');
    expect(trackOffsets(w)).toEqual([-2.05, 2.05]);
    expect(railBundleWidth(w)).toBe(8.3); // 4,1 + 4,2
    expect(trackOffsets(rail('w', 'rail:quad'))).toEqual([-6.15, -2.05, 2.05, 6.15]);
    const straight = rail('w', 'rail:double', [{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    const [a, b] = trackCenterlines(straight);
    expect(a[0].y).toBeCloseTo(-2.05, 9); // первый путь — справа по ходу
    expect(b[0].y).toBeCloseTo(2.05, 9);
    expect(Math.abs(a[0].y - b[0].y)).toBeCloseTo(straight.trackSpacing, 9);
  });

  it('сортировочный парк на 8 путей', () => {
    const y = rail('w', 'rail:yard');
    expect(y.trackCount).toBe(8);
    expect(railBundleWidth(y)).toBeCloseTo(7 * 5.3 + 4.2, 6);
  });

  it('изменения приводятся к допустимым значениям', () => {
    const p = sanitizeRailPatch({ trackCount: 99, trackSpacing: 1, gauge: 1234 });
    expect(p.trackCount).toBe(LINEAR_LIMITS.tracksMax);
    expect(p.trackSpacing).toBe(LINEAR_LIMITS.spacingMin);
    expect(p.gauge).toBe(1520);
    expect(sanitizeRailPatch({ gauge: 1435 }).gauge).toBe(1435);
    expect(GAUGES).toContain(1520);
  });

  it('стрелочный перевод: прямой путь 33 м и ответвление с отклонением около 3,3 м', () => {
    const { straight, branch } = turnoutLocalPoints(-1);
    expect(polylineLength(straight)).toBe(33);
    expect(branch[0]).toEqual({ x: 0, y: 0 });
    expect(branch[branch.length - 1].x).toBeCloseTo(33, 9);
    expect(branch[branch.length - 1].y).toBeCloseTo(-3.35, 1);
    expect(linearMinRadius({ ...rail('w', 'rail:single'), points: branch })).toBeGreaterThan(150);
  });

  it('стрелка размещается с поворотом: оба пути начинаются в точке размещения', () => {
    const objs = getMacro('macro:turnout-left')!.build({ x: 10, y: 20 }, 90, 'p1') as RailwayObject[];
    expect(objs).toHaveLength(2);
    for (const o of objs) {
      expect(o.points[0].x).toBeCloseTo(10, 9);
      expect(o.points[0].y).toBeCloseTo(20, 9);
    }
    expect(objs[0].points[1].x).toBeCloseTo(10, 6); // поворот на 90°: прямой путь идёт на север
    expect(objs[0].points[1].y).toBeCloseTo(53, 6);
  });
});

describe('хранение и модель', () => {
  it('записи дорог и путей разбираются и приводятся к допустимым значениям; повреждённые пропускаются', () => {
    const r = road();
    const w = rail();
    const b = createBuilding({ projectId: 'p1', template: getTemplate('panel-9')!, center: { x: 0, y: 0 }, id: 'b1' });
    const dead = { ...road('r2'), deletedAt: '2026-01-02T00:00:00.000Z' };
    const bad = { ...road('r3'), points: [{ x: 1, y: 1 }] };
    const raw = [r, w, b, dead, bad, { ...road('r4'), projectId: 'other' }, { kind: 'unknown' }, null].map((x) => JSON.parse(JSON.stringify(x)));
    const res = parseObjects(raw, 'p1');
    expect(res.objects.map((o) => o.id).sort()).toEqual(['b1', 'r1', 'w1']);
    expect(res.skipped).toBe(4);
    expect(parseRoad({ ...r, lanes: 999, surface: '???', level: '???' }, 'p1')).toMatchObject({ lanes: LINEAR_LIMITS.lanesMax, surface: 'asphalt', level: 'ground' });
    expect(parseRailway({ ...w, trackCount: 0, electrification: '???' }, 'p1')).toMatchObject({ trackCount: 1, electrification: 'none' });
  });

  it('выбор: здание выше пути, путь выше дороги; точка вне объектов — ничего', () => {
    const m = new CityModel();
    const rd = road('r', 'road:arterial4', [{ x: -100, y: 0 }, { x: 100, y: 0 }]);
    const rl = rail('w', 'rail:single', [{ x: -100, y: 0 }, { x: 100, y: 0 }]);
    const bd = createBuilding({ projectId: 'p1', template: getTemplate('khrushchevka-5')!, center: { x: 0, y: 0 }, id: 'b', now: '2026-01-01T00:00:00.000Z' });
    m.add([rd, rl]);
    expect(m.pickAt({ x: 50, y: 0 })?.id).toBe('w');
    expect(m.pickAt({ x: 50, y: 7 })?.id).toBe('r'); // 17 м покрытие + тротуар: у края дороги пути уже нет
    m.add([bd]);
    expect(m.pickAt({ x: 0, y: 0 })?.id).toBe('b');
    expect(m.pickAt({ x: 50, y: 40 })).toBeNull();
    expect(m.pickAt({ x: 50, y: 40 }, 40)?.id).toBeDefined();
  });

  it('смещение, правка вершин и удаление дороги: история и индекс согласованы', () => {
    const m = new CityModel();
    const saved: CityObject[][] = [];
    m.setPersist((r) => saved.push(r));
    const r = road('r', 'road:street2', [{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    m.add([r]);
    m.update([['r', translatePatch(r, 0, 500)]], 'Смещение');
    expect(m.pickAt({ x: 50, y: 0 })).toBeNull();
    expect(m.pickAt({ x: 50, y: 500 })?.id).toBe('r');
    m.undo();
    expect(m.pickAt({ x: 50, y: 0 })?.id).toBe('r');
    m.update([['r', { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }] }]], 'Вершины');
    expect(m.pickAt({ x: 100, y: 250 })?.id).toBe('r');
    m.remove(['r']);
    expect(m.size).toBe(0);
    expect(saved[saved.length - 1][0].deletedAt).not.toBeNull();
    m.undo();
    expect(m.pickAt({ x: 100, y: 250 })?.id).toBe('r');
  });

  it('границы, опорная точка и описание объектов разных видов', () => {
    const r = road();
    const w = rail();
    expect(anchorOf(r)).toEqual({ x: 0, y: 0 });
    expect(boundsOfObject(w).minX).toBeLessThan(-4);
    expect(hitTestObject(r, { x: 50, y: 0 }, 0)).toBe(true);
    expect(describeObject(r)).toContain('ширина 7 м');
    expect(describeObject(w)).toContain('путей 2');
  });

  it('привязка к вершинам других линий приоритетнее сетки', () => {
    const m = new CityModel();
    m.add([road('r', 'road:street2', [{ x: 0, y: 0 }, { x: 103.3, y: 41.7 }])]);
    expect(findSnapVertex(m, { x: 102, y: 40 }, 5)).toEqual({ x: 103.3, y: 41.7 });
    expect(findSnapVertex(m, { x: 102, y: 40 }, 5, 'r')).toBeNull(); // свой объект исключён
    expect(snapPoint(m, { x: 102, y: 40 }, { step: 1, radius: 5 })).toEqual({ point: { x: 103.3, y: 41.7 }, kind: 'vertex' });
    expect(snapPoint(m, { x: 60.4, y: 20.6 }, { step: 1, radius: 5 })).toEqual({ point: { x: 60, y: 21 }, kind: 'grid' });
    expect(snapPoint(m, { x: 60.4, y: 20.6 }, { step: 0, radius: 5 }).kind).toBe('none');
  });
});
