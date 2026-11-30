import type { Vec2 } from '@/types/project';
import type { Camera, Viewport } from './camera';
import { clampZoom } from './camera';
import { orbitBy, panBy3D } from './orbit';
import type { DragHandler } from './CameraController';

export interface View3DHooks {
  getCamera: () => Camera;
  getAngles: () => { azimuth: number; tilt: number };
  setCamera: (c: Camera) => void;
  setAngles: (a: { azimuth: number; tilt: number }) => void;
  getViewport: () => Viewport;
  onCursor: (screen: Vec2 | null) => void;
  /** Нажатие одним указателем: вернуть жест редактирования или null (тогда — движение камеры). */
  beginPointer?: (p: Vec2, e: PointerEvent) => DragHandler | null;
  /** Короткое касание/щелчок без перемещения. */
  onTap?: (p: Vec2, e: PointerEvent) => void;
}

const TAP_SLOP = 5; // px
const ORBIT_DEG_PER_PX = 0.3;

/**
 * Управление наклонной камерой.
 * Мышь: левая кнопка — сдвиг; правая/средняя или Shift+левая — вращение и наклон; колесо — масштаб.
 * Если нажатие пришлось на ручку или выделенный объект, один указатель редактирует, а не двигает камеру.
 * Касания: один палец — сдвиг; два пальца — щипок (масштаб), поворот пальцев (азимут), общий сдвиг по вертикали (наклон).
 */
export class Camera3DController {
  private pointers = new Map<number, Vec2>();
  private start: Vec2 = { x: 0, y: 0 };
  private tapPossible = false;
  private orbiting = false;
  private drag: DragHandler | null = null;
  private dragMoved = false;

  constructor(private el: HTMLElement, private hooks: View3DHooks) {}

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
    this.cancelDrag();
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

  private cancelDrag(): void {
    this.drag?.cancel();
    this.drag = null;
  }

  private onContextMenu = (e: Event): void => e.preventDefault();

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const k = e.ctrlKey ? 0.01 : 0.0015;
    const cam = this.hooks.getCamera();
    this.hooks.setCamera({ center: cam.center, zoom: clampZoom(cam.zoom * Math.exp(-e.deltaY * unit * k)) });
  };

  private onDown = (e: PointerEvent): void => {
    this.el.setPointerCapture(e.pointerId);
    const p = this.local(e);
    if (this.pointers.size === 0) {
      this.start = p;
      this.tapPossible = e.button === 0 && !e.shiftKey;
      this.orbiting = e.pointerType === 'mouse' && (e.button !== 0 || e.shiftKey);
      this.dragMoved = false;
      this.drag = this.tapPossible ? this.hooks.beginPointer?.(p, e) ?? null : null;
    } else {
      // второй палец: правка отменяется, начинается жест камеры
      this.cancelDrag();
      this.tapPossible = false;
      this.orbiting = false;
    }
    this.pointers.set(e.pointerId, p);
    this.el.style.cursor = this.drag ? 'move' : 'grabbing';
  };

  private onMove = (e: PointerEvent): void => {
    const p = this.local(e);
    this.hooks.onCursor(p);
    if (!this.pointers.has(e.pointerId)) return;
    const far = Math.hypot(p.x - this.start.x, p.y - this.start.y) > TAP_SLOP;
    if (far) this.tapPossible = false;

    if (this.drag && this.pointers.size === 1) {
      this.pointers.set(e.pointerId, p);
      // дрожание пальца при касании не должно сдвигать объект: у горизонта пиксель — это метры
      this.dragMoved ||= far;
      if (this.dragMoved) this.drag.move(p);
      return;
    }

    const oldPts = [...this.pointers.values()];
    this.pointers.set(e.pointerId, p);
    const newPts = [...this.pointers.values()];
    const cam = this.hooks.getCamera();
    const { azimuth, tilt } = this.hooks.getAngles();

    if (newPts.length === 1) {
      const dx = newPts[0].x - oldPts[0].x;
      const dy = newPts[0].y - oldPts[0].y;
      if (this.orbiting) {
        this.hooks.setAngles(orbitBy(azimuth, tilt, dx * ORBIT_DEG_PER_PX, -dy * ORBIT_DEG_PER_PX));
      } else {
        this.hooks.setCamera(panBy3D(cam, azimuth, tilt, dx, dy));
      }
    } else if (newPts.length === 2) {
      const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
      const ang = (a: Vec2, b: Vec2): number => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      const d0 = dist(oldPts[0], oldPts[1]);
      const d1 = dist(newPts[0], newPts[1]);
      let dAng = ang(newPts[0], newPts[1]) - ang(oldPts[0], oldPts[1]);
      if (dAng > 180) dAng -= 360;
      if (dAng < -180) dAng += 360;
      const midDy = (newPts[0].y + newPts[1].y) / 2 - (oldPts[0].y + oldPts[1].y) / 2;
      if (d0 > 0) this.hooks.setCamera({ center: cam.center, zoom: clampZoom(cam.zoom * (d1 / d0)) });
      // карта поворачивается вслед за пальцами по часовой стрелке → азимут взгляда уменьшается
      this.hooks.setAngles(orbitBy(azimuth, tilt, -dAng, -midDy * ORBIT_DEG_PER_PX));
    }
  };

  private finish(e: PointerEvent): void {
    this.pointers.delete(e.pointerId);
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    if (this.pointers.size === 0) this.el.style.cursor = 'grab';
  }

  private onUp = (e: PointerEvent): void => {
    if (this.pointers.size === 1 && this.drag) {
      const d = this.drag;
      this.drag = null;
      this.tapPossible = false;
      d.end(this.local(e));
    } else if (this.pointers.size === 1 && this.tapPossible) {
      this.tapPossible = false;
      this.hooks.onTap?.(this.local(e), e);
    }
    this.finish(e);
  };

  private onCancel = (e: PointerEvent): void => {
    this.cancelDrag();
    this.tapPossible = false;
    this.finish(e);
  };

  private onLeave = (): void => {
    if (this.pointers.size === 0) this.hooks.onCursor(null);
  };
}
