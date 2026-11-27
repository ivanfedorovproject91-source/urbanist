import { describe, expect, it } from 'vitest';
import {
  localToWorld, normalizeAngle, pointInRect, rectArea, rectBounds, rectCorners, resizeFromCorner,
  rotationFromPointer, snapValue, worldToLocal, type RectGeom,
} from '@/engine/geometry/rect';
import { SpatialGrid } from '@/engine/spatial/SpatialGrid';

const rect: RectGeom = { center: { x: 100, y: 50 }, length: 60, width: 12, rotation: 0 };

describe('геометрия прямоугольника', () => {
  it('углы неповёрнутого здания 60×12 м', () => {
    expect(rectCorners(rect)).toEqual([
      { x: 70, y: 44 }, { x: 130, y: 44 }, { x: 130, y: 56 }, { x: 70, y: 56 },
    ]);
    expect(rectArea(rect)).toBe(720);
  });

  it('поворот на 90° против часовой стрелки меняет оси местами', () => {
    const r = { ...rect, rotation: 90 };
    const b = rectBounds(r);
    expect(b.maxX - b.minX).toBeCloseTo(12, 9);
    expect(b.maxY - b.minY).toBeCloseTo(60, 9);
    const p = localToWorld(r, { x: 30, y: 0 }); // конец длинной оси смотрит на север
    expect(p.x).toBeCloseTo(100, 9);
    expect(p.y).toBeCloseTo(80, 9);
  });

  it('локальные и мировые координаты взаимно обратны при любом повороте', () => {
    for (const rot of [0, 17, 90, 123.4, 270, 359]) {
      const r = { ...rect, rotation: rot };
      const w = { x: 87.3, y: 61.1 };
      const back = localToWorld(r, worldToLocal(r, w));
      expect(back.x).toBeCloseTo(w.x, 9);
      expect(back.y).toBeCloseTo(w.y, 9);
    }
  });

  it('попадание точки учитывает поворот и допуск', () => {
    const r = { ...rect, rotation: 90 };
    expect(pointInRect(r, { x: 100, y: 78 })).toBe(true); // вдоль повёрнутой длины
    expect(pointInRect(r, { x: 128, y: 50 })).toBe(false); // там, где была бы длина без поворота
    expect(pointInRect(rect, { x: 130.5, y: 50 })).toBe(false);
    expect(pointInRect(rect, { x: 130.5, y: 50 }, 1)).toBe(true);
  });

  it('привязка и нормализация угла', () => {
    expect(snapValue(12.4, 1)).toBe(12);
    expect(snapValue(12.6, 5)).toBe(15);
    expect(snapValue(12.34, 0)).toBe(12.34);
    expect(snapValue(0.3, 0.1)).toBe(0.3);
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(360)).toBe(0);
    expect(normalizeAngle(725)).toBe(5);
  });
});

describe('изменение размеров за угол', () => {
  const opts = { step: 1, min: 0.5, max: 2000 };

  it('противоположный угол остаётся на месте', () => {
    const anchor = rectCorners(rect)[0]; // (70, 44)
    const r = resizeFromCorner(rect, anchor, { x: 150.2, y: 59.7 }, opts);
    expect(r.length).toBe(80);
    expect(r.width).toBe(16);
    const corners = rectCorners(r);
    expect(corners[0].x).toBeCloseTo(70, 6);
    expect(corners[0].y).toBeCloseTo(44, 6);
    expect(r.center).toEqual({ x: 110, y: 52 });
  });

  it('работает у повёрнутого здания: размеры по локальным осям, якорь неподвижен', () => {
    const rr = { ...rect, rotation: 30 };
    const anchor = rectCorners(rr)[2];
    const pointer = localToWorld(rr, { x: -40, y: -9 }); // тянем «через» центр к противоположному углу
    const r = resizeFromCorner(rr, anchor, pointer, { step: 0, min: 0.5, max: 2000 });
    expect(r.rotation).toBe(30);
    expect(r.length).toBeCloseTo(70, 6);
    expect(r.width).toBeCloseTo(15, 6);
    const back = rectCorners(r).some((c) => Math.hypot(c.x - anchor.x, c.y - anchor.y) < 1e-6);
    expect(back).toBe(true);
  });

  it('минимальный размер не даёт вырожденного здания', () => {
    const anchor = rectCorners(rect)[0];
    const r = resizeFromCorner(rect, anchor, anchor, opts);
    expect(r.length).toBe(0.5);
    expect(r.width).toBe(0.5);
  });

  it('поворот по указателю: ручка на стороне +Y', () => {
    expect(rotationFromPointer({ x: 0, y: 0 }, { x: 0, y: 10 }, 0)).toBeCloseTo(0, 9);
    expect(rotationFromPointer({ x: 0, y: 0 }, { x: -10, y: 0 }, 0)).toBeCloseTo(90, 9);
    expect(rotationFromPointer({ x: 0, y: 0 }, { x: 10, y: 1 }, 5)).toBe(275);
  });
});

describe('пространственная сетка', () => {
  it('вставка, поиск, перенос и удаление', () => {
    const g = new SpatialGrid(100);
    g.insert('a', { minX: 10, minY: 10, maxX: 20, maxY: 20 });
    g.insert('b', { minX: 250, minY: 10, maxX: 260, maxY: 20 });
    g.insert('big', { minX: 0, minY: 0, maxX: 350, maxY: 20 });
    expect(g.query({ minX: 0, minY: 0, maxX: 50, maxY: 50 }).sort()).toEqual(['a', 'big']);
    expect(g.query({ minX: 240, minY: 0, maxX: 255, maxY: 50 }).sort()).toEqual(['b', 'big']);
    g.insert('a', { minX: 1000, minY: 1000, maxX: 1010, maxY: 1010 });
    expect(g.query({ minX: 0, minY: 0, maxX: 50, maxY: 50 })).toEqual(['big']);
    g.remove('big');
    g.remove('big');
    expect(g.size).toBe(2);
    expect(g.query({ minX: -10000, minY: -10000, maxX: 10000, maxY: 10000 }).sort()).toEqual(['a', 'b']);
    g.clear();
    expect(g.size).toBe(0);
  });
});
