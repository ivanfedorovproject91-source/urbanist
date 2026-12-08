/** Военные объекты: ворота КПП, казарма, арочный ангар, палатка, армейский грузовик. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { face, panel, SIDES, slab } from './arch';
import type { Pen } from './kit';

const OLIVE = 0x56603f; const RED = 0xb02f27; const GLASS = 0x2f3d45; const DARK = 0x24272a;

function both(p: Pen, a: P3, b: P3, c: P3, d: P3, color: number): void {
  p.quad(a, b, c, d, color, 'metal', { u0: 0, v0: 0, u1: 2, v1: 2 });
  p.quad(d, c, b, a, shade(color, -0.25), 'metal', { u0: 0, v0: 0, u1: 2, v1: 2 });
}

function star(p: Pen, x: number, y: number, z: number, R: number): void {
  const pt = (i: number): P3 => {
    const a = Math.PI / 2 + (i * Math.PI * 4) / 5;
    return [x + Math.cos(a) * R, y, z + Math.sin(a) * R];
  };
  for (let i = 0; i < 5; i++) p.beam(pt(i), pt(i + 1), R * 0.22, RED);
}

export function military(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const v = o.variant;
  const c = o.color ? hexColor(o.color) : v === 'barracks' ? 0xc9bd98 : OLIVE;
  if (v === 'gate') {
    // распашные ворота со звёздами между кирпичными пилонами
    for (const s of [-1, 1]) {
      p.box((s * L) / 2, 0, 0, 0.9, 0.9, 3.4, 0x96503d, 'brick', 1);
      p.box((s * L) / 2, 0, 3.4, 1.1, 1.1, 0.2, 0xaaa79e, 'concrete', 1);
      const x = s * (L / 4 - 0.2);
      p.box(x, 0, 0.2, L / 2 - 0.6, 0.12, 2.4, c, 'metal', 1);
      star(p, x, -0.12, 1.5, 0.65);
    }
  } else if (v === 'barracks') {
    const H = 7;
    p.box(0, 0, 0, L, W, H, c, 'panel', 3);
    for (const side of SIDES) {
      const { q, len } = face(p, side, L, W);
      slab(q, -len / 2, len / 2, 0, 0.8, 0.1, 0x77726a);
      slab(q, -len / 2, len / 2, H - 0.3, H, 0.3, 0xe6e0cc);
      const n = Math.max(2, Math.round(len / 3));
      for (let i = 0; i < n; i++) for (const z of [1.4, 4.6]) {
        const u = -len / 2 + (len / n) * (i + 0.5);
        panel(q, u - 0.7, u + 0.7, z - 0.1, z + 1.7, 0.03, 0xe6e0cc);
        panel(q, u - 0.6, u + 0.6, z, z + 1.6, 0.05, GLASS);
        panel(q, u - 0.04, u + 0.04, z, z + 1.6, 0.07, 0xe6e0cc);
      }
    }
    for (const s of [-1, 1]) both(p, [-L / 2, s * (W / 2 + 0.4), H], [L / 2, s * (W / 2 + 0.4), H], [L / 2, 0, H + 2.6], [-L / 2, 0, H + 2.6], 0x6d7478);
    for (const s of [-1, 1]) both(p, [(s * L) / 2, -W / 2, H], [(s * L) / 2, W / 2, H], [(s * L) / 2, 0, H + 2.6], [(s * L) / 2, 0, H + 2.6], c);
    p.box(0, -W / 2 - 0.1, 0, 1.8, 0.2, 2.6, 0x5b3a26);
    p.box(0, -W / 2 - 0.8, 2.8, 3, 1.6, 0.18, 0x77726a);
    star(p, 0, -W / 2 - 0.2, 4, 0.6);
  } else if (v === 'hangar' || v === 'tent') {
    const rise = v === 'tent' ? 2.4 : W * 0.4;
    const seg = v === 'tent' ? 2 : 12;
    const pt = (x: number, k: number): P3 => {
      const a = (k * Math.PI) / seg;
      return [x, -Math.cos(a) * (W / 2), (v === 'tent' ? 1.2 : 0) + Math.sin(a) * rise];
    };
    for (let k = 0; k < seg; k++) both(p, pt(-L / 2, k), pt(L / 2, k), pt(L / 2, k + 1), pt(-L / 2, k + 1), shade(c, k % 2 ? -0.06 : 0));
    // рёбра жёсткости и торцы
    for (let x = -L / 2; x <= L / 2 + 0.01; x += L / Math.max(2, Math.round(L / 3))) for (let k = 0; k < seg; k++) p.beam(pt(x, k), pt(x, k + 1), 0.12, shade(c, -0.25));
    for (const x of [-L / 2, L / 2]) {
      for (let k = 0; k < seg; k++) both(p, [x, 0, 0], pt(x, k), pt(x, k + 1), [x, 0, 0], shade(c, -0.1));
      p.box(x, 0, 0, 0.12, v === 'tent' ? 1.2 : W * 0.5, v === 'tent' ? 1.9 : rise * 0.65, DARK, 'metal', 1);
    }
    if (v === 'tent') for (const s of [-1, 1]) p.box(0, (s * W) / 2, 0, L, 0.08, 1.2, c);
  } else {
    // трёхосный грузовик с тентом
    p.box(0, 0, 0.8, 7, 1, 0.35, DARK, 'metal', 1);
    p.box(2.6, 0, 1.15, 1.9, 2.4, 1.7, c, 'metal', 1);
    p.box(2.6, 0, 2.05, 1.94, 2.2, 0.6, GLASS);
    p.box(3.9, 0, 1.15, 0.8, 1.8, 0.8, c, 'metal', 1);
    p.box(-1.2, 0, 1.15, 4.6, 2.5, 0.7, shade(c, -0.1), 'metal', 1);
    p.box(-1.2, 0, 1.85, 4.5, 2.4, 1.3, shade(c, 0.1), 'concrete', 1);
    for (const x of [3.4, -0.9, -2.5]) for (const s of [-1, 1]) {
      p.tube([x, s * 0.9, 0.58], [x, s * 1.35, 0.58], 0.58, 0.58, DARK, 16, true);
      p.tube([x, s * 1.35, 0.58], [x, s * 1.39, 0.58], 0.24, 0.24, c, 10, true, 'metal');
    }
    for (const s of [-0.7, 0.7]) p.box(4.32, s, 1.4, 0.06, 0.28, 0.24, 0xf1e7b0);
  }
  p.shadow(0, 0, L / 2, W / 2, 0.05);
}
