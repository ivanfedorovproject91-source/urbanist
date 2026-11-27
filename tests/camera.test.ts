import { describe, expect, it } from 'vitest';
import { clampZoom, MAX_ZOOM, MIN_ZOOM, panByScreen, screenToWorld, visibleBounds, worldToScreen, zoomAt } from '@/engine/camera/camera';

const vp = { width: 1000, height: 600 };
const cam = { center: { x: 120, y: -40 }, zoom: 2 };

describe('camera', () => {
  it('центр камеры совпадает с центром экрана', () => {
    expect(worldToScreen(cam, vp, cam.center)).toEqual({ x: 500, y: 300 });
  });

  it('север (Y+) — вверх по экрану', () => {
    const up = worldToScreen(cam, vp, { x: 120, y: -30 });
    expect(up.y).toBeLessThan(300);
  });

  it('worldToScreen и screenToWorld взаимно обратны', () => {
    const p = { x: 333.3, y: 77.7 };
    const back = screenToWorld(cam, vp, worldToScreen(cam, vp, p));
    expect(back.x).toBeCloseTo(p.x, 9);
    expect(back.y).toBeCloseTo(p.y, 9);
  });

  it('1 метр = zoom пикселей', () => {
    const a = worldToScreen(cam, vp, { x: 0, y: 0 });
    const b = worldToScreen(cam, vp, { x: 10, y: 0 });
    expect(b.x - a.x).toBeCloseTo(20, 9);
  });

  it('сдвиг на экране двигает карту вслед за курсором', () => {
    const p = { x: 200, y: 10 };
    const before = worldToScreen(cam, vp, p);
    const moved = panByScreen(cam, 30, -15);
    const after = worldToScreen(moved, vp, p);
    expect(after.x - before.x).toBeCloseTo(30, 9);
    expect(after.y - before.y).toBeCloseTo(-15, 9);
  });

  it('zoomAt сохраняет точку под курсором на месте', () => {
    const s = { x: 250, y: 420 };
    const w = screenToWorld(cam, vp, s);
    const z = zoomAt(cam, vp, s, 1.7);
    const s2 = worldToScreen(z, vp, w);
    expect(s2.x).toBeCloseTo(s.x, 9);
    expect(s2.y).toBeCloseTo(s.y, 9);
    expect(z.zoom).toBeCloseTo(3.4, 9);
  });

  it('масштаб ограничен', () => {
    expect(clampZoom(1e9)).toBe(MAX_ZOOM);
    expect(clampZoom(0)).toBe(MIN_ZOOM);
    expect(zoomAt(cam, vp, { x: 0, y: 0 }, 1e9).zoom).toBe(MAX_ZOOM);
  });

  it('видимая область соответствует размеру экрана', () => {
    const b = visibleBounds(cam, vp);
    expect(b.maxX - b.minX).toBeCloseTo(500, 9);
    expect(b.maxY - b.minY).toBeCloseTo(300, 9);
  });
});
