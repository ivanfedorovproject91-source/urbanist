/** Дачи: щитовой домик, дом-шалаш, дача из вагончика, современный дом и теплица. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { face, panel, slab } from './arch';
import type { Pen } from './kit';

const TRIM = 0xe9e6da; const GLASS = 0x34454f; const WOOD = 0x8a6a45;

function both(p: Pen, a: P3, b: P3, c: P3, d: P3, color: number): void {
  p.quad(a, b, c, d, color, 'metal', { u0: 0, v0: 0, u1: 3, v1: 2 });
  p.quad(d, c, b, a, shade(color, -0.2), 'metal', { u0: 0, v0: 0, u1: 3, v1: 2 });
}

/** Двускатная крыша с фронтонами, коньком по X. */
function gable(p: Pen, L: number, W: number, z: number, rise: number, roof: number, wall: number): void {
  const e = 0.4; const top = z + rise; const low = z - (rise * e) / (W / 2);
  for (const s of [-1, 1]) {
    both(p, [-L / 2 - e, s * (W / 2 + e), low], [L / 2 + e, s * (W / 2 + e), low], [L / 2 + e, 0, top], [-L / 2 - e, 0, top], roof);
    both(p, [(s * L) / 2, -W / 2, z], [(s * L) / 2, W / 2, z], [(s * L) / 2, 0, top], [(s * L) / 2, 0, top], wall);
    p.box((s * L) / 2 + s * 0.04, 0, z + rise * 0.25, 0.08, 0.9, Math.min(0.9, rise * 0.4), GLASS);
  }
  p.beam([-L / 2 - e, 0, top], [L / 2 + e, 0, top], 0.14, shade(roof, -0.25));
}

/** Окно с наличником, переплётом и подоконником. */
function pane(q: Pen, u: number, z: number, w: number, h: number): void {
  panel(q, u - w / 2 - 0.1, u + w / 2 + 0.1, z - 0.1, z + h + 0.1, 0.03, TRIM);
  panel(q, u - w / 2, u + w / 2, z, z + h, 0.05, GLASS);
  panel(q, u - 0.03, u + 0.03, z, z + h, 0.07, TRIM);
  panel(q, u - w / 2, u + w / 2, z + h * 0.62, z + h * 0.68, 0.07, TRIM);
  slab(q, u - w / 2 - 0.15, u + w / 2 + 0.15, z - 0.16, z - 0.08, 0.14, TRIM);
}

export function dacha(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const v = o.variant;
  const wall = o.color ? hexColor(o.color) : v === 'modern' ? 0x4a4f52 : v === 'wagon' ? 0x58708a : v === 'frame' ? WOOD : 0x6f8f6a;
  const roof = o.accent ? hexColor(o.accent) : v === 'modern' ? 0x2c2f31 : 0x8e4032;
  if (v === 'greenhouse') {
    // теплица из поликарбоната на дугах и грядки
    const n = Math.max(3, Math.round(L / 1.2));
    const arc = (k: number): [number, number] => [-Math.cos((k * Math.PI) / 8) * (W / 2), Math.sin((k * Math.PI) / 8) * 2.1];
    for (let i = 0; i <= n; i++) for (let k = 0; k < 8; k++) {
      const x = -L / 2 + (L / n) * i; const [y1, z1] = arc(k); const [y2, z2] = arc(k + 1);
      p.beam([x, y1, z1], [x, y2, z2], 0.06, 0xb9c0c2);
    }
    for (let k = 1; k < 8; k++) { const [y, z] = arc(k); p.beam([-L / 2, y, z], [L / 2, y, z], 0.04, 0xcfd8da); }
    for (const y of [-W / 4, W / 4]) {
      p.box(0, y, 0, L - 0.4, W * 0.28, 0.25, 0x4a3425);
      for (let x = -L / 2 + 0.5; x < L / 2 - 0.3; x += 0.55) p.box(x, y, 0.25, 0.28, 0.28, 0.35, 0x4f7a34);
    }
    return;
  }
  if (v === 'frame') {
    // дом-шалаш: крыша до земли
    gable(p, L, W, 0.5, W * 0.75, roof, wall);
    const { q } = face(p, 'left', L, W);
    pane(q, -0.9, 0.9, 1, 1.4);
    panel(q, 0.3, 1.3, 0.2, 2.3, 0.06, 0x5b3a26);
    p.box(0, 0, 0, L, W, 0.2, WOOD);
    return;
  }
  const h = 2.8;
  p.box(0, 0, 0, L, W, 0.35, 0x77726a, 'concrete', 1.5);
  p.box(0, 0, 0.35, L, W, h, wall, 'panel', 1.5);
  const { q, len } = face(p, 'front', L, W);
  for (let z = 0.6; z < h; z += 0.28) panel(q, -len / 2, len / 2, z, z + 0.03, 0.015, shade(wall, -0.2));
  for (const sx of [-1, 1]) slab(q, (sx * len) / 2 - 0.08, (sx * len) / 2 + 0.08, 0.35, h + 0.35, 0.08, TRIM);
  pane(q, -len * 0.28, 1.2, v === 'modern' ? 2.2 : 1.1, v === 'modern' ? 1.6 : 1.3);
  pane(q, len * 0.3, 1.2, 1.1, 1.3);
  panel(q, -0.5, 0.5, 0.35, 2.5, 0.06, 0x5b3a26);
  // крыльцо с навесом и перилами
  p.box(0, -W / 2 - 0.8, 0, 2.6, 1.6, 0.35, WOOD);
  both(p, [-1.5, -W / 2 - 1.7, 2.6], [1.5, -W / 2 - 1.7, 2.6], [1.5, -W / 2, 3], [-1.5, -W / 2, 3], roof);
  for (const x of [-1.2, 1.2]) {
    p.beam([x, -W / 2 - 1.5, 0.35], [x, -W / 2 - 1.5, 2.65], 0.1, TRIM);
    p.beam([x, -W / 2 - 1.5, 1.25], [x, -W / 2, 1.25], 0.08, TRIM);
  }
  if (v === 'wagon') p.box(0, 0, h + 0.35, L + 0.2, W + 0.2, 0.25, roof, 'metal', 1);
  else {
    gable(p, L, W, h + 0.35, v === 'modern' ? W * 0.22 : W * 0.42, roof, wall);
    p.box(L * 0.25, W * 0.18, h + 0.35, 0.5, 0.5, W * 0.45, 0x8d5a47, 'brick', 1);
  }
  // бочка для воды
  p.tube([L / 2 + 0.6, W / 4, 0], [L / 2 + 0.6, W / 4, 1], 0.42, 0.42, 0x2f5578, 14, true, 'metal');
  p.shadow(0, 0, L / 2, W / 2, 0.05);
}
