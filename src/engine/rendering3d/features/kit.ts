/**
 * Инструменты построения объектов окружения: «перо» с локальной системой координат поверх MeshBuilder
 * (метры, Z вверх). Не зависит от WebGL — геометрия проверяется тестами.
 */
import { offsetPolyline, dedupePoints } from '@/engine/geometry/polyline';
import type { Vec2 } from '@/types/project';
import { MeshBuilder, type MaterialKey, type P3 } from '../facade/MeshBuilder';

export interface TreeInstance { species: string; x: number; y: number; z: number; height: number; crown: number; rot: number; tone: number }

/** Надпись на плоскости: центр, поворот (радианы; 0 — смотрит в −Y), размеры в метрах и цвета. */
export interface SignSpec { text: string; pos: P3; angle: number; w: number; h: number; color: string; bg: string | null; ring?: { r: number; h: number }; image?: string; fit?: [number, number, number]; cover?: boolean; light?: string; lightColor?: string; dim?: boolean }

/** Результат построения объекта: треугольники, тонкие провода (пары точек), места деревьев и надписи. */
/** Источник света для ночи: позиция, цвет, радиус пятна на земле. */
export interface LightSpec { /** Нет светового пятна на земле (только блик). */ air?: boolean; /** Нет блика, только пятно на земле. */ halo?: boolean; /** Нет пятна на земле. */ pool?: boolean; /** Высота пятна над землёй (по умолчанию 0.09): на мосту поднимается вместе с предметом. */ pz?: number; x: number; y: number; z: number; color: number; r: number; k?: number }
export interface FeatureScene { mesh: MeshBuilder; wires: number[]; trees: TreeInstance[]; signs: SignSpec[]; lights: LightSpec[] }

export const newScene = (): FeatureScene => ({ mesh: new MeshBuilder(), wires: [], trees: [], signs: [], lights: [] });

export class Pen {
  private readonly c: number;
  private readonly s: number;

  constructor(readonly scene: FeatureScene, private readonly ox = 0, private readonly oy = 0, private readonly oz = 0, private readonly angle = 0) {
    this.c = Math.cos(angle);
    this.s = Math.sin(angle);
  }

  /** Дочернее перо: сдвиг и поворот (градусы) в координатах текущего. */
  at(x: number, y: number, deg = 0, z = 0): Pen {
    const [wx, wy, wz] = this.p([x, y, z]);
    return new Pen(this.scene, wx, wy, wz, this.angle + (deg * Math.PI) / 180);
  }

  p(v: P3): P3 {
    return [this.ox + v[0] * this.c - v[1] * this.s, this.oy + v[0] * this.s + v[1] * this.c, this.oz + v[2]];
  }

  /** Целый сдвиг UV: картинка та же, но ночные «окна» на таких деталях не загораются. */
  uvShift = 0;
  tri(a: P3, b: P3, c: P3, color: number, k: MaterialKey = 'solid', ua?: [number, number], ub?: [number, number], uc?: [number, number]): void {
    this.scene.mesh.tri(k, this.p(a), this.p(b), this.p(c), color, ua, ub, uc);
  }

  /** Треугольник с плоской проекцией текстуры сверху: tile — размер плитки текстуры в метрах. */
  flat(a: P3, b: P3, c: P3, color: number, k: MaterialKey, tile: number): void {
    const A = this.p(a); const B = this.p(b); const C = this.p(c);
    this.scene.mesh.tri(k, A, B, C, color, [A[0] / tile, A[1] / tile], [B[0] / tile, B[1] / tile], [C[0] / tile, C[1] / tile]);
  }

  gradient(a: P3, b: P3, c: P3, ca: number, cb: number, cc: number, k: MaterialKey, tile = 1): void {
    const A = this.p(a); const B = this.p(b); const C = this.p(c);
    this.scene.mesh.triGradient(k, A, B, C, ca, cb, cc, [A[0] / tile, A[1] / tile], [B[0] / tile, B[1] / tile], [C[0] / tile, C[1] / tile]);
  }

  quad(a: P3, b: P3, c: P3, d: P3, color: number, k: MaterialKey = 'solid', uv = { u0: 0, v0: 0, u1: 1, v1: 1 }): void {
    this.scene.mesh.quad(k, this.p(a), this.p(b), this.p(c), this.p(d), color, this.uvShift ? { u0: uv.u0 + this.uvShift, v0: uv.v0, u1: uv.u1 + this.uvShift, v1: uv.v1 } : uv);
  }

  /** Параллелепипед: центр основания (cx, cy, z), размеры lx × ly × h. */
  box(cx: number, cy: number, z: number, lx: number, ly: number, h: number, color: number, k: MaterialKey = 'solid', tile = 0, bottom = false): void {
    const x0 = cx - lx / 2; const x1 = cx + lx / 2; const y0 = cy - ly / 2; const y1 = cy + ly / 2; const z1 = z + h;
    const uv = (w: number, hh: number): { u0: number; v0: number; u1: number; v1: number } =>
      (tile > 0 ? { u0: 0, v0: 0, u1: w / tile, v1: hh / tile } : { u0: 0, v0: 0, u1: 1, v1: 1 });
    this.quad([x0, y0, z], [x1, y0, z], [x1, y0, z1], [x0, y0, z1], color, k, uv(lx, h));
    this.quad([x1, y1, z], [x0, y1, z], [x0, y1, z1], [x1, y1, z1], color, k, uv(lx, h));
    this.quad([x1, y0, z], [x1, y1, z], [x1, y1, z1], [x1, y0, z1], color, k, uv(ly, h));
    this.quad([x0, y1, z], [x0, y0, z], [x0, y0, z1], [x0, y1, z1], color, k, uv(ly, h));
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, k, uv(lx, ly));
    if (bottom) this.quad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z], color, k, uv(lx, ly));
  }

  /** Труба (или усечённый конус) между двумя точками. */
  tube(a: P3, b: P3, r0: number, r1: number, color: number, sides = 8, caps = false, k: MaterialKey = 'solid'): void {
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    const d: P3 = [dx / len, dy / len, dz / len];
    const ref: P3 = Math.abs(d[2]) < 0.99 ? [0, 0, 1] : [1, 0, 0];
    const u = norm(cross(ref, d));
    const v = cross(d, u);
    const ring = (c: P3, r: number, i: number): P3 => {
      const t = (i / sides) * Math.PI * 2;
      const cs = Math.cos(t) * r; const sn = Math.sin(t) * r;
      return [c[0] + u[0] * cs + v[0] * sn, c[1] + u[1] * cs + v[1] * sn, c[2] + u[2] * cs + v[2] * sn];
    };
    for (let i = 0; i < sides; i++) {
      this.quad(ring(a, r0, i), ring(a, r0, i + 1), ring(b, r1, i + 1), ring(b, r1, i), color, k);
      if (caps) {
        if (r1 > 0) this.tri(b, ring(b, r1, i), ring(b, r1, i + 1), color, k);
        if (r0 > 0) this.tri(a, ring(a, r0, i + 1), ring(a, r0, i), color, k);
      }
    }
  }

  /** Тонкий стержень решётки (трёхгранный — шесть треугольников). */
  beam(a: P3, b: P3, thickness: number, color: number): void {
    this.tube(a, b, thickness / 2, thickness / 2, color, 3);
  }

  cylinder(cx: number, cy: number, z: number, r: number, h: number, color: number, sides = 12, caps = true): void {
    this.tube([cx, cy, z], [cx, cy, z + h], r, r, color, sides, caps);
  }

  cone(cx: number, cy: number, z: number, r: number, h: number, color: number, sides = 12): void {
    this.tube([cx, cy, z], [cx, cy, z + h], r, 0.001, color, sides, false);
  }

  disc(cx: number, cy: number, z: number, r: number, color: number, sides = 20, k: MaterialKey = 'solid', tile = 1): void {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2; const a1 = ((i + 1) / sides) * Math.PI * 2;
      this.flat([cx, cy, z], [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z], color, k, tile);
    }
  }

  /** Провод от a до b с провисом sag (м); рисуется тонкой линией. */
  wire(a: P3, b: P3, sag = 0, segments = 12): void {
    const n = sag > 0 ? segments : 1;
    const at = (t: number): P3 => this.p([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - 4 * sag * t * (1 - t)]);
    for (let i = 0; i < n; i++) this.scene.wires.push(...at(i / n), ...at((i + 1) / n));
  }

  /** Надпись: центр (cx, cy, cz), ширина и высота таблички; смотрит в −Y пера. bg === null — только буквы. */
  sign(cx: number, cy: number, cz: number, w: number, h: number, text: string, color = '#ffffff', bg: string | null = null): void {
    if (!text || w <= 0 || h <= 0) return;
    this.scene.signs.push({ text, pos: this.p([cx, cy, cz]), angle: this.angle, w, h, color, bg });
  }

  /** Картинка на плоскости (рекламный щит): turn = Math.PI разворачивает её на тыльную сторону. */
  image(cx: number, cy: number, cz: number, w: number, h: number, image: string, turn = 0, fit?: [number, number, number], cover = false): void {
    this.scene.signs.push({ text: '', pos: this.p([cx, cy, cz]), angle: this.angle + turn, w, h, color: '#fff', bg: '#fff', image, fit, cover });
  }

  /** Мягкая тень-пятно под предметом. */
  /** Ночной источник света (фонарь): даёт ореол и световое пятно на земле. */
  light(x: number, y: number, z: number, color: number, r: number, extra: { halo?: boolean; pool?: boolean; air?: boolean } = {}): void {
    const [wx, wy, wz] = this.p([x, y, z]);
    this.scene.lights.push({ x: wx, y: wy, z: wz, color, r, ...extra });
  }

  shadow(cx: number, cy: number, rx: number, ry: number, z = 0.065): void {
    const sides = 14;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2; const a1 = ((i + 1) / sides) * Math.PI * 2;
      this.tri([cx, cy, z], [cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry, z], [cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry, z], 0x000000, 'shadow');
    }
  }
}

export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function norm(a: P3): P3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Детерминированный генератор случайных чисел 0..1. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- кольца и полосы ----------

export function signedArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]; const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Контур против часовой стрелки без повторов. */
export function ccwRing(pts: Vec2[]): Vec2[] {
  const p = dedupePoints(pts, 1e-4);
  if (p.length > 1 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) < 1e-4) p.pop();
  return signedArea(p) < 0 ? p.reverse() : p;
}

/** Контур, расширенный наружу на d метров (d < 0 — внутрь). Вход — против часовой стрелки; число точек сохраняется. */
export const grow = (ccw: Vec2[], d: number): Vec2[] => offsetPolyline(ccw, -d, true, 2.5);

/** Треугольники многоугольника (ушная триангуляция) в виде троек индексов. */
export type Triangulate = (pts: Vec2[]) => number[][];

export function earClip(input: Vec2[]): number[][] {
  const n = input.length;
  if (n < 3) return [];
  const idx = [...input.keys()];
  if (signedArea(input) < 0) idx.reverse();
  const area = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean => area(a, b, p) > 1e-12 && area(b, c, p) > 1e-12 && area(c, a, p) > 1e-12;
  const out: number[][] = [];
  let guard = 0;
  let i = 0;
  while (idx.length > 3 && guard < idx.length * 2) {
    const m = idx.length;
    const ia = idx[(i + m - 1) % m]; const ib = idx[i % m]; const ic = idx[(i + 1) % m];
    const a = input[ia]; const b = input[ib]; const c = input[ic];
    if (area(a, b, c) > 1e-12 && !idx.some((j) => j !== ia && j !== ib && j !== ic && inside(input[j], a, b, c))) {
      out.push([ia, ib, ic]);
      idx.splice(i % m, 1);
      guard = 0;
    } else {
      i++;
      guard++;
    }
  }
  // остаток (в том числе у самопересекающихся контуров) закрывается веером, чтобы не оставалось дыры
  for (let k = 1; k + 1 < idx.length; k++) out.push([idx[0], idx[k], idx[k + 1]]);
  return out;
}

/** Ровная заливка многоугольника на высоте z. */
export function fillPolygon(pen: Pen, pts: Vec2[], z: number, color: number, k: MaterialKey = 'solid', tile = 1): void {
  for (const [a, b, c] of earClip(pts)) {
    pen.flat([pts[a].x, pts[a].y, z], [pts[b].x, pts[b].y, z], [pts[c].x, pts[c].y, z], color, k, tile);
  }
}

/** Лента между двумя контурами с равным числом точек (берег, откос, уступ); inner — против часовой. */
export function ringBand(pen: Pen, outer: Vec2[], inner: Vec2[], zOuter: number, zInner: number, cOuter: number, cInner: number, k: MaterialKey, tile = 1): void {
  const n = Math.min(outer.length, inner.length);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const o0: P3 = [outer[i].x, outer[i].y, zOuter]; const o1: P3 = [outer[j].x, outer[j].y, zOuter];
    const i0: P3 = [inner[i].x, inner[i].y, zInner]; const i1: P3 = [inner[j].x, inner[j].y, zInner];
    pen.gradient(o0, o1, i1, cOuter, cOuter, cInner, k, tile);
    pen.gradient(o0, i1, i0, cOuter, cInner, cInner, k, tile);
  }
}

/** Лента постоянной ширины вдоль линии с цветом, меняющимся поперёк (stops: смещение в долях полуширины −1…1). */
export function ribbon(pen: Pen, pts: Vec2[], halfWidth: number, z: number, stops: Array<[number, number]>, k: MaterialKey = 'solid', tile = 1): void {
  const line = dedupePoints(pts, 1e-4);
  if (line.length < 2 || halfWidth <= 0) return;
  const lanes = stops.map(([at]) => offsetPolyline(line, at * halfWidth, false, 2));
  for (let s = 0; s + 1 < stops.length; s++) {
    const a = lanes[s]; const b = lanes[s + 1];
    const ca = stops[s][1]; const cb = stops[s + 1][1];
    for (let i = 0; i + 1 < line.length; i++) {
      pen.gradient([a[i].x, a[i].y, z], [a[i + 1].x, a[i + 1].y, z], [b[i + 1].x, b[i + 1].y, z], ca, ca, cb, k, tile);
      pen.gradient([a[i].x, a[i].y, z], [b[i + 1].x, b[i + 1].y, z], [b[i].x, b[i].y, z], ca, cb, cb, k, tile);
    }
  }
}
