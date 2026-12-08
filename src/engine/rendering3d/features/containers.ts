/** Морские контейнеры: ряды и ярусы по размеру площадки, гофра, угловые стойки, двери с запорными штангами. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { rng, type Pen } from './kit';

const PAINT = [0x9c3b2e, 0x2f5578, 0x3f6b4a, 0xb96a28, 0x7b7f82, 0xd8d6cf, 0x6d2f35];
const W = 2.44; const H = 2.59; const DARK = 0x33373a; const ROD = 0xb8bcbd;

function unit(p: Pen, x: number, y: number, z: number, len: number, c: number, kind: string): void {
  if (kind === 'tank') {
    // танк-контейнер: цистерна в стальной раме
    p.tube([x - len / 2 + 0.3, y, z + H / 2], [x + len / 2 - 0.3, y, z + H / 2], 1.1, 1.1, 0xc9cccc, 18, true, 'metal');
    for (const dz of [0.08, H - 0.08]) for (const s of [-1, 1]) p.box(x, y + s * (W / 2 - 0.08), z + dz - 0.08, len, 0.16, 0.16, c, 'metal', 1);
  } else {
    p.box(x, y, z, len, W - 0.1, H, c, 'metal', 1.5);
    // гофрированные стенки
    for (let u = -len / 2 + 0.4; u < len / 2 - 0.3; u += 0.55) for (const s of [-1, 1]) p.box(x + u, y + s * (W / 2 - 0.04), z + 0.15, 0.24, 0.05, H - 0.3, shade(c, -0.12), 'metal', 1);
    // двери на торце: четыре штанги и стык створок
    const end = x + len / 2 + 0.03;
    p.box(end, y, z + 0.1, 0.03, 0.05, H - 0.2, DARK);
    for (const d of [-0.85, -0.35, 0.35, 0.85]) {
      p.beam([end, y + d, z + 0.1], [end, y + d, z + H - 0.1], 0.05, ROD);
      p.beam([end + 0.03, y + d, z + 1.1], [end + 0.03, y + d + 0.3, z + 1.1], 0.04, ROD);
    }
    if (kind === 'reefer') {
      // холодильный агрегат на другом торце
      p.box(x - len / 2 - 0.12, y, z + 0.25, 0.24, W - 0.4, H - 0.5, 0xdfe1e0, 'metal', 1);
      for (const d of [-0.5, 0.5]) p.tube([x - len / 2 - 0.24, y + d, z + H - 0.8], [x - len / 2 - 0.3, y + d, z + H - 0.8], 0.4, 0.4, DARK, 12, true, 'metal');
    }
  }
  // угловые стойки и фитинги
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    p.box(x + sx * (len / 2 - 0.08), y + sy * (W / 2 - 0.08), z, 0.17, 0.17, H, shade(c, -0.25), 'metal', 1);
    for (const dz of [0, H - 0.12]) p.box(x + sx * (len / 2 - 0.08), y + sy * (W / 2 - 0.08), z + dz, 0.2, 0.2, 0.12, DARK);
  }
}

export function containers(p: Pen, o: FeatureObject): void {
  const r = rng(o.seed);
  const kind = o.variant;
  const len = kind === 'c20' || kind === 'tank' ? 6.06 : 12.19;
  const nx = Math.max(1, Math.floor((o.length + 0.4) / (len + 0.4)));
  const ny = Math.max(1, Math.floor((o.width + 0.3) / (W + 0.3)));
  const tiers = Math.max(1, Math.round(o.tiers));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i - (nx - 1) / 2) * (len + 0.4);
    const y = (j - (ny - 1) / 2) * (W + 0.3);
    // «разная высота стопок» — как на настоящем терминале
    const n = kind === 'mix' ? 1 + Math.floor(r() * tiers) : tiers;
    for (let k = 0; k < n; k++) {
      const paint = PAINT[Math.floor(r() * PAINT.length)];
      unit(p, x, y, k * H, len, o.color ? hexColor(o.color) : kind === 'reefer' ? 0xe3e4df : paint, kind);
    }
    p.shadow(x, y, len / 2, W / 2, 0.05);
  }
}
