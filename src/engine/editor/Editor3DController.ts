import { EditorController, type EditorHooks } from '@/engine/editor/EditorController';
import { buildGizmo, hitGizmo, type Gizmo, type Project } from '@/engine/editor/gizmo3d';
import { heightControl, pixelsPerUnit } from '@/engine/editor/height';
import { hasPoints, rectOf } from '@/modules/city/objects';
import type { DragHandler } from '@/engine/camera/CameraController';
import type { CityModel } from '@/modules/city/model';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

/** То, что редактору нужно знать о наклонной камере. */
export interface View3D {
  project: Project;
  /** Точка земли под пикселем; null — выше горизонта. */
  ground: (p: Vec2) => Vec2 | null;
  /** Объект под пикселем с учётом высоты зданий и предметов. */
  pick: (p: Vec2, tolerancePx: number) => CityObject | null;
  /** Расстояние от камеры до центра вида, м. */
  distance: () => number;
}

export type Editor3DHooks = Omit<EditorHooks, 'getViewport' | 'toWorld' | 'setGhost' | 'setDraftCursor'> & Pick<EditorHooks, 'getViewport'>;

/**
 * Редактирование в 3D. Перемещение, размеры, поворот и вершины выполняет тот же EditorController,
 * что и в 2D, — меняется только перевод «экран → земля». Отличие в жестах: двигается только уже
 * выделенный объект, а перетаскивание всего остального двигает камеру.
 */
export class Editor3DController {
  private core: EditorController;
  private mapping: (p: Vec2) => Vec2 = () => ({ x: 0, y: 0 });

  constructor(private model: CityModel, private hooks: Editor3DHooks, private view: View3D) {
    this.core = new EditorController(model, { ...hooks, setGhost: () => {}, setDraftCursor: () => {}, toWorld: (p) => this.mapping(p) });
  }

  /** Ручки есть у одного выделенного видимого объекта. */
  gizmo(): Gizmo | null {
    const sel = this.hooks.getSelection();
    if (sel.length !== 1 || this.hooks.getTool() === 'draw') return null;
    const o = this.model.get(sel[0]);
    return o && this.model.isVisible(o) ? buildGizmo(o, this.view.project, this.hooks.getViewport()) : null;
  }

  /**
   * Привязывает палец к точке земли ref: куда уехал палец на экране, туда же уезжает и она.
   * Так ручку можно держать где угодно (и крышу здания тоже), а объект не прыгает.
   * Выше горизонта и слишком далеко точка не уходит — остаётся в последнем разумном месте.
   */
  private grab(ref: Vec2, pointer: Vec2): Vec2 {
    const s = this.view.project(ref.x, ref.y, 0);
    const start = s ? ref : this.view.ground(pointer) ?? ref;
    const off = s ? { x: s.x - pointer.x, y: s.y - pointer.y } : { x: 0, y: 0 };
    const reach = Math.max(300, this.view.distance() * 6);
    let last = start;
    this.mapping = (p) => {
      const w = this.view.ground({ x: p.x + off.x, y: p.y + off.y });
      if (w && Math.hypot(w.x - start.x, w.y - start.y) <= reach) last = w;
      return last;
    };
    return start;
  }

  beginPointer(p: Vec2, e: Pick<PointerEvent, 'pointerType'>): DragHandler | null {
    const touch = e.pointerType === 'touch';
    const gizmo = this.gizmo();
    if (gizmo) {
      const hit = hitGizmo(gizmo, p, touch);
      if (hit?.type === 'height') return this.beginHeight(gizmo.id, p);
      if (hit?.type === 'rotate') {
        const ref = this.view.ground(gizmo.rotate!);
        return ref ? this.core.beginRotate(gizmo.id, this.grab(ref, p)) : null;
      }
      if (hit) {
        this.grab(hit.point.ground, p);
        if (hit.type === 'corner') return this.core.beginResize(gizmo.id, hit.point.index);
        if (hit.type === 'vertex') return this.core.beginVertexDrag(gizmo.id, hit.point.index);
        return this.core.beginVertexDrag(gizmo.id, hit.point.index + 1, { ...hit.point.ground });
      }
    }

    if (this.hooks.getTool() !== 'select') return null;
    const target = this.view.pick(p, touch ? 10 : 4);
    const sel = this.hooks.getSelection();
    if (!target || !sel.includes(target.id)) return null;
    // прямоугольный объект держим за центр основания (он всегда ниже горизонта), остальные — за точку под пальцем
    const ref = rectOf(target)?.center ?? this.view.ground(p) ?? (hasPoints(target) ? target.points[0] : null);
    if (!ref) return null;
    return this.core.beginMove(sel, target.id, this.grab(ref, p));
  }

  private beginHeight(id: string, pointer: Vec2): DragHandler | null {
    const model = this.model;
    const start = model.get(id);
    const control = start ? heightControl(start) : null;
    const gizmo = this.gizmo();
    if (!start || !control || !gizmo?.height) return null;

    // длина вертикального метра на экране измеряется у самой стрелки один раз, в начале жеста
    const stem = gizmo.height.stem;
    const base = rectOf(start)?.center ?? this.view.ground(stem);
    const a = base ? this.view.project(base.x, base.y, control.top) : null;
    const b = base ? this.view.project(base.x, base.y, control.top + 1) : null;
    const perUnit = pixelsPerUnit(control, a && b ? a.y - b.y : 0, this.hooks.getCamera().zoom);

    model.beginTransaction([id]);
    return {
      move: (p) => model.preview([[id, control.patch(Math.round((pointer.y - p.y) / perUnit))]]),
      end: () => model.endTransaction(control.kind === 'floors' ? 'Этажность' : 'Высота'),
      cancel: () => model.cancelTransaction(),
    };
  }
}
