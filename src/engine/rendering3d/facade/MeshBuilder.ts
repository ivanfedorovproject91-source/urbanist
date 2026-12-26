/** Накопитель треугольников по материалам. Не зависит от WebGL и canvas (проверяется тестами). */

export type MaterialKey = 'brick' | 'panel' | 'plaster' | 'block' | 'metal' | 'roofSheet' | 'roofFlat' | 'atlas' | 'solid' | 'shadow'
  // поверхности объектов окружения
  | 'water' | 'sand' | 'soil' | 'grass' | 'meadow' | 'wheat' | 'plowed' | 'beds' | 'asphalt' | 'tile' | 'gravel' | 'concrete' | 'chainlink' | 'cobble' | 'rust' | 'paint' | 'decal';

export type P3 = [number, number, number];

export interface Bucket { pos: number[]; nor: number[]; uv: number[]; col: number[] }

/** Область атласа в долях (u0, v0 — левый нижний угол). */
export interface UvRect { u0: number; v0: number; u1: number; v1: number }

export class MeshBuilder {
  readonly buckets = new Map<MaterialKey, Bucket>();

  private bucket(k: MaterialKey): Bucket {
    let b = this.buckets.get(k);
    if (!b) { b = { pos: [], nor: [], uv: [], col: [] }; this.buckets.set(k, b); }
    return b;
  }

  /** Треугольник; обход против часовой стрелки, если смотреть снаружи. Цвет — sRGB 0xRRGGBB. */
  tri(k: MaterialKey, a: P3, b: P3, c: P3, color: number, ua: [number, number] = [0, 0], ub: [number, number] = [0, 0], uc: [number, number] = [0, 0]): void {
    const t = this.bucket(k);
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
    const vx = c[0] - a[0]; const vy = c[1] - a[1]; const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy; let ny = uz * vx - ux * vz; let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    const r = srgbToLinear(((color >> 16) & 255) / 255);
    const g = srgbToLinear(((color >> 8) & 255) / 255);
    const bl = srgbToLinear((color & 255) / 255);
    t.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { t.nor.push(nx, ny, nz); t.col.push(r, g, bl); }
    t.uv.push(...ua, ...ub, ...uc);
  }

  /** Треугольник со своим цветом в каждой вершине (плавные переходы: глубина воды, откосы). */
  triGradient(k: MaterialKey, a: P3, b: P3, c: P3, ca: number, cb: number, cc: number, ua: [number, number] = [0, 0], ub: [number, number] = [0, 0], uc: [number, number] = [0, 0]): void {
    const before = this.buckets.get(k)?.col.length ?? 0;
    this.tri(k, a, b, c, ca, ua, ub, uc);
    const col = this.buckets.get(k)!.col;
    if (col.length === before) return; // вырожденный треугольник пропущен
    [ca, cb, cc].forEach((color, i) => {
      col[before + i * 3] = srgbToLinear(((color >> 16) & 255) / 255);
      col[before + i * 3 + 1] = srgbToLinear(((color >> 8) & 255) / 255);
      col[before + i * 3 + 2] = srgbToLinear((color & 255) / 255);
    });
  }

  /** Четырёхугольник a→b→c→d (против часовой снаружи); uv — прямоугольник: a — левый нижний. */
  quad(k: MaterialKey, a: P3, b: P3, c: P3, d: P3, color: number, uv: UvRect = { u0: 0, v0: 0, u1: 1, v1: 1 }): void {
    this.tri(k, a, b, c, color, [uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1]);
    this.tri(k, a, c, d, color, [uv.u0, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]);
  }

  /** Параллелепипед по осям здания (без нижней грани). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number, k: MaterialKey = 'solid'): void {
    this.quad(k, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color);
    this.quad(k, [x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], color);
    this.quad(k, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color);
    this.quad(k, [x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], color);
    this.quad(k, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color);
  }

  get vertexCount(): number {
    let n = 0;
    for (const b of this.buckets.values()) n += b.pos.length / 3;
    return n;
  }
}

export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Осветление (k > 0) или затемнение (k < 0) цвета. */
export function shade(color: number, k: number): number {
  const f = (v: number): number => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return (f((color >> 16) & 255) << 16) | (f((color >> 8) & 255) << 8) | f(color & 255);
}

export const hexColor = (s: string): number => parseInt(s.slice(1), 16);
