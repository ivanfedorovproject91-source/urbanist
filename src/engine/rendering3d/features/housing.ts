/**
 * Жилые дома Припяти: шестнадцатиэтажка с ленточными окнами и гербом на кровле («Дом из Чернобыля 1»),
 * шестнадцатиэтажка с лоджиями и внешней лестницей на торце («Дом из Чернобыля») и девятиэтажка с торговым
 * этажом, рухнувшим козырьком и деревьями на балконах («Заброшка»). Этажи, оси окон, лоджии и марши растут с размерами.
 */
import type { FeatureObject } from '@/types/objects';
import { shade } from '../facade/MeshBuilder';
import { atlasPanel, face, panel, slab } from './arch';
import { rng, type Pen } from './kit';
import { clamp, colorOr, decayOf, deck, grove, pad, pane, paneState, rustStreaks, sapling, SOOT, vent, weather, windowGrid, type Decay } from './ruin';

const blankSet = (o: FeatureObject): Set<string> => new Set(o.blank.split(',').filter(Boolean));

/** Круглый герб на кровле: кольцо, красный диск и звезда; стоит вертикально лицом в −Y. */
function emblem(p: Pen, cx: number, y: number, z: number, r: number, decay: Decay): void {
  const n = 28;
  const ring = decay === 0 ? 0xc9a24a : 0x7e6a43; const disc = decay === 0 ? 0xa3342b : 0x6d3a33;
  const at = (a: number, k: number): [number, number, number] => [cx + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2; const a1 = ((i + 1) / n) * Math.PI * 2;
    p.quad(at(a0, 1), at(a1, 1), at(a1, 0.86), at(a0, 0.86), ring);
    p.tri(at(0, 0), at(a0, 0.86), at(a1, 0.86), disc);
  }
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i / 5) * Math.PI * 2; const b = a + (Math.PI * 2) / 5;
    p.tri([cx, y - 0.04, z], [cx + Math.cos(a) * r * 0.5, y - 0.04, z + Math.sin(a) * r * 0.5], [cx + Math.cos(a + 0.45) * r * 0.2, y - 0.04, z + Math.sin(a + 0.45) * r * 0.2], ring);
    p.tri([cx, y - 0.04, z], [cx + Math.cos(b - 0.45) * r * 0.2, y - 0.04, z + Math.sin(b - 0.45) * r * 0.2], [cx + Math.cos(b) * r * 0.5, y - 0.04, z + Math.sin(b) * r * 0.5], ring);
  }
  p.box(cx, y + 0.2, z - r - 0.4, 0.5, 0.3, 0.5, 0x4a4d50);
}

/** Внешняя лестница на торце: площадки на каждом этаже, косые марши и перила. */
function outerStair(q: Pen, u: number, floors: number, fh: number, color: number): void {
  const flights = Math.min(floors, 60);
  for (let f = 0; f < flights; f++) {
    const z = f * fh + fh * 0.5;
    slab(q, u - 1.1, u + 1.1, z, z + 0.16, 1.7, color, 'concrete', 2);
    q.beam([u - 1, -1.6, z + 0.16], [u + 1, -1.6, z + 0.16 + fh * 0.0], 0.05, 0x50585d);
    q.beam([u - 1, -1.2, z + 0.16], [u + 1, -1.2, z + fh + 0.16], 0.12, shade(color, -0.2));
    q.beam([u - 1, -1.7, z + 1.1], [u + 1, -1.7, z + fh + 1.1], 0.05, 0x50585d);
  }
}

/** Общая кровля плиты: настил, парапет, вентшахты и антенны; на заброшенных — самосев. */
function slabRoof(p: Pen, cx: number, cy: number, L: number, D: number, H: number, edge: number, decay: Decay, rand: () => number): void {
  deck(p, cx, cy, L, D, H, 0.9, edge, decay, rand);
  const n = clamp(Math.round(L / 14), 1, 5);
  for (let i = 0; i < n; i++) vent(p, cx - L / 2 + (L / n) * (i + 0.5) - 1.5, cy - D * 0.15, H, 1.6, 1.6);
  if (decay === 2) for (let i = 0; i < 3; i++) sapling(p, cx - L / 2 + 3 + rand() * (L - 6), cy + (rand() - 0.5) * (D - 3), H, 1.5 + rand() * 2.5, rand, 'birch');
}

// ------------------------------------------------------------------------------------------------ шестнадцатиэтажка с гербом

export function houseRibbon(p: Pen, o: FeatureObject): void {
  const L = o.length; const D = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 41);
  const wall = colorOr(o.color, decay === 0 ? 0xc9c5b8 : 0xa9a597);
  const band = colorOr(o.accent, shade(wall, 0.1));
  const blank = blankSet(o);
  const fh = 2.8; const floors = clamp(Math.round(H / fh), 3, 70);
  const top = floors * fh;
  pad(p, L, D, decay, rand, 6);
  p.box(0, 0, 0, L, D, top, wall, 'concrete', 3);

  for (const side of ['front', 'back'] as const) {
    const { q, len } = face(p, side, L, D);
    const hw = len / 2;
    weather(q, hw, 0, top, wall, decay, rand);
    // пояса под окнами и тонкие швы панелей
    for (let f = 0; f < floors; f++) {
      slab(q, -hw, hw, f * fh + 0.05, f * fh + 0.78, 0.07, band, 'concrete', 3);
      slab(q, -hw, hw, f * fh + 2.2, f * fh + 2.35, 0.1, shade(wall, -0.1));
    }
    if (!blank.has(side)) windowGrid(q, len, 0, floors, fh, 3.1, 2.2, 1.35, 0.9, 'wide', wall, decay, rand, undefined, 1.2);
    atlasPanel(q, -len * 0.3 - 1, -len * 0.3 + 1, 0.05, 2.5, 0.09, side === 'front' ? 'door' : 'gate');
  }
  for (const side of ['left', 'right'] as const) {
    const { q, len } = face(p, side, L, D);
    weather(q, len / 2, 0, top, wall, decay, rand);
    if (side === 'left') {
      // столб лоджий по торцу
      for (let f = 1; f < floors; f++) {
        slab(q, -len / 2 + 1.2, -len / 2 + 3.6, f * fh, f * fh + 0.15, 1.3, shade(wall, -0.05), 'concrete', 2);
        slab(q, -len / 2 + 1.2, -len / 2 + 3.6, f * fh + 0.15, f * fh + 1.1, 1.3, band, 'concrete', 2);
        pane(q, -len / 2 + 1.7, -len / 2 + 3.1, f * fh + 1.1, f * fh + 2.3, 0.05, 'balconyDoor', paneState(decay, rand), wall, decay, rand);
      }
    } else if (!blank.has(side)) {
      for (let f = 0; f < floors; f++) pane(q, -0.5, 0.5, f * fh + 1.0, f * fh + 2.0, 0.05, 'tall', paneState(decay, rand), wall, decay, rand);
    }
  }
  slabRoof(p, 0, 0, L, D, top, band, decay, rand);
  // машинное помещение и герб
  const ml = clamp(L * 0.2, 6, 16); const mw = clamp(D * 0.6, 4, 9);
  p.box(L * 0.04, 0, top, ml, mw, 3.2, shade(wall, -0.06), 'concrete', 3);
  const arms = o.roof !== 'plain';
  if (arms) emblem(p, L * 0.04, -mw / 2 - 0.08, top + 3.2 + clamp(L * 0.045, 1.8, 3.2), clamp(L * 0.045, 1.8, 3.2), decay);
  p.beam([-L * 0.3, D * 0.2, top], [-L * 0.3, D * 0.2, top + 6], 0.1, 0x6e7276);
  rustStreaks(face(p, 'front', L, D).q, L / 2, 0, top, rand, decay === 0 ? 0 : 8);
  grove(p, L, D, decay, rand, 14);
}

// ------------------------------------------------------------------------------------------------ шестнадцатиэтажка с лоджиями

export function houseLoggia(p: Pen, o: FeatureObject): void {
  const L = o.length; const D = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 53);
  const wall = colorOr(o.color, decay === 0 ? 0xcabf9f : 0xb3a88e);
  const rail = colorOr(o.accent, decay === 0 ? 0xd8d2bd : 0xa59b84);
  const blank = blankSet(o);
  const fh = 2.8; const floors = clamp(Math.round(H / fh), 3, 70);
  const top = floors * fh;
  pad(p, L, D, decay, rand, 6);
  p.box(0, 0, 0, L, D, top, wall, 'panel', 2.7);

  const { q: fq, len: flen } = face(p, 'front', L, D);
  const hwF = flen / 2;
  weather(fq, hwF, 0, top, wall, decay, rand);
  const bay = 3.4; const margin = 1.2;
  const nb = clamp(Math.round((flen - margin * 2) / bay), 2, 40); const step = (flen - margin * 2) / nb;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < nb; i++) {
      const u0 = -hwF + margin + step * i; const u1 = u0 + step; const cu = (u0 + u1) / 2; const z0 = f * fh;
      const loggia = (i + f) % 2 === 0;
      if (loggia) {
        // лоджия: плита, глубокая тёмная ниша и бетонное ограждение
        panel(fq, u0 + 0.15, u1 - 0.15, z0 + 0.3, z0 + fh - 0.2, 0.03, SOOT);
        slab(fq, u0 + 0.05, u1 - 0.05, z0, z0 + 0.2, 1.4, shade(wall, -0.08), 'concrete', 2);
        slab(fq, u0 + 0.05, u1 - 0.05, z0 + 0.2, z0 + 1.15, 1.4, rail, 'panel', 1.4);
        slab(fq, u0 + 0.05, u0 + 0.2, z0 + 0.2, z0 + fh - 0.2, 1.4, shade(wall, -0.05), 'concrete', 2);
        slab(fq, u1 - 0.2, u1 - 0.05, z0 + 0.2, z0 + fh - 0.2, 1.4, shade(wall, -0.05), 'concrete', 2);
        if (!blank.has('front')) pane(fq, cu - 0.6, cu + 0.6, z0 + 1.2, z0 + 2.4, 0.06, 'balconyDoor', paneState(decay, rand), wall, decay, rand);
      } else if (!blank.has('front')) {
        pane(fq, cu - step * 0.38, cu + step * 0.38, z0 + 0.95, z0 + 2.15, 0.05, 'wide', paneState(decay, rand), wall, decay, rand);
      }
    }
  }
  atlasPanel(fq, -hwF + 1.5, -hwF + 3.3, 0.05, 2.5, 0.12, 'door');
  {
    const { q, len } = face(p, 'back', L, D);
    weather(q, len / 2, 0, top, wall, decay, rand);
    if (!blank.has('back')) windowGrid(q, len, 0, floors, fh, 3.4, 1.4, 1.2, 1.0, 'plasticA', wall, decay, rand, undefined, 1.2);
    atlasPanel(q, -len * 0.3 - 1, -len * 0.3 + 1, 0.05, 2.5, 0.09, 'door');
  }
  for (const side of ['left', 'right'] as const) {
    const { q, len } = face(p, side, L, D);
    weather(q, len / 2, 0, top, wall, decay, rand);
    // крупные панели торца со швами
    for (let f = 0; f <= floors; f++) slab(q, -len / 2, len / 2, f * fh - 0.03, f * fh + 0.03, 0.05, shade(wall, -0.22));
    for (let i = 0; i <= 4; i++) slab(q, -len / 2 + (len / 4) * i - 0.03, -len / 2 + (len / 4) * i + 0.03, 0, top, 0.05, shade(wall, -0.22));
    if (side === 'right') {
      outerStair(q, -len / 2 + 2.4, floors, fh, rail);
      if (!blank.has('right')) for (let f = 0; f < floors; f++) pane(q, len / 2 - 3, len / 2 - 1.8, f * fh + 1.0, f * fh + 2.0, 0.05, 'tall', paneState(decay, rand), wall, decay, rand);
    }
  }
  slabRoof(p, 0, 0, L, D, top, rail, decay, rand);
  // спутниковая тарелка на углу
  p.cylinder(-L / 2 + 3, D * 0.2, top, 0.12, 1.8, 0x6e7276, 6);
  p.tube([-L / 2 + 3, D * 0.2, top + 2.4], [-L / 2 + 3, D * 0.2 - 0.5, top + 2.6], 1.5, 0.2, decay === 0 ? 0xe6e6e0 : 0x9aa0a4, 14, true);
  rustStreaks(fq, hwF, 0, top, rand, decay === 0 ? 0 : 6);
  grove(p, L, D, decay, rand, 14);
}

// ------------------------------------------------------------------------------------------------ заброшка с торговым этажом

export function houseDerelict(p: Pen, o: FeatureObject): void {
  const L = o.length; const D = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 67);
  const wall = colorOr(o.color, decay === 0 ? 0xdcd8cc : 0xc7c3b8);
  const inner = colorOr(o.accent, decay === 0 ? 0xc79a8c : 0xa9796a);
  const blank = blankSet(o);
  const gh = 4.4; const fh = 2.8;
  const floors = clamp(Math.round((H - gh) / fh), 2, 40); const top = gh + floors * fh;
  const stone = decay === 0 ? 0xcfc6b2 : 0xb8ae9a;
  pad(p, L, D, decay, rand, 7);
  p.box(0, 0, 0, L, D, top, wall, 'plaster', 4);

  const { q, len } = face(p, 'front', L, D);
  const hw = len / 2;
  weather(q, hw, gh, top, wall, decay, rand);
  // торговый этаж: каменная облицовка, пилоны и пустые витрины
  panel(q, -hw, hw, 0, gh, 0.02, stone, 'block', 1.8);
  const nPil = clamp(Math.round(len / 7), 2, 20);
  for (let i = 0; i <= nPil; i++) {
    const u = clamp(-hw + (len / nPil) * i, -hw + 0.6, hw - 0.6);
    slab(q, u - 0.6, u + 0.6, 0, gh, 0.9, shade(stone, 0.06), 'block', 1.8);
  }
  if (!blank.has('front')) {
    for (let i = 0; i < nPil; i++) {
      const u0 = -hw + (len / nPil) * i + 0.9; const u1 = -hw + (len / nPil) * (i + 1) - 0.9;
      if (u1 - u0 < 1) continue;
      panel(q, u0, u1, 0.5, gh - 0.8, 0.1, SOOT);
      const st = paneState(decay, rand);
      if (st === 'ok') atlasPanel(q, u0, u1, 0.5, gh - 0.8, 0.14, 'shopfront', decay === 0 ? 0xffffff : 0xaeb4b1);
      else if (st === 'broken') atlasPanel(q, u0 + (u1 - u0) * 0.5, u1, 0.5, gh - 1.8, 0.14, 'shopfront', 0x8f9696);
      for (let k = 0; k <= 3; k++) slab(q, u0 + ((u1 - u0) / 3) * k - 0.04, u0 + ((u1 - u0) / 3) * k + 0.04, 0.5, gh - 0.8, 0.2, 0x4d4f50);
    }
  }
  // козырёк над торговым этажом: плита и волнистые листы, часть сорвана и висит
  const cd = clamp(D * 0.3, 3, 5);
  slab(q, -hw - 0.4, hw + 0.4, gh - 0.1, gh + 0.35, cd, shade(wall, -0.12), 'concrete', 3);
  const sheets = clamp(Math.round(len / 4), 2, 24); const sw = (len + 0.8) / sheets;
  for (let i = 0; i < sheets; i++) {
    const u0 = -hw - 0.4 + sw * i; const u1 = u0 + sw - 0.1;
    const hang = decay === 2 && rand() < 0.3;
    const rise = hang ? 1.1 + rand() * 0.8 : 0.08;
    q.quad([u0, -cd - 0.1, gh + 0.38], [u1, -cd - 0.1, gh + 0.38 + (hang ? rise : 0)], [u1, -0.05, gh + 0.38 + (hang ? 0.15 : 0)], [u0, -0.05, gh + 0.38], decay === 0 ? 0x9aa2a6 : 0x7f8587, 'metal', { u0: 0, v0: 0, u1: sw / 1.2, v1: cd / 1.2 });
  }
  // верхние этажи: окна и сплошные балконы-лоджии с бетонным ограждением
  const bay = 3.3; const margin = 1.2;
  const nb = clamp(Math.round((len - margin * 2) / bay), 2, 40); const step = (len - margin * 2) / nb;
  for (let f = 0; f < floors; f++) {
    const z0 = gh + f * fh;
    for (let i = 0; i < nb; i++) {
      const u0 = -hw + margin + step * i; const u1 = u0 + step; const cu = (u0 + u1) / 2;
      if ((i + f) % 3 === 0) {
        panel(q, u0 + 0.1, u1 - 0.1, z0 + 0.25, z0 + fh - 0.15, 0.03, inner);
        panel(q, u0 + 0.5, u1 - 0.5, z0 + 0.5, z0 + fh - 0.5, 0.04, SOOT);
        slab(q, u0, u1, z0, z0 + 0.2, 1.2, shade(wall, -0.1), 'concrete', 2);
        slab(q, u0, u1, z0 + 0.2, z0 + 1.1, 1.2, decay === 0 ? 0xe6e2d6 : 0xc9c5ba, 'metal', 1.2);
        if (decay === 2 && rand() < 0.22) sapling(q, cu, -0.6, z0 + 0.2, 1.8 + rand() * 2, rand, rand() < 0.5 ? 'birch' : 'bush');
      } else if (!blank.has('front')) {
        pane(q, cu - step * 0.3, cu + step * 0.3, z0 + 0.9, z0 + 2.1, 0.05, 'oldA', paneState(decay, rand), wall, decay, rand);
      }
    }
  }
  // кирпич, оголившийся там, где отвалилась штукатурка
  if (decay > 0) {
    const patches = decay === 2 ? 4 : 1;
    for (let i = 0; i < patches; i++) {
      const w = 2 + rand() * 3; const h = 4 + rand() * 6;
      if (len < w + 2 || top - gh < h + 1) break;
      const u = -hw + 1 + rand() * (len - w - 2); const z = gh + 0.5 + rand() * (top - gh - h - 1);
      panel(q, u, u + w, z, z + h, 0.02, 0xa8785e, 'brick', 1.5);
    }
  }
  for (const side of ['back', 'left', 'right'] as const) {
    const f = face(p, side, L, D);
    weather(f.q, f.len / 2, 0, top, wall, decay, rand);
    if (!blank.has(side)) windowGrid(f.q, f.len, gh, floors, fh, side === 'back' ? 3.3 : 5.2, 1.3, 1.2, 0.9, 'oldA', wall, decay, rand, undefined, 1.4);
    if (side === 'back') atlasPanel(f.q, -f.len * 0.3 - 1, -f.len * 0.3 + 1, 0.05, 2.5, 0.09, 'door');
  }
  slabRoof(p, 0, 0, L, D, top, shade(wall, -0.2), decay, rand);
  // две жёлтые телефонные будки у угла
  for (let i = 0; i < 2; i++) {
    const x = -L / 2 + 2.2 + i * 1.1;
    p.box(x, -D / 2 - 0.8, 0, 0.95, 0.95, 2.3, decay === 0 ? 0xf2c500 : 0xd9b312, 'metal', 1);
    p.box(x, -D / 2 - 1.3, 0.3, 0.7, 0.05, 1.6, 0x23282b);
  }
  rustStreaks(q, hw, gh, top, rand, decay === 0 ? 0 : 6);
  // мусор и заросли под козырьком
  if (decay === 2) for (let i = 0; i < 8; i++) sapling(p, -L / 2 + 2 + rand() * (L - 4), -D / 2 - 0.8 - rand() * 4, 0, 1.2 + rand() * 4, rand, rand() < 0.5 ? 'bush' : 'birch');
  grove(p, L, D, decay, rand, 16);
}
