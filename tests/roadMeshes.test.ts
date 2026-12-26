import { describe, expect, it } from 'vitest';
import { CityModel } from '@/modules/city/model';
import { createRoad } from '@/modules/linear/linear';
import { ROAD_PRESETS } from '@/modules/library/linearPresets';
import { LinearMeshes3D } from '@/engine/rendering3d/LinearMeshes3D';

describe('3D-дороги', () => {
  it('улица с бордюром и фонарями, эстакада на опорах и пересечение строятся без ошибок', () => {
    const model = new CityModel();
    const st = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
    const a = createRoad({ projectId: 'p', points: [{ x: -150, y: 0 }, { x: 150, y: 0 }], preset: st });
    const b = createRoad({ projectId: 'p', points: [{ x: 0, y: -100 }, { x: 0, y: 100 }], preset: { ...st, level: 'bridge' } });
    const c = createRoad({ projectId: 'p', points: [{ x: 0, y: -100 }, { x: 0, y: 100 }], preset: st });
    const tun = createRoad({ projectId: 'p', points: [{ x: 300, y: 0 }, { x: 420, y: 0 }], preset: { ...st, level: 'tunnel' } });
    const d = createRoad({ projectId: 'p', points: [{ x: 200, y: -60 }, { x: 200, y: 60 }], preset: { ...st, curb: true } });
    model.load([a, b, c, tun, d]);
    const m = new LinearMeshes3D(model);
    expect(m.group.children.length).toBeGreaterThanOrEqual(5);
    // подробности (разметка, бордюры, фонари, мосты, порталы) достраиваются по кадрам
    while (m.step(1000)) { /* до конца очереди */ }
    const meshes = m.group.children.flatMap((g) => g.children);
    expect(meshes.length).toBeGreaterThan(8);
    // у тоннеля есть порталы (откосы, стены, тёмный проём)
    expect(m.group.children.some((g) => g.children.length >= 6)).toBe(true);
    expect(m.allLights().length).toBeGreaterThan(5);
    m.destroy();
  });
});
