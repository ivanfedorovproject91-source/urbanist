/** Заборы: набираются целыми секциями по длине линии, поэтому при растягивании не искажаются. */
import type { FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { Pen, rng } from './kit';
import { spansOf } from './lines';

const CONCRETE = 0xb4b0a6;
export const FENCE_SECTION: Record<string, number> = { po2: 2.5, barbed: 2.5, profnastil: 2.5, picket: 2.5, planks: 2.5, rabitz: 2.5, forged: 2.5, low: 2 };
export const FENCE_COLORS: Record<string, number> = { po2: CONCRETE, barbed: 0xa6a298, profnastil: 0x6e3b34, picket: 0x6f8a67, planks: 0x8b7258, rabitz: 0x7e888c, forged: 0x2c3133, low: 0x4f7f5a };

export function buildFence(pen: Pen, o: FeatureObject, axis: Vec2[]): void {
  const kind = FENCE_SECTION[o.variant] ? o.variant : 'po2';
  const color = o.color ? hexColor(o.color) : FENCE_COLORS[kind];
  const H = o.height;
  const { stations, spans } = spansOf(axis, FENCE_SECTION[kind]);
  // очень длинные заборы упрощаются, чтобы не перегружать видеокарту
  const detailed = spans.length <= 200;
  const r = rng(o.seed);
  for (const sp of spans) {
    const p = pen.at((sp.a.x + sp.b.x) / 2, (sp.a.y + sp.b.y) / 2, sp.deg);
    section(p, kind, sp.length, H, color, detailed, r);
    p.quad([-sp.length / 2, -0.35, 0.062], [sp.length / 2, -0.35, 0.062], [sp.length / 2, 0.35, 0.062], [-sp.length / 2, 0.35, 0.062], 0x000000, 'shadow');
  }
  for (const s of stations) post(pen.at(s.x, s.y, s.deg), kind, H, color);
}

function post(p: Pen, kind: string, H: number, color: number): void {
  if (kind === 'po2' || kind === 'barbed') {
    p.box(0, 0, 0, 0.18, 0.22, H + 0.02, shade(CONCRETE, -0.1));
    p.box(0, 0, 0, 0.34, 0.7, 0.18, shade(CONCRETE, -0.18));
    if (kind === 'barbed') for (const y of [-0.28, 0.28]) p.beam([0, 0, H - 0.05], [0, y, H + 0.42], 0.05, 0x55595c);
    return;
  }
  if (kind === 'forged') {
    p.box(0, 0, 0, 0.12, 0.12, H + 0.08, shade(color, -0.1));
    p.cone(0, 0, H + 0.08, 0.09, 0.14, color, 6);
    return;
  }
  if (kind === 'low') { p.cylinder(0, 0, 0, 0.035, H + 0.04, shade(color, -0.15), 6); return; }
  const wooden = kind === 'picket' || kind === 'planks';
  p.box(0, 0, 0, 0.09, 0.09, H + (wooden ? 0.04 : 0.1), wooden ? shade(0x7a6048, -0.1) : 0x5a6063);
}

function section(p: Pen, kind: string, L: number, H: number, color: number, detailed: boolean, r: () => number): void {
  const half = L / 2;
  switch (kind) {
    case 'po2':
    case 'barbed': {
      const x0 = -half + 0.08; const x1 = half - 0.08;
      p.box(0, 0, 0.12, x1 - x0, 0.09, H - 0.12, color, 'concrete', 3);
      if (detailed) diamonds(p, x0 + 0.1, x1 - 0.1, 0.34, H - 0.2, color);
      p.box(0, 0, H - 0.07, x1 - x0, 0.14, 0.07, shade(color, -0.06));
      if (kind === 'barbed') {
        for (const [y, z] of [[-0.28, H + 0.42], [-0.15, H + 0.2], [0.15, H + 0.2], [0.28, H + 0.42]] as const) p.wire([-half, y, z], [half, y, z]);
        if (detailed) {
          // спираль колючей ленты
          const turns = Math.max(2, Math.round(L / 0.4));
          let prev: P3 | null = null;
          for (let i = 0; i <= turns * 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            const next: P3 = [-half + (L * i) / (turns * 7), Math.cos(a) * 0.2, H + 0.3 + Math.sin(a) * 0.2];
            if (prev) p.wire(prev, next);
            prev = next;
          }
        }
      }
      return;
    }
    case 'profnastil': {
      const rib = detailed ? 0.23 : L;
      const n = Math.max(1, Math.round(L / rib));
      const w = (L - 0.09) / n;
      const light = shade(color, 0.08); const dark = shade(color, -0.12);
      for (let i = 0; i < n; i++) {
        const x = -half + 0.045 + i * w;
        if (!detailed) { p.box(x + w / 2, 0, 0.08, w, 0.04, H - 0.08, color); continue; }
        const pts: Array<[number, number]> = [[x, -0.015], [x + w * 0.35, -0.015], [x + w * 0.5, 0.015], [x + w * 0.85, 0.015], [x + w, -0.015]];
        for (let k = 0; k + 1 < pts.length; k++) {
          p.quad([pts[k][0], pts[k][1], 0.08], [pts[k + 1][0], pts[k + 1][1], 0.08], [pts[k + 1][0], pts[k + 1][1], H], [pts[k][0], pts[k][1], H], k % 2 ? dark : k ? light : color);
        }
      }
      p.box(0, 0, H, L - 0.09, 0.07, 0.04, dark);
      return;
    }
    case 'picket': {
      for (const z of [H * 0.28, H * 0.72]) p.box(0, 0.03, z, L, 0.035, 0.08, shade(color, -0.2));
      const step = detailed ? 0.15 : 0.3;
      const n = Math.max(1, Math.floor((L - 0.1) / step));
      const w = Math.min(0.09, step * 0.65);
      for (let i = 0; i < n; i++) {
        const x = -half + (L / n) * (i + 0.5);
        const c = shade(color, (r() - 0.5) * 0.14);
        const top = H - 0.07;
        p.box(x, 0, 0.1, w, 0.022, top - 0.1, c);
        p.tri([x - w / 2, -0.011, top], [x + w / 2, -0.011, top], [x, -0.011, H], c);
        p.tri([x + w / 2, 0.011, top], [x - w / 2, 0.011, top], [x, 0.011, H], c);
      }
      return;
    }
    case 'planks': {
      const n = detailed ? Math.max(1, Math.round((L - 0.09) / 0.17)) : 3;
      const w = (L - 0.09) / n;
      for (let i = 0; i < n; i++) {
        const x = -half + 0.045 + w * (i + 0.5);
        p.box(x, 0, 0.08, w * 0.94, 0.03, H - 0.08 - r() * 0.04, shade(color, (r() - 0.5) * 0.24));
      }
      return;
    }
    case 'rabitz': {
      p.quad([-half, 0, 0.12], [half, 0, 0.12], [half, 0, H - 0.04], [-half, 0, H - 0.04], color, 'chainlink', { u0: 0, v0: 0, u1: L / 0.8, v1: (H - 0.16) / 0.8 });
      for (const z of [0.12, H - 0.04]) p.beam([-half, 0, z], [half, 0, z], 0.035, shade(color, -0.2));
      return;
    }
    case 'forged': {
      for (const z of [0.22, H - 0.28]) p.box(0, 0, z, L, 0.035, 0.05, color);
      const n = Math.max(1, Math.floor(L / (detailed ? 0.16 : 0.32)));
      for (let i = 1; i < n; i++) {
        const x = -half + (L * i) / n;
        p.beam([x, 0, 0.1], [x, 0, H - 0.08], 0.028, color);
        if (detailed) p.cone(x, 0, H - 0.08, 0.035, 0.12, color, 4);
      }
      if (detailed) for (let i = 0; i < 10; i++) {
        // кольца между верхними перекладинами
        const a = (i / 10) * Math.PI * 2; const b = ((i + 1) / 10) * Math.PI * 2;
        p.beam([Math.cos(a) * 0.09, 0, H - 0.16 + Math.sin(a) * 0.09], [Math.cos(b) * 0.09, 0, H - 0.16 + Math.sin(b) * 0.09], 0.02, color);
      }
      return;
    }
    default: {
      // низкая дворовая оградка из труб с «лесенкой»
      p.beam([-half, 0, H], [half, 0, H], 0.05, color);
      p.beam([-half, 0, H * 0.45], [half, 0, H * 0.45], 0.04, color);
      const n = Math.max(2, Math.round(L / 0.25));
      for (let i = 1; i < n; i++) p.beam([-half + (L * i) / n, 0, H * 0.45], [-half + (L * i) / n + (i % 2 ? 0.12 : -0.12), 0, H], 0.03, i % 2 ? 0xd6b43c : color);
    }
  }
}

/** Рельеф панели ПО-2: ряды выпуклых ромбов с обеих сторон. */
function diamonds(p: Pen, x0: number, x1: number, z0: number, z1: number, color: number): void {
  const cols = Math.max(2, Math.round((x1 - x0) / 0.46));
  const rows = Math.max(1, Math.round((z1 - z0) / 0.52));
  const w = (x1 - x0) / cols; const h = (z1 - z0) / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const cx = x0 + w * (i + 0.5); const cz = z0 + h * (j + 0.5);
      for (const side of [-1, 1]) {
        const y = side * 0.046; const apex: P3 = [cx, side * 0.1, cz];
        const pts: P3[] = [[cx - w / 2, y, cz], [cx, y, cz - h / 2], [cx + w / 2, y, cz], [cx, y, cz + h / 2]];
        const tones = [-0.12, -0.04, 0.1, 0.04];
        for (let k = 0; k < 4; k++) {
          const a = pts[k]; const b = pts[(k + 1) % 4];
          if (side < 0) p.tri(a, b, apex, shade(color, tones[k])); else p.tri(b, a, apex, shade(color, tones[k]));
        }
      }
    }
  }
}

/**
 * Забор по прямой между двумя точками (для оград участков, построенных внутри других объектов).
 * Те же секции и столбы, что у линейного забора, поэтому вид совпадает.
 */
export function fenceRun(pen: Pen, a: Vec2, b: Vec2, kind: string, H: number, color: number, r: () => number, detailed = true): void {
  const was = pen.uvShift;
  pen.uvShift = 16;
  drawRun(pen, a, b, kind, H, color, r, detailed);
  pen.uvShift = was;
}

function drawRun(pen: Pen, a: Vec2, b: Vec2, kind: string, H: number, color: number, r: () => number, detailed: boolean): void {
  const k = FENCE_SECTION[kind] ? kind : 'picket';
  const { stations, spans } = spansOf([a, b], FENCE_SECTION[k]);
  for (const sp of spans) {
    const p = pen.at((sp.a.x + sp.b.x) / 2, (sp.a.y + sp.b.y) / 2, sp.deg);
    section(p, k, sp.length, H, color, detailed, r);
  }
  for (const s of stations) post(pen.at(s.x, s.y, s.deg), k, H, color);
}
