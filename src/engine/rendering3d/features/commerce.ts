/**
 * Торговля и услуги: торговые центры, магазины, быстрое питание, автосервисы и заправки.
 * Все заведения вымышленные, со своим оформлением; названия на вывесках задаёт пользователь.
 */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { atlasPanel, CONCRETE, DARK, face, glazing, hex, inkOn, panel, railing, roof, SIDES, signWidth, slab, STEEL, steps, type RoofKind, type Side } from './arch';
import { rng, type Pen } from './kit';
import { parked } from './yard';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const blankSides = (o: FeatureObject): Set<string> => new Set(o.blank.split(',').filter(Boolean));

function paving(p: Pen, L: number, W: number, z: number, color: number, k: 'tile' | 'asphalt' | 'concrete', tile: number, cy = 0, cx = 0): void {
  p.quad([cx - L / 2, cy - W / 2, z], [cx + L / 2, cy - W / 2, z], [cx + L / 2, cy + W / 2, z], [cx - L / 2, cy + W / 2, z], color, k, { u0: 0, v0: 0, u1: L / tile, v1: W / tile });
}

/** Дверной блок входа: стеклянные двери в тёмной раме. */
function doors(q: Pen, width: number, z0: number, h: number, d: number): void {
  panel(q, -width / 2 - 0.15, width / 2 + 0.15, z0, z0 + h + 0.15, d, DARK);
  glazing(q, -width / 2, width / 2, z0, z0 + h, d + 0.03, 1.5, 'shopfront');
}

// ---------------------------------------------------------------- торговые центры

const MALL_COLORS: Record<string, [number, number]> = {
  modern: [0xd9d6cc, 0x2f6f8f], glass: [0xcfd6da, 0x35546b], wave: [0xe8e6df, 0xb5392f], hyper: [0xdcdbd5, 0x3d7a58], brick: [0xa55c45, 0x39332f],
};

export function mall(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant in MALL_COLORS ? o.variant : 'modern';
  const wall = colorOr(o.color, MALL_COLORS[v][0]);
  const accent = colorOr(o.accent, MALL_COLORS[v][1]);
  const floors = Math.max(1, Math.round(o.tiers));
  const fh = H / floors;
  const ground = Math.min(fh, 4.6);
  const glassShare = o.density;
  const blank = blankSides(o);
  const wallKey = v === 'brick' ? 'brick' : v === 'hyper' ? 'metal' : 'plaster';
  const wallTile = v === 'brick' ? 2 : v === 'hyper' ? 2.4 : 7;
  const entranceW = clamp(L * 0.2, 4, 18);

  paving(p, L + 5, W + 5, 0.045, 0x9c988e, 'tile', 3);
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    const hw = len / 2;
    const closed = blank.has(side);
    panel(q, -hw, hw, 0, H, 0, wall, wallKey, wallTile);
    slab(q, -hw - 0.1, hw + 0.1, 0, 0.45, 0.14, 0x6b6963);
    const bays = clamp(Math.round(len / 6), 1, 80);
    const bw = len / bays;
    const lit = (i: number): boolean => ((i * 0.618 + (o.seed % 7) * 0.13) % 1) < glassShare;
    const front = side === 'front';

    if (v === 'modern') {
      // кассеты: швы по этажам и по пролётам, вертикальные стеклянные полосы
      for (let f = 1; f < floors; f++) panel(q, -hw, hw, fh * f - 0.05, fh * f + 0.05, 0.015, shade(wall, -0.22));
      for (let i = 1; i < bays * 2; i++) panel(q, -hw + (bw / 2) * i - 0.025, -hw + (bw / 2) * i + 0.025, 0.45, H, 0.012, shade(wall, -0.16));
      if (!closed) {
        for (let i = 0; i < bays; i++) {
          if (!lit(i)) { if (i % 3 === 1) panel(q, -hw + bw * i + 0.2, -hw + bw * (i + 1) - 0.2, ground + 0.5, H - 1, 0.02, shade(accent, (i % 2) * 0.18)); continue; }
          const u0 = -hw + bw * i + bw * 0.14; const u1 = -hw + bw * (i + 1) - bw * 0.14;
          const top = H - Math.min(1.6, H * 0.14);
          for (let f = 0; f < floors; f++) {
            const z0 = Math.max(fh * f, 0.5); const z1 = Math.min(fh * (f + 1), top);
            glazing(q, u0, u1, z0, z1, 0.06, 1.7);
          }
          slab(q, u0 - 0.12, u1 + 0.12, top, top + 0.18, 0.2, accent);
        }
      }
      slab(q, -hw - 0.15, hw + 0.15, H - 0.45, H + 0.1, 0.2, accent);
    } else if (v === 'glass') {
      if (!closed) {
        for (let i = 0; i < bays; i++) {
          const u0 = -hw + bw * i; const u1 = u0 + bw;
          if (!lit(i) && glassShare < 0.95) continue;
          for (let f = 0; f < floors; f++) glazing(q, u0, u1, Math.max(0.45, fh * f), fh * (f + 1) - 0.25, 0.05, 1.6);
        }
        for (let i = 0; i <= bays; i++) slab(q, -hw + bw * i - 0.07, -hw + bw * i + 0.07, 0.45, H, 0.22, 0xd9dee1);
      }
      for (let f = 1; f <= floors; f++) slab(q, -hw - 0.1, hw + 0.1, fh * f - 0.25, fh * f + (f === floors ? 0.25 : 0), 0.14, f === floors ? accent : shade(accent, 0.45));
    } else if (v === 'wave') {
      const split = Math.max(ground, H * 0.52);
      if (!closed) {
        glazing(q, -hw + 0.8, hw - 0.8, 0.45, ground - 0.5, 0.05, 2.4, 'shopfront');
        if (H - split > 1.4) {
          panel(q, -hw, hw, split, H, 0.05, accent);
          glazing(q, -hw + 0.5, hw - 0.5, split + 0.5, H - 0.35, 0.09, 2.2);
          for (let i = 0; i <= bays; i++) slab(q, clamp(-hw + bw * i, -hw + 0.2, hw - 0.2) - 0.11, clamp(-hw + bw * i, -hw + 0.2, hw - 0.2) + 0.11, split, H, 0.24, accent);
        }
      }
      for (let z = 1.4; z < split - 0.3; z += 1.4) panel(q, -hw, hw, z, z + 0.04, 0.012, shade(wall, -0.18));
      slab(q, -hw - 0.15, hw + 0.15, split - 0.2, split + 0.12, 0.35, 0xf2f1ec);
    } else if (v === 'hyper') {
      slab(q, -hw - 0.2, hw + 0.2, H - Math.min(2.2, H * 0.22), H + 0.25, 0.28, accent);
      panel(q, -hw, hw, ground + 0.2, ground + 0.55, 0.03, accent);
      if (front && !closed) {
        const gw = Math.max(entranceW, (len - 2) * glassShare);
        glazing(q, -gw / 2, gw / 2, 0.15, ground, 0.07, 2.2, 'shopfront');
      }
      if (side === 'back') {
        // зона разгрузки
        const n = clamp(Math.floor(len / 11), 1, 8);
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n - 0.5) * (len - 3);
          atlasPanel(q, u - 1.7, u + 1.7, 1.05, Math.min(4.4, H - 0.8), 0.05, 'gate');
          slab(q, u - 2, u + 2, 0, 1.05, 1.1, CONCRETE, 'concrete', 3);
          slab(q, u - 2.2, u + 2.2, Math.min(4.5, H - 0.7), Math.min(4.7, H - 0.5), 1.2, 0x747a7d);
        }
      }
    } else {
      // лофт: большие окна в тёмных переплётах, кирпичные пилястры
      const winBays = clamp(Math.round(len / 4.2), 1, 100);
      const ww = len / winBays;
      for (let i = 0; i <= winBays; i++) slab(q, clamp(-hw + ww * i, -hw + 0.3, hw - 0.3) - 0.28, clamp(-hw + ww * i, -hw + 0.3, hw - 0.3) + 0.28, 0.45, H, 0.18, shade(wall, -0.1), 'brick', 2);
      for (let f = 0; f < floors; f++) {
        if (!closed) {
          for (let i = 0; i < winBays; i++) {
            if (((i * 0.618 + f * 0.31) % 1) >= glassShare + 0.2) continue;
            const u = -hw + ww * (i + 0.5);
            const z0 = fh * f + Math.min(0.9, fh * 0.22); const z1 = fh * (f + 1) - Math.min(0.55, fh * 0.14);
            panel(q, u - ww * 0.34, u + ww * 0.34, z0 - 0.1, z1 + 0.14, 0.04, accent);
            atlasPanel(q, u - ww * 0.31, u + ww * 0.31, z0, z1, 0.07, f === 0 ? 'shopfront' : 'industrial', 0xe8eef2);
            slab(q, u - ww * 0.36, u + ww * 0.36, z1 + 0.14, z1 + 0.34, 0.1, shade(wall, -0.22));
          }
        }
        if (f > 0) slab(q, -hw - 0.1, hw + 0.1, fh * f - 0.12, fh * f + 0.1, 0.22, shade(wall, -0.18));
      }
      slab(q, -hw - 0.3, hw + 0.3, H - 0.35, H + 0.15, 0.4, accent);
    }

    // название — на передней стороне, на длинных боковых — тоже
    if (o.sign && front) {
      const sh = clamp(H * 0.18, 1.1, 4.2);
      const sw = signWidth(o.sign, sh, len * 0.8);
      const z = H - sh / 2 - clamp(H * 0.08, 0.5, 1.6);
      slab(q, -sw / 2 - 0.35, sw / 2 + 0.35, z - sh / 2 - 0.2, z + sh / 2 + 0.2, 0.38, accent);
      q.sign(0, -0.4, z, sw, sh, o.sign, inkOn(accent));
    } else if (o.sign && (side === 'right' || side === 'left') && len >= 22 && H >= 7) {
      const sh = clamp(H * 0.09, 0.8, 2.2);
      const sw = signWidth(o.sign, sh, len * 0.6);
      const z = H - sh / 2 - clamp(H * 0.1, 0.6, 1.8);
      slab(q, -sw / 2 - 0.25, sw / 2 + 0.25, z - sh / 2 - 0.15, z + sh / 2 + 0.15, 0.32, accent);
      q.sign(0, -0.34, z, sw, sh, o.sign, inkOn(accent));
    }
  }

  // главный вход
  const { q } = face(p, 'front', L, W);
  const eh = Math.min(ground - 0.6, H - 1.2);
  const portalTop = Math.min(H * 0.62, ground + 2.4);
  if (v !== 'hyper' && H > 6) {
    slab(q, -entranceW / 2 - 0.7, -entranceW / 2 - 0.2, 0, portalTop, 1.1, shade(accent, -0.08));
    slab(q, entranceW / 2 + 0.2, entranceW / 2 + 0.7, 0, portalTop, 1.1, shade(accent, -0.08));
    glazing(q, -entranceW / 2 - 0.2, entranceW / 2 + 0.2, eh + 0.55, portalTop, 0.5, 1.6);
  }
  doors(q, entranceW - 0.6, 0.3, Math.max(2.2, eh - 0.3), 0.52);
  slab(q, -entranceW / 2 - 1.2, entranceW / 2 + 1.2, eh + 0.25, eh + 0.6, 2.4, accent);
  for (const s of [-1, 1]) q.cylinder(s * (entranceW / 2 + 0.8), -2.15, 0, 0.12, eh + 0.3, STEEL, 8);
  steps(q, entranceW + 1.4, 0.3, 2.4);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) q.cylinder(s * (entranceW / 2 + 2 + i * 1.1), -2.6, 0, 0.1, 0.75, 0x565c60, 8);
  if (L >= 34) {
    for (const s of [-1, 1]) {
      const u = s * (entranceW / 2 + 6.5);
      q.cylinder(u, -2.8, 0, 0.1, 5.2, 0xc7cbcd, 8);
      q.box(u + 0.55, -2.8, 3.4, 1, 0.05, 1.7, s < 0 ? accent : 0xf0eee6);
    }
  }

  const kind = (o.roof || (v === 'wave' ? 'wave' : 'flat')) as RoofKind;
  const rise = kind === 'wave' ? clamp(H * 0.2, 1.2, 7) : kind === 'arch' ? clamp(W * 0.13, 1.5, 12) : kind === 'gable' ? clamp(W * 0.12, 1.2, 9) : 1;
  const roofColor = kind === 'flat' || kind === 'skylight' ? 0x77766f : o.accent ? accent : v === 'wave' ? accent : 0x8c969c;
  roof(p, kind, L, W, H, rise, roofColor, wall, v === 'brick' ? shade(wall, -0.2) : shade(wall, -0.06), o.seed);
  p.shadow(0, 0, L / 2 + 2, W / 2 + 2, 0.055);
}

// ---------------------------------------------------------------- магазины

const SHOP_COLORS: Record<string, [number, number]> = {
  grocery: [0xd9d3c4, 0x2f5f9e], discounter: [0xe6e4dc, 0x15807a], super: [0xd8ceb4, 0x2e5e46], gastronom: [0xc8ab74, 0x6f302a],
  pharmacy: [0xeeeeea, 0x2f8f55], bakery: [0xd9bf97, 0x77492a], flowers: [0xe4e1d9, 0x80517f], hardware: [0xb9bfc2, 0xc07426],
};

function awning(q: Pen, u0: number, u1: number, z: number, depth: number, color: number): void {
  const n = clamp(Math.round((u1 - u0) / 0.6), 2, 80);
  const w = (u1 - u0) / n;
  for (let i = 0; i < n; i++) {
    const a = u0 + w * i; const b = a + w; const c = i % 2 ? 0xf1ede2 : color;
    q.quad([a, -depth, z - 0.55], [b, -depth, z - 0.55], [b, -0.05, z], [a, -0.05, z], c);
    q.quad([a, -depth, z - 0.75], [b, -depth, z - 0.75], [b, -depth, z - 0.55], [a, -depth, z - 0.55], c);
  }
}

export function bin(p: Pen, x: number, y: number, z = 0): void {
  p.cylinder(x, y, z, 0.24, 0.7, 0x4b5552, 10, false);
  p.disc(x, y, z + 0.62, 0.22, 0x1f2224, 10);
}

export function shop(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant in SHOP_COLORS ? o.variant : 'grocery';
  const wall = colorOr(o.color, SHOP_COLORS[v][0]);
  const accent = colorOr(o.accent, SHOP_COLORS[v][1]);
  const blank = blankSides(o);
  const key = v === 'hardware' ? 'metal' : v === 'gastronom' || v === 'bakery' ? 'plaster' : 'panel';
  const fascia = clamp(H * 0.3, 0.85, 2.1);
  const fz = H - fascia - 0.15;
  const doorW = clamp(L * 0.14, 1.6, 3.2);
  const doorU = L >= 14 ? -L * 0.18 : 0;

  paving(p, L + 2, 2.6, 0.05, 0xa7a298, 'tile', 3, -W / 2 - 1.1);
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    const hw = len / 2;
    panel(q, -hw, hw, 0, H, 0, wall, key, key === 'metal' ? 2 : key === 'panel' ? 3 : 7);
    slab(q, -hw - 0.05, hw + 0.05, 0, 0.4, 0.08, 0x6d6a64);
    const closed = blank.has(side);
    if (side === 'front') {
      if (!closed) {
        const sill = v === 'gastronom' ? 0.9 : 0.55;
        const top = Math.min(fz - 0.25, v === 'gastronom' ? H - 1.7 : 3.3);
        const margin = 0.5;
        const avail = len - margin * 2;
        const gw = Math.max(Math.min(avail, doorW + 1.6), avail * o.density);
        const g0 = clamp(doorU - gw / 2, -hw + margin, hw - margin - gw);
        const g1 = g0 + gw;
        const spans: Array<[number, number]> = [[g0, Math.min(g1, doorU - doorW / 2 - 0.2)], [Math.max(g0, doorU + doorW / 2 + 0.2), g1]];
        for (const [a, b] of spans) {
          if (b - a < 0.5) continue;
          if (v === 'gastronom') {
            const n = clamp(Math.round((b - a) / 2.6), 1, 40); const w = (b - a) / n;
            for (let i = 0; i < n; i++) {
              panel(q, a + w * i + 0.18, a + w * (i + 1) - 0.18, sill - 0.12, top + 0.14, 0.04, 0xeae5d6);
              atlasPanel(q, a + w * i + 0.28, a + w * (i + 1) - 0.28, sill, top, 0.07, 'tall');
              slab(q, a + w * i + 0.1, a + w * (i + 1) - 0.1, top + 0.14, top + 0.34, 0.12, 0xeae5d6);
            }
          } else {
            panel(q, a - 0.08, b + 0.08, sill - 0.08, top + 0.08, 0.03, DARK);
            glazing(q, a, b, sill, top, 0.06, 1.8, 'shopfront');
          }
          if (v === 'bakery' || v === 'flowers') awning(q, a - 0.1, b + 0.1, top + 0.45, 1.1, accent);
        }
      }
      // вход: двери, козырёк, крыльцо и пандус
      const d = q.at(doorU, 0);
      doors(d, doorW, 0.45, Math.min(2.5, fz - 0.8), 0.08);
      slab(d, -doorW / 2 - 0.5, doorW / 2 + 0.5, Math.min(3.1, fz - 0.15), Math.min(3.28, fz + 0.03), 1.5, v === 'gastronom' ? 0xb8b2a4 : accent);
      steps(d, doorW + 0.8, 0.45, 1.3);
      railing(d, [-doorW / 2 - 0.75, -0.1, 0.45], [-doorW / 2 - 0.75, -1.25, 0.45], 0.95);
      const ramp = Math.min(4, hw - doorU - doorW / 2 - 0.9);
      if (ramp > 1.4) {
        const a0 = doorW / 2 + 0.55; const a1 = a0 + ramp;
        d.quad([a0, -1.3, 0.45], [a1, -1.3, 0.05], [a1, -0.1, 0.05], [a0, -0.1, 0.45], 0xa9a59b, 'concrete');
        d.tri([a0, -1.3, 0], [a1, -1.3, 0.05], [a0, -1.3, 0.45], 0x8d897f);
        railing(d, [a0, -1.32, 0.45], [a1, -1.32, 0.05], 0.95);
      }
      bin(d, -doorW / 2 - 1.3, -0.7);
      if (L >= 18) for (let i = 0; i < 4; i++) {
        const u = hw - 0.7 - i * 0.6;
        q.beam([u, -1.9, 0], [u, -1.9, 0.75], 0.06, STEEL); q.beam([u, -1.9, 0.75], [u, -1.25, 0.75], 0.06, STEEL); q.beam([u, -1.25, 0.75], [u, -1.25, 0], 0.06, STEEL);
      }
      // вывеска
      slab(q, -hw - 0.12, hw + 0.12, fz, fz + fascia, 0.24, accent);
      panel(q, -hw - 0.12, hw + 0.12, fz - 0.08, fz, 0.245, shade(accent, 0.55));
      const sh = fascia * 0.8;
      const sw = signWidth(o.sign, sh, len - 1.2);
      q.sign(0, -0.265, fz + fascia / 2, sw, sh, o.sign, inkOn(accent));
      if (v === 'pharmacy') {
        // знак аптеки на кронштейне
        const u = hw - 0.4;
        q.box(u, -0.55, fz - 1, 0.14, 0.5, 0.14, DARK);
        q.box(u, -0.9, fz - 1.35, 0.16, 0.34, 0.9, 0x1f9d57);
        q.box(u, -0.9, fz - 1.07, 0.16, 0.9, 0.34, 0x1f9d57);
      }
      if (v === 'flowers') {
        const r = rng(o.seed);
        for (let i = 0; i < Math.min(14, Math.floor(len / 1.1)); i++) {
          const u = -hw + 0.8 + i * 1.05;
          if (Math.abs(u - doorU) < doorW / 2 + 1) continue;
          q.cylinder(u, -0.75, 0.05, 0.22, 0.45, 0x5c6a62, 8);
          for (let k = 0; k < 5; k++) q.cone(u + (r() - 0.5) * 0.3, -0.75 + (r() - 0.5) * 0.3, 0.45, 0.12, 0.28 + r() * 0.2, [0xd4475c, 0xe7b637, 0xf0eee6, 0xa65bb0, 0x4f8a4b][Math.floor(r() * 5)], 6);
        }
      }
    } else if (side === 'back') {
      atlasPanel(q, hw - 3.4, hw - 1.2, 0.1, Math.min(2.9, H - 0.4), 0.04, 'gate');
      if (!closed) for (let u = -hw + 2; u < hw - 5; u += 4) atlasPanel(q, u, u + 1.2, H * 0.55, Math.min(H - 0.5, H * 0.55 + 0.9), 0.04, 'plasticA');
    } else {
      slab(q, -hw - 0.12, hw + 0.12, fz, fz + fascia, 0.14, accent);
      if (!closed) {
        const n = clamp(Math.floor((len - 2) / 3.4), 0, 20);
        const shown = Math.round(n * o.density);
        for (let i = 0; i < shown; i++) {
          const u = -hw + 2 + i * 3.4;
          panel(q, u - 0.06, u + 2.06, 0.9, Math.min(2.9, fz - 0.2) + 0.06, 0.03, DARK);
          glazing(q, u, u + 2, 0.96, Math.min(2.9, fz - 0.2), 0.05, 1, 'shopfront');
        }
      }
      if (len > 9 && closed && o.sign) {
        const sh = fascia * 0.55;
        q.sign(0, -0.16, fz + fascia / 2, signWidth(o.sign, sh, len - 1.5), sh, o.sign, inkOn(accent));
      }
    }
  }
  const gable = o.roof === 'gable';
  roof(p, gable ? 'gable' : 'flat', L, W, H, gable ? clamp(W * 0.16, 1, 4) : 0.7, gable ? shade(accent, -0.2) : 0x77766f, wall, shade(wall, -0.1), o.seed);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.04);
}

// ---------------------------------------------------------------- быстрое питание

const FOOD_COLORS: Record<string, [number, number]> = {
  burger: [0x4b4540, 0xd5701f], chicken: [0xe9e4d8, 0x5d3f86], grill: [0x8c5340, 0xd9a82f], coffee: [0x5b4334, 0x2f5546], shawarma: [0xdbd3bf, 0xa9482b],
};

function table(p: Pen, x: number, y: number, color: number, umbrella: boolean): void {
  p.cylinder(x, y, 0, 0.05, 0.72, STEEL, 6);
  p.cylinder(x, y, 0.72, 0.5, 0.05, 0xded9cc, 12);
  for (const s of [-1, 1]) {
    p.box(x + s * 0.78, y, 0.42, 0.42, 0.42, 0.06, 0x7a5636);
    p.box(x + s * 0.97, y, 0.46, 0.06, 0.42, 0.45, 0x7a5636);
    p.box(x + s * 0.78, y, 0, 0.3, 0.3, 0.42, DARK);
  }
  if (!umbrella) return;
  p.cylinder(x, y, 0.77, 0.03, 1.55, 0xd8d8d2, 6, false);
  p.cone(x, y, 2.15, 1.25, 0.55, color, 8);
}

/** Палатка с шаурмой: белый павильон из сайдинга с окном выдачи, козырьком, жёлтой вывеской и баннерами. */
function shawarmaKiosk(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const wall = o.color ? hexColor(o.color) : 0xe6e7e3;
  const r = rng(o.seed);
  p.quad([-L / 2, -W / 2, 0.04], [L / 2, -W / 2, 0.04], [L / 2, W / 2, 0.04], [-L / 2, W / 2, 0.04], 0x77787a, 'asphalt', { u0: 0, v0: 0, u1: L / 4, v1: W / 4 });
  p.box(0, 0, 0, 4.4, 3, 2.7, wall, 'metal', 1);
  for (let z = 0.15; z < 0.95; z += 0.18) p.box(0, 0, z, 4.44, 3.04, 0.025, shade(wall, -0.15)); // сайдинг
  p.box(0, 0, 2.7, 4.6, 3.2, 0.12, 0x6e7275, 'metal', 1, true);
  // окно выдачи: тёмный проём, стекло, рамы, короб рольставни
  p.box(-0.45, -1.52, 1.05, 2.5, 0.03, 1.15, 0x2a2521);
  for (const x of [-1.7, -0.75, -0.35, 0.8]) p.box(x, -1.55, 1.05, 0.07, 0.04, 1.15, 0xf2f2ee);
  p.box(-0.45, -1.6, 1.0, 2.7, 0.22, 0.07, 0xf2f2ee, 'solid', 0, true);
  p.box(-0.45, -1.6, 2.2, 2.7, 0.18, 0.2, 0xd5d7d8, 'metal', 1, true);
  // козырёк и приоткрытая дверь
  p.quad([-2.5, -2.55, 2.38], [2.3, -2.55, 2.38], [2.3, -1.5, 2.65], [-2.5, -1.5, 2.65], 0xe9e6da, 'metal', { u0: 0, v0: 0, u1: 5, v1: 1 });
  p.box(-2.25, -1.95, 0.05, 0.07, 0.85, 2.15, 0xdcddd9, 'metal', 1);
  // мангальный вертел в окне
  p.tube([0.35, -1.56, 1.15], [0.35, -1.56, 1.95], 0.1, 0.19, 0x9a5a2c, 10, true);
  // вывеска над козырьком и сбоку
  const text = o.sign || 'ШАУРМА';
  for (const q of [p.at(0, -1.55, 0), p.at(2.25, 0, 90)]) {
    q.box(0, 0, 2.82, 3, 0.08, 0.8, 0xf4d21f, 'solid', 0, true);
    q.sign(0, -0.06, 3.22, signWidth(text, 0.55, 2.8), 0.55, text, '#b3201b');
  }
  // баннеры с шашлыком
  const banner = (q: Pen, w: number, z: number, h: number): void => {
    q.box(0, 0, z, w, 0.03, h, 0xf5f5f0, 'solid', 0, true);
    for (let i = 0; i < 3; i++) {
      const bz = z + h * (0.25 + i * 0.25);
      q.beam([-w * 0.42, -0.04, bz - 0.08], [w * 0.42, -0.04, bz + 0.08], 0.03, 0xb08a55);
      for (let k = 0; k < 7; k++) q.box((k - 3) * w * 0.11, -0.04, bz - 0.09 + (k - 3) * 0.022, w * 0.085, 0.05, 0.18, [0x6b2f1a, 0x8a3d1e, 0xc4302b, 0xe0a62c][Math.floor(r() * 4)]);
    }
    q.box(0, -0.03, z + 0.03, w * 0.9, 0.02, h * 0.1, 0x4f8f34);
  };
  banner(p.at(2.22, 0, 90), 2.6, 0.9, 1.5);
  banner(p.at(-0.45, -1.53, 0), 2.3, 0.15, 0.75);
  // высокий столик, табуретка, ведро
  p.box(-0.9, -2.3, 1.05, 0.8, 0.55, 0.05, 0xd9d4c5, 'solid', 0, true);
  for (const x of [-1.22, -0.58]) for (const y of [-2.5, -2.1]) p.box(x, y, 0, 0.06, 0.06, 1.05, 0x8c6a45);
  p.box(0.5, -2.2, 0.55, 0.4, 0.4, 0.05, 0x8c6a45, 'solid', 0, true);
  for (const x of [0.35, 0.65]) for (const y of [-2.35, -2.05]) p.box(x, y, 0, 0.05, 0.05, 0.55, 0x8c6a45);
  p.tube([1.3, -2.0, 0], [1.3, -2.0, 0.35], 0.16, 0.2, 0xdfe1e0, 10, false);
  bin(p, -3, -1.6);
  p.light(0, -2.2, 2.3, 0xffd9a0, 4);
  p.shadow(0, 0, 2.5, 1.7, 0.05);
}

export function fastfood(p: Pen, o: FeatureObject): void {
  if (o.variant === 'shawarma') { shawarmaKiosk(p, o); return; }
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant in FOOD_COLORS ? o.variant : 'burger';
  const wall = colorOr(o.color, FOOD_COLORS[v][0]);
  const accent = colorOr(o.accent, FOOD_COLORS[v][1]);
  const blank = blankSides(o);
  const drive = L >= 20 && v !== 'shawarma';
  const bw = drive ? Math.min(L - 8, L * 0.66) : L - 1.4;
  const bd = clamp(W * 0.58, 4, W - 1.6);
  const bx = drive ? -L / 2 + 1 + bw / 2 : 0;
  const by = W / 2 - 0.6 - bd / 2;
  const yardDepth = W - bd - 0.6;

  paving(p, L, W, 0.05, 0xa9a398, 'tile', 3);
  if (drive) {
    // проезд к окну выдачи
    const x0 = bx + bw / 2 + 0.4; const lane = L / 2 - x0;
    paving(p, lane, W, 0.058, 0x55585c, 'asphalt', 8, 0, x0 + lane / 2);
    for (const y of [-W / 2 + 2.5, 0, W / 2 - 3]) {
      p.quad([x0 + lane / 2 - 0.12, y, 0.1], [x0 + lane / 2 + 0.12, y, 0.1], [x0 + lane / 2 + 0.12, y + 1.4, 0.1], [x0 + lane / 2 - 0.12, y + 1.4, 0.1], 0xe5e5de);
      p.tri([x0 + lane / 2 - 0.5, y + 1.4, 0.1], [x0 + lane / 2 + 0.5, y + 1.4, 0.1], [x0 + lane / 2, y + 2.2, 0.1], 0xe5e5de);
    }
    if (W >= 14) parked(p.at(x0 + Math.min(1.8, lane / 2), by - 1, 90), o.seed + 3);
  }

  const b = p.at(bx, by);
  const wood = v === 'burger' || v === 'coffee';
  const roofBand = clamp(H * 0.22, 0.6, 1.4);
  const gz = H - roofBand - 0.25;
  for (const side of SIDES) {
    const { q, len } = face(b, side, bw, bd);
    const hw = len / 2;
    panel(q, -hw, hw, 0, H, 0, wall, v === 'grill' ? 'brick' : 'plaster', v === 'grill' ? 2 : 7);
    if (wood && side !== 'front') for (let u = -hw + 0.2; u < hw - 0.1; u += 0.42) slab(q, u, u + 0.2, 0.4, gz, 0.06, shade(0x9a6c43, ((Math.round(u * 7) % 3) - 1) * 0.07));
    const closed = blank.has(side) || side === 'back';
    if (!closed) {
      if (v === 'shawarma') {
        if (side === 'front') {
          panel(q, -hw + 0.5, hw - 0.5, 1, gz, 0.03, 0x2c2723);
          glazing(q, -hw + 0.6, hw - 0.6, 1.1, gz - 0.1, 0.05, 1.4, 'shopfront', 0xffe2b0);
          slab(q, -hw + 0.4, hw - 0.4, 0.95, 1.08, 0.5, 0x7a5636);
          // вертел
          q.cylinder(hw * 0.35, -0.2, 1.15, 0.2, 0.75, 0x9a5426, 10);
          awning(q, -hw + 0.3, hw - 0.3, gz + 0.35, 1.2, accent);
        }
      } else {
        const g0 = -hw + 0.35; const g1 = side === 'front' ? hw - 0.35 : side === 'right' ? 0 : hw - 0.35;
        panel(q, g0 - 0.1, g1 + 0.1, 0.25, gz + 0.1, 0.03, DARK);
        glazing(q, g0, g1, 0.35, gz, 0.06, 1.5, 'shopfront');
      }
    }
    if (side === 'front' && v !== 'shawarma') {
      const u = -hw * 0.45;
      doors(q.at(u, 0), 2, 0.15, Math.min(2.45, gz - 0.2), 0.1);
      slab(q, u - 1.6, u + 1.6, Math.min(2.75, gz), Math.min(2.95, gz + 0.2), 1.3, accent);
    }
    if (side === 'right' && drive) {
      const u = len * 0.22;
      panel(q, u - 1, u + 1, 1, 2.35, 0.04, DARK);
      atlasPanel(q, u - 0.85, u + 0.85, 1.1, 2.25, 0.07, 'plasticB', 0xffe8c0);
      slab(q, u - 1.4, u + 1.4, 2.55, 2.75, 1.1, accent);
      q.sign(u, -1.12, 2.65, 2.2, 0.18, 'ОКНО ВЫДАЧИ', inkOn(accent));
    }
    // широкий пояс по верху
    slab(q, -hw - 0.35, hw + 0.35, H - roofBand, H + 0.12, 0.35, accent);
    panel(q, -hw - 0.35, hw + 0.35, H - roofBand - 0.1, H - roofBand, 0.355, shade(accent, 0.6));
    if (o.sign && (side === 'front' || ((side === 'left' || side === 'right') && len > 7))) {
      const sh = roofBand * (side === 'front' ? 0.72 : 0.58);
      q.sign(0, -0.375, H - roofBand / 2 + 0.06, signWidth(o.sign, sh, len - 0.8), sh, o.sign, inkOn(accent));
    }
  }
  roof(b, 'flat', bw, bd, H, 0.5, 0x6f6e68, wall, shade(accent, -0.25), o.seed);
  if (v === 'burger' || v === 'chicken') b.box(-bw * 0.22, 0, H, Math.min(4, bw * 0.3), Math.min(3, bd * 0.4), 1, shade(wall, 0.08));

  // летняя веранда
  if (yardDepth >= 3.4) {
    const y = -W / 2 + Math.min(2, yardDepth / 2);
    const from = bx - bw / 2 + 1.4; const to = bx + bw / 2 - 1.2;
    const door = bx - bw * 0.225;
    for (let x = from, i = 0; x <= to && i < 8; x += 3.1, i++) {
      if (Math.abs(x - door) < 1.9) continue;
      table(p, x, y, i % 2 ? accent : 0xe9e5d9, v !== 'shawarma' || i % 2 === 0);
    }
    bin(p, door + 2, by - bd / 2 - 0.7);
  } else if (v === 'shawarma') bin(p, bx - bw / 2 + 0.2, by - bd / 2 - 0.9);

  // рекламная стела у дороги
  if (L >= 18 && W >= 11 && o.sign) {
    const x = -L / 2 + 1.7; const y = -W / 2 + 0.7;
    const ph = clamp(H * 1.8, 6, 12);
    p.cylinder(x, y, 0, 0.18, ph - 1.6, STEEL, 10);
    p.box(x, y, ph - 1.6, 3.2, 0.4, 1.6, accent, 'solid', 0, true);
    p.sign(x, y - 0.23, ph - 0.8, 3, 1.1, o.sign, inkOn(accent));
    p.at(x, y + 0.23, 180).sign(0, 0, ph - 0.8, 3, 1.1, o.sign, inkOn(accent));
  }
  p.shadow(bx, by, bw / 2 + 0.7, bd / 2 + 0.7, 0.065);
}

// ---------------------------------------------------------------- автосервисы и павильоны

const SERVICE_COLORS: Record<string, [number, number]> = {
  tire: [0xc9c8c0, 0x23282c], auto: [0xd4d1c6, 0x2d5f8e], wash: [0xd6dde0, 0x1f86a8], parts: [0xcfc9ba, 0x9a3c2c], repair: [0xd8d1be, 0x4d6b52], market: [0xb9b5aa, 0x2f6d73],
};

export function tireStack(p: Pen, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const z = i * 0.24;
    p.tube([x, y, z], [x, y, z + 0.22], 0.36, 0.36, i % 2 ? 0x202224 : 0x2a2c2e, 12, true);
    p.disc(x, y, z + 0.226, 0.17, 0x55595c, 10);
  }
}

export function service(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const v = o.variant in SERVICE_COLORS ? o.variant : 'tire';
  const wall = colorOr(o.color, SERVICE_COLORS[v][0]);
  const accent = colorOr(o.accent, SERVICE_COLORS[v][1]);
  const r = rng(o.seed);
  const bd = clamp(W * 0.55, 3.5, 14);
  const by = W / 2 - bd / 2;
  const front = by - bd / 2;
  const apron = front + W / 2;
  paving(p, L + 1, apron + 0.4, 0.05, v === 'market' || v === 'repair' ? 0x9d998f : 0x5f6165, v === 'market' || v === 'repair' ? 'tile' : 'asphalt', v === 'market' || v === 'repair' ? 3 : 8, -W / 2 + apron / 2);

  if (v === 'market') {
    const n = clamp(Math.floor(L / 3.4), 1, 22);
    const step = L / n;
    const colors = [0x2f6d73, 0x9a4a3c, 0x4f7a56, 0x3f5f8e, 0xb48a35, 0x6d5a7e];
    const names = ['ОВОЩИ ФРУКТЫ', 'МЯСО', 'МОЛОКО', 'ХЛЕБ', 'РЫБА', 'СЕМЕНА', 'ОДЕЖДА', 'МЁД', 'СПЕЦИИ'];
    for (let i = 0; i < n; i++) {
      const q = p.at(((i + 0.5) / n - 0.5) * L, by);
      const c = colors[(i + o.seed) % colors.length];
      const w = step - 0.18; const d = bd;
      q.box(0, 0.15, 0, w, d - 0.3, H - 1.1, shade(wall, (r() - 0.5) * 0.12), 'metal', 2);
      panel(q.at(0, -d / 2 + 0.3), -w / 2 + 0.2, w / 2 - 0.2, 1, H - 1.5, 0.02, 0x2d2925);
      for (let k = 0; k < 4; k++) for (let m = 0; m < 2; m++) q.box(-w / 2 + 0.55 + (k * (w - 1.1)) / 3, -d / 2 + 0.1 - m * 0.3, 0.95 - m * 0.12, (w - 1.2) / 4, 0.26, 0.16, [0xc9503a, 0xd9a12f, 0x6b9a3a, 0x8a4a6b, 0xd8c9a0][Math.floor(r() * 5)]);
      q.box(0, -d / 2 + 0.1, 0, w - 0.3, 0.55, 0.9, 0x7a6248);
      awning(q.at(0, -d / 2 + 0.3), -w / 2, w / 2, H - 0.95, 1.2, c);
      q.box(0, 0, H - 0.9, w, d, 0.75, c);
      q.sign(0, -d / 2 - 0.02, H - 0.52, w - 0.35, 0.45, names[(i + o.seed) % names.length], '#ffffff');
    }
    if (o.sign) {
      const q = p.at(0, front);
      const sw = signWidth(o.sign, 0.7, L - 0.4);
      for (const s of [-1, 1]) q.box((s * sw) / 2, 0.05, H - 0.2, 0.1, 0.1, 0.9, DARK);
      q.box(0, 0.08, H, sw + 0.3, 0.08, 0.9, accent, 'solid', 0, true);
      q.sign(0, 0.02, H + 0.45, sw, 0.7, o.sign, inkOn(accent));
    }
    p.shadow(0, by, L / 2 + 0.5, bd / 2 + 0.6);
    return;
  }

  const b = p.at(0, by);
  const key = v === 'wash' ? 'panel' : 'metal';
  const fascia = clamp(H * 0.24, 0.7, 1.4);
  const fz = H - fascia;
  const officeW = v === 'auto' && L >= 12 ? Math.min(6, L * 0.3) : v === 'tire' && L >= 9 ? Math.min(3.5, L * 0.26) : 0;
  const bays = v === 'parts' || v === 'repair' ? 0 : clamp(Math.floor((L - officeW - 0.4) / 4.4), 1, 14);
  for (const side of SIDES) {
    const { q, len } = face(b, side, L, bd);
    const hw = len / 2;
    panel(q, -hw, hw, 0, H, 0, side === 'front' ? wall : shade(wall, -0.07), key, key === 'metal' ? 2 : 3);
    slab(q, -hw - 0.05, hw + 0.05, 0, 0.35, 0.07, 0x65625c);
    slab(q, -hw - 0.1, hw + 0.1, fz, H + 0.1, side === 'front' ? 0.2 : 0.08, accent);
  }
  const f = face(b, 'front', L, bd).q;
  if (bays > 0) {
    const bw = (L - officeW) / bays;
    for (let i = 0; i < bays; i++) {
      const u = -L / 2 + bw * (i + 0.5);
      const gw = Math.min(bw - 0.7, 4.2); const gh = Math.min(fz - 0.3, 3.8);
      panel(f, u - gw / 2 - 0.14, u + gw / 2 + 0.14, 0, gh + 0.14, 0.03, v === 'wash' ? accent : 0x4c5154);
      const open = v === 'wash' || (i + o.seed) % bays === 0;
      if (open) {
        panel(f, u - gw / 2, u + gw / 2, 0.02, gh, 0.045, 0x24262a);
        if (v === 'wash') {
          for (let k = 0; k < 7; k++) panel(f, u - gw / 2 + (gw / 7) * k + 0.05, u - gw / 2 + (gw / 7) * (k + 1) - 0.05, gh * (k % 2 ? 0.55 : 0.42), gh, 0.07, k % 2 ? 0x3f9fc4 : 0x7cc4da);
          paving(f, gw + 0.6, 3, 0.07, 0x6f8087, 'concrete', 3, -1.6, u);
        } else {
          panel(f, u - gw / 2, u + gw / 2, gh - 0.5, gh, 0.07, 0x8b9092, 'metal', 1);
          for (const s of [-1, 1]) f.box(u + s * 1.15, -0.1, 0, 0.18, 0.14, Math.min(2.4, gh - 0.6), 0xc9a02c);
        }
      } else atlasPanel(f, u - gw / 2, u + gw / 2, 0.02, gh, 0.06, 'gate');
      f.sign(u, -0.075, gh + 0.34, 0.7, 0.34, String(i + 1), '#20262a', '#e8e5da');
    }
    if (officeW > 0) {
      const u = L / 2 - officeW / 2;
      doors(f.at(u - officeW * 0.18, 0), 1.2, 0.1, Math.min(2.3, fz - 0.4), 0.05);
      if (officeW > 3) { panel(f, u + officeW * 0.1, u + officeW * 0.42, 0.95, 2.35, 0.03, DARK); glazing(f, u + officeW * 0.12, u + officeW * 0.4, 1, 2.3, 0.05, 1, 'shopfront'); }
    }
    // колёса, бочки, машины перед боксами
    for (let i = 0; i < (v === 'tire' ? 5 : 2); i++) {
      if (v === 'wash') break;
      tireStack(p, -L / 2 + 0.5 + (i % 3) * 0.82, front - 0.65 - Math.floor(i / 3) * 0.85, 2 + Math.floor(r() * 4));
    }
    if (v !== 'wash') {
      p.cylinder(L / 2 - 0.55, front - 0.7, 0, 0.3, 0.9, 0x3f5f8e, 10);
      p.box(L / 2 - 1.6, front - 0.65, 0, 0.8, 0.5, 0.55, 0xb23a2c);
    }
    if (apron >= 5.4) {
      parked(p.at(-L / 2 + bw * 0.5, front - 2.9, 90), o.seed + 1);
      if (bays >= 3) parked(p.at(-L / 2 + bw * 2.5, front - 2.9, 90), o.seed + 5);
    }
    // вывеска на столбе в виде колеса у шиномонтажа
    if (v === 'tire' && apron >= 3) {
      const x = L / 2 - 0.4; const y = -W / 2 + 0.7;
      p.cylinder(x, y, 0, 0.07, 2.2, STEEL, 8);
      p.tube([x, y - 0.14, 2.75], [x, y + 0.14, 2.75], 0.62, 0.62, 0x1f2123, 16, true);
      p.tube([x, y - 0.16, 2.75], [x, y + 0.16, 2.75], 0.3, 0.3, 0xd9d9d2, 12, true);
    }
  } else {
    const n = v === 'repair' ? clamp(Math.floor(L / 3.2), 1, 12) : 1;
    const w = L / n;
    for (let i = 0; i < n; i++) {
      const u = -L / 2 + w * (i + 0.5);
      if (v === 'repair') {
        doors(f.at(u - w * 0.25, 0), Math.min(1, w * 0.3), 0.1, Math.min(2.2, fz - 0.4), 0.04);
        panel(f, u + w * 0.0, u + w * 0.4, 0.95, Math.min(2.3, fz - 0.3), 0.03, DARK);
        glazing(f, u + w * 0.03, u + w * 0.37, 1, Math.min(2.25, fz - 0.35), 0.05, 1, 'shopfront');
        slab(f, u - w / 2 + 0.1, u + w / 2 - 0.1, fz - 0.25, fz - 0.13, 0.9, shade(accent, (i % 3) * 0.15));
        panel(f, u + w / 2 - 0.04, u + w / 2 + 0.04, 0, fz, 0.04, 0x8d897d);
      } else {
        panel(f, -L / 2 + 0.4, L / 2 - 0.4, 0.5, fz - 0.25, 0.03, DARK);
        glazing(f, -L / 2 + 0.5, -1, 0.6, fz - 0.35, 0.05, 1.7, 'shopfront');
        glazing(f, 1, L / 2 - 0.5, 0.6, fz - 0.35, 0.05, 1.7, 'shopfront');
        doors(f, 1.5, 0.15, Math.min(2.4, fz - 0.45), 0.07);
        steps(f, 2.2, 0.15, 1);
      }
    }
  }
  const sh = fascia * 0.7;
  f.sign(0, -0.22, fz + fascia / 2 + 0.03, signWidth(o.sign, sh, L - 0.6), sh, o.sign, inkOn(accent));
  roof(b, 'flat', L, bd, H, 0.3, 0x6f6e68, wall, shade(wall, -0.15), o.seed);
  p.shadow(0, by, L / 2 + 0.7, bd / 2 + 0.7, 0.065);
}

// ---------------------------------------------------------------- автозаправка

function pump(p: Pen, x: number, y: number, accent: number): void {
  p.box(x, y, 0.2, 0.75, 0.55, 1.35, 0xe6e6e0);
  p.box(x, y, 1.55, 0.85, 0.65, 0.4, accent);
  for (const s of [-1, 1]) {
    p.box(x, y + s * 0.285, 1.05, 0.5, 0.03, 0.34, 0x1d2a33);
    for (const k of [-1, 1]) {
      p.beam([x + k * 0.38, y + s * 0.2, 1.3], [x + k * 0.52, y + s * 0.24, 0.55], 0.06, 0x24282b);
      p.box(x + k * 0.42, y + s * 0.2, 0.9, 0.1, 0.12, 0.2, k > 0 ? 0x2e7d4f : 0x23282c);
    }
  }
}

function flatRect(p: Pen, x0: number, y0: number, x1: number, y1: number, z: number, color: number): void {
  p.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color, 'paint');
}

function arrow(p: Pen, x: number, y: number, dir: number, z: number): void {
  flatRect(p, x - dir * 1.3, y - 0.1, x + dir * 0.4, y + 0.1, z, 0xe8e8e0);
  p.tri([x + dir * 0.4, y - 0.45, z], [x + dir * 1.4, y, z], [x + dir * 0.4, y + 0.45, z], 0xe8e8e0, 'paint');
}

export function gasStation(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const accent = colorOr(o.accent, 0x14724d);
  const verge = clamp(W * 0.14, 2.6, 4.5);
  const ramp = clamp(L * 0.2, 6.5, 12);
  const front = -W / 2;
  const inner = front + verge;

  // асфальт участка и два въезда со стороны дороги (расширяются к проезжей части)
  paving(p, L, W - verge, 0.07, 0x54575b, 'asphalt', 9, inner + (W - verge) / 2);
  for (const s of [-1, 1]) {
    const a = s * (L / 2 - ramp - 0.6); const b = s * (L / 2 - 0.4);
    const x0 = Math.min(a, b); const x1 = Math.max(a, b);
    p.quad([x0 - 1.6, front - 0.25, 0.07], [x1 + 1.6, front - 0.25, 0.07], [x1, inner, 0.07], [x0, inner, 0.07], 0x54575b, 'asphalt', { u0: 0, v0: 0, u1: ramp / 9, v1: verge / 9 });
    arrow(p, (x0 + x1) / 2, inner - verge / 2 + 0.6, -1, 0.12);
  }
  // газон с бордюром между въездами
  const gx = L / 2 - ramp - 0.6;
  if (gx > 1) {
    p.quad([-gx + 1.4, front + 0.2, 0.11], [gx - 1.4, front + 0.2, 0.11], [gx - 0.2, inner - 0.15, 0.11], [-gx + 0.2, inner - 0.15, 0.11], 0x66813f, 'grass', { u0: 0, v0: 0, u1: gx / 3, v1: 1 });
    p.box(0, inner - 0.1, 0, gx * 2 - 0.4, 0.25, 0.22, 0xbab7ac);
    p.box(0, front + 0.18, 0, gx * 2 - 2.8, 0.25, 0.22, 0xbab7ac);
  }

  // навес над колонками
  const cl = clamp(L * 0.52, 12, 34); const cd = clamp(W * 0.36, 8, 13);
  const cy = inner + 2.8 + cd / 2;
  const islands = clamp(Math.floor((cl - 3) / 7.5) + 1, 1, 5);
  for (let i = 0; i < islands; i++) {
    const x = islands === 1 ? 0 : -cl / 2 + 3 + (i * (cl - 6)) / (islands - 1);
    p.box(x, cy, 0, 1.3, Math.min(cd - 2.4, 6.2), 0.2, 0xc3c0b5, 'concrete', 3);
    p.box(x, cy, 0.2, 0.42, 0.42, H - 0.2, 0xdfe1de);
    p.box(x, cy, 0.2, 0.47, 0.47, 1.1, accent);
    for (const s of [-1, 1]) pump(p, x, cy + s * 1.55, accent);
    for (const s of [-1, 1]) for (const k of [-1, 1]) p.cylinder(x + k * 0.52, cy + s * Math.min(cd / 2 - 1.35, 3), 0.2, 0.09, 0.75, 0xe0b32c, 8);
  }
  p.box(0, cy, H, cl, cd, 0.22, 0xeeefea, 'solid', 0, true);
  p.box(0, cy, H + 0.22, cl + 0.5, cd + 0.5, 0.85, accent, 'solid', 0, true);
  p.box(0, cy, H + 1.07, cl + 0.3, cd + 0.3, 0.08, 0x8f9497);
  for (const s of [-1, 1]) p.box(0, cy + s * (cd / 2 + 0.26), H + 0.34, cl + 0.5, 0.04, 0.12, 0xf0efe9);
  for (let i = 0; i < Math.floor(cl / 3); i++) for (const s of [-0.28, 0.28]) {
    const x = -cl / 2 + 1.8 + i * 3;
    p.quad([x - 0.4, cy + s * cd - 0.4, H - 0.01], [x - 0.4, cy + s * cd + 0.4, H - 0.01], [x + 0.4, cy + s * cd + 0.4, H - 0.01], [x + 0.4, cy + s * cd - 0.4, H - 0.01], 0xfffbe0);
  }
  p.sign(0, cy - cd / 2 - 0.29, H + 0.66, signWidth(o.sign, 0.58, cl - 1), 0.58, o.sign, inkOn(accent));
  p.at(cl / 2 + 0.29, cy, 90).sign(0, 0, H + 0.66, signWidth(o.sign, 0.5, cd - 0.6), 0.5, o.sign, inkOn(accent));
  p.at(-cl / 2 - 0.29, cy, 270).sign(0, 0, H + 0.66, signWidth(o.sign, 0.5, cd - 0.6), 0.5, o.sign, inkOn(accent));
  if (cd >= 8) parked(p.at(islands === 1 ? 0 : -cl / 2 + 3, cy + 0.1, 90).at(0, 2.1, 90), o.seed + 2);
  parked(p.at(cl / 2 - 3 + (islands === 1 ? -3 : 0), cy - 1.2, 0).at(-2.4, 0, 0), o.seed + 4);

  // здание оператора с магазином
  const bl = clamp(L * 0.42, 9, 20); const bd = clamp(W * 0.22, 4.5, 8);
  const back = W / 2 - 0.6 - bd / 2;
  const bx = -L / 2 + 1.5 + bl / 2;
  const bh = 3.6;
  const b = p.at(bx, Math.max(back, cy + cd / 2 + bd / 2 + 0.8) > W / 2 - bd / 2 ? W / 2 - bd / 2 : back);
  b.box(0, 0, 0, bl, bd, bh, 0xe3e2db, 'panel', 3);
  const bf = face(b, 'front', bl, bd).q;
  panel(bf, -bl / 2 + 0.4, bl / 2 - 0.4, 0.35, bh - 1, 0.03, DARK);
  glazing(bf, -bl / 2 + 0.5, bl / 2 - 0.5, 0.45, bh - 1.05, 0.05, 1.5, 'shopfront');
  doors(bf, 1.6, 0.12, 2.25, 0.08);
  slab(bf, -bl / 2 - 0.2, bl / 2 + 0.2, bh - 0.85, bh + 0.1, 0.25, accent);
  bf.sign(0, -0.27, bh - 0.38, Math.min(bl - 1, 6.5), 0.55, 'МАГАЗИН · КАФЕ', inkOn(accent));
  roof(b, 'flat', bl, bd, bh, 0.3, 0x6f6e68, 0xe3e2db, shade(accent, -0.2), o.seed);

  // стела с названием и топливом
  const sx = gx > 3 ? gx - 2.6 : 0; const sy = front + verge / 2;
  p.box(sx, sy, 0, 2.5, 0.45, 5.4, 0xe9e9e3);
  p.box(sx, sy, 5.4, 2.6, 0.55, 1.1, accent, 'solid', 0, true);
  for (const [dy, deg] of [[-0.29, 0], [0.29, 180]] as const) {
    const s = p.at(sx, sy + dy, deg);
    s.sign(0, 0, 5.95, 2.45, 0.8, o.sign, inkOn(accent));
    ['АИ-92', 'АИ-95', 'ДТ', 'ГАЗ'].forEach((fuel, i) => s.sign(0, 0.03, 4.55 - i * 0.78, 2.2, 0.58, fuel, '#ffe06a', '#17212a'));
  }
  // горловины резервуаров, пожарный щит, пост подкачки
  for (let i = 0; i < 4; i++) p.cylinder(L / 2 - 3 - i * 1.5, W / 2 - 3.2, 0.06, 0.42, 0.1, [0xb23a2c, 0xe0b32c, 0x2e7d4f, 0x3f6f9a][i], 14);
  p.box(L / 2 - 4.9, W / 2 - 1.4, 0, 1.6, 0.3, 1.6, 0xb23a2c);
  p.box(L / 2 - 1.3, W / 2 - 1.4, 0, 0.6, 0.45, 1.25, accent);
  railing(p, [-L / 2, W / 2, 0], [L / 2, W / 2, 0], 0.9, 0x7a8286, 2.5);
}
