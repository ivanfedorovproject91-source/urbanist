/**
 * Высота полотна эстакады и моста в точке плана: по ней объекты (машины, знаки, фонари) встают на дорогу,
 * а игрок в режиме Minecraft ходит по эстакаде. Совпадает с тем, что рисуют 3D-дороги (roadGeometry).
 */
import { distanceToPolyline } from '@/engine/geometry/polyline';
import type { Vec2 } from '@/types/project';
import type { RoadObject } from '@/types/objects';
import { centerline, roadWidth } from './linear';
import { deckHeights, makeStations, nearestStation, type Station } from './roadGeometry';

/** Расстояние между полотнами двух эстакад друг над другом, м (габарит и толщина пролёта). */
export const DECK_GAP = 7.5;

function segHit(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const rx = b.x - a.x; const ry = b.y - a.y; const sx = d.x - c.x; const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const tt = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den; const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (tt < 0 || tt > 1 || u < 0 || u > 1) return null;
  return { x: a.x + rx * tt, y: a.y + ry * tt };
}

/** Вдоль какой длины дорога r пересекает дорогу e (расстояние от начала r до точки пересечения), или null. Пересечения у самых концов — это примыкания, их не считаем. */
function crossAt(r: RoadObject, e: RoadObject): number | null {
  const lr = centerline(r); const le = centerline(e);
  let run = 0; const total = lr.reduce((s, p, i) => (i ? s + Math.hypot(p.x - lr[i - 1].x, p.y - lr[i - 1].y) : 0), 0);
  for (let i = 0; i + 1 < lr.length; i++) {
    const seg = Math.hypot(lr[i + 1].x - lr[i].x, lr[i + 1].y - lr[i].y);
    for (let j = 0; j + 1 < le.length; j++) {
      const h = segHit(lr[i], lr[i + 1], le[j], le[j + 1]);
      if (!h) continue;
      const s = run + Math.hypot(h.x - lr[i].x, h.y - lr[i].y);
      if (s > 25 && total - s > 25) return s;
    }
    run += seg;
  }
  return null;
}

/**
 * Итоговая высота пролёта каждой эстакады: если одна эстакада пересекает другую посреди пролёта, верхняя поднимается
 * не менее чем на DECK_GAP над нижней. Верхней считается та, у которой выше заданная высота, а при равных — построенная позже.
 */
export function effectiveDeckTops(roads: RoadObject[]): Map<string, number> {
  const bridges = roads.filter((r) => r.level === 'bridge' && r.deletedAt === null)
    .sort((a, b) => a.deckHeight - b.deckHeight || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
  const out = new Map<string, number>();
  for (let i = 0; i < bridges.length; i++) {
    const r = bridges[i];
    let top = r.deckHeight;
    for (let k = 0; k < i; k++) {
      const e = bridges[k];
      if (crossAt(r, e) === null) continue;
      top = Math.max(top, (out.get(e.id) ?? e.deckHeight) + DECK_GAP);
    }
    out.set(r.id, top);
  }
  return out;
}

interface Deck { id: string; half: number; line: ReturnType<typeof centerline>; closed: boolean; st: Station[]; z: number[] }

export class DeckIndex {
  private decks = new Map<string, { key: string; deck: Deck }>();
  private bridges: RoadObject[] | null = null;
  private topsKey = '';
  private tops = new Map<string, number>();

  constructor(private readonly roads: () => RoadObject[]) {}

  /** Список мостов запоминается; вызывайте при любом изменении города. Без мостов запрос высоты мгновенный. */
  invalidate(): void { this.bridges = null; }

  private bridgeList(): RoadObject[] {
    if (!this.bridges) this.bridges = this.roads().filter((r) => r.level === 'bridge');
    return this.bridges;
  }

  private refreshTops(): void {
    const bridges = this.bridgeList();
    const key = bridges.map((r) => `${r.id}:${r.rev}:${r.updatedAt}`).join('|');
    if (key !== this.topsKey) { this.topsKey = key; this.tops = effectiveDeckTops(bridges); }
  }

  private deckOf(r: RoadObject): Deck {
    const top = this.tops.get(r.id) ?? r.deckHeight;
    const key = `${r.rev}|${r.updatedAt}|${r.points.length}|${top}|${r.rampStart}|${r.rampEnd}|${r.curved}`;
    const hit = this.decks.get(r.id);
    if (hit && hit.key === key) return hit.deck;
    const line = centerline(r);
    const st = makeStations(line, r.closed, 3);
    const deck: Deck = { id: r.id, half: roadWidth(r) / 2, line, closed: r.closed, st, z: deckHeights(st, r.closed, { top, rampStart: r.rampStart, rampEnd: r.rampEnd }) };
    this.decks.set(r.id, { key, deck });
    return deck;
  }

  /** Высота самого высокого полотна под точкой (с запасом на ограждения по краям) или null. */
  at(x: number, y: number, margin = 0): number | null {
    const list = this.bridgeList();
    if (list.length === 0) return null;
    this.refreshTops();
    let best: number | null = null;
    for (const r of list) {
      if (r.level !== 'bridge' || r.deletedAt !== null) continue;
      const d = this.deckOf(r);
      if (d.st.length < 2) continue;
      if (distanceToPolyline({ x, y }, d.line, d.closed) > d.half + 0.5 + margin) continue;
      const i = nearestStation(d.st, x, y);
      // между станциями высота меняется плавно, без ступенек
      let h = d.z[i];
      for (const j of [i - 1, i + 1]) {
        const a = d.st[i], b = d.st[j];
        if (!b) continue;
        const dx = b.x - a.x, dy = b.y - a.y, t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1);
        if (t > 0 && t <= 1) { h += (d.z[j] - d.z[i]) * t; break; }
      }
      if (best === null || h > best) best = h;
    }
    return best;
  }

  /** Точка, в которую упирается луч, с учётом полотна эстакады: идёт вдоль луча и ищет, где он опускается до полотна. */
  pickAlong(origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, ground: { x: number; y: number } | null): { x: number; y: number; z: number } | null {
    if (dir.z >= -1e-9) return ground ? { ...ground, z: 0 } : null;
    const tGround = ground ? (-origin.z) / dir.z : 2000;
    const end = Math.min(Math.max(tGround, 0), 3000);
    const step = Math.max(0.5, end / 600);
    let prevT = 0;
    for (let t = 0; t <= end; t += step) {
      const x = origin.x + dir.x * t; const y = origin.y + dir.y * t; const z = origin.z + dir.z * t;
      const h = this.at(x, y);
      if (h !== null && h > 0.2 && z <= h) {
        // уточняем бисекцией между предыдущим и текущим шагом
        let lo = prevT; let hi = t;
        for (let k = 0; k < 8; k++) {
          const m = (lo + hi) / 2;
          const hm = this.at(origin.x + dir.x * m, origin.y + dir.y * m);
          if (hm !== null && origin.z + dir.z * m <= hm) hi = m; else lo = m;
        }
        const px = origin.x + dir.x * hi; const py = origin.y + dir.y * hi;
        return { x: px, y: py, z: this.at(px, py) ?? 0 };
      }
      prevT = t;
    }
    return ground ? { ...ground, z: 0 } : null;
  }
}
