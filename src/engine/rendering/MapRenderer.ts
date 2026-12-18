import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { createGroundCanvas, GROUND_COLORS, GROUND_TILE_M } from '@/engine/rendering/ground';
import { gridLines, gridSpec } from '@/engine/grid/grid';
import { visibleBounds, worldToScreen, type Camera, type Viewport } from '@/engine/camera/camera';
import { rectCorners, type RectGeom } from '@/engine/geometry/rect';
import { computeHandles, HANDLE_SIZE, linearHandles } from '@/engine/editor/handles';
import { smoothPolyline } from '@/engine/geometry/polyline';
import { BuildingLayer } from '@/engine/rendering/BuildingLayer';
import { FeatureLayer } from '@/engine/rendering/FeatureLayer';
import { AreaLayer } from '@/engine/rendering/AreaLayer';
import { LabelLayer } from '@/engine/rendering/LabelLayer';
import { LinearLayer } from '@/engine/rendering/LinearLayer';
import { hasPoints, isClosedShape, rectOf } from '@/modules/city/objects';
import { featureAxis, featureHalfWidth, isResizable } from '@/modules/features/feature';
import { centerline, halfExtent } from '@/modules/linear/linear';
import type { Vec2 } from '@/types/project';
import type { CityModel } from '@/modules/city/model';

const COLORS = {
  ground: 0x252a2f,
  minor: 0x8b95a1,
  major: 0xa9b3bf,
  axisX: 0xb5655f,
  axisY: 0x6fa56f,
  accent: 0x5b9bd5,
  white: 0xffffff,
};

export interface RenderState {
  camera: Camera;
  showGrid: boolean;
  greenGround: boolean;
  selection: string[];
  ghost: RectGeom | null;
  /** Рисуемая линия: точки, положение курсора, плавность и ширина предпросмотра (м). */
  draft: Vec2[];
  draftCursor: Vec2 | null;
  draftCurved: boolean;
  draftWidth: number;
  /** Рисуется многоугольник (район, территория): показывать заливку и замыкающую линию. */
  draftClosed: boolean;
  /** Подписи районов и предприятий. */
  labels: boolean;
}

/**
 * 2D-отрисовка на PixiJS. Порядок слоёв: сетка (экранные координаты) → здания (мировые координаты
 * в контейнере с масштабом камеры) → выделение, ручки и подсказка размещения (экранные координаты).
 */
export class MapRenderer {
  private app = new Application();
  private grid = new Graphics();
  private grass: TilingSprite | null = null;
  private grassBase = new Graphics();
  private world = new Container();
  private overlay = new Graphics();
  private buildings: BuildingLayer | null = null;
  private linear: LinearLayer | null = null;
  private areas: AreaLayer | null = null;
  private labelLayer: LabelLayer | null = null;
  private features: FeatureLayer | null = null;
  private state: RenderState = { camera: { center: { x: 0, y: 0 }, zoom: 1 }, showGrid: true, greenGround: false, selection: [], ghost: null, draft: [], draftCursor: null, draftCurved: false, draftWidth: 0, draftClosed: false, labels: true };
  private dirty = true;
  private destroyed = false;
  private ready = false;
  private unsubscribe: (() => void) | null = null;
  private observer: ResizeObserver | null = null;

  constructor(private model: CityModel) {}

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      background: COLORS.ground,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2), // на телефонах выше 2× не нужно
    });
    if (this.destroyed) {
      this.app.destroy(true, { children: true });
      return;
    }
    this.app.canvas.style.display = 'block';
    host.appendChild(this.app.canvas);
    this.areas = new AreaLayer(this.model);
    this.linear = new LinearLayer(this.model);
    this.buildings = new BuildingLayer(this.model);
    this.features = new FeatureLayer(this.model);
    this.world.addChild(this.areas.container, this.features.ground, this.linear.bed, this.linear.main, this.linear.marks, this.features.objects, this.buildings.container, this.features.top);
    this.labelLayer = new LabelLayer(this.model);
    const tile = Texture.from(createGroundCanvas());
    tile.source.addressMode = 'repeat';
    tile.source.autoGenerateMipmaps = true;
    this.grass = new TilingSprite({ texture: tile, width: 1, height: 1 });
    this.app.stage.addChild(this.grassBase, this.grass, this.grid, this.world, this.overlay, this.labelLayer.container);
    this.unsubscribe = this.model.subscribe(() => { this.dirty = true; });
    this.observer = new ResizeObserver(() => {
      this.app.renderer.resize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
      this.dirty = true;
    });
    this.observer.observe(host);
    this.app.ticker.add(this.onTick);
    this.ready = true;
    this.dirty = true;
  }

  setState(state: RenderState): void {
    this.state = state;
    this.dirty = true;
  }

  destroy(): void {
    this.destroyed = true;
    this.observer?.disconnect();
    this.unsubscribe?.();
    if (this.ready) {
      this.app.ticker.remove(this.onTick);
      this.areas?.destroy();
      this.labelLayer?.destroy();
      this.linear?.destroy();
      this.buildings?.destroy();
      this.features?.destroy();
      this.app.destroy(true, { children: true });
      this.ready = false;
    }
  }

  private onTick = (): void => {
    if (!this.dirty) return;
    this.dirty = false;
    this.draw();
  };

  private draw(): void {
    const vp: Viewport = { width: this.app.screen.width, height: this.app.screen.height };
    const { camera: cam, showGrid, selection } = this.state;

    // мировой контейнер: экран = центр экрана + (мир − центр камеры) × масштаб, ось Y перевёрнута
    this.world.position.set(vp.width / 2 - cam.center.x * cam.zoom, vp.height / 2 + cam.center.y * cam.zoom);
    this.world.scale.set(cam.zoom, -cam.zoom);
    const visible = visibleBounds(cam, vp);
    this.areas?.update(visible);
    this.linear?.update(visible, cam.zoom);
    this.buildings?.update(visible, cam.zoom);
    if (this.features?.update(visible, cam.zoom)) this.dirty = true;
    this.drawGround(cam, vp, this.state.greenGround);

    this.drawGrid(cam, vp, showGrid);
    this.drawOverlay(cam, vp, selection, this.state);
    this.labelLayer?.update(cam, vp, this.state.labels);
  }

  /** Зелёное поле под всеми слоями; на дальнем масштабе фактура плавно переходит в ровный цвет. */
  private drawGround(cam: Camera, vp: Viewport, on: boolean): void {
    this.grassBase.clear();
    if (!this.grass) return;
    this.grass.visible = on;
    if (!on) return;
    this.grassBase.rect(0, 0, vp.width, vp.height).fill(GROUND_COLORS.grass);
    const origin = worldToScreen(cam, vp, { x: 0, y: 0 });
    const k = (GROUND_TILE_M * cam.zoom) / this.grass.texture.width;
    this.grass.width = vp.width;
    this.grass.height = vp.height;
    this.grass.tileScale.set(k, k);
    this.grass.tilePosition.set(origin.x, origin.y);
    this.grass.alpha = Math.min(1, Math.max(0, (cam.zoom - 0.25) / 1.25));
  }

  private drawGrid(cam: Camera, vp: Viewport, showGrid: boolean): void {
    const g = this.grid;
    g.clear();
    const b = visibleBounds(cam, vp);

    const strokeLines = (xs: number[], ys: number[], color: number, alpha: number): void => {
      if (xs.length === 0 && ys.length === 0) return;
      for (const x of xs) {
        const sx = Math.round(worldToScreen(cam, vp, { x, y: 0 }).x) + 0.5;
        g.moveTo(sx, 0).lineTo(sx, vp.height);
      }
      for (const y of ys) {
        const sy = Math.round(worldToScreen(cam, vp, { x: 0, y }).y) + 0.5;
        g.moveTo(0, sy).lineTo(vp.width, sy);
      }
      g.stroke({ width: 1, color, alpha });
    };

    if (showGrid) {
      const { minor, major } = gridSpec(cam.zoom);
      const notMajor = (v: number): boolean => Math.round(v / minor) % 10 !== 0;
      strokeLines(
        gridLines(b.minX, b.maxX, minor).filter(notMajor),
        gridLines(b.minY, b.maxY, minor).filter(notMajor),
        this.state.greenGround ? GROUND_COLORS.gridMinor : COLORS.minor,
        0.12,
      );
      strokeLines(gridLines(b.minX, b.maxX, major), gridLines(b.minY, b.maxY, major), this.state.greenGround ? GROUND_COLORS.gridMajor : COLORS.major, 0.24);
    }
    // Оси мировых координат: X — на восток (красная), Y — на север (зелёная).
    strokeLines([], [0], COLORS.axisX, 0.7);
    strokeLines([0], [], COLORS.axisY, 0.7);
  }

  private drawOverlay(cam: Camera, vp: Viewport, selection: string[], st: RenderState): void {
    const o = this.overlay;
    o.clear();
    const toScreen = (p: Vec2): Vec2 => worldToScreen(cam, vp, p);
    const flat = (r: RectGeom): number[] => rectCorners(r).flatMap((p) => { const s = toScreen(p); return [s.x, s.y]; });
    const strokePath = (pts: Vec2[]): void => {
      if (pts.length < 2) return;
      const s0 = toScreen(pts[0]);
      o.moveTo(s0.x, s0.y);
      for (let i = 1; i < pts.length; i++) { const s = toScreen(pts[i]); o.lineTo(s.x, s.y); }
    };

    if (st.ghost) {
      o.poly(flat(st.ghost)).fill({ color: COLORS.accent, alpha: 0.25 }).stroke({ width: 1.5, color: COLORS.accent, alpha: 0.9 });
    }

    for (const id of selection) {
      const obj = this.model.get(id);
      if (!obj) continue;
      const rect = rectOf(obj);
      if (rect) {
        o.poly(flat(rect)).fill({ color: COLORS.accent, alpha: 0.14 }).stroke({ width: 2, color: COLORS.accent, alpha: 1 });
      } else if (hasPoints(obj) && isClosedShape(obj) && obj.kind !== 'road') {
        o.poly((obj.kind === 'feature' ? featureAxis(obj) : obj.points).flatMap((p) => { const q = toScreen(p); return [q.x, q.y]; })).fill({ color: COLORS.accent, alpha: 0.1 }).stroke({ width: 2, color: COLORS.accent, alpha: 1 });
      } else if (obj.kind === 'feature') {
        const pts = featureAxis(obj);
        strokePath(pts);
        o.stroke({ width: Math.max(4, featureHalfWidth(obj) * 2 * cam.zoom), color: COLORS.accent, alpha: 0.2, join: 'round', cap: 'round' });
        strokePath(pts);
        o.stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
      } else if (obj.kind === 'road' || obj.kind === 'railway') {
        const pts = centerline(obj);
        strokePath(pts);
        if (obj.kind === 'road' && obj.closed) { const s = toScreen(pts[0]); o.lineTo(s.x, s.y); }
        o.stroke({ width: Math.max(4, halfExtent(obj) * 2 * cam.zoom), color: COLORS.accent, alpha: 0.2, join: 'round', cap: 'round' });
        strokePath(pts);
        if (obj.kind === 'road' && obj.closed) { const s = toScreen(pts[0]); o.lineTo(s.x, s.y); }
        o.stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
      }
    }

    if (selection.length === 1) {
      const obj = this.model.get(selection[0]);
      const rect = obj ? rectOf(obj) : null;
      if (obj && rect) {
        const h = computeHandles(rect, cam, vp);
        o.moveTo(h.rotateAnchor.x, h.rotateAnchor.y).lineTo(h.rotate.x, h.rotate.y).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
        o.circle(h.rotate.x, h.rotate.y, HANDLE_SIZE / 2 + 1).fill(COLORS.white).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
        for (const c of obj.kind === 'feature' && !isResizable(obj) ? [] : h.corners) {
          o.rect(c.x - HANDLE_SIZE / 2, c.y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE).fill(COLORS.white).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
        }
      } else if (obj && hasPoints(obj)) {
        const h = linearHandles(obj.points, isClosedShape(obj), cam, vp);
        for (const m of h.mids) if (m) o.circle(m.x, m.y, 4).fill({ color: COLORS.accent, alpha: 0.55 });
        for (const v of h.vertices) o.rect(v.x - 4.5, v.y - 4.5, 9, 9).fill(COLORS.white).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
      }
    }

    if (st.draft.length > 0 || st.draftCursor) {
      const pts = st.draftCursor ? [...st.draft, st.draftCursor] : [...st.draft];
      if (st.draftClosed && pts.length >= 3) {
        o.poly(pts.flatMap((p) => { const q = toScreen(p); return [q.x, q.y]; })).fill({ color: COLORS.accent, alpha: 0.12 });
      }
      const shown = st.draftCurved ? smoothPolyline(pts, st.draftClosed && pts.length >= 3, 8) : pts;
      if (st.draftClosed && shown.length >= 3) { const s0 = toScreen(shown[0]); strokePath(shown); o.lineTo(s0.x, s0.y); o.stroke({ width: 1.5, color: COLORS.accent, alpha: 0.7 }); }
      if (shown.length >= 2 && !st.draftClosed) {
        strokePath(shown);
        o.stroke({ width: Math.max(2, st.draftWidth * cam.zoom), color: COLORS.accent, alpha: 0.28, join: 'round', cap: 'round' });
        strokePath(shown);
        o.stroke({ width: 1.5, color: COLORS.accent, alpha: 1 });
      }
      for (const p of st.draft) { const s = toScreen(p); o.circle(s.x, s.y, 4).fill(COLORS.white).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 }); }
      if (st.draftCursor) { const s = toScreen(st.draftCursor); o.circle(s.x, s.y, 6).stroke({ width: 1.5, color: COLORS.accent, alpha: 1 }); }
    }
  }
}
