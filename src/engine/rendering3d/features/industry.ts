/** Промышленные конструкции и техника. Продольная ось точечных объектов — X. */
import { offsetPolyline } from '@/engine/geometry/polyline';
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { shade, type P3 } from '../facade/MeshBuilder';
import { Pen, rng } from './kit';
import { spansOf } from './lines';

const STEEL = 0x6f7478;
const STEEL_DARK = 0x4b5054;
const CONCRETE = 0xa8a49a;
const YELLOW = 0xd2a12c;
const PIPE_COLORS = [0x8d9498, 0x5e7a62, 0x8a5a42, 0xb3b7b9, 0x4f6477, 0xa89a58];

/** Решётка между двумя поясами: стойки и раскосы. */
export function truss(pen: Pen, a: P3, b: P3, height: number, panels: number, t: number, color: number): void {
  const at = (k: number, up: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + up];
  pen.beam(at(0, 0), at(1, 0), t, color);
  pen.beam(at(0, height), at(1, height), t, color);
  const n = Math.max(1, panels);
  for (let i = 0; i <= n; i++) pen.beam(at(i / n, 0), at(i / n, height), t * 0.7, color);
  for (let i = 0; i < n; i++) pen.beam(at(i / n, i % 2 ? height : 0), at((i + 1) / n, i % 2 ? 0 : height), t * 0.6, color);
}

export function buildPipeRack(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const half = o.width / 2;
  const tiers = Math.max(1, Math.round(o.tiers));
  const gap = 1.7;
  const { stations, spans } = spansOf(axis, o.spacing);
  for (const s of stations) {
    const p = pen.at(s.x, s.y, s.deg);
    const top = o.height + (tiers - 1) * gap;
    for (const side of [-half, half]) {
      p.box(0, side, 0, 0.9, 0.9, 0.35, CONCRETE);
      p.box(0, side, 0.35, 0.28, 0.28, top - 0.35 + 0.15, STEEL);
    }
    for (let t = 0; t < tiers; t++) p.box(0, 0, o.height + t * gap - 0.25, 0.25, o.width + 0.5, 0.25, STEEL_DARK);
    p.beam([0, -half, 0.5], [0, half, o.height - 0.3], 0.12, STEEL_DARK);
    p.beam([0, half, 0.5], [0, -half, o.height - 0.3], 0.12, STEEL_DARK);
    p.shadow(0, 0, 1, half + 0.6);
  }
  for (const sp of spans) {
    for (const side of [-half, half]) {
      truss(pen, [...offsetEnd(sp.a, side), o.height - 0.1] as P3, [...offsetEnd(sp.b, side), o.height - 0.1] as P3, Math.min(1.2, gap * 0.75), Math.round(sp.length / 1.8), 0.12, STEEL);
    }
  }
  // трубы идут непрерывно вдоль всей эстакады
  const r = rng(o.seed);
  for (let t = 0; t < tiers; t++) {
    let x = -half + 0.35;
    while (x < half - 0.3) {
      const radius = 0.12 + r() * (t === 0 ? 0.3 : 0.2);
      if (x + radius * 2 > half - 0.1) break;
      const color = PIPE_COLORS[Math.floor(r() * PIPE_COLORS.length)];
      pipeAlong(pen, axis, x + radius, o.height + t * gap + radius, radius, color);
      x += radius * 2 + 0.18 + r() * 0.35;
    }
  }
}

function offsetEnd(s: { x: number; y: number; deg: number }, d: number): [number, number] {
  const a = (s.deg * Math.PI) / 180;
  return [s.x - Math.sin(a) * d, s.y + Math.cos(a) * d];
}

export function pipeAlong(pen: Pen, axis: Vec2[], offset: number, z: number, radius: number, color: number, sides = 8): void {
  const line = offsetPolyline(axis, offset, false, 2);
  for (let i = 0; i + 1 < line.length; i++) pen.tube([line[i].x, line[i].y, z], [line[i + 1].x, line[i + 1].y, z], radius, radius, color, sides, i === 0 || i + 2 === line.length);
}

/** Теплотрасса: две трубы в серебристой изоляции на опорах, с П-образными компенсаторами. */
export function buildHeatPipe(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const radius = Math.min(0.45, o.width * 0.19);
  const z = o.height + radius;
  const half = o.width / 2 - radius;
  const SILVER = 0xc6c9c9;
  const { spans } = spansOf(axis, o.spacing);
  for (const sp of spans) {
    const p = pen.at(sp.a.x, sp.a.y, sp.deg);
    const L = sp.length;
    const loop = L > 14;
    const lw = Math.min(4, L * 0.12); // ширина петли
    const reach = Math.max(2.4, o.width * 1.4); // вылет петли
    for (const [y, extra] of [[half, 1], [-half, 0.55]] as const) {
      const out = y + reach * extra;
      const path: P3[] = loop
        ? [[0, y, z], [L / 2 - lw * extra, y, z], [L / 2 - lw * extra, out, z], [L / 2 + lw * extra, out, z], [L / 2 + lw * extra, y, z], [L, y, z]]
        : [[0, y, z], [L, y, z]];
      for (let i = 0; i + 1 < path.length; i++) {
        p.tube(path[i], path[i + 1], radius, radius, SILVER, 8);
        if (i > 0) p.tube([path[i][0], path[i][1], z - radius], [path[i][0], path[i][1], z + radius], radius, radius, shade(SILVER, -0.1), 8, true);
      }
      // стыки изоляции
      for (let x = 3; x < L - 1; x += 6) if (!loop || Math.abs(x - L / 2) > lw + 0.5) p.tube([x, y, z], [x + 0.2, y, z], radius * 1.08, radius * 1.08, 0x8f9395, 8);
    }
    const supports = Math.max(1, Math.ceil(L / 7));
    for (let i = 0; i < supports; i++) {
      const x = (i / supports) * L;
      p.box(x, 0, 0, 0.35, o.width + 0.2, 0.22, CONCRETE);
      for (const y of [-half, half]) p.box(x, y, 0.22, 0.25, 0.3, Math.max(0, o.height - 0.22), CONCRETE);
      p.shadow(x, 0, 0.6, o.width * 0.7);
    }
    if (loop) {
      for (const dx of [-lw, lw]) {
        p.box(L / 2 + dx, half + reach, 0, 0.35, 0.35, o.height, CONCRETE);
      }
    }
  }
}

export function buildConveyor(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const { spans } = spansOf(axis, o.spacing);
  const total = spans.reduce((s, x) => s + x.length, 0);
  if (total <= 0) return;
  const half = o.width / 2;
  const low = 1.4;
  let done = 0;
  const zAt = (d: number): number => low + (Math.max(low, o.height) - low) * (d / total);
  const WALL = 0x8d9aa0;
  spans.forEach((sp, i) => {
    const p = pen.at(sp.a.x, sp.a.y, sp.deg);
    const L = sp.length;
    const z0 = zAt(done); const z1 = zAt(done + L);
    done += L;
    const h = 2.4;
    for (const y of [-half, half]) {
      truss(p, [0, y, z0], [L, y, z1], 1, Math.round(L / 2), 0.16, STEEL_DARK);
      const q = (x: number, z: number): P3 => [x, y, z];
      const face = (a: P3, b: P3, c: P3, d: P3): [P3, P3, P3, P3] => (y > 0 ? [b, a, d, c] : [a, b, c, d]);
      p.quad(...face(q(0, z0 + 1), q(L, z1 + 1), q(L, z1 + h + 1), q(0, z0 + h + 1)), shade(WALL, y > 0 ? -0.05 : 0.02), 'metal', { u0: 0, v0: 0, u1: L / 3, v1: 1 });
      // ленточное остекление
      const yy = y + Math.sign(y) * 0.03;
      for (let x = 0.8; x + 0.9 < L; x += 2.4) {
        const zz = z0 + ((z1 - z0) * x) / L;
        p.quad(...face([x, yy, zz + 2.1], [x + 0.9, yy, zz + 2.1 + ((z1 - z0) * 0.9) / L], [x + 0.9, yy, zz + 2.8 + ((z1 - z0) * 0.9) / L], [x, yy, zz + 2.8]), 0x39444c);
      }
    }
    p.quad([0, -half - 0.2, z0 + h + 1], [L, -half - 0.2, z1 + h + 1], [L, 0, z1 + h + 1.5], [0, 0, z0 + h + 1.5], 0x6d767c, 'roofSheet', { u0: 0, v0: 0, u1: L / 3, v1: 1 });
    p.quad([0, 0, z0 + h + 1.5], [L, 0, z1 + h + 1.5], [L, half + 0.2, z1 + h + 1], [0, half + 0.2, z0 + h + 1], 0x78828a, 'roofSheet', { u0: 0, v0: 0, u1: L / 3, v1: 1 });
    p.quad([0, -half, z0 + 0.02], [L, -half, z1 + 0.02], [L, half, z1 + 0.02], [0, half, z0 + 0.02], STEEL_DARK);
    // опора в конце пролёта; на последнем пролёте — приёмная башня
    if (i === spans.length - 1) {
      p.box(L + half + 0.6, 0, 0, o.width + 1.2, o.width + 1.2, z1 + h + 2.4, 0x9a948a, 'panel', 3);
    } else if (z1 > 2) {
      for (const y of [-half, half]) {
        p.beam([L - 1.2, y * 1.35, 0], [L, y, z1], 0.35, STEEL);
        p.beam([L + 1.2, y * 1.35, 0], [L, y, z1], 0.35, STEEL);
      }
      truss(p, [L, -half * 1.2, z1 * 0.45], [L, half * 1.2, z1 * 0.45], Math.min(2, z1 * 0.3), 2, 0.14, STEEL);
      p.shadow(L, 0, 2, half + 1);
    }
  });
}

export function buildCraneTrestle(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const half = o.width / 2;
  const { stations, spans } = spansOf(axis, o.spacing);
  for (const s of stations) {
    const p = pen.at(s.x, s.y, s.deg);
    for (const y of [-half, half]) {
      p.box(0, y, 0, 1.4, 1.4, 0.4, CONCRETE);
      p.box(0, y, 0.4, 0.5, 0.4, o.height - 0.4, 0x7a6f62);
      p.box(0, y * 0.96, o.height - 1.6, 0.4, 0.8, 0.3, 0x7a6f62);
      p.shadow(0, y, 1.2, 1.2);
    }
  }
  for (const sp of spans) {
    for (const side of [-half, half]) {
      const a = offsetEnd(sp.a, side); const b = offsetEnd(sp.b, side);
      truss(pen, [a[0], a[1], o.height - 1.1], [b[0], b[1], o.height - 1.1], 1.1, Math.round(sp.length / 1.5), 0.18, STEEL);
      pen.beam([a[0], a[1], o.height + 0.14], [b[0], b[1], o.height + 0.14], 0.22, STEEL_DARK);
    }
  }
  const mid = spans[Math.floor(spans.length * 0.4)];
  if (mid) {
    const p = pen.at((mid.a.x + mid.b.x) / 2, (mid.a.y + mid.b.y) / 2, mid.deg);
    for (const x of [-1, 1]) p.box(x, 0, o.height + 0.25, 0.7, o.width + 0.6, 0.9, YELLOW);
    p.box(0, -o.width * 0.15, o.height + 1.15, 2.6, 2, 1, shade(YELLOW, -0.15));
    p.beam([0, -o.width * 0.15, o.height + 0.2], [0, -o.width * 0.15, o.height * 0.5], 0.07, 0x22262a);
    p.box(0, -o.width * 0.15, o.height * 0.5 - 0.5, 0.5, 0.5, 0.5, 0x2d3236);
  }
}

export function gantryCrane(pen: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const half = L / 2;
  for (const x of [-half * 0.78, half * 0.78]) {
    for (const y of [-W / 2, W / 2]) {
      pen.beam([x, y, 0.8], [x, y * 0.25, H], 0.55, YELLOW);
      pen.box(x, y, 0, 2.4, 0.7, 0.8, STEEL_DARK);
    }
    pen.beam([x, -W * 0.36, H * 0.4], [x, W * 0.36, H * 0.4], 0.3, YELLOW);
    pen.shadow(x, 0, 1.8, W / 2 + 0.6);
  }
  for (const y of [-W / 2, W / 2]) pen.box(0, y, 0.02, L + 3, 0.18, 0.14, 0x5a5650);
  for (const y of [-1.1, 1.1]) truss(pen, [-half, y, H], [half, y, H], 1.8, Math.round(L / 2.2), 0.24, YELLOW);
  for (let x = -half; x <= half; x += L / 8) { pen.beam([x, -1.1, H], [x, 1.1, H], 0.18, YELLOW); pen.beam([x, -1.1, H + 1.8], [x, 1.1, H + 1.8], 0.18, YELLOW); }
  const tx = half * 0.25;
  pen.box(tx, 0, H - 0.8, 2.4, 2.6, 0.8, shade(YELLOW, -0.2));
  pen.box(tx + 1.8, -1.6, H - 2.4, 1.6, 1.4, 1.8, 0xd9d6cc);
  pen.wire([tx, 0, H - 0.8], [tx, 0, H * 0.4]);
  pen.box(tx, 0, H * 0.4 - 0.6, 0.7, 0.4, 0.6, STEEL_DARK);
}

export function towerCrane(pen: Pen, o: FeatureObject): void {
  const H = o.height; const jib = o.length; const counter = jib * 0.32;
  const s = Math.max(1.4, Math.min(2.4, H / 24));
  pen.box(0, 0, 0, s * 3, s * 3, 0.8, CONCRETE);
  mastSection(pen, 0, 0, 0.8, H, s, s, Math.max(4, Math.round((H - 0.8) / (s * 1.2))), 0.16, () => YELLOW);
  pen.box(0, 0, H, s * 1.5, s * 1.5, 0.6, STEEL_DARK);
  pen.box(s * 0.9, -s * 0.9, H + 0.6, 1.8, 1.5, 1.9, 0xd9d6cc);
  pen.box(s * 0.9 + 0.92, -s * 0.9, H + 1.3, 0.06, 1.3, 1, 0x3b4a55);
  const z = H + 2.6;
  const peak: P3 = [0, 0, z + Math.max(3, jib * 0.12)];
  for (const y of [-s * 0.4, s * 0.4]) { pen.beam([-counter, y, z], [jib, y, z], 0.2, YELLOW); pen.beam([0, y, H + 0.6], peak, 0.25, YELLOW); }
  const top = z + 1.2;
  pen.beam([s * 0.4, 0, top], [jib, 0, z + 0.3], 0.18, YELLOW);
  const n = Math.max(4, Math.round(jib / 2.2));
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * jib; const x1 = ((i + 1) / n) * jib;
    const t = (x: number): P3 => [Math.max(s * 0.4, x), 0, top - (top - z - 0.3) * (x / jib)];
    for (const y of [-s * 0.4, s * 0.4]) { pen.beam([x0, y, z], t((x0 + x1) / 2), 0.09, YELLOW); pen.beam(t((x0 + x1) / 2), [x1, y, z], 0.09, YELLOW); }
    pen.beam([x0, -s * 0.4, z], [x1, s * 0.4, z], 0.07, YELLOW);
  }
  pen.box(-counter + 1.4, 0, z - 1.4, 2.8, s * 1.3, 1.7, CONCRETE);
  pen.wire(peak, [jib * 0.68, 0, top - (top - z) * 0.68]);
  pen.wire(peak, [-counter, 0, z]);
  const trolley = jib * 0.62;
  pen.box(trolley, 0, z - 0.45, 1.2, s, 0.4, STEEL_DARK);
  for (const y of [-0.2, 0.2]) pen.wire([trolley, y, z - 0.45], [trolley, y, H * 0.35]);
  pen.box(trolley, 0, H * 0.35 - 0.7, 0.6, 0.5, 0.7, 0xb5422f);
  pen.shadow(0, 0, s * 2.4, s * 2.4);
}

/** Квадратная решётчатая секция: четыре пояса, пояски и крестовые раскосы. */
export function mastSection(pen: Pen, cx: number, cy: number, z0: number, z1: number, side0: number, side1: number, panels: number, t: number, color: (k: number) => number, cross = true): void {
  const corner = (i: number, k: number): P3 => {
    const h = (side0 + (side1 - side0) * k) / 2;
    const sx = i === 0 || i === 3 ? -1 : 1; const sy = i < 2 ? -1 : 1;
    return [cx + sx * h, cy + sy * h, z0 + (z1 - z0) * k];
  };
  const n = Math.max(1, panels);
  for (let j = 0; j < n; j++) {
    const k0 = j / n; const k1 = (j + 1) / n;
    const c = color((k0 + k1) / 2);
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      pen.beam(corner(i, k0), corner(i, k1), t * 1.5, c);
      pen.beam(corner(i, k1), corner(next, k1), t * 0.8, c);
      if (cross) { pen.beam(corner(i, k0), corner(next, k1), t * 0.7, c); pen.beam(corner(next, k0), corner(i, k1), t * 0.7, c); }
      else pen.beam(corner(j % 2 ? next : i, k0), corner(j % 2 ? i : next, k1), t * 0.7, c);
    }
  }
}

/** Тело вращения по профилю (z, радиус) с полосами цвета. */
export function revolve(pen: Pen, cx: number, cy: number, profile: Array<[number, number]>, color: (i: number) => number, sides = 24): void {
  for (let i = 0; i + 1 < profile.length; i++) pen.tube([cx, cy, profile[i][0]], [cx, cy, profile[i + 1][0]], profile[i][1], profile[i + 1][1], color(i), sides);
}

export function chimney(pen: Pen, o: FeatureObject): void {
  const H = o.height; const r0 = o.length / 2;
  pen.shadow(0, 0, r0 * 2.2, r0 * 2.2);
  if (o.variant === 'steel') {
    const r = Math.max(0.35, r0 * 0.4);
    pen.cylinder(0, 0, 0, r * 1.7, 1.2, CONCRETE, 14);
    revolve(pen, 0, 0, [[1.2, r], [H, r]], () => 0x8b9094, 14);
    for (let z = H * 0.25; z < H; z += H * 0.25) pen.cylinder(0, 0, z, r * 1.2, 0.35, STEEL_DARK, 14);
    for (const level of [0.5, 0.82]) for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      pen.wire([0, 0, H * level], [Math.cos(a) * H * 0.4, Math.sin(a) * H * 0.4, 0]);
    }
    return;
  }
  const r1 = r0 * (o.variant === 'brick' ? 0.6 : 0.52);
  const n = Math.max(7, Math.min(24, Math.round(H / 7)));
  const profile: Array<[number, number]> = Array.from({ length: n + 1 }, (_, i) => [(H * i) / n, r0 + (r1 - r0) * Math.pow(i / n, 0.85)]);
  const stripe = Math.max(4, H / 14);
  revolve(pen, 0, 0, profile, (i) => {
    if (o.variant === 'brick') return shade(0x9a5440, ((i * 7) % 5) * 0.025 - 0.05);
    const z = (profile[i][0] + profile[i + 1][0]) / 2;
    if (z < H * 0.62) return shade(CONCRETE, ((i * 3) % 4) * 0.02 - 0.03);
    return Math.floor((H - z) / stripe) % 2 === 0 ? 0xb0412f : 0xdedbd2;
  }, 22);
  pen.cylinder(0, 0, H - 0.8, r1 * 1.1, 0.8, o.variant === 'brick' ? 0x6e4337 : 0x5a5a58, 22, false);
  pen.disc(0, 0, H - 0.3, r1 * 0.85, 0x151515, 22);
  if (H > 40) for (const k of [0.6, 0.97]) {
    const r = r0 + (r1 - r0) * Math.pow(k, 0.85);
    pen.cylinder(0, 0, H * k, r * 1.22, 0.18, STEEL_DARK, 22);
  }
}

export function coolingTower(pen: Pen, o: FeatureObject): void {
  const H = o.height; const R = o.length / 2;
  const legs = H * 0.08;
  const waist = R * 0.58;
  const radius = (k: number): number => {
    const d = (k - 0.76) / 0.76;
    return waist * Math.sqrt(1 + d * d * ((R * R) / (waist * waist) - 1));
  };
  const n = 16;
  const profile: Array<[number, number]> = Array.from({ length: n + 1 }, (_, i) => [legs + ((H - legs) * i) / n, radius(i / n)]);
  revolve(pen, 0, 0, profile, (i) => shade(0xb3aea2, (i % 2) * 0.025 - (i === n - 1 ? 0.15 : 0)), 36);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2; const b = ((i + 0.5) / 28) * Math.PI * 2; const c = ((i + 1) / 28) * Math.PI * 2;
    const r = radius(0);
    const base = (t: number): P3 => [Math.cos(t) * r * 1.03, Math.sin(t) * r * 1.03, 0];
    pen.beam(base(a), [Math.cos(b) * r, Math.sin(b) * r, legs], Math.max(0.4, R * 0.025), CONCRETE);
    pen.beam(base(c), [Math.cos(b) * r, Math.sin(b) * r, legs], Math.max(0.4, R * 0.025), CONCRETE);
  }
  pen.disc(0, 0, 0.4, R * 1.1, 0x3f5560, 36, 'water', 24);
  pen.disc(0, 0, H - H * 0.04, radius(0.96) * 0.97, 0x5d5a55, 36);
}

export function waterTower(pen: Pen, o: FeatureObject): void {
  const H = o.height; const R = o.length / 2;
  pen.shadow(0, 0, R * 2, R * 2);
  if (o.variant === 'brick') {
    const tankH = H * 0.28; const stem = H - tankH - H * 0.1;
    revolve(pen, 0, 0, [[0, R * 0.85], [stem, R * 0.72]], () => 0x9c5a45, 8);
    for (let z = 2.5; z < stem - 1; z += 3.2) for (let i = 0; i < 4; i++) pen.at(0, 0, i * 90 + 22.5).box(R * 0.8, 0, z, 0.12, 0.8, 1.4, 0x2e353b);
    pen.cylinder(0, 0, stem - 0.4, R * 0.98, 0.5, 0xc7bfae, 8);
    pen.cylinder(0, 0, stem, R, tankH, 0x8a8f8c, 16);
    pen.cone(0, 0, stem + tankH, R * 1.12, H * 0.1, 0x5d4a40, 16);
    return;
  }
  // башня Рожновского: ствол-труба, цилиндрический бак и коническая крышка
  const tankH = Math.min(H * 0.34, R * 2.6);
  const stemR = R * 0.38;
  const stem = H - tankH - R * 0.7;
  const rust = 0x7b6a5c;
  pen.cylinder(0, 0, 0, R * 0.8, 0.4, CONCRETE, 16);
  pen.cylinder(0, 0, 0.4, stemR, stem - 0.4, rust, 16, false);
  pen.tube([0, 0, stem], [0, 0, stem + R * 0.45], stemR, R, shade(rust, -0.08), 16);
  revolve(pen, 0, 0, [[stem + R * 0.45, R], [stem + R * 0.45 + tankH, R]], () => 0x8f7f70, 16);
  pen.cone(0, 0, stem + R * 0.45 + tankH, R * 1.05, R * 0.4, 0x6a5a4e, 16);
  for (let z = stem + R * 0.45; z <= stem + R * 0.45 + tankH; z += tankH / 3) pen.cylinder(0, 0, z, R * 1.025, 0.12, 0x5b4d42, 16, false);
  for (const y of [-0.28, 0.28]) pen.beam([stemR + 0.18, y, 0.4], [stemR + 0.18, y, stem], 0.06, STEEL_DARK);
  for (let z = 0.7; z < stem; z += 0.35) pen.beam([stemR + 0.18, -0.28, z], [stemR + 0.18, 0.28, z], 0.04, STEEL_DARK);
  pen.box(stemR + 0.05, 0, 0.4, 0.12, 0.9, 1.7, 0x4a4038);
}

export function silo(pen: Pen, o: FeatureObject): void {
  const d = o.width; const n = Math.max(1, Math.round(o.length / (d * 1.02)));
  const step = o.length / n;
  const r = Math.min(d, step) / 2;
  for (let i = 0; i < n; i++) {
    const x = -o.length / 2 + step * (i + 0.5);
    pen.cylinder(x, 0, 0, r * 0.98, o.height, shade(0xbbb6aa, (i % 2) * -0.05), 20);
    pen.cone(x, 0, o.height, r * 0.98, r * 0.35, 0x8d8a82, 20);
    for (let z = o.height / 6; z < o.height; z += o.height / 6) pen.cylinder(x, 0, z, r, 0.15, 0x8f8b81, 20, false);
  }
  pen.box(0, 0, o.height + r * 0.2, o.length * 0.96, Math.min(3, d * 0.4), 2.2, 0x7f8c92, 'metal', 3);
  pen.box(o.length / 2 + 1.6, 0, 0, 3.2, 3.2, o.height + 6, 0x9a948a, 'panel', 3);
  pen.shadow(0, 0, o.length / 2 + 4, d);
}

export function tank(pen: Pen, o: FeatureObject): void {
  const R = o.length / 2; const H = o.height;
  pen.shadow(0, 0, R * 1.25, R * 1.25);
  pen.cylinder(0, 0, 0, R * 1.03, 0.3, CONCRETE, 32);
  pen.cylinder(0, 0, 0.3, R, H, 0xc2c4bf, 32, false);
  pen.tube([0, 0, H + 0.3], [0, 0, H + 0.3 + R * 0.12], R, 0.001, 0xaeb1ac, 32);
  for (let z = H / 4; z < H; z += H / 4) pen.cylinder(0, 0, z, R * 1.008, 0.12, 0x9a9d98, 32, false);
  // винтовая лестница по стенке
  const turns = Math.PI * 0.8;
  const steps = Math.round(H * 2.5);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * turns;
    pen.at(0, 0, (a * 180) / Math.PI).box(R + 0.45, 0, (i / steps) * H, 0.9, 0.35, 0.1, STEEL_DARK);
  }
  // обвалование
  const m = R * 1.45;
  for (let i = 0; i < 4; i++) pen.at(0, 0, i * 90).box(m, 0, 0, 0.8, m * 2, 0.7, 0x8c8470);
}

export function excavator(pen: Pen): void {
  const Y = YELLOW;
  for (const y of [-1.25, 1.25]) {
    pen.box(0, y, 0, 4.6, 0.6, 0.85, 0x2b2d2f);
    for (const x of [-1.8, -0.6, 0.6, 1.8]) pen.tube([x, y - 0.34, 0.42], [x, y + 0.34, 0.42], 0.34, 0.34, 0x55595c, 10, true);
  }
  pen.box(0, 0, 0.7, 2.4, 2, 0.4, 0x3b3e40);
  pen.box(-0.5, 0, 1.1, 3.4, 2.7, 1.1, Y);
  pen.box(-1.9, 0, 1.1, 0.9, 2.7, 1.25, shade(Y, -0.2));
  pen.box(0.45, 0.75, 2.2, 1.5, 1.15, 1.35, 0x34424c);
  pen.box(0.45, 0.75, 3.55, 1.65, 1.3, 0.14, Y);
  const knee: P3 = [3.6, -0.5, 4.2];
  const wrist: P3 = [5.6, -0.5, 1.5];
  pen.beam([0.8, -0.5, 1.7], knee, 0.55, Y);
  pen.beam(knee, wrist, 0.4, Y);
  pen.beam([1.6, -0.5, 1.6], [2.8, -0.5, 3.4], 0.16, 0xb9bec2);
  pen.quad([5.1, -1.1, 1.5], [6.2, -1.1, 1.3], [5.9, -1.1, 0.35], [5.1, -1.1, 0.6], 0x55504a);
  pen.quad([5.1, 0.1, 1.5], [6.2, 0.1, 1.3], [5.9, 0.1, 0.35], [5.1, 0.1, 0.6], 0x55504a);
  pen.quad([5.1, -1.1, 0.6], [5.9, -1.1, 0.35], [5.9, 0.1, 0.35], [5.1, 0.1, 0.6], 0x47433e);
  pen.quad([5.1, -1.1, 1.5], [5.1, -1.1, 0.6], [5.1, 0.1, 0.6], [5.1, 0.1, 1.5], 0x47433e);
  pen.shadow(0, 0, 3.2, 2);
}

/** Колесо с осью вдоль Y. */
export function wheel(pen: Pen, x: number, y: number, r: number, w: number): void {
  pen.tube([x, y - w / 2, r], [x, y + w / 2, r], r, r, 0x1d1f21, 12, true);
  pen.tube([x, y - w / 2 - 0.02, r], [x, y + w / 2 + 0.02, r], r * 0.5, r * 0.5, 0x8d9296, 10, true);
}

export function dumpTruck(pen: Pen, color: number): void {
  for (const x of [-2.9, -1.4, 2.6]) for (const y of [-1.05, 1.05]) wheel(pen, x, y, 0.65, 0.55);
  pen.box(-0.1, 0, 0.75, 7.6, 1.5, 0.4, 0x2d3033);
  pen.box(2.85, 0, 1.15, 1.9, 2.6, 1.8, color, 'solid', 0, true);
  pen.box(3.81, 0, 2.1, 0.06, 2.3, 0.75, 0x34444f);
  for (const y of [-1.31, 1.31]) pen.box(3.05, y, 2.1, 1.1, 0.04, 0.7, 0x34444f);
  const body = shade(color, -0.12);
  pen.box(-1.4, 0, 1.35, 4.9, 2.4, 0.15, body, 'solid', 0, true);
  for (const y of [-1.25, 1.25]) pen.box(-1.4, y, 1.35, 4.9, 0.14, 1.35, body);
  pen.box(1.05, 0, 1.35, 0.14, 2.64, 1.55, body);
  pen.box(-3.85, 0, 1.35, 0.14, 2.64, 1.15, body);
  const sand = 0xcdb27c;
  pen.tri([-3.7, -1.15, 2.4], [0.9, -1.15, 2.4], [-1.4, 0, 3.1], sand);
  pen.tri([0.9, -1.15, 2.4], [0.9, 1.15, 2.4], [-1.4, 0, 3.1], shade(sand, 0.05));
  pen.tri([0.9, 1.15, 2.4], [-3.7, 1.15, 2.4], [-1.4, 0, 3.1], sand);
  pen.tri([-3.7, 1.15, 2.4], [-3.7, -1.15, 2.4], [-1.4, 0, 3.1], shade(sand, -0.05));
  pen.shadow(0, 0, 4.3, 1.7);
}
