import { Container, Graphics } from 'pixi.js';
import { rectCorners } from '@/engine/geometry/rect';
import type { Bounds } from '@/engine/camera/camera';
import type { CityModel } from '@/modules/city/model';

const CHUNK = 256; // м
const CULL_MARGIN = 600; // м: запас на здания, центр которых в соседнем чанке

interface Chunk { g: Graphics; ids: Set<string>; dirty: boolean; cx: number; cy: number }

const hex = (c: string): number => parseInt(c.slice(1), 16);

/**
 * Слой зданий 2D. Контуры рисуются в мировых координатах (метры) в контейнере с масштабом камеры,
 * поэтому панорама и зум не перестраивают геометрию. Здания сгруппированы по чанкам 256×256 м:
 * при правке одного здания перерисовывается только его чанк (и прежний, если здание сменило чанк).
 */
export class BuildingLayer {
  readonly container = new Container();
  private chunks = new Map<string, Chunk>();
  private where = new Map<string, string>();
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuild();
      else for (const id of e.ids) this.track(id);
    });
    this.rebuild();
  }

  private key(cx: number, cy: number): string { return `${cx},${cy}`; }

  private chunk(cx: number, cy: number): Chunk {
    const k = this.key(cx, cy);
    let c = this.chunks.get(k);
    if (!c) {
      c = { g: new Graphics(), ids: new Set(), dirty: true, cx, cy };
      this.chunks.set(k, c);
      this.container.addChild(c.g);
    }
    return c;
  }

  private rebuild(): void {
    for (const c of this.chunks.values()) c.g.destroy();
    this.chunks.clear();
    this.where.clear();
    for (const o of this.model.visibleKind('building')) this.track(o.id);
  }

  private track(id: string): void {
    const b = this.model.getBuilding(id);
    const o = b && this.model.isVisible(b) ? b : undefined;
    const oldKey = this.where.get(id);
    if (o) {
      const cx = Math.floor(o.center.x / CHUNK);
      const cy = Math.floor(o.center.y / CHUNK);
      const key = this.key(cx, cy);
      if (oldKey && oldKey !== key) {
        const old = this.chunks.get(oldKey);
        if (old) { old.ids.delete(id); old.dirty = true; }
      }
      const c = this.chunk(cx, cy);
      c.ids.add(id);
      c.dirty = true;
      this.where.set(id, key);
    } else if (oldKey) {
      const old = this.chunks.get(oldKey);
      if (old) { old.ids.delete(id); old.dirty = true; }
      this.where.delete(id);
    }
  }

  private redraw(c: Chunk): void {
    c.dirty = false;
    c.g.clear();
    const objs = [...c.ids].map((id) => this.model.getBuilding(id)).filter((o) => !!o);
    objs.sort((a, b) => (a!.createdAt < b!.createdAt ? -1 : 1));
    for (const o of objs) {
      if (!o) continue;
      const pts = rectCorners(o).flatMap((p) => [p.x, p.y]);
      c.g.poly(pts).fill({ color: hex(o.facadeColor), alpha: 0.92 }).stroke({ width: 1, color: 0x0d0f11, alpha: 0.85, pixelLine: true });
    }
  }

  /** Перерисовывает изменённые чанки и скрывает те, что вне видимой области. */
  update(visible: Bounds): void {
    for (const [key, c] of this.chunks) {
      if (c.ids.size === 0) { c.g.destroy(); this.chunks.delete(key); continue; }
      const vis =
        c.cx * CHUNK + CHUNK + CULL_MARGIN >= visible.minX && c.cx * CHUNK - CULL_MARGIN <= visible.maxX &&
        c.cy * CHUNK + CHUNK + CULL_MARGIN >= visible.minY && c.cy * CHUNK - CULL_MARGIN <= visible.maxY;
      c.g.visible = vis;
      // Ленивая перерисовка: чанки вне экрана остаются «грязными» до первого показа, поэтому открытие большого
      // города не строит геометрию десятков тысяч зданий сразу.
      if (vis && c.dirty) this.redraw(c);
    }
  }

  destroy(): void {
    this.unsubscribe();
    this.container.destroy({ children: true });
    this.chunks.clear();
  }
}
