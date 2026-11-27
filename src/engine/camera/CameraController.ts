import type { Vec2 } from '@/types/project';
import { panByScreen, zoomAt, type Camera, type Viewport } from './camera';

/** Обработчик жеста, захватившего указатель (перемещение объекта, изменение размеров, поворот). */
export interface DragHandler {
  move(p: Vec2): void;
  end(p: Vec2): void;
  /** Жест прерван (второй палец, отмена): вернуть всё как было. */
  cancel(): void;
}

export interface CameraControllerHooks {
  getCamera: () => Camera;
  setCamera: (c: Camera) => void;
  getViewport: () => Viewport;
  /** Позиция курсора в пикселях элемента или null, если курсор ушёл. */
  onCursor: (screen: Vec2 | null) => void;
  /** Нажатие одним указателем: вернуть обработчик жеста или null (тогда — сдвиг карты). */
  beginPointer?: (p: Vec2, e: PointerEvent) => DragHandler | null;
  /** Короткое касание без сдвига по пустому месту. */
  onTap?: (p: Vec2, e: PointerEvent) => void;
}

const TAP_SLOP = 5; // px

/** Мышь (перетаскивание, колесо), тачпад (ctrl+колесо) и касания (сдвиг, щипок). */
export class CameraController {
  private pointers = new Map<number, Vec2>();
  private drag: DragHandler | null = null;
  private start: Vec2 = { x: 0, y: 0 };
  private tapPossible = false;

  constructor(private el: HTMLElement, private hooks: CameraControllerHooks) {}

  attach(): void {
    this.el.addEventListener('wheel', this.onWheel, { passive: false });
    this.el.addEventListener('pointerdown', this.onDown);
    this.el.addEventListener('pointermove', this.onMove);
    this.el.addEventListener('pointerup', this.onUp);
    this.el.addEventListener('pointercancel', this.onCancel);
    this.el.addEventListener('pointerleave', this.onLeave);
    this.el.addEventListener('contextmenu', this.onContextMenu);
  }

  detach(): void {
    this.drag?.cancel();
    this.drag = null;
    this.el.removeEventListener('wheel', this.onWheel);
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onCancel);
    this.el.removeEventListener('pointerleave', this.onLeave);
    this.el.removeEventListener('contextmenu', this.onContextMenu);
  }

  private local(e: { clientX: number; clientY: number }): Vec2 {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onContextMenu = (e: Event): void => e.preventDefault();

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const k = e.ctrlKey ? 0.01 : 0.0015;
    const factor = Math.exp(-e.deltaY * unit * k);
    const p = this.local(e);
    this.hooks.setCamera(zoomAt(this.hooks.getCamera(), this.hooks.getViewport(), p, factor));
    this.hooks.onCursor(p);
  };

  private onDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    this.el.setPointerCapture(e.pointerId);
    const p = this.local(e);
    if (this.pointers.size === 0) {
      this.start = p;
      this.tapPossible = e.button === 0;
      this.drag = e.button === 0 ? this.hooks.beginPointer?.(p, e) ?? null : null;
      this.el.style.cursor = this.drag ? 'move' : 'grabbing';
    } else {
      // второй палец: жест объекта отменяется, начинается сдвиг и щипок карты
      this.tapPossible = false;
      if (this.drag) { this.drag.cancel(); this.drag = null; }
      this.el.style.cursor = 'grabbing';
    }
    this.pointers.set(e.pointerId, p);
  };

  private onMove = (e: PointerEvent): void => {
    const p = this.local(e);
    this.hooks.onCursor(p);
    if (!this.pointers.has(e.pointerId)) return;
    if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_SLOP) this.tapPossible = false;

    if (this.drag && this.pointers.size === 1) {
      this.pointers.set(e.pointerId, p);
      this.drag.move(p);
      return;
    }

    const oldPts = [...this.pointers.values()];
    this.pointers.set(e.pointerId, p);
    const newPts = [...this.pointers.values()];
    let cam = this.hooks.getCamera();
    if (newPts.length === 1) {
      cam = panByScreen(cam, newPts[0].x - oldPts[0].x, newPts[0].y - oldPts[0].y);
    } else if (newPts.length === 2) {
      const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
      const m0 = mid(oldPts[0], oldPts[1]);
      const m1 = mid(newPts[0], newPts[1]);
      const d0 = dist(oldPts[0], oldPts[1]);
      const d1 = dist(newPts[0], newPts[1]);
      cam = panByScreen(cam, m1.x - m0.x, m1.y - m0.y);
      if (d0 > 0) cam = zoomAt(cam, this.hooks.getViewport(), m1, d1 / d0);
    }
    this.hooks.setCamera(cam);
  };

  private finish(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    if (this.pointers.size === 0) this.el.style.cursor = 'grab';
  }

  private onUp = (e: PointerEvent): void => {
    const last = this.pointers.size === 1;
    const p = this.local(e);
    if (last && this.drag) {
      const d = this.drag;
      this.drag = null;
      this.tapPossible = false;
      d.end(p);
    } else if (last && this.tapPossible) {
      this.tapPossible = false;
      this.hooks.onTap?.(p, e);
    }
    this.finish(e);
  };

  private onCancel = (e: PointerEvent): void => {
    if (this.drag) { this.drag.cancel(); this.drag = null; }
    this.tapPossible = false;
    this.finish(e);
  };

  private onLeave = (): void => {
    if (this.pointers.size === 0) this.hooks.onCursor(null);
  };
}
