import type { Vec2 } from '@/types/project';
import { screenToWorld, type Camera, type Viewport } from '@/engine/camera/camera';
import type { DragHandler } from '@/engine/camera/CameraController';
import { dedupePoints } from '@/engine/geometry/polyline';
import { localToWorld, rectCorners, resizeFromCorner, normalizeAngle, rotationFromPointer, roundTo, worldToLocal, snapValue, type RectGeom } from '@/engine/geometry/rect';
import { hitHandle, hitLinearHandle } from '@/engine/editor/handles';
import { LIMITS } from '@/modules/buildings/building';
import { addDraftPoint, finishDraft, placeTemplate } from '@/modules/city/actions';
import type { CityModel } from '@/modules/city/model';
import { anchorOf, hasPoints, isClosedShape, minPointsOf, rectOf, translatePatch } from '@/modules/city/objects';
import { getFeaturePreset, specOf } from '@/modules/features/catalog';
import { isResizable, limitsOf, shapeOf } from '@/modules/features/feature';
import { snapPoint } from '@/modules/city/snap';
import { getTemplate } from '@/modules/library/templates';
import type { CityObject, ObjectPatch } from '@/types/objects';
import type { Tool } from '@/stores/editorStore';

export interface EditorHooks {
  getCamera: () => Camera;
  getViewport: () => Viewport;
  getTool: () => Tool;
  getTemplateId: () => string | null;
  getPlaceRotation: () => number;
  getSelection: () => string[];
  setSelection: (ids: string[]) => void;
  getSnapStep: () => number;
  setGhost: (g: RectGeom | null) => void;
  setDraftCursor: (p: Vec2 | null) => void;
  /** Перевод «экран → земля»; по умолчанию — вид сверху (2D). 3D подставляет свой. */
  toWorld?: (p: Vec2) => Vec2;
}

const ROTATE_SNAP_DEG = 5;
const MOVE_SLOP_PX = 3;
const SNAP_RADIUS_PX = 12;
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_PX = 14;

const copyPts = (pts: Vec2[]): Vec2[] => pts.map((p) => ({ x: p.x, y: p.y }));

/** Жесты редактирования: выбор, перемещение, изменение размеров, поворот, правка вершин, размещение, рисование. */
export class EditorController {
  private lastTap: { t: number; p: Vec2 } | null = null;
  private lastVertexTap: { id: string; index: number; t: number } | null = null;

  constructor(private model: CityModel, private hooks: EditorHooks) {}

  private world(p: Vec2): Vec2 {
    return this.hooks.toWorld ? this.hooks.toWorld(p) : screenToWorld(this.hooks.getCamera(), this.hooks.getViewport(), p);
  }

  private snap(world: Vec2, excludeId?: string): Vec2 {
    const zoom = this.hooks.getCamera().zoom;
    return snapPoint(this.model, world, { step: this.hooks.getSnapStep(), radius: SNAP_RADIUS_PX / zoom, excludeId }).point;
  }

  /** Подсказка под курсором: контур здания при размещении, ближайшая точка при рисовании линии. */
  onHover(p: Vec2 | null): void {
    const tool = this.hooks.getTool();
    if (tool === 'draw') {
      this.hooks.setDraftCursor(p ? this.snap(this.world(p)) : null);
      return;
    }
    const feature = getFeaturePreset(this.hooks.getTemplateId());
    const t = feature?.shape === 'point' ? feature.params : getTemplate(this.hooks.getTemplateId());
    if (tool !== 'place' || !t || !p) { this.hooks.setGhost(null); return; }
    const w = this.world(p);
    const step = this.hooks.getSnapStep();
    this.hooks.setGhost({ center: { x: snapValue(w.x, step), y: snapValue(w.y, step) }, length: t.length, width: t.width, rotation: this.hooks.getPlaceRotation() });
  }

  beginPointer(p: Vec2, e: PointerEvent): DragHandler | null {
    const tool = this.hooks.getTool();
    const cam = this.hooks.getCamera();
    const vp = this.hooks.getViewport();
    const touch = e.pointerType === 'touch';
    const sel = this.hooks.getSelection();

    if (sel.length === 1) {
      const obj = this.model.get(sel[0]);
      const rect = obj ? rectOf(obj) : null;
      if (obj && rect) {
        const hit = hitHandle(rect, p, cam, vp, touch ? 24 : 18);
        if (hit?.type === 'rotate') return this.beginRotate(obj.id);
        if (hit?.type === 'corner' && (obj.kind !== 'feature' || isResizable(obj))) return this.beginResize(obj.id, hit.index);
      } else if (obj && hasPoints(obj)) {
        const closed = isClosedShape(obj);
        const hit = hitLinearHandle(obj.points, closed, p, cam, vp, touch ? 18 : 9);
        if (hit?.type === 'vertex') return this.beginVertexDrag(obj.id, hit.index);
        if (hit?.type === 'mid') {
          const a = obj.points[hit.index];
          const b = obj.points[(hit.index + 1) % obj.points.length];
          return this.beginVertexDrag(obj.id, hit.index + 1, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }

    // Ручки уже выделенного объекта должны работать и после размещения,
    // пока инструмент «Размещение» остаётся активным. Само размещение при этом
    // по-прежнему выполняется кликом по свободному месту.
    if (tool !== 'select') return null;

    const w = this.world(p);
    const target = this.model.pickAt(w, (touch ? 8 : 3) / cam.zoom);
    if (!target) return null;
    // Большие поверхности (лес, поле, озеро) не должны мешать двигать карту: пока такой объект не выделен,
    // перетаскивание панорамирует, а выделяет его щелчок.
    if (!e.shiftKey && !sel.includes(target.id) && target.kind === 'feature' && shapeOf(target) === 'area') return null;

    if (e.shiftKey) {
      const next = sel.includes(target.id) ? sel.filter((id) => id !== target.id) : [...sel, target.id];
      this.hooks.setSelection(next);
      return next.includes(target.id) ? this.beginMove(next, target.id, w) : { move() {}, end() {}, cancel() {} };
    }
    let ids = sel;
    if (!sel.includes(target.id)) { ids = [target.id]; this.hooks.setSelection(ids); }
    return this.beginMove(ids, target.id, w);
  }

  onTap(p: Vec2, e: PointerEvent): void {
    const tool = this.hooks.getTool();
    if (tool === 'place') {
      const id = this.hooks.getTemplateId();
      if (id) placeTemplate(id, this.world(p));
      return;
    }
    if (tool === 'draw') {
      const now = performance.now();
      const prev = this.lastTap;
      if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(p.x - prev.p.x, p.y - prev.p.y) < DOUBLE_TAP_PX) {
        this.lastTap = null;
        finishDraft();
        return;
      }
      this.lastTap = { t: now, p };
      addDraftPoint(this.snap(this.world(p)));
      return;
    }
    const hit = this.model.pickAt(this.world(p), (e.pointerType === 'touch' ? 8 : 3) / this.hooks.getCamera().zoom);
    if (hit && hit.kind === 'feature' && shapeOf(hit) === 'area') { this.hooks.setSelection([hit.id]); return; }
    if (!e.shiftKey) this.hooks.setSelection([]);
  }

  beginMove(ids: string[], primaryId: string, startWorld: Vec2): DragHandler {
    const model = this.model;
    const origin = new Map<string, CityObject>();
    for (const id of ids) { const o = model.get(id); if (o) origin.set(id, o); }
    const primary = origin.get(primaryId);
    const anchor = primary ? { ...anchorOf(primary) } : { x: 0, y: 0 };
    model.beginTransaction(ids);
    let moved = false;
    return {
      move: (p) => {
        const cam = this.hooks.getCamera();
        const w = this.world(p);
        let dx = w.x - startWorld.x;
        let dy = w.y - startWorld.y;
        if (!moved && Math.hypot(dx, dy) * cam.zoom < MOVE_SLOP_PX) return;
        moved = true;
        const step = this.hooks.getSnapStep();
        // привязка: опорная точка основного объекта попадает в узел сетки, остальные смещаются так же
        dx = roundTo(snapValue(anchor.x + dx, step) - anchor.x, 6);
        dy = roundTo(snapValue(anchor.y + dy, step) - anchor.y, 6);
        model.preview([...origin].map(([id, o]): [string, ObjectPatch] => [id, translatePatch(o, dx, dy)]));
      },
      end: () => model.endTransaction(ids.length > 1 ? 'Перемещение объектов' : 'Перемещение'),
      cancel: () => model.cancelTransaction(),
    };
  }

  beginResize(id: string, cornerIndex: number): DragHandler | null {
    const model = this.model;
    const start = model.get(id);
    const rect = start ? rectOf(start) : null;
    if (!start || !rect) return null;
    const geom: RectGeom = { center: { ...rect.center }, length: rect.length, width: rect.width, rotation: rect.rotation };
    const anchor = rectCorners(geom)[(cornerIndex + 2) % 4];
    const side = (key: 'length' | 'width'): [number, number] => {
      if (start.kind !== 'feature') return [LIMITS.sideMin, LIMITS.sideMax];
      const spec = specOf(start.type);
      // фиксированная сторона не меняется
      if (!spec.fields[key] && !(spec.square && spec.fields.length)) return [geom[key], geom[key]];
      return limitsOf(start.type, key);
    };
    model.beginTransaction([id]);
    return {
      move: (p) => {
        const step = this.hooks.getSnapStep();
        if (start.kind !== 'feature') {
          const r = resizeFromCorner(geom, anchor, this.world(p), { step, min: LIMITS.sideMin, max: LIMITS.sideMax });
          model.preview([[id, { center: r.center, length: r.length, width: r.width }]]);
          return;
        }
        const raw = resizeFromCorner(geom, anchor, this.world(p), { step: Math.min(step, 0.5), min: 0.1, max: 2000 });
        const spec = specOf(start.type);
        const [lMin, lMax] = side('length');
        const [wMin, wMax] = side('width');
        let length = Math.min(lMax, Math.max(lMin, raw.length));
        let width = Math.min(wMax, Math.max(wMin, raw.width));
        if (spec.square) length = width = Math.min(lMax, Math.max(lMin, Math.max(raw.length, raw.width)));
        // центр пересчитывается так, чтобы противоположный угол оставался на месте
        const local = worldToLocal({ ...geom, center: anchor }, this.world(p));
        const c = localToWorld({ ...geom, center: anchor }, { x: (Math.sign(local.x) || 1) * (length / 2), y: (Math.sign(local.y) || 1) * (width / 2) });
        model.preview([[id, { points: [{ x: roundTo(c.x, 6), y: roundTo(c.y, 6) }], length, width }]]);
      },
      end: () => model.endTransaction('Изменение размеров'),
      cancel: () => model.cancelTransaction(),
    };
  }

  /**
   * Без startWorld угол берётся прямо из положения указателя (ручка 2D стоит на стороне +Y).
   * Со startWorld объект поворачивается на тот угол, на который указатель обошёл центр, — ручка может стоять где угодно.
   */
  beginRotate(id: string, startWorld?: Vec2): DragHandler | null {
    const model = this.model;
    const start = model.get(id);
    const rect = start ? rectOf(start) : null;
    if (!rect) return null;
    const center = { ...rect.center };
    const startRotation = rect.rotation;
    model.beginTransaction([id]);
    return {
      move: (p) => {
        const snap = this.hooks.getSnapStep() > 0 ? ROTATE_SNAP_DEG : 0;
        const w = this.world(p);
        const rotation = startWorld
          ? normalizeAngle(snapValue(startRotation + rotationFromPointer(center, w, 0) - rotationFromPointer(center, startWorld, 0), snap))
          : rotationFromPointer(center, w, snap);
        model.preview([[id, { rotation }]]);
      },
      end: () => model.endTransaction('Поворот'),
      cancel: () => model.cancelTransaction(),
    };
  }

  /** Перетаскивание вершины дороги или пути; insertAt — сначала вставить новую вершину (за ручку середины отрезка). */
  beginVertexDrag(id: string, index: number, insertAt?: Vec2): DragHandler | null {
    const model = this.model;
    const start = model.get(id);
    if (!start || !hasPoints(start)) return null;
    const min = minPointsOf(start);
    const pts = copyPts(start.points);
    model.beginTransaction([id]);
    if (insertAt) {
      pts.splice(index, 0, insertAt);
      model.preview([[id, { points: copyPts(pts) }]]);
    }
    let moved = false;
    return {
      move: (p) => {
        moved = true;
        pts[index] = this.snap(this.world(p), id);
        model.preview([[id, { points: copyPts(pts) }]]);
      },
      end: () => {
        if (moved || insertAt) {
          const clean = dedupePoints(pts);
          if (clean.length < min) { model.cancelTransaction(); return; }
          model.preview([[id, { points: clean }]]);
          model.endTransaction(insertAt ? 'Добавление вершины' : 'Перемещение вершины');
          this.lastVertexTap = null;
          return;
        }
        model.endTransaction('');
        // двойное касание вершины удаляет её
        const now = performance.now();
        const prev = this.lastVertexTap;
        if (prev && prev.id === id && prev.index === index && now - prev.t < DOUBLE_TAP_MS) {
          this.lastVertexTap = null;
          if (start.points.length > min) {
            const next = start.points.filter((_, i) => i !== index);
            model.update([[id, { points: next }]], 'Удаление вершины');
          }
        } else {
          this.lastVertexTap = { id, index, t: now };
        }
      },
      cancel: () => model.cancelTransaction(),
    };
  }
}
