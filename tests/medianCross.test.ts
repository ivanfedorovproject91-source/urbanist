import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CityModel } from '@/modules/city/model';
import { createRoad } from '@/modules/linear/linear';
import { ROAD_PRESETS } from '@/modules/library/linearPresets';
import { LinearMeshes3D } from '@/engine/rendering3d/LinearMeshes3D';

describe('разделительная полоса на перекрёстке', () => {
  const street = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
  const big = ROAD_PRESETS.filter((p) => p.median > 0);
  it.each(big.map((p) => [p.id, p] as const))('%s прерывается на пересечении', (_id, preset) => {
    const model = new CityModel();
    model.load([
      createRoad({ projectId: 'p', points: [{ x: -200, y: 0 }, { x: 200, y: 0 }], preset }),
      createRoad({ projectId: 'p', points: [{ x: -60, y: -150 }, { x: 60, y: 150 }], preset: street }),
    ]);
    const m = new LinearMeshes3D(model);
    while (m.step(1000)) { /* до конца очереди */ }
    m.group.updateMatrixWorld(true);
    const medianAt = (x: number, y: number): number => new THREE.Raycaster(new THREE.Vector3(x, y, 50), new THREE.Vector3(0, 0, -1))
      .intersectObject(m.group, true).filter((h) => h.object.visible && h.object.renderOrder === 12).length;
    for (const x of [-2, 0, 2]) expect(medianAt(x, 0.1)).toBe(0);
    expect(medianAt(80, 0.1)).toBeGreaterThan(0);
  });
});
