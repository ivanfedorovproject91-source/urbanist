/** Положение линз светофоров: общее для статичного корпуса (features) и мигающих огней (TrafficSignals3D). */
import { trafficHeads } from '@/modules/features/traffic';
import type { FeatureObject } from '@/types/objects';

export type LensKind = 'r' | 'y' | 'g' | 'stop' | 'walk';
export interface Lens { x: number; y: number; z: number; face: number; axis: 0 | 1; kind: LensKind; r: number }
export interface Housing { x: number; y: number; z: number; face: number; car: boolean }

const HEAD_OFFSET = 0.3;     // от оси столба до центра головы, м
export const CAR_TOP = 0.15; // голова на столбе: верх ниже вершины на столько
export const PED_Z = 2.1;    // низ пешеходной головы над землёй

/** Линзы объекта в его локальных координатах. */
export function lensSpots(o: Pick<FeatureObject, 'variant' | 'length' | 'width' | 'height'>): { lenses: Lens[]; housings: Housing[] } {
  const lenses: Lens[] = []; const housings: Housing[] = [];
  for (const h of trafficHeads(o)) {
    const fx = Math.cos(h.face); const fy = Math.sin(h.face);
    const cx = h.x + fx * HEAD_OFFSET; const cy = h.y + fy * HEAD_OFFSET;
    // лёгкий разнос ped/car на одном столбе в стороны не нужен: они смотрят в разные стороны
    if (h.kind === 'car') {
      const top = o.height - CAR_TOP;
      housings.push({ x: cx, y: cy, z: top - 1.05, face: h.face, car: true });
      (['r', 'y', 'g'] as const).forEach((kind, i) => lenses.push({ x: cx + fx * 0.152, y: cy + fy * 0.152, z: top - 0.2 - i * 0.34, face: h.face, axis: h.axis, kind, r: 0.115 }));
    } else {
      const z0 = Math.min(PED_Z, o.height - 1.2);
      housings.push({ x: cx, y: cy, z: z0, face: h.face, car: false });
      lenses.push({ x: cx + fx * 0.152, y: cy + fy * 0.152, z: z0 + 0.5, face: h.face, axis: h.axis, kind: 'stop', r: 0.095 });
      lenses.push({ x: cx + fx * 0.152, y: cy + fy * 0.152, z: z0 + 0.2, face: h.face, axis: h.axis, kind: 'walk', r: 0.095 });
    }
  }
  return { lenses, housings };
}
