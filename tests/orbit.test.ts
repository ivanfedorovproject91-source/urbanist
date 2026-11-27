import { describe, expect, it } from 'vitest';
import { panByScreen } from '@/engine/camera/camera';
import { cameraPose, clampTilt, distanceFromZoom, MAX_TILT, normalizeAzimuth, orbitBy, panBy3D, zoomFromDistance } from '@/engine/camera/orbit';
import { rayBoxDistance, rayGround } from '@/engine/geometry/ray';

const cam = { center: { x: 120, y: -40 }, zoom: 2 };

describe('наклонная камера', () => {
  it('масштаб и расстояние взаимно обратны', () => {
    for (const z of [0.01, 0.5, 2, 40]) {
      expect(zoomFromDistance(distanceFromZoom(z, 800), 800)).toBeCloseTo(z, 9);
    }
  });

  it('при наклоне 0° камера строго над центром на высоте, соответствующей масштабу 2D', () => {
    const pose = cameraPose(cam, 0, 0, 800);
    expect(pose.position.x).toBeCloseTo(120, 9);
    expect(pose.position.y).toBeCloseTo(-40, 9);
    expect(pose.position.z).toBeCloseTo(distanceFromZoom(2, 800), 9);
    // видимая высота земли = высота окна / масштаб = 400 м
    const half = pose.position.z * Math.tan((45 * Math.PI) / 360);
    expect(half * 2).toBeCloseTo(800 / 2, 6);
  });

  it('наклон отодвигает камеру назад от направления взгляда; азимут 90° — взгляд на восток', () => {
    const north = cameraPose(cam, 0, 60, 800);
    expect(north.position.y).toBeLessThan(-40); // камера к югу от цели, смотрит на север
    expect(north.position.x).toBeCloseTo(120, 9);
    const east = cameraPose(cam, 90, 60, 800);
    expect(east.position.x).toBeLessThan(120); // камера к западу, смотрит на восток
    expect(east.position.y).toBeCloseTo(-40, 9);
    const d = north.distance;
    expect(Math.hypot(north.position.x - 120, north.position.y + 40, north.position.z)).toBeCloseTo(d, 6);
  });

  it('сдвиг при наклоне 0° и азимуте 0° совпадает с панорамой 2D', () => {
    const a = panBy3D(cam, 0, 0, 30, -15);
    const b = panByScreen(cam, 30, -15);
    expect(a.center.x).toBeCloseTo(b.center.x, 9);
    expect(a.center.y).toBeCloseTo(b.center.y, 9);
  });

  it('сдвиг учитывает азимут: при взгляде на восток перетаскивание вправо двигает цель на юг', () => {
    const a = panBy3D(cam, 90, 0, 20, 0);
    expect(a.center.x).toBeCloseTo(120, 9);
    expect(a.center.y).toBeCloseTo(-40 + 10, 9); // r = (0, −1) ⇒ y += dx/zoom
  });

  it('наклон ограничен, азимут нормализуется', () => {
    expect(clampTilt(200)).toBe(MAX_TILT);
    expect(clampTilt(-5)).toBe(0);
    expect(normalizeAzimuth(-90)).toBe(270);
    expect(orbitBy(350, 79, 20, 5)).toEqual({ azimuth: 10, tilt: 80 });
  });
});

describe('лучи', () => {
  const box = { center: { x: 100, y: 50 }, length: 60, width: 12, rotation: 0, height: 14 };

  it('луч сверху попадает в крышу на высоте 14 м', () => {
    const d = rayBoxDistance({ x: 100, y: 50, z: 100 }, { x: 0, y: 0, z: -1 }, box);
    expect(d).toBeCloseTo(86, 9);
  });

  it('промах мимо здания и мимо по высоте', () => {
    expect(rayBoxDistance({ x: 200, y: 50, z: 100 }, { x: 0, y: 0, z: -1 }, box)).toBeNull();
    expect(rayBoxDistance({ x: 100, y: 50, z: 20 }, { x: 1, y: 0, z: 0 }, box)).toBeNull(); // выше крыши
  });

  it('наклонный луч попадает в стену, поворот здания учитывается', () => {
    const o = { x: 100, y: -50, z: 7 };
    expect(rayBoxDistance(o, { x: 0, y: 1, z: 0 }, box)).toBeCloseTo(94, 9); // до южной стены (y = 44)
    const turned = { ...box, rotation: 90 }; // длина вдоль Y: стена на y = 80 − …
    expect(rayBoxDistance(o, { x: 0, y: 1, z: 0 }, turned)).toBeCloseTo(70, 9); // y = 20
  });

  it('пересечение с землёй', () => {
    expect(rayGround({ x: 0, y: 0, z: 10 }, { x: 1, y: 0, z: -1 })).toEqual({ x: 10, y: 0 });
    expect(rayGround({ x: 0, y: 0, z: 10 }, { x: 1, y: 0, z: 0.5 })).toBeNull();
  });
});
