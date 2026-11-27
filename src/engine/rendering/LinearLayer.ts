import { Container, Graphics } from 'pixi.js';
import type { Bounds } from '@/engine/camera/camera';
import { bandShapes, dashPolyline, offsetPolyline, samplePolyline } from '@/engine/geometry/polyline';
import type { CityModel } from '@/modules/city/model';
import { BALLAST_WIDTH, centerline, linearBounds, railBundleWidth, roadWidth, trackCenterlines } from '@/modules/linear/linear';
import type { Vec2 } from '@/types/project';
import type { RailwayObject, RoadObject, RoadSurface } from '@/types/objects';

const SURFACE: Record<RoadSurface, number> = { asphalt: 0x3b3f44, concrete: 0x6a6d70, cobble: 0x57534e, gravel: 0x77736b, dirt: 0x5d5143 };
const C = {
  sidewalk: 0x5b6067, median: 0x4a5a46, white: 0xd8d8d0, yellow: 0xc9b458, ballast: 0x6c6a66,
  rail: 0xb9bec3, sleeperConcrete: 0x7f8386, sleeperWood: 0x5e5043, bridgeEdge: 0x9aa0a6, tunnel: 0x2c3034, hair: 0x8d949b,
};

interface Entry { bed: Graphics; main: Graphics; marks: Graphics; stale: boolean; key: number; bounds: Bounds }

const flat = (pts: Vec2[]): number[] => pts.flatMap((p) => [p.x, p.y]);

function fillBand(g: Graphics, pts: Vec2[], width: number, color: number, closed: boolean): void {
  const { quads, circles } = bandShapes(pts, width, closed);
  for (const q of quads) g.poly(flat(q)).fill(color);
  for (const c of circles) g.circle(c.c.x, c.c.y, c.r).fill(color);
}

function path(g: Graphics, pts: Vec2[], closed = false): void {
  if (pts.length < 2) return;
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  if (closed) g.lineTo(pts[0].x, pts[0].y);
}

const intersects = (a: Bounds, b: Bounds): boolean => a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY;

/**
 * Слой дорог и путей 2D. Каждый объект — три графических объекта (основание, покрытие, разметка), собранных
 * в общие слои: все тротуары и балласт лежат под всем покрытием, поэтому перекрёстки получаются цельными.
 * Объект перерисовывается только когда виден и изменился (или сменилась степень детализации по масштабу).
 */
export class LinearLayer {
  readonly bed = new Container();
  readonly main = new Container();
  readonly marks = new Container();
  private entries = new Map<string, Entry>();
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuild();
      else for (const id of e.ids) this.track(id);
    });
    this.rebuild();
  }

  private rebuild(): void {
    for (const id of [...this.entries.keys()]) this.drop(id);
    for (const o of [...this.model.visibleKind('road'), ...this.model.visibleKind('railway')]) this.track(o.id);
  }

  private drop(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    e.bed.destroy(); e.main.destroy(); e.marks.destroy();
    this.entries.delete(id);
  }

  private track(id: string): void {
    const o = this.model.get(id);
    if (!o || (o.kind !== 'road' && o.kind !== 'railway') || !this.model.isVisible(o)) { this.drop(id); return; }
    let e = this.entries.get(id);
    if (!e) {
      e = { bed: new Graphics(), main: new Graphics(), marks: new Graphics(), stale: true, key: -1, bounds: linearBounds(o) };
      this.bed.addChild(e.bed); this.main.addChild(e.main); this.marks.addChild(e.marks);
      this.entries.set(id, e);
    }
    e.stale = true;
    e.bounds = linearBounds(o);
  }

  /** Уровень детализации: 0 — крупный план города, 1 — разметка и рельсы, 2 — шпалы. */
  private keyFor(width: number, zoom: number): number {
    const lod = zoom >= 3 ? 2 : zoom >= 1.2 ? 1 : 0;
    return lod * 2 + (width * zoom < 2 ? 1 : 0);
  }

  update(visible: Bounds, zoom: number): void {
    for (const [id, e] of this.entries) {
      const o = this.model.get(id);
      if (!o || (o.kind !== 'road' && o.kind !== 'railway')) continue;
      const vis = intersects(e.bounds, visible);
      e.bed.visible = vis; e.main.visible = vis; e.marks.visible = vis;
      if (!vis) continue;
      const width = o.kind === 'road' ? roadWidth(o) : railBundleWidth(o);
      const key = this.keyFor(width, zoom);
      if (e.stale || e.key !== key) {
        e.stale = false;
        e.key = key;
        e.bed.clear(); e.main.clear(); e.marks.clear();
        if (o.kind === 'road') this.drawRoad(e, o, key >> 1, (key & 1) === 1);
        else this.drawRail(e, o, key >> 1, (key & 1) === 1);
      }
    }
  }

  private drawRoad(e: Entry, o: RoadObject, lod: number, thin: boolean): void {
    const pts = centerline(o);
    const w = roadWidth(o);
    if (o.level === 'tunnel') {
      fillBand(e.main, pts, w, C.tunnel, o.closed);
      return;
    }
    if (o.level === 'ground' && o.sidewalk > 0) fillBand(e.bed, pts, w + 2 * o.sidewalk, C.sidewalk, o.closed);
    if (o.level === 'bridge') fillBand(e.bed, pts, w + 1.2, C.bridgeEdge, o.closed);
    fillBand(e.main, pts, w, SURFACE[o.surface], o.closed);
    if (o.median > 0 && o.lanes >= 2) fillBand(e.main, pts, o.median, C.median, o.closed);
    if (thin) { path(e.main, pts, o.closed); e.main.stroke({ width: 1, color: C.hair, alpha: 0.9, pixelLine: true }); }
    if (lod < 1) return;

    // разметка: осевая и линии между полосами
    const laneW = (w - o.median) / o.lanes;
    const g = e.marks;
    if (!o.oneWay && o.lanes >= 2 && o.median === 0) {
      path(g, offsetPolyline(pts, 0, o.closed), o.closed);
      g.stroke({ width: 1, color: C.yellow, alpha: 0.95, pixelLine: true });
    }
    const offsets: number[] = [];
    if (o.oneWay) {
      for (let k = 1; k < o.lanes; k++) offsets.push((k - o.lanes / 2) * laneW);
    } else {
      const perSide = Math.floor(o.lanes / 2);
      for (let k = 1; k < perSide; k++) offsets.push(o.median / 2 + k * laneW, -(o.median / 2 + k * laneW));
    }
    for (const off of offsets) {
      for (const dash of dashPolyline(offsetPolyline(pts, off, o.closed), 3, 6, o.closed)) path(g, dash);
    }
    if (offsets.length > 0) g.stroke({ width: 1, color: C.white, alpha: 0.85, pixelLine: true });
  }

  private drawRail(e: Entry, o: RailwayObject, lod: number, thin: boolean): void {
    const tracks = trackCenterlines(o);
    for (const tr of tracks) fillBand(e.bed, tr, BALLAST_WIDTH, C.ballast, false);
    const half = o.gauge / 2000;
    for (const tr of tracks) {
      for (const s of [1, -1]) path(e.main, offsetPolyline(tr, s * half));
    }
    e.main.stroke({ width: 1, color: C.rail, alpha: 0.95, pixelLine: true });
    if (thin) {
      for (const tr of tracks) path(e.main, tr);
      e.main.stroke({ width: 1, color: C.rail, alpha: 0.9, pixelLine: true });
    }
    if (lod >= 2) {
      const color = o.sleepers === 'concrete' ? C.sleeperConcrete : C.sleeperWood;
      for (const tr of tracks) {
        for (const s of samplePolyline(tr, 0.6)) {
          const nx = -s.tangent.y * 1.3;
          const ny = s.tangent.x * 1.3;
          e.marks.moveTo(s.p.x - nx, s.p.y - ny).lineTo(s.p.x + nx, s.p.y + ny);
        }
      }
      e.marks.stroke({ width: 1, color, alpha: 0.9, pixelLine: true });
    }
  }

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.entries.keys()]) this.drop(id);
    this.bed.destroy(); this.main.destroy(); this.marks.destroy();
  }
}
