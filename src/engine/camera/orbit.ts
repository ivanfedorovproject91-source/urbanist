import type { Vec2 } from '@/types/project';
import type { Camera } from './camera';

/**
 * Наклонная камера (как в Google Earth). Единая модель вида для 2D и 3D:
 * центр и масштаб (пкс/м) те же, что у 2D-камеры, плюс азимут и наклон.
 * Расстояние до цели выбирается так, чтобы при наклоне 0° (вид строго сверху) картинка совпадала с 2D.
 */
export const FOV_DEG = 45;
export const MIN_TILT = 0;
export const MAX_TILT = 80;
export const DEFAULT_TILT = 50;

export interface Vec3 { x: number; y: number; z: number }

const rad = (d: number): number => (d * Math.PI) / 180;

export function distanceFromZoom(zoom: number, viewportHeight: number, fovDeg = FOV_DEG): number {
  return viewportHeight / (2 * Math.tan(rad(fovDeg) / 2) * zoom);
}

export function zoomFromDistance(distance: number, viewportHeight: number, fovDeg = FOV_DEG): number {
  return viewportHeight / (2 * Math.tan(rad(fovDeg) / 2) * distance);
}

export const clampTilt = (t: number): number => Math.min(MAX_TILT, Math.max(MIN_TILT, t));
export const normalizeAzimuth = (a: number): number => {
  const r = ((a % 360) + 360) % 360;
  return r >= 360 ? 0 : r;
};

export interface CameraPose { position: Vec3; target: Vec3; /** направление «вверх» кадра */ up: Vec3; distance: number }

/**
 * Азимут — направление взгляда по часовой стрелке от севера (0° — смотрим на север).
 * Наклон — угол от вертикали (0° — строго сверху).
 */
export function cameraPose(camera: Camera, azimuth: number, tilt: number, viewportHeight: number): CameraPose {
  const d = distanceFromZoom(camera.zoom, viewportHeight);
  const az = rad(azimuth);
  const t = rad(clampTilt(tilt));
  const hx = Math.sin(az);
  const hy = Math.cos(az);
  return {
    target: { x: camera.center.x, y: camera.center.y, z: 0 },
    position: { x: camera.center.x - hx * d * Math.sin(t), y: camera.center.y - hy * d * Math.sin(t), z: d * Math.cos(t) },
    up: { x: hx, y: hy, z: 0 },
    distance: d,
  };
}

/**
 * Сдвиг сцены перетаскиванием (dx, dy — пиксели). При наклоне 0° и азимуте 0° совпадает с панорамой 2D.
 * Вдоль направления взгляда смещение растёт с наклоном (перспективное сокращение).
 */
export function panBy3D(camera: Camera, azimuth: number, tilt: number, dx: number, dy: number): Camera {
  const az = rad(azimuth);
  const rx = Math.cos(az);
  const ry = -Math.sin(az);
  const hx = Math.sin(az);
  const hy = Math.cos(az);
  const k = 1 / Math.max(Math.cos(rad(clampTilt(tilt))), 0.25);
  const center: Vec2 = {
    x: camera.center.x - (rx * dx) / camera.zoom + (hx * dy * k) / camera.zoom,
    y: camera.center.y - (ry * dx) / camera.zoom + (hy * dy * k) / camera.zoom,
  };
  return { center, zoom: camera.zoom };
}

export function orbitBy(azimuth: number, tilt: number, dAzimuth: number, dTilt: number): { azimuth: number; tilt: number } {
  return { azimuth: normalizeAzimuth(azimuth + dAzimuth), tilt: clampTilt(tilt + dTilt) };
}
