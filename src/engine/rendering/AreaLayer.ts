import { Container, Graphics } from 'pixi.js';
import type { Bounds } from '@/engine/camera/camera';
import { polygonBounds } from '@/engine/geometry/polygon';
import { DISTRICT_COLORS, ENTERPRISE_COLOR } from '@/modules/areas/areas';
import type { CityModel } from '@/modules/city/model';
import type { PolygonObject } from '@/types/objects';

interface Entry { g: Graphics; stale: boolean; bounds: Bounds }

const intersects = (a: Bounds, b: Bounds): boolean => a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY;

/**
 * Слой районов и территорий предприятий: полупрозрачная заливка и контур под всеми остальными объектами.
 * Щелчок внутри не выбирает район (выбор — по границе), поэтому слой не мешает редактированию.
 */
export class AreaLayer {
  readonly container = new Container();
  private entries = new Map<string, Entry>();
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuild();
      else for (const id of e.ids) this.track(id);
    });
    this.rebuild();
  }

  private polygon(id: string): PolygonObject | null {
    const o = this.model.get(id);
    return o && (o.kind === 'district' || o.kind === 'enterprise') && this.model.isVisible(o) ? o : null;
  }

  private rebuild(): void {
    for (const id of [...this.entries.keys()]) this.drop(id);
    for (const o of [...this.model.visibleKind('district'), ...this.model.visibleKind('enterprise')]) this.track(o.id);
  }

  private drop(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    e.g.destroy();
    this.entries.delete(id);
  }

  private track(id: string): void {
    const o = this.polygon(id);
    if (!o) { this.drop(id); return; }
    let e = this.entries.get(id);
    if (!e) {
      e = { g: new Graphics(), stale: true, bounds: polygonBounds(o.points) };
      this.container.addChild(e.g);
      this.entries.set(id, e);
    }
    e.stale = true;
    e.bounds = polygonBounds(o.points);
  }

  update(visible: Bounds): void {
    for (const [id, e] of this.entries) {
      const vis = intersects(e.bounds, visible);
      e.g.visible = vis;
      if (!vis || !e.stale) continue;
      const o = this.polygon(id);
      if (!o) continue;
      e.stale = false;
      const color = o.kind === 'district' ? DISTRICT_COLORS[o.districtType] : ENTERPRISE_COLOR;
      e.g.clear();
      e.g.poly(o.points.flatMap((p) => [p.x, p.y])).fill({ color, alpha: o.kind === 'district' ? 0.13 : 0.2 }).stroke({ width: 1, color, alpha: 0.9, pixelLine: true });
    }
  }

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.entries.keys()]) this.drop(id);
    this.container.destroy();
  }
}
