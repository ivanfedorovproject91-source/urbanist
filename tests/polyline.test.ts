import { describe, expect, it } from 'vitest';
import {
  bandShapes, bandTriangles, dashPolyline, dedupePoints, distanceToPolyline, minCurveRadius, offsetPolyline,
  polylineBounds, polylineLength, samplePolyline, smoothPolyline, translatePoints,
} from '@/engine/geometry/polyline';

const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
const L = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];

describe('ломаные линии', () => {
  it('длина и удаление дублей', () => {
    expect(polylineLength(L)).toBe(200);
    expect(polylineLength([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], true)).toBeCloseTo(20 + Math.hypot(10, 10), 9);
    expect(dedupePoints([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }])).toHaveLength(2);
  });

  it('смещение: слева по ходу — «север» для линии на восток', () => {
    const left = offsetPolyline(line, 3.5);
    expect(left).toEqual([{ x: 0, y: 3.5 }, { x: 100, y: 3.5 }]);
    const right = offsetPolyline(line, -3.5);
    expect(right[0].y).toBe(-3.5);
  });

  it('смещение на прямом углу даёт острое соединение (угол смещённой линии лежит на биссектрисе)', () => {
    const left = offsetPolyline(L, 2); // поворот налево: смещённая линия внутри угла
    expect(left[1].x).toBeCloseTo(98, 9);
    expect(left[1].y).toBeCloseTo(2, 9);
    const right = offsetPolyline(L, -2);
    expect(right[1].x).toBeCloseTo(102, 9);
    expect(right[1].y).toBeCloseTo(-2, 9);
  });

  it('смещение замкнутого кольца — концентрическая окружность', () => {
    const n = 48;
    const R = 25;
    const circle = Array.from({ length: n }, (_, i) => ({ x: R * Math.cos((2 * Math.PI * i) / n), y: R * Math.sin((2 * Math.PI * i) / n) }));
    const inner = offsetPolyline(circle, 3, true); // против часовой стрелки: «слева» — внутрь
    for (const p of inner) expect(Math.hypot(p.x, p.y)).toBeCloseTo(R - 3, 0);
  });

  it('сглаживание проходит через исходные точки и не меняет концы', () => {
    const pts = [{ x: 0, y: 0 }, { x: 50, y: 40 }, { x: 100, y: 0 }, { x: 150, y: 40 }];
    const s = smoothPolyline(pts, false, 8);
    expect(s[0]).toEqual({ x: 0, y: 0 });
    expect(s[s.length - 1]).toEqual({ x: 150, y: 40 });
    expect(s).toHaveLength(3 * 8 + 1);
    for (const p of pts) expect(s.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)).toBe(true);
    expect(smoothPolyline(line)).toEqual(line);
  });

  it('равномерные точки вдоль линии с касательной', () => {
    const s = samplePolyline(line, 25);
    expect(s.map((x) => x.p.x)).toEqual([0, 25, 50, 75, 100]);
    expect(s[0].tangent).toEqual({ x: 1, y: 0 });
  });

  it('штрихи: суммарная длина штрихов соответствует рисунку «штрих–пробел»', () => {
    const dashes = dashPolyline(line, 3, 9);
    expect(dashes).toHaveLength(9); // 0–3, 12–15, …, 96–99
    const total = dashes.reduce((s, d) => s + polylineLength(d), 0);
    expect(total).toBeCloseTo(27, 6);
    const corner = dashPolyline(L, 30, 10);
    expect(corner.some((d) => d.length > 2)).toBe(true); // штрих, проходящий через поворот
  });

  it('расстояние до линии, границы, перенос', () => {
    expect(distanceToPolyline({ x: 50, y: 7 }, line)).toBe(7);
    expect(distanceToPolyline({ x: 130, y: 0 }, line)).toBe(30);
    expect(polylineBounds(L, 5)).toEqual({ minX: -5, minY: -5, maxX: 105, maxY: 105 });
    expect(translatePoints(line, 10, -5)).toEqual([{ x: 10, y: -5 }, { x: 110, y: -5 }]);
  });

  it('наименьший радиус кривизны', () => {
    const R = 300;
    const arc = Array.from({ length: 20 }, (_, i) => ({ x: R * Math.sin(i * 0.02), y: R * (1 - Math.cos(i * 0.02)) }));
    expect(minCurveRadius(arc)).toBeCloseTo(R, 3);
    expect(minCurveRadius(line)).toBeNull();
  });

  it('полоса: по прямоугольнику на отрезок и кругу на вершину; ширина соответствует заданной', () => {
    const b = bandShapes(L, 7);
    expect(b.quads).toHaveLength(2);
    expect(b.circles).toHaveLength(3);
    const q = b.quads[0];
    expect(Math.hypot(q[0].x - q[3].x, q[0].y - q[3].y)).toBeCloseTo(7, 9);
    expect(bandShapes([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 4, true).quads).toHaveLength(3);
    expect(bandTriangles(line, 7, false, 10)).toHaveLength((2 + 2 * 10) * 6);
  });
});
