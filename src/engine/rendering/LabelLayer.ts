import { Container, Text as PixiText } from 'pixi.js';
import { worldToScreen, type Camera, type Viewport } from '@/engine/camera/camera';
import { polygonCentroid } from '@/engine/geometry/polygon';
import type { CityModel } from '@/modules/city/model';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

const MAX_LABELS = 150;
const MIN_ZOOM_DISTRICT = 0.02; // пкс/м
const MIN_ZOOM_ENTERPRISE = 0.12;

/** Подписи районов и предприятий: постоянный размер на экране, пул текстовых объектов. */
export class LabelLayer {
  readonly container = new Container();
  private pool: PixiText[] = [];
  private centroids = new WeakMap<CityObject, Vec2>();

  constructor(private model: CityModel) {}

  private centroid(o: CityObject & { points: Vec2[] }): Vec2 {
    let c = this.centroids.get(o);
    if (!c) { c = polygonCentroid(o.points); this.centroids.set(o, c); }
    return c;
  }

  private label(i: number): PixiText {
    let t = this.pool[i];
    if (!t) {
      t = new PixiText({ text: '', style: { fontFamily: 'Inter, system-ui, Segoe UI, Roboto, sans-serif', fontSize: 12, fill: 0xe6e9ec, stroke: { color: 0x101214, width: 3 } } });
      t.anchor.set(0.5);
      this.pool[i] = t;
      this.container.addChild(t);
    }
    return t;
  }

  update(cam: Camera, vp: Viewport, enabled: boolean): void {
    let n = 0;
    if (enabled) {
      for (const o of [...this.model.visibleKind('district'), ...this.model.visibleKind('enterprise')]) {
        if (n >= MAX_LABELS) break;
        if (o.kind !== 'district' && o.kind !== 'enterprise') continue;
        if (cam.zoom < (o.kind === 'district' ? MIN_ZOOM_DISTRICT : MIN_ZOOM_ENTERPRISE)) continue;
        const s = worldToScreen(cam, vp, this.centroid(o));
        if (s.x < -100 || s.y < -20 || s.x > vp.width + 100 || s.y > vp.height + 20) continue;
        const t = this.label(n++);
        if (t.text !== o.name) t.text = o.name;
        t.alpha = o.kind === 'district' ? 0.85 : 1;
        t.position.set(Math.round(s.x), Math.round(s.y));
        t.visible = true;
      }
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].visible = false;
  }

  destroy(): void {
    this.container.destroy({ children: true });
    this.pool = [];
  }
}
