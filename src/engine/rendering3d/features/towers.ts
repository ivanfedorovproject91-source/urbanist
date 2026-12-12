/** Радиомачты, телебашни, фонари, столбы с проводами и опоры ЛЭП. */
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { shade, type P3 } from '../facade/MeshBuilder';
import { Pen } from './kit';
import { spansOf, type Station } from './lines';
import { mastSection, revolve } from './industry';

const RED = 0xb23a2c;
const WHITE = 0xdddbd3;
const GALV = 0x8d949a;
const PYLON = 0x767e86; // оцинковка опор ЛЭП: темнее, чтобы решётка читалась на фоне земли
const CONCRETE = 0xaaa69c;
const WOOD = 0x6f5238;

/** Красно-белая маркировка: семь поясов, крайние — красные. */
export const warningColor = (k: number): number => (Math.min(6, Math.floor(k * 7)) % 2 === 0 ? RED : WHITE);

function beacon(pen: Pen, x: number, y: number, z: number, r: number): void {
  pen.cylinder(x, y, z, r, r * 1.4, 0xff4030, 6);
}

/** Мачта на оттяжках: решётчатый ствол постоянного сечения, три направления растяжек в несколько ярусов. */
export function guyedMast(pen: Pen, height: number, side: number, turn = 0): void {
  const panelH = Math.max(side * 1.15, height / 90);
  const base = Math.min(4, height * 0.03);
  const t = Math.max(0.1, side * 0.075);
  pen.box(0, 0, 0, side * 2.2, side * 2.2, 0.8, CONCRETE);
  // опорный конус: ствол стоит на шарнирной пяте
  mastSection(pen, 0, 0, 0.8, 0.8 + base, side * 0.15, side, 1, t, () => RED, false);
  const bands = 7;
  const z0 = 0.8 + base;
  for (let b = 0; b < bands; b++) {
    const a = z0 + ((height - z0) * b) / bands; const c = z0 + ((height - z0) * (b + 1)) / bands;
    mastSection(pen, 0, 0, a, c, side, side, Math.max(1, Math.round((c - a) / panelH)), t, () => warningColor((b + 0.5) / bands), false);
  }
  const tiers = Math.max(1, Math.min(6, Math.round(height / 45)));
  for (let i = 1; i <= tiers; i++) {
    const z = (height * i) / (tiers + 0.25);
    pen.box(0, 0, z - 0.15, side * 1.7, side * 1.7, 0.3, 0x55595c);
    const anchor = height * (i > tiers / 2 ? 0.5 : 0.28);
    for (let g = 0; g < 3; g++) {
      const a = turn + (g * Math.PI * 2) / 3 + Math.PI / 2;
      pen.wire([0, 0, z], [Math.cos(a) * anchor, Math.sin(a) * anchor, 0.2], height * 0.006, 8);
    }
    beacon(pen, side * 0.7, 0, z, Math.max(0.2, side * 0.1));
  }
  for (let g = 0; g < 3; g++) {
    const a = turn + (g * Math.PI * 2) / 3 + Math.PI / 2;
    for (const r of [0.28, 0.5]) pen.box(Math.cos(a) * height * r, Math.sin(a) * height * r, 0, 2.4, 2.4, 0.8, CONCRETE);
  }
  pen.tube([0, 0, height], [0, 0, height + Math.max(2, height * 0.03)], side * 0.12, 0.05, GALV, 6);
  beacon(pen, 0, 0, height + Math.max(2, height * 0.03), Math.max(0.3, side * 0.16));
  pen.shadow(0, 0, side * 2, side * 2);
}

/** Радиоцентр: мачты вдоль линии и антенные полотна между вершинами. */
export function buildRadioCenter(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const { stations, spans } = spansOf(axis, o.spacing);
  for (const s of stations.slice(0, 40)) guyedMast(pen.at(s.x, s.y, s.deg), o.height, o.width);
  for (const sp of spans.slice(0, 39)) {
    for (const [k, off] of [[0.97, -1.4], [0.97, 1.4], [0.86, 0]] as const) {
      const z = o.height * k;
      pen.wire([sp.a.x, sp.a.y + off, z], [sp.b.x, sp.b.y + off, z], sp.length * 0.035, 20);
    }
    // снижения антенны к фидерному домику
    const mx = (sp.a.x + sp.b.x) / 2; const my = (sp.a.y + sp.b.y) / 2;
    const house = pen.at(mx, my, sp.deg);
    house.box(0, 0, 0, 7, 5, 3.2, 0xd2c9b4, 'plaster', 3);
    house.box(0, 0, 3.2, 7.4, 5.4, 0.3, 0x6a6460);
    pen.wire([mx, my, o.height * 0.86 - sp.length * 0.035], [mx, my, 3.5]);
  }
}

export function latticeTower(pen: Pen, o: FeatureObject): void {
  const H = o.height; const B = o.length;
  const t = Math.max(0.2, B * 0.014);
  const sections: Array<[number, number, number]> = [[0, 0.3, 0.52], [0.3, 0.55, 0.3], [0.55, 0.78, 0.19], [0.78, 0.9, 0.14]];
  let side = B;
  for (const [a, b, next] of sections) {
    const top = B * next;
    const panels = Math.max(2, Math.round(((b - a) * H) / Math.max(3, (side + top) * 0.45)));
    mastSection(pen, 0, 0, a * H, b * H, side, top, panels, t * (1 - a * 0.6), (k) => warningColor(a + (b - a) * k));
    pen.box(0, 0, b * H - 0.25, top * 1.25, top * 1.25, 0.35, 0x5d6165);
    side = top;
  }
  mastSection(pen, 0, 0, H * 0.9, H, B * 0.05, B * 0.04, 5, t * 0.35, (k) => warningColor(0.9 + k * 0.1), false);
  for (let i = 0; i < 6; i++) pen.at(0, 0, i * 60).box(B * 0.11, 0, H * 0.8, 0.35, 1.2, H * 0.03, 0xd8d8d2);
  beacon(pen, 0, 0, H, Math.max(0.35, B * 0.02));
  for (const x of [-B / 2, B / 2]) for (const y of [-B / 2, B / 2]) { pen.box(x, y, 0, B * 0.14, B * 0.14, 0.9, CONCRETE); }
  pen.shadow(0, 0, B * 0.6, B * 0.6);
}

/** Шуховская башня: сетчатые гиперболоиды из прямых стержней, поставленные друг на друга. */
export function shukhov(pen: Pen, o: FeatureObject): void {
  const H = o.height * 0.95; const R = o.length / 2;
  const sections = Math.max(1, Math.min(6, Math.round(o.height / 24)));
  const weights = Array.from({ length: sections }, (_, i) => 1 - (i / sections) * 0.3);
  const sum = weights.reduce((a, b) => a + b, 0);
  const radius = (k: number): number => R * (1 - 0.78 * k);
  let z = 0; let done = 0;
  const n = 22;
  for (let s = 0; s < sections; s++) {
    const h = (H * weights[s]) / sum;
    const r0 = radius(done / sum); const r1 = radius((done + weights[s]) / sum);
    done += weights[s];
    const at = (i: number, r: number, zz: number): P3 => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, zz]; };
    const t = Math.max(0.12, r0 * 0.017);
    for (let i = 0; i < n; i++) {
      pen.beam(at(i, r0, z), at(i + 6, r1, z + h), t, GALV);
      pen.beam(at(i, r0, z), at(i - 6, r1, z + h), t, GALV);
      pen.beam(at(i, r1, z + h), at(i + 1, r1, z + h), t * 1.6, 0x7d848a);
    }
    // промежуточные кольца лежат на прямых стержнях
    for (const k of [1 / 3, 2 / 3]) {
      const a = at(0, r0, 0); const b = at(6, r1, 0);
      const rr = Math.hypot(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
      for (let i = 0; i < n; i++) pen.beam(at(i, rr, z + h * k), at(i + 1, rr, z + h * k), t * 0.9, 0x7d848a);
    }
    z += h;
  }
  pen.tube([0, 0, H], [0, 0, o.height], 0.4, 0.1, 0x6c7277, 6);
  beacon(pen, 0, 0, o.height, 0.5);
  pen.cylinder(0, 0, 0, R * 1.08, 0.5, CONCRETE, 28);
}

/** Бетонная телебашня с обзорной площадкой и стальной антенной. */
export function tvTower(pen: Pen, o: FeatureObject): void {
  const H = o.height; const R = o.length / 2;
  const concreteTop = H * 0.68;
  const profile: Array<[number, number]> = [[0, R * 0.8], [H * 0.04, R * 0.52], [H * 0.1, R * 0.36], [H * 0.22, R * 0.27], [H * 0.45, R * 0.21], [concreteTop, R * 0.15]];
  for (let i = 0; i < 6; i++) pen.at(0, 0, i * 60).beam([R, 0, 0], [R * 0.34, 0, H * 0.11], R * 0.16, CONCRETE);
  revolve(pen, 0, 0, profile, (i) => shade(0xbcb8ae, (i % 2) * -0.04), 18);
  const pod = H * 0.6;
  revolve(pen, 0, 0, [[pod - H * 0.012, R * 0.17], [pod, R * 0.55], [pod + H * 0.012, R * 0.55], [pod + H * 0.016, R * 0.46], [pod + H * 0.03, R * 0.46], [pod + H * 0.04, R * 0.18]], (i) => (i === 1 || i === 3 ? 0x3d4c58 : 0xc9c6bd), 28);
  pen.disc(0, 0, pod + H * 0.04, R * 0.2, 0x9d9a92, 18);
  let z = concreteTop; let r = R * 0.11;
  for (let i = 0; i < 7; i++) {
    const h = ((H - concreteTop) / 7) * (i === 6 ? 1 : 1);
    pen.cylinder(0, 0, z, r, h, i % 2 === 0 ? RED : WHITE, 10);
    pen.cylinder(0, 0, z + h - 0.4, r * 1.7, 0.4, 0x6a6e72, 10);
    z += h; r *= 0.8;
  }
  beacon(pen, 0, 0, H, Math.max(0.5, R * 0.03));
  pen.shadow(0, 0, R * 1.15, R * 1.15);
}

export function cellTower(pen: Pen, o: FeatureObject): void {
  const H = o.height; const s = o.length;
  pen.box(0, 0, 0, s * 1.15, s * 1.15, 0.4, CONCRETE);
  mastSection(pen, 0, 0, 0.4, H, s * 0.8, Math.max(0.7, s * 0.25), Math.max(4, Math.round(H / 2.6)), 0.09, (k) => (H >= 45 ? warningColor(k) : GALV), false);
  for (const level of [0.97, 0.86]) {
    const z = H * level;
    pen.cylinder(0, 0, z - 1.4, 1.1, 0.12, 0x5f6468, 12);
    for (let i = 0; i < 3; i++) {
      const p = pen.at(0, 0, i * 120);
      p.box(1.15, 0, z - 1.1, 0.18, 0.42, 2.1, 0xe3e4df);
      p.beam([0, 0, z], [1.1, 0, z], 0.1, 0x5f6468);
    }
  }
  pen.tube([0.2, 0, H * 0.78], [1.1, 0, H * 0.78], 0.55, 0.55, 0xd9dad5, 14, true);
  pen.beam([0, 0, H], [0, 0, H + 3], 0.1, 0x55595c);
  pen.box(s * 0.9, 0, 0, 2.4, 1.8, 2.2, 0xb9bcb6, 'metal', 3);
  pen.shadow(0, 0, s, s);
}

// ---------- фонари ----------

/** Фонарь; светильник направлен вдоль +Y. */
export function lampPost(pen: Pen, variant: string, H: number): void {
  pen.shadow(0, 0, 0.45, 0.45);
  if (variant === 'park') {
    pen.cylinder(0, 0, 0, 0.18, 0.35, 0x2b302e, 8);
    pen.tube([0, 0, 0.35], [0, 0, H - 0.55], 0.075, 0.05, 0x2b302e, 8);
    pen.tube([0, 0, H - 0.55], [0, 0, H - 0.15], 0.14, 0.24, 0xf0e4b8, 8);
    pen.cone(0, 0, H - 0.15, 0.34, 0.22, 0x252a28, 8);
    pen.light(0, 0, H - 0.35, 0xffe7bf, 8);
    return;
  }
  if (variant === 'floodlight') {
    pen.tube([0, 0, 0], [0, 0, H], 0.28, 0.15, GALV, 10);
    pen.box(0, 0, H, 2.6, 0.2, 0.12, 0x55595c);
    pen.box(0, 0, H + 0.75, 2.6, 0.2, 0.12, 0x55595c);
    for (let i = 0; i < 5; i++) for (const z of [0.18, 0.93]) pen.box(-1.1 + i * 0.55, 0.18, H + z - 0.2, 0.42, 0.28, 0.42, 0xe9e6d6);
    let fi = 0;
    for (const x of [-0.8, 0.8]) for (const z of [0.1, 0.85]) pen.light(x, 0.3, H + z, 0xf4f8ff, fi++ === 0 ? 22 : 0.5);
    return;
  }
  if (variant === 'modern') {
    pen.tube([0, 0, 0], [0, 0, H], 0.11, 0.07, 0x4a5156, 10);
    pen.beam([0, 0, H], [0, 1.1, H + 0.12], 0.09, 0x4a5156);
    pen.box(0, 1.35, H + 0.05, 0.34, 0.85, 0.14, 0x3d4347, 'solid', 0, true);
    pen.box(0, 1.4, H + 0.02, 0.24, 0.62, 0.04, 0xf3eed2, 'solid', 0, true);
    pen.light(0, 1.4, H - 0.02, 0xeaf2ff, 11);
    return;
  }
  // уличный светильник на бетонной опоре с изогнутым кронштейном
  pen.tube([0, 0, 0], [0, 0, H - 0.7], 0.17, 0.11, CONCRETE, 8);
  const arm: P3[] = [[0, 0, H - 0.9], [0, 0.35, H - 0.2], [0, 0.9, H + 0.08], [0, 1.6, H + 0.1]];
  for (let i = 0; i + 1 < arm.length; i++) pen.beam(arm[i], arm[i + 1], 0.09, GALV);
  pen.tube([0, 1.45, H + 0.1], [0, 2.05, H + 0.02], 0.11, 0.2, 0xb8bcbc, 8, true);
  pen.box(0, 1.85, H - 0.18, 0.2, 0.36, 0.08, 0xf2ecc8, 'solid', 0, true);
  pen.light(0, 1.85, H - 0.22, 0xffc88a, 12);
}

export function buildLampLine(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const { stations } = spansOf(axis, o.spacing);
  for (const s of stations) lampPost(pen.at(s.x, s.y, s.deg), o.variant, o.height);
}

// ---------- столбы с проводами и ЛЭП ----------

/** Провода между соседними опорами: points — точки крепления в системе опоры (x — вдоль линии). */
function stringWires(pen: Pen, a: Station, b: Station, points: P3[], sag: number, segments = 14): void {
  const world = (s: Station, p: P3): P3 => {
    const r = (s.deg * Math.PI) / 180;
    return [s.x + p[0] * Math.cos(r) - p[1] * Math.sin(r), s.y + p[0] * Math.sin(r) + p[1] * Math.cos(r), p[2]];
  };
  for (const p of points) pen.wire(world(a, p), world(b, p), sag, segments);
}

function utilityPole(pen: Pen, variant: string, H: number): P3[] {
  const attach: P3[] = [];
  const concrete = variant === 'concrete';
  const color = concrete ? CONCRETE : WOOD;
  pen.tube([0, 0, 0], [0, 0, H], concrete ? 0.19 : 0.16, concrete ? 0.11 : 0.11, color, 7, true);
  if (!concrete) {
    pen.beam([0.0, 0, 0], [0, 0.7, 0.02], 0.1, WOOD);
    for (const z of [0.5, 1.4]) pen.cylinder(0, 0, z, 0.19, 0.07, 0x34383b, 7, false);
  }
  const arms = variant === 'phone' ? [H - 0.2, H - 0.75, H - 1.3] : variant === 'concrete' ? [H - 0.25, H - 1.1] : [H - 0.3, H - 0.85];
  arms.forEach((z, level) => {
    const w = variant === 'phone' ? 1.6 : concrete && level === 0 ? 1.8 : 1.3;
    pen.box(0, 0, z, 0.1, w, 0.09, concrete ? 0x6b7074 : 0x5d4632);
    const count = variant === 'phone' ? 6 : level === 0 && concrete ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const y = -w / 2 + 0.08 + (i * (w - 0.16)) / (count - 1);
      pen.cylinder(0, y, z + 0.09, 0.05, 0.14, variant === 'phone' ? 0x2f6a58 : 0xd8ded8, 6);
      attach.push([0, y, z + 0.22]);
    }
  });
  pen.shadow(0, 0, 0.4, 0.4);
  return attach;
}

export function buildUtilityLine(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const { stations, spans } = spansOf(axis, o.spacing);
  let attach: P3[] = [];
  for (const s of stations) attach = utilityPole(pen.at(s.x, s.y, s.deg), o.variant, o.height);
  for (const sp of spans) stringWires(pen, sp.a, sp.b, attach, Math.min(0.8, sp.length * 0.012), 10);
}

/** Опора ЛЭП (ширина траверс вдоль Y); возвращает точки крепления проводов и грозотроса. */
export function pylon(pen: Pen, variant: string, H: number, W: number): { phases: P3[]; ground: P3[] } {
  const t = Math.max(0.16, H * 0.0075);
  const drop = Math.max(0.8, H * 0.055); // гирлянда изоляторов
  const phases: P3[] = [];
  const ground: P3[] = [];
  const color = (): number => PYLON;
  const insulator = (x: number, y: number, z: number): void => {
    pen.beam([x, y, z], [x, y, z - drop], t * 0.7, 0x2f4f46);
    for (let i = 1; i < 5; i++) pen.cylinder(x, y, z - (drop * i) / 5, t * 1.5, t * 0.8, 0x45705f, 6, false);
    phases.push([x, y, z - drop]);
  };
  /** Треугольная в плане траверса от ствола к концу. */
  const arm = (z: number, from: number, to: number, depth: number, rise: number): void => {
    for (const x of [-depth / 2, depth / 2]) {
      pen.beam([x, from, z], [0, to, z], t, PYLON);
      pen.beam([x, from, z + rise], [0, to, z], t * 0.8, PYLON);
    }
    pen.beam([-depth / 2, from, z], [depth / 2, (from + to) / 2, z], t * 0.6, PYLON);
  };
  const feet = (half: number, y = 0): void => {
    for (const dx of [-half, half]) for (const dy of [-half, half]) pen.box(dx, y + dy, 0, 1.2, 1.2, 0.5, CONCRETE);
  };

  if (variant === 'kv500') {
    // портальная опора: две стойки и широкая балка
    const leg = W * 0.28;
    for (const y of [-leg, leg]) {
      mastSection(pen.at(0, y), 0, 0, 0, H, H * 0.1, H * 0.035, Math.round(H / 2.8), t, color, false);
      pen.shadow(0, y, H * 0.08, H * 0.08);
      feet(H * 0.05, y);
      pen.beam([0, y, H], [0, y * 1.08, H + H * 0.1], t * 1.4, PYLON);
      ground.push([0, y * 1.08, H + H * 0.1]);
    }
    for (const x of [-H * 0.018, H * 0.018]) for (const z of [H - H * 0.05, H]) pen.beam([x, -W / 2, z], [x, W / 2, z], t * 1.2, PYLON);
    const n = Math.max(8, Math.round(W / 2));
    for (let i = 0; i <= n; i++) {
      const y = -W / 2 + (W * i) / n;
      pen.beam([-H * 0.018, y, i % 2 ? H : H * 0.95], [H * 0.018, y + (i < n ? W / n : 0), i % 2 ? H * 0.95 : H], t * 0.7, PYLON);
    }
    for (const y of [-W / 2, 0, W / 2]) insulator(0, y, H * 0.95);
    return { phases, ground };
  }

  if (variant === 'kv330') {
    // «рюмка»: сужающаяся стойка, расходящиеся подкосы и верхняя траверса
    const waist = H * 0.62;
    mastSection(pen, 0, 0, 0, waist, H * 0.2, H * 0.06, Math.round(waist / 3.2), t, color, true);
    for (const s of [-1, 1]) {
      for (const x of [-H * 0.025, H * 0.025]) {
        pen.beam([x, s * H * 0.03, waist], [x * 0.6, s * W * 0.3, H * 0.92], t * 1.4, PYLON);
        pen.beam([x, s * H * 0.01, waist + H * 0.05], [x * 0.6, s * W * 0.22, H * 0.92], t, PYLON);
      }
      for (let k = 0.15; k < 1; k += 0.17) {
        pen.beam([0, s * (H * 0.03 + (W * 0.3 - H * 0.03) * k), waist + (H * 0.92 - waist) * k], [0, s * (H * 0.01 + (W * 0.22 - H * 0.01) * (k + 0.1)), waist + H * 0.05 + (H * 0.87 - waist) * (k + 0.1)], t * 0.7, PYLON);
      }
      pen.beam([0, s * W * 0.3, H * 0.92], [0, s * W * 0.34, H], t * 1.4, PYLON);
      ground.push([0, s * W * 0.34, H]);
      arm(H * 0.92, s * W * 0.26, s * W * 0.5, H * 0.05, H * 0.035);
    }
    for (const x of [-H * 0.015, H * 0.015]) for (const z of [H * 0.92, H * 0.945]) pen.beam([x, -W * 0.3, z], [x, W * 0.3, z], t, PYLON);
    for (const y of [-W / 2, 0, W / 2]) insulator(0, y, H * 0.92);
    feet(H * 0.1);
    pen.shadow(0, 0, H * 0.14, H * 0.14);
    return { phases, ground };
  }

  // анкерно-промежуточная опора «башенного» типа: 35 и 110 кВ
  const levels = variant === 'kv35' ? [{ z: 0.88, w: 0.8 }, { z: 0.75, w: 1 }] : [{ z: 0.86, w: 0.75 }, { z: 0.74, w: 1 }, { z: 0.62, w: 0.8 }];
  const neck = H * (variant === 'kv35' ? 0.62 : 0.5);
  const base = H * 0.2; const mid = H * 0.065; const top = H * 0.035;
  mastSection(pen, 0, 0, 0, neck, base, mid, Math.max(3, Math.round(neck / 3.4)), t, color, true);
  mastSection(pen, 0, 0, neck, H * 0.9, mid, top, Math.max(3, Math.round((H * 0.9 - neck) / 2.4)), t * 0.85, color, true);
  mastSection(pen, 0, 0, H * 0.9, H, top, 0.15, 3, t * 0.7, color, false);
  ground.push([0, 0, H]);
  levels.forEach((l, i) => {
    const sides = variant === 'kv35' && i === 0 ? [1] : [-1, 1];
    for (const s of sides) {
      const end = (s * W * l.w) / 2;
      arm(H * l.z, s * top * 0.5, end, top, H * 0.05);
      insulator(0, end, H * l.z);
    }
  });
  feet(base / 2);
  pen.shadow(0, 0, base * 0.7, base * 0.7);
  return { phases, ground };
}

export function buildPowerLine(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const { stations, spans } = spansOf(axis, o.spacing);
  let attach = { phases: [] as P3[], ground: [] as P3[] };
  for (const s of stations) attach = pylon(pen.at(s.x, s.y, s.deg), o.variant, o.height, o.width);
  for (const sp of spans) {
    // провода между фазами идут разными высотами и провисают; грозотрос натянут сильнее
    const sag = Math.min(o.height * 0.28, sp.length * 0.028);
    stringWires(pen, sp.a, sp.b, attach.phases, sag, 18);
    stringWires(pen, sp.a, sp.b, attach.ground, sag * 0.55, 18);
  }
}
