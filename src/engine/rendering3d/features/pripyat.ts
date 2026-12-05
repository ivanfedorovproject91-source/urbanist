/**
 * Здания Припяти: бассейн «Лазурный», гостиница «Полесье», Дворец культуры «Энергетик».
 * Размеры и пропорции взяты с фотографий: у бассейна — низкий объём с остеклённым торцом, вентшахтами и надписью на раме
 * вдоль кровли; у гостиницы — восьмиэтажная плита с рёбрами на верхних этажах над двухэтажным подиумом с козырьком;
 * у «Энергетика» — длинный козырёк на тонких пилонах, под ним застеклённый ярус, на парапете крупные буквы.
 * Состояние (вариант) управляет выбитыми окнами, пятнами на стенах, лужами на кровле и самосевом.
 */
import type { FeatureObject } from '@/types/objects';
import { shade } from '../facade/MeshBuilder';
import { atlasPanel, face, panel, signWidth, slab, steps } from './arch';
import { rng, type Pen } from './kit';
import { clamp, colorOr, cssOr, deck, decayOf, grove, pad, pane, paneState, rustStreaks, sapling, signFrame, SOOT, vent, weather, windowGrid, RUST } from './ruin';

const blankSet = (o: FeatureObject): Set<string> => new Set(o.blank.split(',').filter(Boolean));

// ------------------------------------------------------------------------------------------------ бассейн

export function pool(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 11);
  const wall = colorOr(o.color, decay === 0 ? 0xd2cdbf : 0xb3afa3);
  const edge = shade(wall, -0.12);
  const blank = blankSet(o);
  const letters = cssOr(o.accent, decay === 0 ? '#d33a2c' : '#9c3429');
  pad(p, L, W, decay, rand);

  // большой зал слева и низкий пристрой справа у задней стены
  const annL = clamp(L * 0.27, 7, 32); const annW = W * 0.6; const annH = Math.max(3.4, H * 0.5);
  const mainL = L - annL; const mx = -L / 2 + mainL / 2;
  const ax = L / 2 - annL / 2; const ay = W / 2 - annW / 2;
  p.box(mx, 0, 0, mainL, W, H, wall, 'concrete', 4);
  p.box(ax, ay, 0, annL, annW, annH, shade(wall, -0.05), 'concrete', 4);

  const hall = p.at(mx, 0);
  // ---- передний фасад зала: ленты окон под карнизом и узкие окна на уровне бортов
  {
    const { q, len } = face(hall, 'front', mainL, W);
    const hw = len / 2;
    weather(q, hw, 0, H, wall, decay, rand);
    if (!blank.has('front')) {
      windowGrid(q, len, H * 0.32, 1, 0, 3.4, 1.9, 1.15, 0, 'plasticA', wall, decay, rand, undefined, 1.2);
      const bays = Math.max(2, Math.round((len - 3) / 6));
      for (let i = 0; i < bays; i++) {
        const cu = -len / 2 + 1.5 + ((len - 3) / bays) * (i + 0.5);
        pane(q, cu - 2.4, cu + 2.4, H - 2.9, H - 1.1, 0.05, 'ribbon', paneState(decay, rand), wall, decay, rand);
      }
    }
    slab(q, -hw - 0.15, hw + 0.15, H - 0.6, H, 0.35, edge, 'concrete', 3);
  }
  // ---- остеклённый торец: рама из стойки через каждые 2,4 м, стёкла выбиты вразнобой
  {
    const { q, len } = face(hall, 'left', mainL, W);
    const hw = len / 2;
    if (!blank.has('left')) {
      const gw = len - 3; const top = H - 0.9; const bottom = 1.0;
      panel(q, -gw / 2, gw / 2, bottom, top, 0.03, SOOT);
      const nc = Math.max(2, Math.round(gw / 2.4)); const nr = Math.max(1, Math.round((top - bottom) / 2.2));
      for (let r = 0; r < nr; r++) {
        for (let c = 0; c < nc; c++) {
          const u0 = -gw / 2 + (gw / nc) * c; const z0 = bottom + ((top - bottom) / nr) * r;
          const st = paneState(decay, rand);
          if (st === 'ok') atlasPanel(q, u0, u0 + gw / nc, z0, z0 + (top - bottom) / nr, 0.06, 'glazing', decay === 0 ? 0xffffff : 0xb8bdb9);
          else if (st === 'broken') atlasPanel(q, u0, u0 + gw / nc * 0.5, z0, z0 + (top - bottom) / nr * 0.55, 0.06, 'glazing', 0x8f9696);
        }
      }
      for (let c = 0; c <= nc; c++) slab(q, -gw / 2 + (gw / nc) * c - 0.07, -gw / 2 + (gw / nc) * c + 0.07, bottom, top, 0.18, decay === 0 ? 0xdedbd2 : 0x6b6f6f);
      for (let r = 0; r <= nr; r++) slab(q, -gw / 2, gw / 2, bottom + ((top - bottom) / nr) * r - 0.06, bottom + ((top - bottom) / nr) * r + 0.06, 0.16, decay === 0 ? 0xdedbd2 : 0x6b6f6f);
      rustStreaks(q, gw / 2, bottom, top, rand, decay === 0 ? 0 : 6);
    }
    slab(q, -hw - 0.15, hw + 0.15, H - 0.6, H, 0.35, edge, 'concrete', 3);
  }
  // ---- задняя стена зала: глухая, с несколькими окнами и воротами
  {
    const { q, len } = face(hall, 'back', mainL, W);
    weather(q, len / 2, 0, H, wall, decay, rand);
    if (!blank.has('back')) windowGrid(q, len, H * 0.32, 1, 0, 5, 1.6, 1.0, 0, 'plasticB', wall, decay, rand, undefined, 2);
    atlasPanel(q, -len * 0.3 - 1.4, -len * 0.3 + 1.4, 0.05, 3.6, 0.07, 'gate');
    slab(q, -len / 2 - 0.15, len / 2 + 0.15, H - 0.6, H, 0.35, edge, 'concrete', 3);
  }
  // ---- пристрой: окна, вход с козырьком
  const ann = p.at(ax, ay);
  for (const side of ['front', 'right', 'back'] as const) {
    const { q, len } = face(ann, side, annL, annW);
    weather(q, len / 2, 0, annH, wall, decay, rand);
    if (!blank.has(side) && len > 4) windowGrid(q, len, annH * 0.3, 1, 0, 3.6, 1.5, Math.min(1.4, annH * 0.4), 0, 'oldA', wall, decay, rand, (i) => side === 'front' && i === 1, 1);
    slab(q, -len / 2 - 0.12, len / 2 + 0.12, annH - 0.45, annH, 0.3, edge, 'concrete', 3);
  }
  {
    const { q } = face(ann, 'front', annL, annW);
    atlasPanel(q, -0.6, 1.2, 0.05, 2.5, 0.07, 'door');
    slab(q, -2.4, 3, 2.7, 3.1, 2.2, wall, 'concrete', 3);
    for (const u of [-2.1, 2.7]) q.cylinder(u, -2, 0, 0.12, 2.7, 0xcfcdc4, 8);
    steps(q, 4, 0.3, 1.2, 0x8d8a80);
  }

  // ---- кровля: настил, вентшахты, провал, рама с надписью
  deck(p, mx, 0, mainL, W, H, 0.45, edge, decay, rand);
  deck(p, ax, ay, annL, annW, annH, 0.4, edge, decay, rand);
  const stacks = clamp(Math.round(mainL / 9), 2, 6);
  for (let i = 0; i < stacks; i++) {
    const x = mx - mainL / 2 + (mainL / stacks) * (i + 0.5);
    vent(p, x, W * 0.12 + ((i % 2) ? 3 : -2), H, 1.7, 1.9 + (i % 3) * 0.5, decay === 0 ? 0xc8c8c2 : 0x9a9c97);
  }
  if (decay === 2) {
    // провал кровли над залом
    const hx = mx + mainL * 0.1; const hy = -W * 0.08;
    p.quad([hx - 2.2, hy - 1.6, H + 0.06], [hx + 2.2, hy - 1.6, H + 0.06], [hx + 2.2, hy + 1.6, H + 0.06], [hx - 2.2, hy + 1.6, H + 0.06], 0x0b0d0f, 'solid');
    p.beam([hx - 1.6, hy + 1.6, H + 0.06], [hx + 0.4, hy - 1.2, H + 1.1], 0.18, 0x6b5d50);
    for (let i = 0; i < 3; i++) sapling(p, mx - mainL / 2 + 3 + rand() * (mainL - 6), (rand() - 0.5) * (W - 4), H, 2 + rand() * 2.5, rand, 'birch');
  }
  // надпись на раме вдоль переднего края кровли
  if (o.sign) {
    const fh = clamp(H * 0.16, 1.2, 2.6); const fw = signWidth(o.sign, fh, mainL * 0.92);
    const y = -W / 2 + 0.6;
    signFrame(p, mx, y, H + 0.3, fw, fh + 0.4, decay === 0 ? 0xb9b6ac : 0x5a4034);
    p.sign(mx, y - 0.14, H + 0.3 + fh * 0.62, fw, fh, o.sign, letters);
    const back = p.at(mx, W / 2 - 0.6, 180);
    back.sign(0, -0.14, H + 0.3 + fh * 0.62, fw, fh, o.sign, letters);
  }
  grove(p, L, W, decay, rand, 15);
}

// ------------------------------------------------------------------------------------------------ гостиница

export function hotel(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 23);
  const wall = colorOr(o.color, decay === 0 ? 0xdbd5c6 : 0xc2bcac);
  const accent = colorOr(o.accent, decay === 0 ? 0x8d8a82 : 0x6d6a63);
  const blank = blankSet(o);
  const letters = decay === 0 ? '#d33a2c' : '#a13a2e';
  pad(p, L, W, decay, rand, 7);

  const floors = clamp(Math.round(H / 3.1), 4, 40); const fh = H / floors;
  const ph = floors >= 5 ? 2 * fh : fh;                       // подиум: два этажа
  const towerD = clamp(W * 0.5, 9, 20); const ty = W / 2 - towerD / 2;
  const podL = L * 0.62; const px0 = -L / 2 - 0.15; const podCx = px0 + podL / 2;
  const podD = W - 0.1; const podCy = -0.05;
  // объёмы: плита-башня на всю длину у задней стороны и подиум слева
  p.box(0, ty, 0, L, towerD, H, wall, 'panel', 2.7);
  p.box(podCx, podCy, 0, podL, podD, ph, shade(wall, -0.04), 'panel', 2.7);

  // ---- башня, длинные фасады
  const tower = p.at(0, ty);
  for (const side of ['front', 'back'] as const) {
    const { q, len } = face(tower, side, L, towerD);
    const hw = len / 2;
    weather(q, hw, 0, H, wall, decay, rand);
    const podEdge = side === 'front' ? px0 + podL : -Infinity;      // слева фасад закрыт подиумом
    const step = (len - 1.6) / Math.max(1, Math.round((len - 1.6) / 3.1));
    if (!blank.has(side)) {
      for (let f = 0; f < floors; f++) {
        if (f >= floors - 2) continue;                              // верхние этажи — рёбра и проём
        const z0 = f * fh;
        for (let u = -hw + 0.8; u < hw - 0.8 - step * 0.5; u += step) {
          const cu = u + step / 2;
          if (z0 < ph && cu < podEdge) continue;
          pane(q, cu - 0.95, cu + 0.95, z0 + 0.85, z0 + 0.85 + 1.4, 0.05, 'plasticA', paneState(decay, rand), wall, decay, rand);
        }
        // поясные панели между рядами окон
        slab(q, -hw, hw, z0 + fh - 0.55, z0 + fh - 0.1, 0.08, shade(wall, -0.1), 'panel', 2.7);
      }
    }
    // верхние два этажа: вертикальные рёбра и тёмный проём посередине
    const rz0 = H - 2 * fh;
    panel(q, -hw, hw, rz0, H, 0.02, shade(wall, -0.06), 'concrete', 3);
    const ribs = Math.min(160, Math.round(len / 0.9));
    for (let i = 0; i <= ribs; i++) {
      const u = -hw + (len / ribs) * i;
      slab(q, u - 0.11, u + 0.11, rz0, H, 0.34, shade(wall, i % 2 ? -0.08 : 0.04), 'concrete', 2);
    }
    if (!blank.has(side)) {
      const sw = Math.min(len * 0.45, 24);
      panel(q, -sw / 2, sw / 2, rz0 + 0.5, H - 0.7, 0.4, SOOT);
    }
    slab(q, -hw - 0.2, hw + 0.2, H - 0.45, H, 0.6, accent, 'concrete', 3);
  }
  // торцы башни
  for (const side of ['left', 'right'] as const) {
    const { q, len } = face(tower, side, L, towerD);
    panel(q, -len / 2, len / 2, 0, H, 0, wall, 'panel', 2.7);
    weather(q, len / 2, 0, H, wall, decay, rand);
    if (!blank.has(side)) for (let f = 0; f < floors - 2; f++) {
      if (side === 'left' && f * fh < ph) continue;
      pane(q, -0.45, 0.45, f * fh + 1.0, f * fh + 2.1, 0.05, 'tall', paneState(decay, rand), wall, decay, rand);
    }
  }

  // ---- подиум: витрины, окна второго этажа, входная группа с козырьком
  const pod = p.at(podCx, podCy);
  {
    const { q, len } = face(pod, 'front', podL, podD);
    const hw = len / 2;
    weather(q, hw, 0, ph, wall, decay, rand);
    if (!blank.has('front')) {
      const gl = len - 2.4;
      panel(q, -gl / 2, gl / 2, 0.6, 3.5, 0.03, SOOT);
      const n = Math.max(2, Math.round(gl / 2.6));
      for (let i = 0; i < n; i++) {
        const u0 = -gl / 2 + (gl / n) * i;
        const st = paneState(decay, rand);
        if (st === 'ok') atlasPanel(q, u0, u0 + gl / n, 0.6, 3.5, 0.06, 'shopfront', decay === 0 ? 0xffffff : 0xb0b6b3);
        else if (st === 'broken') atlasPanel(q, u0 + gl / n * 0.4, u0 + gl / n, 0.6, 2.2, 0.06, 'shopfront', 0x8f9696);
      }
      for (let i = 0; i <= n; i++) slab(q, -gl / 2 + (gl / n) * i - 0.07, -gl / 2 + (gl / n) * i + 0.07, 0.6, 3.5, 0.2, 0x4d4f50);
      if (ph > 5) {
        const m = Math.max(2, Math.round((len - 2) / 3.2));
        for (let i = 0; i < m; i++) {
          const cu = -hw + 1 + ((len - 2) / m) * (i + 0.5);
          pane(q, cu - 1.1, cu + 1.1, fh + 0.9, fh + 2.3, 0.05, 'wide', paneState(decay, rand), wall, decay, rand);
        }
      }
    }
    // козырёк над входом
    const cw = clamp(len * 0.4, 8, 22); const cd = clamp(podD * 0.28, 3.5, 7);
    slab(q, -cw / 2, cw / 2, 3.7, 4.2, cd, accent, 'concrete', 3);
    for (let i = 0; i <= 3; i++) q.cylinder(-cw / 2 + 0.7 + ((cw - 1.4) / 3) * i, -cd + 0.6, 0, 0.2, 3.7, 0xcfcdc4, 8);
    atlasPanel(q, -1.8, -0.1, 0.1, 2.6, 0.08, 'door'); atlasPanel(q, 0.1, 1.8, 0.1, 2.6, 0.08, 'door');
    steps(q, cw * 0.5, 0.45, Math.max(1.5, cd - 1.4), 0x8d8a80);
    slab(q, -hw - 0.15, hw + 0.15, ph - 0.4, ph, 0.4, accent, 'concrete', 3);
  }
  for (const side of ['left'] as const) {
    const { q, len } = face(pod, side, podL, podD);
    weather(q, len / 2, 0, ph, wall, decay, rand);
    if (side === 'left' && !blank.has('left')) windowGrid(q, len, 0, Math.max(1, Math.round(ph / fh)), fh, 4.2, 1.6, 1.3, 0.9, 'oldA', wall, decay, rand, undefined, 1.5);
  }
  deck(p, podCx, podCy, podL, podD, ph, 0.35, shade(wall, -0.1), decay, rand);

  // ---- кровля башни: машинное помещение и надпись на раме вдоль переднего края
  deck(p, 0, ty, L, towerD, H, 0.3, accent, decay, rand);
  p.box(L * 0.2, ty, H, clamp(L * 0.14, 5, 14), clamp(towerD * 0.5, 4, 8), 3, shade(wall, -0.08), 'concrete', 3);
  vent(p, -L * 0.22, ty + 1, H, 1.8, 1.8);
  if (o.sign) {
    const sh = clamp(fh * 0.7, 1.2, 2.6); const sw = signWidth(o.sign, sh, L * 0.8);
    const y = ty - towerD / 2 + 0.7;
    signFrame(p, 0, y, H, sw, sh + 0.5, decay === 0 ? 0xbdbab0 : 0x5a4034);
    p.sign(0, y - 0.14, H + 0.2 + sh * 0.62, sw, sh, o.sign, letters);
    p.at(0, ty + towerD / 2 - 0.7, 180).sign(0, -0.14, H + 0.2 + sh * 0.62, sw, sh, o.sign, letters);
  }
  if (decay === 2) for (let i = 0; i < 4; i++) sapling(p, -L / 2 + 4 + rand() * (L - 8), ty + (rand() - 0.5) * (towerD - 3), H, 2 + rand() * 3, rand, 'birch');
  if (decay === 2) for (let i = 0; i < 3; i++) sapling(p, px0 + 3 + rand() * (podL - 6), -W / 2 + 2 + rand() * 6, ph, 1.5 + rand() * 2.5, rand);
  grove(p, L, W, decay, rand, 18);
}

// ------------------------------------------------------------------------------------------------ ДК «Энергетик»

export function palace(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const decay = decayOf(o.variant); const rand = rng(o.seed + 37);
  const wall = colorOr(o.color, decay === 0 ? 0xdcd6c6 : 0xc4bfae);
  const accent = colorOr(o.accent, decay === 0 ? 0xf0ece0 : 0xd3cfc3);
  const blank = blankSet(o);
  const letters = decay === 0 ? '#b8541f' : '#8a4527';
  pad(p, L, W, decay, rand, 7);

  const cd = clamp(W * 0.36, 6, 16);                           // глубина колоннады под козырьком
  const bodyD = W - cd; const by = W / 2 - bodyD / 2;
  const roofZ = H; const slabT = clamp(H * 0.12, 1, 2);
  // терраса и основной объём
  p.box(0, -W / 2 + cd / 2, 0, L, cd, 0.6, 0x8e8a80, 'concrete', 3, true);
  p.box(0, by, 0, L, bodyD, H, wall, 'plaster', 4);

  // ---- главный фасад за пилонами: застеклённый ярус и окна зала
  const body = p.at(0, by);
  {
    const { q, len } = face(body, 'front', L, bodyD);
    const hw = len / 2;
    weather(q, hw, 0, H - slabT, wall, decay, rand);
    if (!blank.has('front')) {
      const gh = (H - slabT) * 0.55;
      panel(q, -hw + 1.5, hw - 1.5, 0.6, 0.6 + gh, 0.03, SOOT);
      const n = Math.max(3, Math.round((len - 3) / 2.6));
      for (let i = 0; i < n; i++) {
        const u0 = -hw + 1.5 + ((len - 3) / n) * i; const w = (len - 3) / n;
        const st = paneState(decay, rand);
        if (st === 'ok') atlasPanel(q, u0, u0 + w, 0.6, 0.6 + gh, 0.06, 'shopfront', decay === 0 ? 0xffffff : 0xaeb4b1);
        else if (st === 'broken') atlasPanel(q, u0 + w * 0.5, u0 + w, 0.6, 0.6 + gh * 0.6, 0.06, 'shopfront', 0x8f9696);
        slab(q, u0 - 0.06, u0 + 0.06, 0.6, 0.6 + gh, 0.18, 0x4d4f50);
      }
      // окна верхнего света под козырьком
      const top = 0.6 + gh + 0.8;
      const m = Math.max(2, Math.round((len - 3) / 3.4));
      for (let i = 0; i < m; i++) {
        const cu = -hw + 1.5 + ((len - 3) / m) * (i + 0.5);
        pane(q, cu - 1.2, cu + 1.2, top, H - slabT - 0.6, 0.05, 'tall', paneState(decay, rand), wall, decay, rand);
      }
    }
  }
  for (const side of ['left', 'right', 'back'] as const) {
    const { q, len } = face(body, side, L, bodyD);
    weather(q, len / 2, 0, H, wall, decay, rand);
    const n = clamp(Math.round(len / 7), 2, 40);
    for (let i = 0; i <= n; i++) {
      const u = clamp(-len / 2 + (len / n) * i, -len / 2 + 0.3, len / 2 - 0.3);
      slab(q, u - 0.3, u + 0.3, 0.6, H, 0.4, shade(wall, 0.08), 'concrete', 3);
    }
    if (!blank.has(side)) {
      windowGrid(q, len, H * 0.45, 1, 0, 7, 2.2, H * 0.35, 0, 'tall', wall, decay, rand, undefined, 2);
    }
    atlasPanel(q, -len * 0.25 - 1.4, -len * 0.25 + 1.4, 0.65, 3.3, 0.45, side === 'back' ? 'gate' : 'door');
  }

  // ---- козырёк на тонких пилонах и фриз
  const spanY = -W / 2;
  const slabZ0 = roofZ - slabT;
  p.box(0, spanY + cd / 2, slabZ0, L, cd, slabT, accent, 'concrete', 3, true);
  const n = clamp(Math.round(L / 4.4), 5, 44);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + 0.5 + ((L - 1) / n) * i;
    p.box(x, spanY + 0.9, 0.6, 0.55, 1.1, slabZ0 - 0.6, decay === 0 ? 0xe8e4d6 : 0xcfcabc, 'concrete', 2);
  }
  // перила террасы и лестница
  const rail = decay === 0 ? 0x6e7276 : RUST;
  for (let i = 0; i <= n * 2; i++) {
    const x = -L / 2 + 0.3 + ((L - 0.6) / (n * 2)) * i;
    p.beam([x, spanY + 0.12, 0.6], [x, spanY + 0.12, 1.6], 0.06, rail);
  }
  p.beam([-L / 2 + 0.3, spanY + 0.12, 1.6], [L / 2 - 0.3, spanY + 0.12, 1.6], 0.07, rail);
  steps(p.at(0, spanY), clamp(L * 0.12, 5, 12), 0.6, 1.8, 0x8d8a80);

  // ---- крыша и надписи
  deck(p, 0, 0, L, W, H, 0.5, accent, decay, rand);
  const lh = clamp(H * 0.2, 1.4, 3.6);
  const mainText = o.sign;
  if (mainText) {
    const w = signWidth(mainText, lh, L * 0.52); const cx = L * 0.1;
    const y = spanY + 0.5;
    for (let i = 0; i < 4; i++) p.beam([cx - w / 2 + (w / 3) * i, y, roofZ], [cx - w / 2 + (w / 3) * i, y, roofZ + lh * 1.1], 0.08, decay === 0 ? 0xbdbab0 : 0x5a4034);
    p.sign(cx, y - 0.1, roofZ + lh * 0.65, w, lh, mainText, letters);
    p.at(cx, spanY + cd - 0.5, 180).sign(0, -0.1, roofZ + lh * 0.65, w, lh, mainText, letters);
    const cap = 'ДВОРЕЦ КУЛЬТУРЫ'; const ch = lh * 0.42; const cw = signWidth(cap, ch, L * 0.34); const ccx = -L * 0.3;
    p.sign(ccx, y - 0.1, roofZ + ch * 0.9, cw, ch, cap, letters);
  }
  // самосев на террасе и на козырьке
  if (decay >= 1) {
    const t = decay === 2 ? 12 : 3;
    for (let i = 0; i < t; i++) sapling(p, -L / 2 + 2 + rand() * (L - 4), -W / 2 + 1.5 + rand() * (cd - 2), 0.6, 1.2 + rand() * 4, rand);
    const r = decay === 2 ? 5 : 1;
    for (let i = 0; i < r; i++) sapling(p, -L / 2 + 3 + rand() * (L - 6), spanY + 1.5 + rand() * (cd - 3), roofZ, 1.5 + rand() * 2.5, rand, 'birch');
  }
  vent(p, -L * 0.25, by + 1, H, 2, 2.2);
  vent(p, L * 0.3, by - 1, H, 2, 2.2);
  rustStreaks(p.at(0, spanY), L / 2, slabZ0, roofZ, rand, decay === 0 ? 0 : 10);
  grove(p, L, W, decay, rand, 18);
}
