import type { Graphics } from 'pixi.js';
import { localToWorld, rectCorners } from '@/engine/geometry/rect';
import { entranceBays, facadeEntrances, bayCount, resolveStyle, STYLE_SPECS } from '@/modules/buildings/facade';
import { hexColor, shade } from '@/engine/rendering3d/facade/MeshBuilder';
import type { BuildingObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

/**
 * Вид здания сверху для 2D: падающая тень, крыша по типу дома, дымоходы, надстройки и козырьки подъездов.
 * Рисуется в мировых координатах (метры).
 */
const flat = (pts: Vec2[]): number[] => pts.flatMap((p) => [p.x, p.y]);

/** Выпуклая оболочка (для тени прямоугольника, смещённого в сторону). */
function hull(pts: Vec2[]): Vec2[] {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Vec2[]): Vec2[] => {
    const out: Vec2[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(s), ...half(s.reverse())];
}

function ellipse(b: BuildingObject, k: number): Vec2[] {
  return Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return localToWorld(b, { x: (Math.cos(a) * b.length * k) / 2, y: (Math.sin(a) * b.width * k) / 2 });
  });
}

export function drawShadow(g: Graphics, b: BuildingObject): void {
  const style = resolveStyle(b);
  if (style === 'platform') return;
  const d = Math.min(b.floors * b.floorHeight * 0.28, 35);
  const base = STYLE_SPECS[style].roof === 'round' ? ellipse(b, 1) : rectCorners(b);
  g.poly(flat(hull([...base, ...base.map((p) => ({ x: p.x + d * 0.55, y: p.y + d * 0.8 }))]))).fill({ color: 0x000000, alpha: 0.22 });
}

export function drawBuildingPlan(g: Graphics, b: BuildingObject, detailed: boolean): void {
  const style = resolveStyle(b);
  const spec = STYLE_SPECS[style];
  const roof = hexColor(spec.roofColor);
  const wall = hexColor(b.facadeColor);
  const outline = { width: 1, color: 0x0d0f11, alpha: 0.85, pixelLine: true } as const;
  const { length: L, width: W } = b;
  const at = (x: number, y: number): Vec2 => localToWorld(b, { x, y });
  const poly = (pts: Array<[number, number]>, color: number): void => { g.poly(flat(pts.map(([x, y]) => at(x, y)))).fill(color); };
  const box = (x0: number, y0: number, x1: number, y1: number, color: number): void => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color);

  if (spec.roof === 'round') {
    g.poly(flat(ellipse(b, 1))).fill(wall).stroke(outline);
    g.poly(flat(ellipse(b, style === 'chimney' ? 0.66 : 0.86))).fill(style === 'chimney' ? 0x23201f : roof);
    if (detailed && style === 'tank') g.poly(flat(ellipse(b, 0.18))).fill(shade(roof, 0.2));
    return;
  }

  const outer = rectCorners(b);
  if (!detailed) {
    // издалека различимы только контур и цвет крыши с оттенком фасада
    g.poly(flat(outer)).fill(wall).stroke(outline);
    box(-L * 0.44, -W * 0.36, L * 0.44, W * 0.36, roof);
    return;
  }

  if (style === 'platform') {
    g.poly(flat(outer)).fill(wall).stroke(outline);
    if (b.templateId !== 'platform-cargo' && W > 1.5) for (const s of [-1, 1]) box(-L / 2, s * (W / 2 - 0.45) - 0.1, L / 2, s * (W / 2 - 0.45) + 0.1, 0xc2a14a);
    return;
  }

  // козырьки подъездов выступают за главный фасад
  if (spec.residential) {
    const n = bayCount(L, spec.bay);
    for (const e of entranceBays(n, facadeEntrances(b))) {
      const x = -L / 2 + ((e + 0.5) * L) / n;
      box(x - 1.3, -W / 2 - 1.4, x + 1.3, -W / 2, 0x4e4c48);
    }
  }

  if (spec.roof === 'hip' || spec.roof === 'gable') {
    const alongX = L >= W;
    const A = (alongX ? L : W) / 2;
    const B = (alongX ? W : L) / 2;
    const P = (a: number, c: number): [number, number] => (alongX ? [a, c] : [-c, a]);
    const r = spec.roof === 'hip' ? Math.max(0, A - B) : A;
    poly([P(-A, -B), P(A, -B), P(r, 0), P(-r, 0)], shade(roof, -0.2));
    poly([P(A, B), P(-A, B), P(-r, 0), P(r, 0)], shade(roof, 0.08));
    if (spec.roof === 'hip') {
      poly([P(A, -B), P(A, B), P(r, 0)], shade(roof, -0.08));
      poly([P(-A, B), P(-A, -B), P(-r, 0)], shade(roof, -0.02));
    }
    const ridge = [at(...P(-r, 0)), at(...P(r, 0))];
    g.moveTo(ridge[0].x, ridge[0].y).lineTo(ridge[1].x, ridge[1].y).stroke({ width: 1, color: shade(roof, -0.45), pixelLine: true });
    g.poly(flat(outer)).stroke({ width: Math.min(0.4, W * 0.05), color: 0x5a3a30 });
    g.poly(flat(outer)).stroke(outline);
    const count = Math.max(1, Math.min(24, Math.round((A * 2) / 12)));
    const span = Math.max(r, A * 0.55);
    if (!['depot', 'warehouse', 'workshop', 'station', 'palace', 'palace-empire'].includes(style)) {
      for (let i = 0; i < count; i++) {
        const a = -span + ((i + 0.5) * span * 2) / count;
        const c = (i % 2 === 0 ? 1 : -1) * B * 0.3;
        poly([P(a - 0.55, c - 0.35), P(a + 0.55, c - 0.35), P(a + 0.55, c + 0.35), P(a - 0.55, c + 0.35)], 0x54453e);
      }
    }
    return;
  }

  if (spec.roof === 'arch') {
    const alongX = L >= W;
    const A = (alongX ? L : W) / 2;
    const B = (alongX ? W : L) / 2;
    const P = (a: number, c: number): [number, number] => (alongX ? [a, c] : [-c, a]);
    const tones = [-0.3, -0.18, -0.05, 0.12, 0.2, 0.08, -0.06];
    tones.forEach((k, i) => {
      const c0 = -B + (2 * B * i) / tones.length;
      const c1 = -B + (2 * B * (i + 1)) / tones.length;
      poly([P(-A, c0), P(A, c0), P(A, c1), P(-A, c1)], shade(roof, k));
    });
    g.poly(flat(outer)).stroke(outline);
    return;
  }

  if (spec.roof === 'canopy') {
    g.poly(flat(outer)).fill(roof).stroke(outline);
    box(-L / 2, -W / 2, L / 2, -W / 2 + W * 0.18, wall);
    return;
  }

  // плоская кровля: парапет цвета стен, кровля и надстройки
  g.poly(flat(outer)).fill(shade(wall, 0.08)).stroke(outline);
  const rim = Math.min(0.55, W * 0.08, L * 0.08);
  box(-L / 2 + rim, -W / 2 + rim, L / 2 - rim, W / 2 - rim, roof);
  if (L < 5 || W < 4) return;
  const count = Math.max(1, Math.min(30, spec.residential ? facadeEntrances(b) : Math.round(L / 30)));
  const lift = spec.residential && b.floors >= 6;
  for (let i = 0; i < count; i++) {
    const x = -L / 2 + ((i + 0.5) * L) / count;
    const bw = Math.min(lift ? 4.5 : 2.4, (L / count) * 0.45) / 2;
    const bd = Math.min(lift ? 5 : 2.4, W * 0.5) / 2;
    box(x - bw + 0.8, -bd + 1, x + bw + 0.8, bd + 1, shade(roof, -0.4));
    box(x - bw, -bd, x + bw, bd, shade(roof, 0.25));
    for (const dx of [-0.32, 0.3]) {
      const vx = x + (dx * L) / count;
      const vy = (i % 2 === 0 ? 1 : -1) * W * 0.2;
      box(vx - 0.45, vy - 0.45, vx + 0.45, vy + 0.45, shade(roof, -0.3));
    }
  }
}
