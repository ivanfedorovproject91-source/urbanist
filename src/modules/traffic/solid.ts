/** Машины — твёрдые: выталкивают пешего игрока. */
import { cityModel } from '@/modules/city/model';
import { hull } from './sim';
import { street } from './shared';

export function pushFromCars(p: { x: number; y: number; z: number }): void {
  if (p.z > 1.8) return; // над крышей машины
  const solids = street.solids.slice();
  for (const o of cityModel.query({ minX: p.x - 8, maxX: p.x + 8, minY: p.y - 8, maxY: p.y + 8 })) {
    if (o.kind !== 'feature' || (o.type !== 'car' && o.type !== 'modelCar') || !cityModel.isVisible(o)) continue;
    const at = street.userCars.get(o.id);
    solids.push(...hull(at?.x ?? o.points[0].x, at?.y ?? o.points[0].y, at?.yaw ?? (o.rotation * Math.PI) / 180, o.length, o.width));
  }
  for (const s of solids) {
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), min = s.r + 0.3;
    if (d < min && d > 0.001) { p.x += (dx / d) * (min - d); p.y += (dy / d) * (min - d); }
  }
}
