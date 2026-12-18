/**
 * Объекты окружения в 2D. Три яруса: поверхности и вода (под дорогами), предметы и заборы (под зданиями),
 * деревья и высокие конструкции (над зданиями). Геометрия строится лениво — только для видимых объектов.
 */
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { Bounds } from '@/engine/camera/camera';
import { planTriangles } from '@/engine/rendering/featurePlan';
import { crownTint, treeTextures } from '@/engine/rendering/treeSprites';
import { buildFeature, originOf } from '@/engine/rendering3d/features/build';
import { dugaLayout } from '@/engine/rendering3d/features/duga';
import type { FeatureScene, TreeInstance } from '@/engine/rendering3d/features/kit';
import { spansOf } from '@/engine/rendering3d/features/lines';
import { FENCE_COLORS } from '@/engine/rendering3d/features/fences';
import type { CityModel } from '@/modules/city/model';
import { featureAxis, featureBounds, shapeOf } from '@/modules/features/feature';
import { specOf } from '@/modules/features/catalog';
import { forestTreeBatches, ForestTracker } from '@/modules/features/scatter';
import type { TreeSpot } from '@/modules/features/scatter';
import type { FeatureObject } from '@/types/objects';

type Tier = 'ground' | 'objects' | 'top';
/** Уровни подробности: 0 — пятно или силуэт, 1 — всё. */
type Detail = 0 | 1;

interface Item {
  root: Container;
  tier: Tier;
  bounds: Bounds;
  dirty: boolean;
  detail: Detail;
  /** Масштаб, при котором рисовались тонкие линии. */
  lineZoom: number;
  size: number;
  treeJob?: Generator<TreeSpot[], void, unknown>;
  treeShadows?: Container;
  treeCrowns?: Container;
}

const TREE_TYPES = new Set(['tree', 'treeRow', 'forest']);
const GROUND_ORDER: Partial<Record<FeatureObject['type'], number>> = { field: 0, meadow: 1, sand: 2, quarry: 3, river: 4, lake: 5, surface: 6, path: 7 };
/** Решётчатые сооружения сверху выглядят кашей из линий — для них рисуется условный знак. */
const SYMBOLIC = new Set(['guyedMast', 'radioCenter', 'latticeTower', 'shukhov', 'powerLine', 'duga']);

/** Низкие конструкции не перекрывают здания. */
const LOW_STRUCTURES = new Set(['heatPipe', 'tank', 'excavator', 'dumpTruck']);

function tierOf(o: FeatureObject): Tier {
  if (o.type in GROUND_ORDER) return 'ground';
  if (TREE_TYPES.has(o.type)) return 'top';
  return specOf(o.type).layer === 'structures' && !LOW_STRUCTURES.has(o.type) ? 'top' : 'objects';
}

export class FeatureLayer {
  readonly ground = new Container();
  readonly objects = new Container();
  readonly top = new Container();
  private items = new Map<string, Item>();
  private tracker = new ForestTracker();
  private pendingForests = new Set<string>();
  /** Объекты, попавшие в предыдущую область просмотра: только их нужно скрывать при уходе камеры. */
  private visibleItems = new Set<string>();
  private unsubscribe: () => void;

  constructor(private model: CityModel) {
    this.ground.sortableChildren = true;
    this.top.sortableChildren = true;
    this.unsubscribe = model.subscribe((e) => {
      if (e.type !== 'changed') { this.rebuild(); return; }
      for (const id of e.ids) this.track(id);
      for (const id of this.tracker.affected(this.model, e.ids)) {
        if (e.preview && !e.ids.includes(id)) this.pendingForests.add(id);
        else this.track(id);
      }
      if (!e.preview) { for (const id of this.pendingForests) this.track(id); this.pendingForests.clear(); }
    });
    this.rebuild();
  }

  private rebuild(): void {
    for (const id of [...this.items.keys()]) this.remove(id);
    this.visibleItems.clear();
    this.pendingForests.clear();
    this.tracker.reset(this.model);
    for (const o of this.model.visibleKind('feature')) this.track(o.id);
  }

  private remove(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    it.root.destroy({ children: true });
    this.items.delete(id);
  }

  private track(id: string): void {
    const o = this.model.get(id);
    if (!o || o.kind !== 'feature' || !this.model.isVisible(o)) { this.remove(id); return; }
    let it = this.items.get(id);
    if (!it) {
      const tier = tierOf(o);
      it = { root: new Container(), tier, bounds: featureBounds(o), dirty: true, detail: 1, lineZoom: 1, size: 1 };
      it.root.visible = false;
      it.root.zIndex = tier === 'ground' ? GROUND_ORDER[o.type] ?? 0 : o.type === 'powerLine' || o.type === 'utilityLine' ? 2 : TREE_TYPES.has(o.type) ? 0 : 1;
      this[tier].addChild(it.root);
      this.items.set(id, it);
    }
    it.bounds = featureBounds(o);
    it.size = shapeOf(o) === 'point' ? Math.max(o.length, o.width) : o.type === 'fence' ? o.height * 2 : Math.max(o.width, 12);
    it.dirty = true;
  }

  update(visible: Bounds, zoom: number): boolean {
    // SpatialGrid возвращает только объекты из ячеек области просмотра. Это избегает
    // полного прохода по всем особенностям города на каждом кадре.
    const nextVisible = new Set<string>();
    for (const o of this.model.query(visible)) {
      if (o.kind !== 'feature') continue;
      const id = o.id;
      const it = this.items.get(id);
      if (!it) continue;
      const b = it.bounds;
      if (b.maxX < visible.minX || b.minX > visible.maxX || b.maxY < visible.minY || b.minY > visible.maxY) continue;
      nextVisible.add(id);
      it.root.visible = true;
      const detail: Detail = it.size * zoom >= 7 ? 1 : 0;
      // тонкие линии (провода) перерисовываются, когда масштаб заметно изменился
      if (detail !== it.detail || zoom > it.lineZoom * 1.6 || zoom < it.lineZoom / 1.6) it.dirty = true;
      if (!it.dirty) continue;
      it.dirty = false;
      it.detail = detail;
      it.lineZoom = zoom;
      this.draw(it, o, zoom, detail);
    }
    for (const id of this.visibleItems) {
      if (!nextVisible.has(id)) {
        const it = this.items.get(id);
        if (it) it.root.visible = false;
      }
    }
    this.visibleItems = nextVisible;
    // За один кадр обрабатываем не более двух порций, чтобы лес не блокировал интерфейс.
    let batches = 0;
    for (const id of nextVisible) {
      if (batches >= 2) break;
      const it = this.items.get(id);
      if (!it?.treeJob || !it.treeShadows || !it.treeCrowns) continue;
      const next = it.treeJob.next();
      batches++;
      if (next.done) {
        it.treeJob = undefined;
        it.treeShadows = undefined;
        it.treeCrowns = undefined;
      } else if (next.value.length > 0) {
        this.addTreeBatch(it.treeShadows, it.treeCrowns, next.value, zoom);
      }
    }
    return [...nextVisible].some((id) => !!this.items.get(id)?.treeJob);
  }

  private draw(it: Item, o: FeatureObject, zoom: number, detail: Detail): void {
    for (const child of it.root.removeChildren()) child.destroy({ children: true });
    it.treeJob = undefined;
    it.treeShadows = undefined;
    it.treeCrowns = undefined;
    const origin = originOf(o);
    it.root.position.set(origin.x, origin.y);
    it.root.rotation = shapeOf(o) === 'point' ? (o.rotation * Math.PI) / 180 : 0;
    const px = 1 / zoom; // один экранный пиксель в метрах

    if (o.type === 'forest') {
      const ring = featureAxis(o).flatMap((p) => [p.x - origin.x, p.y - origin.y]);
      const under = new Graphics().poly(ring).fill({ color: o.variant === 'park' ? 0x667a45 : 0x475a33, alpha: o.variant === 'park' ? 0.4 : 0.55 });
      it.root.addChild(under);
      const shadows = new Container();
      const crowns = new Container();
      shadows.sortableChildren = true;
      crowns.sortableChildren = true;
      it.root.addChild(shadows, crowns);
      it.treeShadows = shadows;
      it.treeCrowns = crowns;
      it.treeJob = forestTreeBatches(this.model, o);
      return;
    }

    const g = new Graphics();
    it.root.addChild(g);

    if (o.type === 'tree' || o.type === 'treeRow') {
      this.addTrees(it.root, buildFeature(o).trees, zoom);
      return;
    }

    if (SYMBOLIC.has(o.type)) { this.symbol(g, o, px, detail); return; }

    const axis = shapeOf(o) === 'line' ? featureAxis(o).flatMap((p) => [p.x - origin.x, p.y - origin.y]) : null;
    if (detail === 0 && shapeOf(o) === 'point') {
      g.rect(-o.length / 2, -o.width / 2, o.length, o.width).fill({ color: 0x8d877a, alpha: 0.9 });
      return;
    }
    // заборам и дорожным линиям при мелком масштабе достаточно одной черты
    const simpleLine = axis && o.type === 'fence' && zoom < 2.5;
    let scene: FeatureScene | null = null;
    if (!simpleLine) {
      scene = buildFeature(o);
      for (const t of planTriangles(scene)) g.poly(t.pts).fill({ color: t.color, alpha: t.alpha });
    }
    if (axis && o.type === 'fence') {
      g.poly(axis, false).stroke({ width: Math.max(0.22, 1.6 * px), color: o.color ? parseInt(o.color.slice(1), 16) : FENCE_COLORS[o.variant] ?? 0xb4b0a6, join: 'round' });
      g.poly(axis, false).stroke({ width: px * 0.8, color: 0x2a2c2e, alpha: 0.7 });
    }
    if (axis && (o.type === 'lampLine' || o.type === 'utilityLine') && zoom < 2.5) {
      for (const s of spansOf(featureAxis(o), o.spacing).stations) g.circle(s.x - origin.x, s.y - origin.y, Math.max(0.35, 2 * px)).fill(0x3a3f43);
    }
    if (scene && scene.wires.length > 0 && zoom > 0.2) this.wires(g, scene.wires, px, 0.65);
    // деревья участка рисуются спрайтами поверх земли
    if (scene && o.type === 'dachaPlot' && scene.trees.length > 0) this.addTrees(it.root, scene.trees, zoom);
    this.title(it.root, o, zoom);
    // точечный объект, который сверху почти не виден (тонкий столб), получает отметку
    if (o.type === 'lamp') g.circle(0, 0, Math.max(0.25, 2.2 * px)).fill(0xe9d98c).stroke({ width: px, color: 0x3a3f43 });
  }

  /** Название на плане: у объектов с вывеской оно читается поверх крыши, когда хватает места. */
  private title(root: Container, o: FeatureObject, zoom: number): void {
    if (!o.sign || shapeOf(o) !== 'point' || o.length * zoom < 90) return;
    const label = new Text({ text: o.sign, style: { fontFamily: 'system-ui, sans-serif', fontSize: 13, fontWeight: '700', fill: 0xffffff, stroke: { color: 0x1d2327, width: 3.5, join: 'round' } } });
    label.anchor.set(0.5);
    label.resolution = 2;
    // размер на экране постоянный; длинное название ужимается до ширины объекта
    const fit = Math.min(1, (o.length * zoom * 0.96) / Math.max(1, label.width));
    const k = fit / zoom;
    label.scale.set(k, -k);
    // поворот объекта не должен переворачивать текст вверх ногами
    const turn = ((o.rotation % 360) + 360) % 360;
    if (turn > 90 && turn <= 270) label.rotation = Math.PI;
    root.addChild(label);
  }

  private wires(g: Graphics, wires: number[], px: number, alpha: number): void {
    const limit = Math.min(wires.length, 6 * 9000);
    for (let i = 0; i + 5 < limit; i += 6) g.moveTo(wires[i], wires[i + 1]).lineTo(wires[i + 3], wires[i + 4]);
    g.stroke({ width: px, color: 0x22262a, alpha });
  }

  private symbol(g: Graphics, o: FeatureObject, px: number, detail: Detail): void {
    const origin = originOf(o);
    const mark = (x: number, y: number, side: number, color: number): void => {
      const s = Math.max(side, 6 * px);
      g.rect(x - s / 2, y - s / 2, s, s).fill(color).stroke({ width: px, color: 0x2a2c2e });
      g.moveTo(x - s / 2, y - s / 2).lineTo(x + s / 2, y + s / 2).moveTo(x + s / 2, y - s / 2).lineTo(x - s / 2, y + s / 2).stroke({ width: px, color: 0xf2efe6 });
    };
    if (o.type === 'powerLine') {
      const { stations, spans } = spansOf(featureAxis(o), o.spacing);
      const offsets = o.variant === 'kv500' || o.variant === 'kv330' ? [-0.5, 0, 0.5] : [-0.45, 0, 0.45];
      for (const sp of spans) {
        const a = (sp.deg * Math.PI) / 180;
        for (const k of offsets) {
          const dx = -Math.sin(a) * o.width * k; const dy = Math.cos(a) * o.width * k;
          g.moveTo(sp.a.x - origin.x + dx, sp.a.y - origin.y + dy).lineTo(sp.b.x - origin.x + dx, sp.b.y - origin.y + dy);
        }
      }
      g.stroke({ width: px, color: 0x2a2f33, alpha: 0.75 });
      for (const s of stations) {
        const a = (s.deg * Math.PI) / 180;
        const x = s.x - origin.x; const y = s.y - origin.y; const h = o.width / 2;
        g.moveTo(x + Math.sin(a) * h, y - Math.cos(a) * h).lineTo(x - Math.sin(a) * h, y + Math.cos(a) * h).stroke({ width: Math.max(0.5, 2 * px), color: 0x8d969c });
        mark(x, y, o.height * 0.14, 0x9aa1a6);
      }
      return;
    }
    if (o.type === 'duga') {
      // полотна: линия колонн с контрфорсами назад и отдельная мачта
      const lay = dugaLayout(o);
      const steel = 0x8a6a52;
      for (const a of lay.arrays) {
        g.rect(a.x0, lay.front - lay.side / 2, a.x1 - a.x0, lay.side).fill({ color: steel, alpha: 0.55 }).stroke({ width: Math.max(0.3, px), color: 0x4a3a30 });
        for (const [i, x] of a.masts.entries()) {
          const s = Math.max(lay.side + 1, 5 * px);
          g.rect(x - s / 2, lay.front - s / 2, s, s).fill(0x6c5646).stroke({ width: px, color: 0x2a2c2e });
          if (i % 2 === 0 || i === a.masts.length - 1) g.moveTo(x, lay.front).lineTo(x, a.back).stroke({ width: Math.max(0.2, px), color: 0x6c5646, alpha: 0.8 });
        }
        g.moveTo(a.x0, a.back).lineTo(a.x1, a.back).stroke({ width: Math.max(0.2, px), color: 0x6c5646, alpha: 0.6 });
      }
      mark(lay.tower.x, lay.tower.y, lay.side * 1.4, 0xb23a2c);
      return;
    }
    if (o.type === 'latticeTower' || o.type === 'shukhov') {
      const r = o.length / 2;
      if (o.type === 'shukhov') {
        g.circle(0, 0, r).fill({ color: 0x9aa1a6, alpha: 0.25 }).stroke({ width: Math.max(0.3, px), color: 0x6c7277 });
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2; const b = a + 1.7;
          g.moveTo(Math.cos(a) * r, Math.sin(a) * r).lineTo(Math.cos(b) * r * 0.45, Math.sin(b) * r * 0.45);
        }
        g.stroke({ width: px, color: 0x6c7277 });
        g.circle(0, 0, r * 0.22).stroke({ width: px, color: 0x6c7277 });
        return;
      }
      for (const [k, color] of [[1, 0xb23a2c], [0.55, 0xdddbd3], [0.34, 0xb23a2c], [0.18, 0xdddbd3]] as const) {
        g.rect(-r * k, -r * k, r * 2 * k, r * 2 * k).stroke({ width: Math.max(0.4, 1.5 * px), color });
      }
      g.moveTo(-r, -r).lineTo(r, r).moveTo(r, -r).lineTo(-r, r).stroke({ width: Math.max(0.4, px), color: 0xb23a2c });
      return;
    }
    // мачты: растяжки, анкеры и ствол
    const scene = buildFeature(o);
    if (detail === 1 || o.height * (1 / px) > 20) this.wires(g, scene.wires, px, 0.55);
    const towers = o.type === 'radioCenter' ? spansOf(featureAxis(o), o.spacing).stations.slice(0, 40).map((s) => ({ x: s.x - origin.x, y: s.y - origin.y })) : [{ x: 0, y: 0 }];
    for (const t of towers) {
      mark(t.x, t.y, o.type === 'radioCenter' ? o.width : o.length, 0xb23a2c);
    }
    for (let i = 0; i + 5 < scene.wires.length; i += 6) {
      if (scene.wires[i + 5] < 0.5) g.circle(scene.wires[i + 3], scene.wires[i + 4], Math.max(0.8, 1.8 * px)).fill(0x6a6e72);
    }
  }

  private addTrees(root: Container, trees: TreeInstance[], zoom: number): void {
    const shadows = new Container();
    const crowns = new Container();
    shadows.sortableChildren = true;
    crowns.sortableChildren = true;
    root.addChild(shadows, crowns);
    this.addTreeBatch(shadows, crowns, trees, zoom);
  }

  private addTreeBatch(shadows: Container, crowns: Container, trees: TreeInstance[], zoom: number): void {
    const tex = treeTextures();
    const withShadows = zoom >= 0.7;
    for (const t of trees) {
      const size = Math.max(t.crown, 2.2 / zoom);
      if (withShadows) {
        const s = new Sprite(tex.shadow);
        s.anchor.set(0.5);
        s.position.set(t.x + t.crown * 0.28, t.y - t.crown * 0.28);
        s.width = size * 1.15; s.height = size * 1.15;
        s.alpha = 0.3;
        s.zIndex = -t.y;
        shadows.addChild(s);
      }
      const c = new Sprite(t.species === 'spruce' ? tex.conifer : tex.broad);
      c.anchor.set(0.5);
      c.position.set(t.x, t.y);
      c.width = size; c.height = size;
      // мир перевёрнут по вертикали: спрайт отражается, чтобы свет оставался сверху-слева
      c.scale.y = -Math.abs(c.scale.y);
      if (t.species !== 'willow') c.rotation = ((t.rot % 1) - 0.5) * 0.7;
      c.tint = crownTint(t.species, t.tone);
      c.zIndex = -t.y;
      crowns.addChild(c);
    }
  }

  destroy(): void {
    this.unsubscribe();
    this.items.clear();
    for (const c of [this.ground, this.objects, this.top]) c.destroy({ children: true });
  }
}
