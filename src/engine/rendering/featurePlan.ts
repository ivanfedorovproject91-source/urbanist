/**
 * План объекта сверху для 2D: треугольники той же геометрии, что и в 3D, проецируются на землю
 * и рисуются снизу вверх. Поэтому оба вида всегда совпадают. Не зависит от Pixi.
 */
import type { FeatureScene } from '@/engine/rendering3d/features/kit';
import type { MaterialKey } from '@/engine/rendering3d/facade/MeshBuilder';

export interface PlanTriangle { pts: [number, number, number, number, number, number]; color: number; alpha: number; z: number }

/** Средняя яркость фактур: цвет вершины в 3D умножается на текстуру. */
const TEXTURE_TONE: Partial<Record<MaterialKey, number>> = {
  sand: 0.95, soil: 0.9, grass: 0.9, meadow: 0.9, wheat: 0.9, plowed: 0.86, beds: 0.9, asphalt: 0.9, tile: 0.92, gravel: 0.9, concrete: 0.93,
  brick: 0.9, metal: 0.92, cobble: 0.86, rust: 0.82, roofSheet: 0.9, panel: 0.94, plaster: 0.95,
};

const varied = (col: number[], i: number): boolean => [3, 6].some((v) => Math.abs(col[i + v] - col[i]) + Math.abs(col[i + v + 1] - col[i + 1]) + Math.abs(col[i + v + 2] - col[i + 2]) > 1e-6);

/** Начало пары «градиентных» треугольников одного четырёхугольника или null для одноцветного треугольника. */
function gradientPair(col: number[], i: number): number | null {
  if (!varied(col, i)) return null;
  const first = i - (i % 18);
  return first + 18 <= col.length && varied(col, first) && varied(col, first + 9) ? first : null;
}

const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

export function planTriangles(scene: FeatureScene, maxTriangles = 14000): PlanTriangle[] {
  const out: Array<PlanTriangle & { size: number }> = [];
  for (const [key, b] of scene.mesh.buckets) {
    if (key === 'chainlink') continue;
    const tone = TEXTURE_TONE[key] ?? 1;
    for (let i = 0; i < b.pos.length; i += 9) {
      const p = b.pos;
      const nz = Math.abs(b.nor[i + 2]);
      if (nz < 0.12) continue; // отвесные грани сверху не видны
      const size = Math.abs((p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 4] - p[i + 1]) * (p[i + 6] - p[i])) / 2;
      if (size < 0.0004) continue;
      const light = tone * (0.8 + 0.2 * nz);
      // плавный переход цвета задаётся парой треугольников: на плане обе половины красятся их общим средним,
      // иначе на воде и откосах видны «зубцы»
      const pair = gradientPair(b.col, i);
      let color = 0;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let v = 0; v < (pair === null ? 9 : 18); v += 3) sum += b.col[(pair ?? i) + v + c];
        const mean = sum / (pair === null ? 3 : 6);
        color = (color << 8) | Math.round(Math.min(1, toSrgb(mean) * light) * 255);
      }
      out.push({
        pts: [p[i], p[i + 1], p[i + 3], p[i + 4], p[i + 6], p[i + 7]],
        color: key === 'shadow' ? 0 : color, alpha: key === 'shadow' ? 0.18 : 1,
        z: (p[i + 2] + p[i + 5] + p[i + 8]) / 3, size,
      });
    }
  }
  // у решётчатых конструкций тысячи крошечных граней: оставляются самые крупные
  const kept = out.length > maxTriangles ? [...out].sort((a, b) => b.size - a.size).slice(0, maxTriangles) : out;
  return kept.sort((a, b) => a.z - b.z);
}
