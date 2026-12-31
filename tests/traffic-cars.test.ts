import { describe, expect, it } from 'vitest';
import { parseObject } from '@/modules/city/objects';
import { buildNetwork } from '@/modules/traffic/network';
import { hull, spawnCar, stepCar, type World } from '@/modules/traffic/sim';
import type { CityObject } from '@/types/objects';

const road = (id: string, a: [number, number], b: [number, number]): CityObject =>
  parseObject({ kind: 'road', id, projectId: 'p', points: [{ x: a[0], y: a[1] }, { x: b[0], y: b[1] }] }, 'p') as CityObject;
const net = buildNetwork([road('a', [-150, 0], [150, 0]), road('b', [0, -150], [0, 150])]);

describe('поток машин', () => {
  it('находит перекрёсток с четырьмя направлениями', () => {
    expect(net.nodes.filter((n) => n.degree === 4)).toHaveLength(1);
  });
  it('на красный машина не проезжает светофор', () => {
    const light = parseObject({ kind: 'feature', id: 'l', projectId: 'p', type: 'trafficLight', variant: 'single', points: [{ x: 0, y: 0 }] }, 'p') as CityObject;
    const lit = buildNetwork([road('a', [-150, 0], [150, 0]), light]);
    const arc = lit.arcs.findIndex((a) => a.pts[0].x < -100);
    const car = spawnCar(lit, arc, () => 0.3);
    const w: World = { net: lit, holds: new Map(), boarding: () => {} };
    for (let i = 0; i < 1000; i++) stepCar(w, car, [], 0.05, 40);
    expect(car.x).toBeLessThan(0);
    expect(car.v).toBeLessThan(0.5);
  });

  it('не заезжает в тупиковый двор и не ездит сквозь дома', () => {
    const yard = parseObject({ kind: 'road', id: 'y', projectId: 'p', category: 'yard', points: [{ x: 50, y: 0 }, { x: 50, y: 60 }] }, 'p') as CityObject;
    const house = parseObject({ kind: 'building', id: 'h', projectId: 'p', center: { x: -80, y: 0 }, length: 10, width: 14 }, 'p') as CityObject;
    const n = buildNetwork([road('a', [-150, 0], [150, 0]), yard, house]);
    expect(n.arcs.some((a) => a.yard)).toBe(false);
    expect(n.arcs.some((a) => a.pts.some((q) => q.x < -100) && a.pts.some((q) => q.x > 0))).toBe(false);
  });

  it('на перекрёстке без светофора нет вечной пробки', () => {
    let seed = 11;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w: World = { net, holds: new Map(), boarding: () => {} };
    const cars = Array.from({ length: 8 }, (_, i) => spawnCar(net, i % net.arcs.length, rnd));
    const worst = cars.map(() => 0);
    for (let t = 0; t < 6000; t++) cars.forEach((c, i) => {
      const others = cars.filter((o) => o !== c).flatMap((o) => hull(o.x, o.y, o.yaw, o.model.length, o.model.width).map((h) => ({ ...h, car: o })));
      stepCar(w, c, others, 0.05, t * 0.05, rnd);
      worst[i] = Math.max(worst[i], c.stuck);
    });
    expect(Math.max(...worst)).toBeLessThan(20);
  });

  it('по мосту машина поднимается и едет дальше без разворота', () => {
    const bridge = parseObject({ kind: 'road', id: 'm', projectId: 'p', level: 'bridge', points: [{ x: 0, y: 0 }, { x: 200, y: 0 }] }, 'p') as CityObject;
    const n = buildNetwork([road('a', [-150, 0], [0, 0]), bridge, road('c', [200, 0], [350, 0])]);
    const car = spawnCar(n, n.arcs.findIndex((a) => a.pts[0].x < -100), () => 0.3);
    const w: World = { net: n, holds: new Map(), boarding: () => {} };
    let top = 0, far = -999;
    for (let i = 0; i < 1200; i++) { stepCar(w, car, [], 0.05, 0); top = Math.max(top, car.z); far = Math.max(far, car.x); }
    expect(top).toBeGreaterThan(3);
    expect(far).toBeGreaterThan(230);
  });

  it('машины едут по дорогам и не наезжают друг на друга', () => {
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const w: World = { net, holds: new Map(), boarding: () => {} };
    const cars = [0, 2, 4, 6].map((i) => spawnCar(net, i % net.arcs.length, rnd));
    let travelled = 0, overlaps = 0;
    for (let t = 0; t < 3000; t++) {
      for (const c of cars) {
        const x = c.x, y = c.y;
        const others = cars.filter((o) => o !== c).flatMap((o) => hull(o.x, o.y, o.yaw, o.model.length, o.model.width));
        stepCar(w, c, others, 0.05, t * 0.05, rnd);
        travelled += Math.hypot(c.x - x, c.y - y);
        expect(Math.min(Math.abs(c.x), Math.abs(c.y))).toBeLessThan(9);
      }
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) if (Math.hypot(cars[i].x - cars[j].x, cars[i].y - cars[j].y) < 1.5) overlaps++;
    }
    expect(travelled).toBeGreaterThan(800);
    expect(overlaps).toBe(0);
  });
});
