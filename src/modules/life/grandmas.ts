/** Где сидят бабушки: у некоторых подъездов и на существующих лавках. Город только читается. */
import { localToWorld, type RectGeom } from '@/engine/geometry/rect';
import { entranceBays, facadeEntrances } from '@/modules/buildings/facade';
import { rectOf } from '@/modules/city/objects';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export interface Seat { x: number; y: number; yaw: number }
export interface Bench { x: number; y: number; rotation: number }

/** Подъезды домов-объектов: сторона (1 — передняя), шаг окон и секций — как в их отрисовке. */
const REF: Record<string, { front: number; pitch: number; spacing: number }> = {
  refBlock9: { front: 0, pitch: 3.4, spacing: 20 },
  refStalin3: { front: 1, pitch: 3.5, spacing: 18 },
  refStripe10: { front: 0, pitch: 3.3, spacing: 20 },
};

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/** Точки у дверей подъездов: чуть в стороне от крыльца, спиной к стене. */
export function doorSpots(o: CityObject): Array<Seat & { id: string }> {
  let r: RectGeom | null = null;
  let us: number[] = [];
  let dir = -1;
  if (o.kind === 'building') {
    if (o.category !== 'residential' || o.length < 20 || o.floors < 3 || o.yearClosed) return [];
    r = o;
    const n = Math.max(1, Math.round(o.length / 3.2));
    us = entranceBays(n, facadeEntrances(o)).map((b) => ((b + 0.5) * o.length) / n - o.length / 2);
  } else if (o.kind === 'feature' && REF[o.type] && o.variant.endsWith('-live')) {
    const ref = REF[o.type];
    r = rectOf(o);
    const n = Math.max(1, Math.floor((o.length - 3) / ref.pitch)), step = (o.length - 3) / n;
    const entries = Math.max(1, Math.min(14, Math.round(o.length / ref.spacing)));
    dir = ref.front ? -1 : 1;
    us = Array.from({ length: entries }, (_, e) => {
      const col = Math.max(0, Math.min(n - 1, Math.round(((e + 0.5) / entries) * n - 0.5)));
      return (ref.front ? 1 : -1) * (-o.length / 2 + 1.5 + step * (col + 0.5));
    });
  }
  if (!r) return [];
  const rect = r;
  return us.map((u, i) => {
    const p = localToWorld(rect, { x: u + 2.7, y: dir * (rect.width / 2 + 1.1) });
    return { id: `${o.id}:${i}`, x: p.x, y: p.y, yaw: ((rect.rotation + dir * 90) * Math.PI) / 180 };
  });
}

export function placeGrandmas(objects: CityObject[], focus: Vec2, max: number, free: (x: number, y: number) => boolean): { seats: Seat[]; benches: Bench[] } {
  const seats: Seat[] = [];
  const benches: Bench[] = [];
  const near = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
  const real = objects.flatMap((o) => {
    if (o.kind !== 'feature' || o.type !== 'bench') return [];
    const r = rectOf(o);
    if (!r) return [];
    const n = Math.max(1, Math.floor((o.length + 0.5) / 2.3));
    return Array.from({ length: n }, (_, i) => ({ id: `${o.id}:${i}`, ...localToWorld(r, { x: (i - (n - 1) / 2) * 2.3, y: 0 }), rotation: r.rotation, taken: false }));
  });
  const sit = (p: Vec2, rotation: number, id: string): void => {
    // сиденье смотрит по локальной оси −Y лавки; обычно сидят вдвоём
    const count = hash(`${id}:two`) < 0.6 ? 2 : 1;
    for (let k = 0; k < count && seats.length < max; k++) {
      const q = localToWorld({ center: p, length: 1, width: 1, rotation }, { x: k ? 0.42 : -0.42, y: -0.05 });
      seats.push({ x: q.x, y: q.y, yaw: ((rotation - 90) * Math.PI) / 180 });
    }
  };
  const doors = objects.flatMap(doorSpots).filter((d) => hash(d.id) < 0.3).sort((a, b) => near(a, focus) - near(b, focus));
  for (const d of doors) {
    if (seats.length >= max) break;
    const own = real.find((b) => !b.taken && near(b, d) < 10);
    if (own) { own.taken = true; sit(own, own.rotation, own.id); continue; }
    if (!free(d.x, d.y)) continue;
    const rotation = (d.yaw * 180) / Math.PI + 90;
    benches.push({ x: d.x, y: d.y, rotation });
    sit(d, rotation, d.id);
  }
  for (const b of real.sort((a, c) => near(a, focus) - near(c, focus))) {
    if (seats.length >= max) break;
    if (!b.taken && hash(b.id) < 0.5) sit(b, b.rotation, b.id);
  }
  return { seats, benches };
}

/** Темп жизни по «Ходу времени»: медленно, средне (обычный шаг) и быстро. */
export function lifePace(a: { on: boolean; auto: boolean; speed: number }): number {
  if (!a.on || !a.auto) return 1;
  return a.speed <= 0.03 ? 0.6 : a.speed >= 0.1 ? 2.5 : 1;
}

/** Доля прохожих на улице в этот час. */
export const crowdShare = (hour: number): number => (hour >= 23 || hour < 6 ? 0.3 : hour >= 21 || hour < 7 ? 0.6 : 1);
