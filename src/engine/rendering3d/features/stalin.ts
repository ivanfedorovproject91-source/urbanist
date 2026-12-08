/** Сталинские высотки: ярусы с окнами, пилястрами, карнизами и башенками, шпиль со звездой. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { face, panel, SIDES, slab } from './arch';
import type { Pen } from './kit';

const GOLD = 0xd2a640; const GLASS = 0x34444f; const ROOF = 0x7a4a3a;

function pinnacle(p: Pen, x: number, y: number, z: number, h: number, c: number): void {
  p.box(x, y, z, h * 0.28, h * 0.28, h * 0.35, c, 'concrete', 2);
  p.tube([x, y, z + h * 0.35], [x, y, z + h], h * 0.13, 0.05, shade(c, -0.1), 8, true);
}

/** Один ярус: объём, окна с переплётами, пилястры, двойной карниз, башенки по углам. */
function tier(p: Pen, x: number, z: number, L: number, W: number, h: number, c: number): void {
  const q0 = p.at(x, 0);
  q0.box(0, 0, z, L, W, h, c, 'concrete', 3);
  const floors = Math.max(1, Math.round(h / 3.8)); const fh = h / floors;
  for (const side of SIDES) {
    const { q, len } = face(q0, side, L, W);
    const n = Math.max(2, Math.round(len / 3.4)); const s = len / n;
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + s * (i + 0.5);
      for (let k = 0; k < floors; k++) {
        const a = z + k * fh + fh * 0.22; const b = a + fh * 0.58;
        panel(q, u - s * 0.24, u + s * 0.24, a, b, 0.04, GLASS);
        panel(q, u - 0.05, u + 0.05, a, b, 0.07, 0xe8e0cc);
        slab(q, u - s * 0.3, u + s * 0.3, a - 0.18, a, 0.2, shade(c, 0.12));
      }
      if (i % 2 === 0) slab(q, u - s * 0.5 - 0.2, u - s * 0.5 + 0.2, z, z + h, 0.35, shade(c, 0.08));
    }
    slab(q, -len / 2 - 0.4, len / 2 + 0.4, z + h - 0.9, z + h - 0.5, 0.5, shade(c, 0.15));
    slab(q, -len / 2 - 0.8, len / 2 + 0.8, z + h - 0.2, z + h + 0.3, 0.9, shade(c, 0.2));
  }
  const t = Math.min(10, Math.max(3, h * 0.18));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) pinnacle(q0, sx * (L / 2 - 1), sy * (W / 2 - 1), z + h, t, shade(c, 0.1));
}

export function stalinTower(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const mgu = o.variant === 'mgu'; const mid = o.variant === 'mid';
  const c = o.color ? hexColor(o.color) : mid ? 0xbfb6a4 : mgu ? 0xd8c7a0 : 0xcdbb9a;
  // гранитный цоколь и парадный портик с колоннами
  p.box(0, 0, 0, L, W * 0.7, 4, 0x7b5d52, 'concrete', 3);
  for (let i = -3; i <= 3; i++) p.tube([i * L * 0.028, -W * 0.42, 0], [i * L * 0.028, -W * 0.42, H * 0.055], 0.8, 0.7, 0xe4dac2, 14, true);
  p.box(0, -W * 0.39, H * 0.055, L * 0.2, W * 0.1, 2, shade(c, 0.15), 'concrete', 2);
  // боковые крылья
  const wing = mgu ? 0.2 : mid ? 0.24 : 0.28;
  for (const s of [-1, 1]) {
    tier(p, s * L * 0.33, 4, L * 0.32, W * 0.5, H * wing, c);
    if (mgu) {
      const x = s * L * 0.42;
      tier(p, x, 4 + H * wing, L * 0.1, W * 0.4, H * 0.14, c);
      pinnacle(p, x, 0, 4 + H * (wing + 0.14), H * 0.13, c);
    }
  }
  // центральная башня ступенями
  tier(p, 0, 4, L * 0.36, W * 0.66, H * 0.36, c);
  tier(p, 0, 4 + H * 0.36, L * 0.24, W * 0.46, H * 0.22, c);
  tier(p, 0, 4 + H * 0.58, L * 0.15, W * 0.3, H * 0.12, c);
  const top = 4 + H * 0.7;
  const rad = Math.min(L * 0.06, W * 0.12);
  p.tube([0, 0, top], [0, 0, top + H * 0.07], rad, rad * 0.8, shade(c, 0.1), 8, true);
  p.tube([0, 0, top + H * 0.07], [0, 0, top + H * 0.17], rad * 0.75, rad * 0.2, mid ? ROOF : shade(c, -0.05), 8, true);
  const z = top + H * 0.17; const end = top + H * 0.3;
  p.tube([0, 0, z], [0, 0, end], rad * 0.18, 0.15, mid ? ROOF : GOLD, 10, true, 'metal');
  if (!mid) {
    // звезда в венке
    const R = H * 0.018;
    const pt = (i: number): [number, number, number] => {
      const a = Math.PI / 2 + (i * Math.PI * 4) / 5;
      return [Math.cos(a) * R, 0, end + R + Math.sin(a) * R];
    };
    for (let i = 0; i < 5; i++) p.beam(pt(i), pt(i + 1), R * 0.18, GOLD);
  }
  p.shadow(0, 0, L / 2, W / 2, 0.055);
}
