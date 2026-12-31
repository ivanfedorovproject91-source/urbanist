/**
 * Управление игроком: клавиатура, мышь с захватом указателя, касания, цикл движения и действий.
 * Не знает про React: интерфейс подключается через hooks и вызывает методы для кнопок на экране.
 */
import type { Renderer3D } from '@/engine/rendering3d/Renderer3D';
import { breakBlock, pickTarget, useOrPlace, type Target } from '@/modules/voxel/actions';
import { physicsFor, type CityColliders } from '@/modules/voxel/city';
import { findSpawn, PLAYER, stepPlayer, type Player } from '@/modules/voxel/physics';
import { targetBoxes, linksAt } from '@/modules/voxel/shapes';
import type { VoxelWorld } from '@/modules/voxel/world';

import { cityModel } from '@/modules/city/model';
import { useEditorStore } from '@/stores/editorStore';
import { street } from '@/modules/traffic/shared';
import { pushFromCars } from '@/modules/traffic/solid';
import { loadCarTuning, Drive, findCar, type Pose } from './drive';

export interface PlayHooks {
  /** Идентификатор блока в руке. */
  heldBlock(): string | null;
  message(text: string): void;
  selectSlot(n: number): void;
  scrollSlot(delta: number): void;
  toggleInventory(): void;
  lockChanged(locked: boolean): void;
}

const MOUSE_SENS = 0.0023;
const TOUCH_SENS = 0.0052;
const HOLD_MS = 320;
const REPEAT_MS = 220;
const SLOP = 9;
const MAX_PITCH = (89 * Math.PI) / 180;

interface Gesture { id: number; x: number; y: number; t: number; moved: boolean; breaking: boolean; hold: ReturnType<typeof setTimeout> | null }

export class PlayController {
  readonly player: Player;
  yaw: number;
  pitch = 0;
  paused = false;
  locked = false;
  drive: Drive | null = null;
  readonly pad = { gas: false, brake: false, left: false, right: false, hand: false, wheel: 0 };
  private readonly guest = useEditorStore.getState().readOnly;
  carButton: { x: number; y: number } | null = null;
  private parked = new Map<string, Pose>();
  private keys = new Set<string>();
  private joy = { x: 0, y: 0 };
  private jumpHeld = false;
  private downHeld = false;
  private runLatch = false;
  private lastSpace = 0;
  private lastForward = 0;
  private gesture: Gesture | null = null;
  private breaking = false;
  private lastBreak = 0;
  private raf = 0;
  private last = 0;
  private target: Target | null = null;
  private colliders: CityColliders;
  private phys;

  constructor(
    private renderer: Renderer3D,
    private world: VoxelWorld,
    city: CityColliders,
    private surface: HTMLElement,
    start: { x: number; y: number; yawDeg: number },
    private hooks: PlayHooks,
  ) {
    this.colliders = city;
    this.phys = physicsFor(world, city);
    this.player = findSpawn(this.phys, start.x, start.y, 0);
    this.yaw = (start.yawDeg * Math.PI) / 180;
  }

  get eyeHeight(): number { return this.downHeld && !this.player.flying ? PLAYER.sneakEye : PLAYER.eye; }

  attach(): void {
    const s = this.surface;
    s.addEventListener('pointerdown', this.onDown);
    s.addEventListener('pointermove', this.onMove);
    s.addEventListener('pointerup', this.onUp);
    s.addEventListener('pointercancel', this.onUp);
    s.addEventListener('wheel', this.onWheel, { passive: false });
    s.addEventListener('contextmenu', this.noMenu);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('pointerlockchange', this.onLock);
    document.addEventListener('pointerlockerror', this.onLockError);
    // в приложении для Windows первый заход в режим уже считается жестом пользователя: пробуем захватить мышь сразу
    if (/Electron/i.test(navigator.userAgent)) this.hoverLook = true;
    loadCarTuning();
    this.renderer.enterPlay();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  detach(): void {
    street.actor = null;
    street.push = null;
    cancelAnimationFrame(this.raf);
    const s = this.surface;
    s.removeEventListener('pointerdown', this.onDown);
    s.removeEventListener('pointermove', this.onMove);
    s.removeEventListener('pointerup', this.onUp);
    s.removeEventListener('pointercancel', this.onUp);
    s.removeEventListener('wheel', this.onWheel);
    s.removeEventListener('contextmenu', this.noMenu);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('pointerlockchange', this.onLock);
    document.removeEventListener('pointerlockerror', this.onLockError);
    if (this.lockFailTimer) clearTimeout(this.lockFailTimer);
    this.clearGesture();
    if (document.pointerLockElement === s) document.exitPointerLock();
    this.stopDrive();
    this.renderer.resetCars();
    this.renderer.exitPlay();
  }

  startDrive(): void {
    const car = findCar(this.player.x, this.player.y, this.parked);
    if (!car) return;
    this.releaseAll();
    if (document.pointerLockElement) document.exitPointerLock();
    this.drive = new Drive(car, this.parked);
    this.renderer.setHighlight(null);
  }
  stopDrive(): void {
    const d = this.drive;
    if (!d) return;
    const p = d.pose;
    this.renderer.carLamps(d.car.id, false, false);
    this.parked.set(d.car.id, { ...p });
    this.releaseAll();
    this.drive = null;
    this.yaw = p.h;
    // в своём городе машина остаётся там, где вышли; в гостях чужой город не меняется
    if (!this.guest) {
      const rotation = (((270 - (p.h * 180) / Math.PI) % 360) + 360) % 360;
      this.parked.delete(d.car.id);
      this.colliders.moved.delete(d.car.id);
      cityModel.update([[d.car.id, { points: [{ x: p.x, y: p.y }], rotation, signLight: d.lights ? 'backlight' : '' }]], 'Перемещение машины');
    }
    Object.assign(this.player, { x: p.x - Math.cos(p.h) * 2, y: p.y + Math.sin(p.h) * 2, z: p.z + 0.1, vz: 0, flying: false });
  }

  // ---- вызовы от экранных кнопок ----
  setJoystick(x: number, y: number): void { this.joy = { x, y }; }
  setJump(on: boolean): void { this.jumpHeld = on; }
  setDown(on: boolean): void { this.downHeld = on; }
  toggleFly(): void {
    this.player.flying = !this.player.flying;
    this.player.vz = 0;
    this.hooks.message(this.player.flying ? 'Полёт включён' : 'Полёт выключен');
  }
  setPaused(on: boolean): void {
    this.paused = on;
    if (on) { this.releaseAll(); if (document.pointerLockElement) document.exitPointerLock(); }
  }
  lookBy(dx: number, dy: number, sens: number): void {
    if (this.drive) { this.drive.look(dx * sens, dy * sens); return; }
    this.yaw += dx * sens;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - dy * sens));
  }
  breakNow(): void { this.doBreak(); }
  useNow(): void { this.doUse(); }

  private noMenu = (e: Event): void => e.preventDefault();

  private releaseAll = (): void => {
    this.keys.clear();
    Object.assign(this.pad, { gas: false, brake: false, left: false, right: false, hand: false, wheel: 0 });
    this.jumpHeld = false;
    this.downHeld = false;
    this.breaking = false;
    this.clearGesture();
  };

  /** Захват мыши не дался (например, в оболочке настольного приложения): камера крутится при простом движении мыши. */
  private hoverLook = false;
  private lockFailTimer: ReturnType<typeof setTimeout> | null = null;
  private onLockError = (): void => { this.hoverLook = true; };

  private onLock = (): void => {
    this.locked = document.pointerLockElement === this.surface;
    if (this.locked) this.hoverLook = false;
    this.clearGesture();
    this.hooks.lockChanged(this.locked);
  };

  private clearGesture(): void {
    if (this.gesture?.hold) clearTimeout(this.gesture.hold);
    this.gesture = null;
    this.breaking = false;
  }

  /** Удар кулаком (пешком). */
  punch(): void {
    const now = performance.now();
    if (this.drive || this.paused || (street.punch && now - street.punch.t < 350)) return;
    street.punch = { t: now, x: this.player.x, y: this.player.y, yaw: this.yaw, done: false };
  }

  // ---- клавиатура ----
  private onKey = (e: KeyboardEvent): void => {
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    if (e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) this.hooks.toggleInventory(); return; }
    if (this.paused) return;
    if (this.drive && e.code === 'KeyF' && e.repeat) return;
    if (this.drive && !e.repeat) {
      if (e.code === 'KeyL') { this.drive.lights = !this.drive.lights; return; }
      if (e.code === 'KeyV') { this.drive.camera = (this.drive.camera + 1) % 4; return; }
      if (e.code === 'Escape' || e.code === 'KeyF') { this.stopDrive(); return; }
    }
    if (!this.drive && e.code === 'KeyF' && !e.repeat && findCar(this.player.x, this.player.y, this.parked)) { this.startDrive(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyC' && !this.drive) { e.preventDefault(); if (!e.repeat) this.punch(); return; }
    const now = performance.now();
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        if (now - this.lastSpace < 300) this.toggleFly();
        this.lastSpace = now;
      }
      this.jumpHeld = true;
      return;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.downHeld = true; return; }
    if (e.code === 'KeyF' && !e.repeat) { this.toggleFly(); return; }
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit) { this.hooks.selectSlot(Number(digit[1]) - 1); return; }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      if (!e.repeat && now - this.lastForward < 280) this.runLatch = true;
      if (!e.repeat) this.lastForward = now;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'KeyC', 'KeyB', 'ShiftLeft'].includes(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') this.jumpHeld = false;
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.downHeld = false;
    else this.keys.delete(e.code);
  };

  // ---- мышь и касания ----
  private onDown = (e: PointerEvent): void => {
    if (this.paused) return;
    if (e.pointerType === 'mouse' && !this.locked && !this.drive) {
      // первый щелчок захватывает мышь; если браузер не даёт (внутри чужого окна) — работает жестами, как на телефоне
      try { void Promise.resolve(this.surface.requestPointerLock()).catch(() => { this.hoverLook = true; }); } catch { this.hoverLook = true; }
      // если захват не наступил за короткое время — камера всё равно слушается мыши без нажатия
      if (this.lockFailTimer) clearTimeout(this.lockFailTimer);
      this.lockFailTimer = setTimeout(() => { if (!this.locked) this.hoverLook = true; }, 250);
    } else if (e.pointerType === 'mouse' && this.locked) {
      if (e.button === 0) { this.breaking = true; this.lastBreak = 0; } else if (e.button === 2) this.doUse();
      return;
    }
    if (this.gesture) return;
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* не критично */ }
    const g: Gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false, breaking: false, hold: null };
    if (!this.drive) g.hold = setTimeout(() => { if (this.gesture === g && !g.moved) { g.breaking = true; this.breaking = true; this.lastBreak = 0; } }, HOLD_MS);
    this.gesture = g;
  };

  private onMove = (e: PointerEvent): void => {
    if (this.paused) return;
    if (this.locked && e.pointerType === 'mouse') { this.lookBy(e.movementX, e.movementY, MOUSE_SENS); return; }
    if (this.hoverLook && !this.drive && e.pointerType === 'mouse') { this.lookBy(e.movementX, e.movementY, MOUSE_SENS); return; }
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x; const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < SLOP) return;
    if (!g.breaking) g.moved = true;
    this.lookBy(e.clientX - g.x, e.clientY - g.y, e.pointerType === 'mouse' ? MOUSE_SENS * 1.4 : TOUCH_SENS);
    g.x = e.clientX; g.y = e.clientY;
  };

  private onUp = (e: PointerEvent): void => {
    if (this.locked && e.pointerType === 'mouse') { if (e.button === 0) this.breaking = false; return; }
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    const quick = performance.now() - g.t < HOLD_MS + 60;
    this.clearGesture();
    if (e.type === 'pointerup' && !g.moved && !g.breaking && quick && !this.drive) this.doUse();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (!this.paused) this.hooks.scrollSlot(e.deltaY > 0 ? 1 : -1);
  };

  // ---- действия ----
  private doBreak(): void {
    const r = breakBlock(this.world, this.colliders, this.target);
    if (!r.ok && r.message) this.hooks.message(r.message);
  }

  private doUse(): void {
    const r = useOrPlace(this.world, this.colliders, this.target, this.hooks.heldBlock(), { yaw: this.yaw, player: this.player });
    if (!r.ok && r.message) this.hooks.message(r.message);
    this.retarget();
  }

  private eye(): [number, number, number] { return [this.player.x, this.player.y, this.player.z + this.eyeHeight]; }

  private retarget(): void {
    const cp = Math.cos(this.pitch);
    const dir: [number, number, number] = [Math.sin(this.yaw) * cp, Math.cos(this.yaw) * cp, Math.sin(this.pitch)];
    this.target = pickTarget(this.world, this.colliders, this.eye(), dir);
    const t = this.target;
    if (t && t.kind === 'block') {
      const { i, j, k, value } = t.hit;
      const boxes = targetBoxes(value, linksAt((a, b, c) => this.world.get(a, b, c), i, j, k, value));
      if (boxes.length > 0) {
        const u = boxes.reduce((m, b) => [Math.min(m[0], b[0]), Math.min(m[1], b[1]), Math.min(m[2], b[2]), Math.max(m[3], b[3]), Math.max(m[4], b[4]), Math.max(m[5], b[5])], [9, 9, 9, -9, -9, -9]);
        this.renderer.setHighlight([i + u[0], j + u[1], k + u[2], i + u[3], j + u[4], k + u[5]]);
        return;
      }
    }
    this.renderer.setHighlight(null);
  }

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.drive) {
      const k = this.keys, b = this.pad, d = this.drive;
      d.back = k.has('KeyC');
      const on = (a: string, z: string, t: boolean): number => (t || k.has(a) || k.has(z) ? 1 : 0);
      if (!this.paused) d.step(Math.min(0.05, dt), on('KeyW', 'ArrowUp', b.gas || k.has('KeyB')), on('KeyS', 'ArrowDown', b.brake || k.has('KeyB') || this.downHeld || k.has('ShiftLeft')), b.wheel || on('KeyD', 'ArrowRight', b.right) - on('KeyA', 'ArrowLeft', b.left), b.hand || this.jumpHeld, { r: this.renderer, city: this.colliders, world: this.world });
      if (street.push) { d.impact(street.push.x, street.push.y, street.push.damp); street.push = null; }
      const q = d.pose, vel = d.velocity;
      street.actor = { car: true, x: q.x, y: q.y, z: q.z, yaw: Math.PI / 2 - q.h, vx: vel.x, vy: vel.y };
      d.show(this.renderer);
      this.renderer.setPlayCamera(d.view(dt));
      return;
    }
    for (const [id, p] of this.parked) this.renderer.poseCar(id, p, -Math.PI / 2 - p.h, 0, 0);
    const car = findCar(this.player.x, this.player.y, this.parked);
    const at = car && (this.parked.get(car.id) ?? car.points[0]);
    this.carButton = at ? this.renderer.project(at.x, at.y, 1.9) : null;
    if (!this.paused) {
      const k = this.keys;
      let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.joy.y;
      let r = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.joy.x;
      const len = Math.hypot(f, r);
      if (len > 1) { f /= len; r /= len; }
      if (f <= 0) this.runLatch = false;
      const sin = Math.sin(this.yaw); const cos = Math.cos(this.yaw);
      stepPlayer(this.phys, this.player, {
        dx: sin * f + cos * r, dy: cos * f - sin * r,
        jump: this.jumpHeld, down: this.downHeld,
        run: (k.has('ControlLeft') || this.runLatch || Math.hypot(this.joy.x, this.joy.y) > 0.95) && f > 0,
      }, dt);
      // сквозь машины не пройти
      if (street.push) { this.player.x += street.push.x; this.player.y += street.push.y; street.push = null; }
      pushFromCars(this.player);
      street.actor = { car: false, x: this.player.x, y: this.player.y, z: this.player.z, yaw: 0, vx: 0, vy: 0 };
    }
    this.renderer.setPlayCamera({ x: this.player.x, y: this.player.y, z: this.player.z + this.eyeHeight, yaw: this.yaw, pitch: this.pitch });
    this.retarget();
    if (this.breaking && !this.paused && now - this.lastBreak > REPEAT_MS) { this.lastBreak = now; this.doBreak(); }
  };
}
