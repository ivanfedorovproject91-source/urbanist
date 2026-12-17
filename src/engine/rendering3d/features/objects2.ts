/** Колодец, люки, ворота и 16-этажный панельный дом. Фасад дома — к -y. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { atlasPanel } from './arch';
import { rng, type Pen } from './kit';

const WOOD = 0x8a6a45; const STEEL = 0x6c7075; const BRICK = 0xa9523c;

export function well(p: Pen, o: FeatureObject): void {
  const R = rng(o.seed);
  for (let i = 0; i < 18; i++) { // кольцо из неровных камней
    const a = (i / 18) * Math.PI * 2; const st = shade(0x8a8780, (R() - 0.5) * 0.3);
    p.box(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0, 0.5 + R() * 0.2, 0.42 + R() * 0.2, 0.18 + R() * 0.12, st, 'concrete', 1);
  }
  p.tube([0, 0, 0.02], [0, 0, 0.3], 0.95, 0.95, 0x6f6c66, 16, true, 'concrete');
  const log = (x: number, y: number, z: number, len: number, along: boolean, c: number): void => { // бревно с кольцами торцов
    const a: [number, number, number] = along ? [x - len / 2, y, z] : [x, y - len / 2, z]; const b: [number, number, number] = along ? [x + len / 2, y, z] : [x, y + len / 2, z];
    p.tube(a, b, 0.095, 0.095, c, 10, true);
    for (const e of [a, b]) p.tube(e, [e[0] + (along ? (e === a ? -0.02 : 0.02) : 0), e[1] + (along ? 0 : (e === a ? -0.02 : 0.02)), e[2]], 0.07, 0.07, shade(c, 0.22), 8, true);
  };
  for (let i = 0; i < 7; i++) { // сруб в «обло»: концы брёвен выступают за углы
    const z = 0.38 + i * 0.165; const c = shade(WOOD, (R() - 0.5) * 0.22);
    if (i % 2 === 0) for (const s of [-1, 1]) log(0, s * 0.62, z, 1.7, true, c); else for (const s of [-1, 1]) log(s * 0.62, 0, z, 1.7, false, c);
  }
  p.box(0, 0, 1.5, 1.4, 1.4, 0.03, 0x14232b); // вода
  for (const s of [-1, 1]) { p.box(s * 0.82, 0, 1.5, 0.15, 0.16, 1.55, WOOD); p.beam([s * 0.82, 0.08, 1.7], [s * 0.82, 0.55, 1.2], 0.07, WOOD); }
  p.tube([-0.82, 0, 2.2], [0.82, 0, 2.2], 0.1, 0.1, 0x6a5238, 10, true); // барабан-ворот с намотанной верёвкой
  for (let k = 0; k < 9; k++) p.tube([-0.5 + k * 0.08, 0, 2.2], [-0.5 + k * 0.08 + 0.04, 0, 2.2], 0.125, 0.125, 0xb59a6a, 8, true);
  p.beam([0.82, 0, 2.2], [1.1, 0, 2.2], 0.05, STEEL); p.beam([1.1, 0, 2.2], [1.1, 0.02, 1.75], 0.05, STEEL); p.tube([1.1, 0.02, 1.78], [1.22, 0.02, 1.78], 0.05, 0.05, WOOD, 8, true); // рукоять
  p.beam([0.2, 0, 2.2], [0.2, 0, 1.7], 0.012, 0xb59a6a); // верёвка вниз
  p.tube([0.2, 0, 1.45], [0.2, 0, 1.72], 0.15, 0.19, 0x7a5a38, 12, true); // деревянное ведро с обручами
  for (const z of [1.5, 1.66]) p.tube([0.2, 0, z], [0.2, 0, z + 0.025], 0.17, 0.17, STEEL, 12, true);
  p.beam([0.04, 0, 1.76], [0.36, 0, 1.76], 0.02, STEEL);
  p.beam([-0.82, 0, 2.95], [0.82, 0, 2.95], 0.14, WOOD); // конёк
  for (const sd of [-1, 1]) { // кровля из тёса рядами
    for (let r = 0; r < 6; r++) {
      const t0 = r / 6; const t1 = (r + 1) / 6;
      p.quad([-1.05, sd * (0.05 + 0.95 * t0), 3.2 - 0.52 * t0], [1.05, sd * (0.05 + 0.95 * t0), 3.2 - 0.52 * t0], [1.05, sd * (0.05 + 0.95 * t1), 3.2 - 0.52 * t1 - 0.02], [-1.05, sd * (0.05 + 0.95 * t1), 3.2 - 0.52 * t1 - 0.02], shade(0x6b4a36, (r % 2) * 0.06 - 0.03));
      p.quad([-1.05, sd * (0.05 + 0.95 * t1), 3.18 - 0.52 * t1], [1.05, sd * (0.05 + 0.95 * t1), 3.18 - 0.52 * t1], [1.05, sd * (0.05 + 0.95 * t0), 3.2 - 0.52 * t0], [-1.05, sd * (0.05 + 0.95 * t0), 3.2 - 0.52 * t0], shade(0x4a3326, -0.1));
    }
    p.tri([-1.05, sd * 0.05, 3.2], [-1.05, sd * 1, 2.68], [-1.05, -sd * 0.05, 3.2], 0x4a3326); p.tri([1.05, sd * 0.05, 3.2], [1.05, -sd * 0.05, 3.2], [1.05, sd * 1, 2.68], 0x4a3326);
  }
  p.tube([0, 0, 3.2], [0, 0, 3.45], 0.04, 0.01, 0x3a2f26, 6, false);
  p.tube([0, 0, 0.01], [0, 0, 0.03], 2.4, 2.4, 0x5a4a36, 18, true); // вытоптанная земля вокруг
  for (let i = 0; i < 20; i++) { const an = R() * 6.28; const d = 1.5 + R() * 0.8; p.box(Math.cos(an) * d, Math.sin(an) * d, 0.03, 0.3 + R() * 0.3, 0.25 + R() * 0.2, 0.08, shade(0x8a8780, (R() - 0.5) * 0.3)); } // булыжники
  p.box(1.5, 0.9, 0.05, 1.5, 0.4, 0.3, 0x6b4a36); p.box(1.5, 0.9, 0.34, 1.3, 0.3, 0.03, 0x1d3040); // водопойное корыто
  for (const sg of [-1, 1]) p.box(1.5 + sg * 0.6, 0.9, 0, 0.1, 0.3, 0.35, 0x5e4a33);
  p.tube([-1.4, -0.9, 0.1], [-1.4, -0.9, 0.42], 0.17, 0.2, 0x7a5a38, 12, true); // отставленное ведро
  p.tube([-1.4, -0.9, 0.3], [-1.4, -0.9, 0.33], 0.2, 0.2, STEEL, 12, true);
  for (let k = 0; k < 4; k++) p.tube([-0.7 + k * 0.03, -1.3, 0.04 + k * 0.025], [-0.4 + k * 0.03, -1.3, 0.04 + k * 0.025], 0.06, 0.06, 0xb59a6a, 8, true); // бухта верёвки
  p.beam([0.82, 0.25, 1.75], [0.95, 0.52, 1.35], 0.05, STEEL); // цепь страховки
  for (const sg of [-1, 1]) p.box(sg * 0.82, 0.2, 1.62, 0.18, 0.04, 0.2, 0x5b6f86); // кронштейны
  p.tube([0, 0, 3.46], [0, 0, 3.72], 0.03, 0.005, 0x3a2f26, 6, false); // флюгер-стрелка
  p.beam([-0.15, 0, 3.6], [0.15, 0, 3.6], 0.025, 0x3a2f26);
}

export function manhole(p: Pen, o: FeatureObject): void {
  const v = o.variant;
  if (v === 'grate') { // ливнёвка: решётка с прорезями
    p.box(0, 0, 0, 0.8, 0.55, 0.1, 0x40454a, 'metal', 1, true);
    for (let i = -3; i <= 3; i++) p.box(i * 0.1, 0, 0.1, 0.035, 0.46, 0.01, 0x14171a);
  } else if (v === 'hatch') { // прямоугольный люк коммуникаций
    p.box(0, 0, 0, 1, 0.75, 0.08, 0x4d5257, 'metal', 1, true);
    p.box(0, 0, 0.08, 0.86, 0.6, 0.015, 0x6a7076);
    for (const s of [-1, 1]) p.box(s * 0.3, 0, 0.095, 0.1, 0.1, 0.012, 0x2b2f33);
  } else { // круглый чугунный люк с ребристым рисунком
    p.tube([0, 0, 0], [0, 0, 0.1], 0.46, 0.44, 0x3a3e42, 20, true, 'metal');
    p.tube([0, 0, 0.1], [0, 0, 0.115], 0.37, 0.37, 0x575c61, 20, true);
    for (let i = -3; i <= 3; i++) { p.box(i * 0.09, 0, 0.115, 0.03, 0.62 * Math.cos(i * 0.22), 0.012, 0x32363a); p.box(0, i * 0.09, 0.115, 0.62 * Math.cos(i * 0.22), 0.03, 0.012, 0x32363a); }
  }
}

export function gate(p: Pen, o: FeatureObject): void {
  const w = Math.max(3, o.length); const h = Math.max(1.2, o.height); const v = o.variant; const iron = 0x1f2326;
  const steel = (x: number, c: number): void => { p.box(x, 0, -0.1, 0.22, 0.22, h + 0.5, c, 'metal', 1); p.box(x, 0, h + 0.4, 0.28, 0.28, 0.06, shade(c, 0.15)); };
  if (v === 'wood') { // сельские: деревянные столбы, доски, козырёк
    for (const s of [-1, 1]) { p.box(s * w / 2, 0, 0, 0.32, 0.32, h + 0.4, WOOD); p.box(s * w / 2, 0, h + 0.4, 0.4, 0.4, 0.07, 0x5e4a33, 'solid', 0, true); }
    const lw = w / 2 - 0.2; const n = Math.max(6, Math.round(lw / 0.18));
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) p.box(s * (0.1 + ((i + 0.5) * lw) / n), 0, 0.08 + (i % 3) * 0.01, lw / n - 0.03, 0.06, h * 0.95 - (i % 2) * 0.05, shade(WOOD, ((i * 7) % 5 - 2) * 0.045));
      for (const z of [0.35, h * 0.55, h - 0.3]) p.box(s * (0.1 + lw / 2), 0.06, z, lw, 0.05, 0.14, 0x5e4a33);
      p.beam([s * 0.1, 0.09, 0.4], [s * (lw + 0.1), 0.09, h - 0.35], 0.07, 0x5e4a33);
      for (const z of [0.5, h - 0.45]) { p.box(s * (lw * 0.4), 0.1, z, lw * 0.8, 0.03, 0.06, iron); p.tube([s * (w / 2 - 0.2), 0.1, z], [s * (w / 2 - 0.2), 0.18, z], 0.06, 0.06, iron, 8, true); }
    }
    p.box(0, 0.1, 1, 0.05, 0.03, 0.5, iron); p.box(0.14, 0.13, 1.1, 0.2, 0.05, 0.05, iron);
    p.quad([-w / 2 - 0.3, -0.55, h + 0.5], [w / 2 + 0.3, -0.55, h + 0.5], [w / 2 + 0.3, 0, h + 1.0], [-w / 2 - 0.3, 0, h + 1.0], 0x6b4a36);
    p.quad([-w / 2 - 0.3, 0.55, h + 0.5], [-w / 2 - 0.3, 0, h + 1.0], [w / 2 + 0.3, 0, h + 1.0], [w / 2 + 0.3, 0.55, h + 0.5], 0x5b3e2d);
    return;
  }
  const col = v === 'industrial' ? 0x6a727a : v === 'sliding' ? 0x44546a : iron;
  steel(-w / 2, col); steel(w / 2, col);
  const inner = w - 0.5;
  if (v === 'sliding') { // откатные: профнастил и консоль (двигается в сторону)
    p.box(w * 0.1, 0.02, 0.2, inner, 0.07, h - 0.15, 0x5b6f86, 'metal', 1, true);
    for (let x = -inner / 2 + 0.12; x < inner / 2; x += 0.2) p.box(w * 0.1 + x, -0.03, 0.25, 0.08, 0.04, h - 0.25, 0x44546a);
    for (const z of [0.2, h - 0.1]) p.beam([w * 0.1 - inner / 2, -0.03, z], [w * 0.1 + inner / 2, -0.03, z], 0.1, 0x2f3b4b);
    p.box(w / 2 + inner * 0.45, 0.2, 0.05, inner * 0.95, 0.16, 0.12, 0x40464c, 'metal', 1, true);
    for (const x of [w / 2 - 0.1, w / 2 + inner * 0.8]) { p.box(x, 0.2, 0, 0.3, 0.3, 0.55, 0x2f3338); p.tube([x, 0.2, 0.3], [x + 0.001, 0.37, 0.3], 0.12, 0.12, 0x23262a, 10, true); }
    p.box(-w / 2 + 0.2, 0.35, 1.1, 0.35, 0.3, 0.45, 0x2b2f33, 'metal', 1, true);
    return;
  }
  if (v === 'industrial') { // промышленные: глухие стальные створки, рама, колючая проволока
    for (const s of [-1, 1]) {
      const x0 = s * 0.04; const x1 = s * (w / 2 - 0.12); const m = (x0 + x1) / 2; const lw = Math.abs(x1 - x0);
      p.box(m, 0, 0.15, lw, 0.06, h - 0.1, 0x7b838b, 'metal', 1, true);
      for (let x = Math.min(x0, x1) + 0.12; x < Math.max(x0, x1); x += 0.22) p.box(x, -0.04, 0.2, 0.07, 0.04, h - 0.2, 0x626a72); // рифление листа
      for (const z of [0.15, h * 0.5, h - 0.1]) p.beam([x0, 0.04, z], [x1, 0.04, z], 0.09, 0x3d444a);
      p.beam([x0, 0.04, 0.2], [x1, 0.04, h - 0.15], 0.07, 0x3d444a);
      for (const z of [0.4, h - 0.4]) { p.tube([x1, 0.06, z], [x1 + s * 0.1, 0.06, z], 0.08, 0.08, 0x2b2f33, 8, true); }
      p.box(m, -0.07, 0.04, lw, 0.03, 0.08, 0xcf2e2a); // предупреждающая полоса
    }
    p.box(0, 0.1, h * 0.45, 0.12, 0.06, 0.5, 0x2b2f33); p.box(0, 0.1, h * 0.45 - 0.35, 0.3, 0.08, 0.16, 0x8a8f94); // засов
    for (let z = h + 0.05; z < h + 0.4; z += 0.12) p.beam([-w / 2, 0, z], [w / 2, 0, z], 0.012, 0x40464c); // колючая проволока
    for (const x of [-w / 2, w / 2]) p.beam([x, 0, h], [x + (x < 0 ? 0.3 : -0.3), 0, h + 0.45], 0.04, 0x40464c);
    return;
  }
  for (const s of [-1, 1]) { // классические кованые (школы, дворы)
    const x0 = s * 0.05; const x1 = s * (w / 2 - 0.16); const m = (x0 + x1) / 2;
    for (const z of [0.2, 0.55, h - 0.5, h - 0.18]) p.beam([x0, 0, z], [x1, 0, z], 0.06, iron);
    for (const x of [x0, x1]) p.beam([x, 0, 0.2], [x, 0, h - 0.1], 0.07, iron);
    const n = Math.max(6, Math.round(Math.abs(x1 - x0) / 0.14));
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n; const tall = i % 2 === 0 ? 0.25 : 0.1;
      p.beam([x, 0, 0.2], [x, 0, h - 0.18 + tall], 0.03, iron);
      p.tube([x, 0, h - 0.18 + tall], [x, 0, h + 0.1 + tall], 0.045, 0.005, 0xb08a2d, 6, false);
    }
    for (let k = 0; k < 12; k++) { const a1 = (k / 12) * Math.PI * 2; const b1 = ((k + 1) / 12) * Math.PI * 2; const r = Math.min(0.25, h * 0.11); p.beam([m + Math.cos(a1) * r, 0.03, h * 0.5 + Math.sin(a1) * r], [m + Math.cos(b1) * r, 0.03, h * 0.5 + Math.sin(b1) * r], 0.025, iron); }
    p.tube([x1, 0.05, 0.6], [x1 + s * 0.1, 0.05, 0.6], 0.06, 0.06, iron, 8, true); p.tube([x1, 0.05, h - 0.6], [x1 + s * 0.1, 0.05, h - 0.6], 0.06, 0.06, iron, 8, true);
  }
  p.box(0, 0.05, 1, 0.1, 0.05, 0.45, 0x3a3f44); p.box(0, 0.08, 1.2, 0.26, 0.06, 0.07, 0xb08a2d); // засов с замком
}

/** 16-этажный панельный дом по фото: сплошные остеклённые лоджии и подъезды с обеих длинных сторон, рифлёные глухие торцы. */
export function house16(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const floors = Math.max(5, Math.min(25, Math.round(o.tiers > 1 ? o.tiers : 16)));
  const fh = 2.8; const base = 3.4; const H = base + (floors - 1) * fh;
  const R = rng(o.seed); const wall = o.color ? hexColor(o.color) : 0xc9cac4; const frame = 0x4a3a2e; const slab = 0xb9b8b0;
  p.box(0, 0, 0, L, W, base, 0xeceae4, 'concrete', 3); // белый цоколь
  p.box(0, 0, base - 0.12, L + 0.1, W + 0.1, 0.12, 0x9c9a92, 'concrete', 3); // карниз цоколя
  p.box(0, 0, base, L - 0.05, W - 0.05, H - base, wall, 'concrete', 3);
  const bays = Math.max(4, Math.round(L / 7.2)); const bw = L / bays; const gate = Math.round(bays * 0.8) - 1;
  /** Одна длинная сторона: цоколь, ленты лоджий на каждом этаже, подъезд. Pen повёрнут лицом наружу. */
  const side = (q: Pen, seed: number): void => {
    const rr = rng(seed);
    for (let b = 0; b < bays; b++) { // цоколь: тёмные окна с решётками, продухи подвала
      const cx = -L / 2 + bw * (b + 0.5);
      if (b === gate) continue;
      atlasPanel(q, cx - bw * 0.36, cx + bw * 0.36, 0.95, 2.5, 0.08, 'tall');
      q.box(cx, -0.1, 0.85, bw * 0.78, 0.1, 0.1, 0xf4f3ee);
      for (let m = 0; m <= 6; m++) q.box(cx - bw * 0.36 + (bw * 0.72 * m) / 6, -0.13, 0.95, 0.03, 0.04, 1.55, 0x4a4d50);
      q.box(cx + bw * 0.3, -0.06, 0.15, 0.6, 0.05, 0.3, 0x2b2f33); // продух подвала
    }
    for (let f = 1; f < floors; f++) {
      const z = base + (f - 1) * fh; const top = z + fh;
      q.box(0, -0.75, z, L, 1.5, 0.18, slab, 'concrete', 2, true); // сплошная лента балконных плит
      q.box(0, -1.46, z + 0.18, L - 0.2, 0.06, 0.82, shade(slab, 0.04), 'concrete', 2); // глухой парапет лоджий
      q.box(0, -1.5, z + 0.18, L - 0.2, 0.06, 0.05, 0x8e8c84); // поручень
      for (let b = 0; b < bays; b++) {
        const cx = -L / 2 + bw * (b + 0.5); const white = rr() < 0.4;
        q.box(cx - bw / 2, -0.75, z, 0.22, 1.5, fh, shade(wall, -0.1), 'concrete', 1); // простенок между лоджиями
        atlasPanel(q.at(0, -1.2, 0), cx - bw / 2 + 0.3, cx + bw / 2 - 0.3, z + 1.05, top - 0.28, 0.1, 'tall');
        for (let m = 0; m <= 5; m++) q.box(cx - bw / 2 + 0.3 + ((bw - 0.6) * m) / 5, -1.5, z + 1.0, 0.07, 0.07, fh - 1.25, white ? 0xf2f1ec : frame);
        for (const dz of [1.0, 1.72, fh - 0.3]) q.box(cx, -1.5, z + dz, bw - 0.5, 0.07, 0.07, white ? 0xf2f1ec : frame);
        const t = rr();
        if (t < 0.14) q.box(cx + (rr() - 0.5) * bw * 0.5, -1.7, z + 0.35, 0.8, 0.28, 0.5, 0xe2e2de); // кондиционер
        else if (t < 0.3) q.box(cx + (rr() - 0.5) * bw * 0.5, -1.56, z + 1.1, bw * 0.4, 0.04, 0.6, [0xa09384, 0x7f8c9a, 0xc7b79a][Math.floor(rr() * 3)]); // шторы
        else if (t < 0.38) { q.box(cx, -1.62, z + 0.3, bw * 0.55, 0.3, 0.45, 0x9aa09a); q.tube([cx, -1.62, z + 0.75], [cx, -1.62, z + 0.82], 0.28, 0.28, 0xb0b5b0, 8, true); } // ящик/тазы на балконе
        if (rr() < 0.1) q.box(cx + bw * 0.3, -1.52, z + 1.2, 0.5, 0.04, 0.55, 0xb23b36); // ковёр на перилах
        if (rr() < 0.08) q.tube([cx - bw * 0.3, -1.4, z + fh - 0.05], [cx - bw * 0.3, -1.4, z + fh - 0.02], 0.3, 0.3, 0xdadad4, 12, true); // спутниковая тарелка
      }
      q.box(L / 2, -0.75, z, 0.22, 1.5, fh, shade(wall, -0.1), 'concrete', 1);
    }
    const ex = -L / 2 + bw * (gate + 0.5); // подъезд: белые пилоны, козырёк, дверь, ступени, пандус
    for (const sg of [-1, 1]) q.box(ex + sg * 2, -1.5, 0, 0.7, 3, base + 0.9, 0xf4f3ee, 'concrete', 1);
    q.box(ex, -1.5, base - 0.4, 4.7, 3.2, 0.34, 0xf4f3ee, 'concrete', 1, true);
    q.box(ex, -0.04, 0, 2.2, 0.1, 2.6, 0x4a2f22); q.box(ex, -0.09, 2.6, 2.4, 0.1, 0.1, 0xf4f3ee);
    q.box(ex, -0.1, 1, 0.04, 0.04, 1.4, 0x2b2f33); // ручки
    atlasPanel(q, ex - 0.9, ex + 0.9, 2.7, 3.2, 0.09, 'tall');
    q.box(ex + 1.5, -0.1, 1.4, 0.3, 0.05, 0.4, 0x3a3f44); q.box(ex - 1.5, -0.1, 2.4, 0.4, 0.05, 0.25, 0xf2e6b8); // домофон и фонарь
    for (let i = 0; i < 4; i++) q.box(ex, -3.3 + i * 0.45, i * 0.15, 3.4, 0.45, 0.15, 0xb5b3aa, 'concrete', 1);
    for (const sg of [-1, 1]) q.beam([ex + sg * 2.1, -3.3, 0.9], [ex + sg * 2.1, -1.8, 0.55], 0.05, 0x23262a); // перила
    q.box(ex + 3.4, -0.12, 1, 0.7, 0.05, 0.5, 0x23262a); q.box(ex + 3.4, -0.5, 0.5, 0.5, 0.5, 0.5, 0xd8c14a);
    q.box(ex - 3.6, -1.2, 0, 1.4, 0.5, 0.5, 0x6b4a36); // скамейка
    q.box(ex + 5, -1, 0, 0.7, 0.7, 0.9, 0x3b5d3e); // мусорный бак
    q.tube([ex - 5.5, -2.5, 0], [ex - 5.5, -2.5, 2.8], 0.07, 0.07, 0x40464c, 8, true); q.box(ex - 5.5, -2.5, 2.8, 0.5, 0.18, 0.1, 0xf2e6b8);
  };
  side(p.at(0, -W / 2, 0), o.seed + 1); // лицевая
  side(p.at(0, W / 2, 180), o.seed + 2); // задняя: те же лоджии и подъезд
  for (const sg of [-1, 1]) { // торцы: рифлёные панели, узкие окна лестниц
    const e = p.at(sg * (L / 2 + 0.04), 0, sg * 90);
    for (let u = -W / 2 + 0.3; u < W / 2; u += 0.5) e.box(u, 0, base, 0.12, 0.07, H - base, shade(wall, -0.09 - ((Math.round(u * 2) % 2) * 0.03)));
    for (let f = 1; f < floors; f += 2) { atlasPanel(e, -W / 2 + 1.3, -W / 2 + 2.1, base + (f - 1) * fh + 0.4, base + (f - 1) * fh + 1.9, 0.12, 'tall'); atlasPanel(e, W / 2 - 2.1, W / 2 - 1.3, base + (f - 1) * fh + 0.4, base + (f - 1) * fh + 1.9, 0.12, 'tall'); }
    for (let f = 1; f < floors; f++) e.box(0, -0.05, base + (f - 1) * fh, W, 0.08, 0.1, shade(wall, -0.2)); // горизонтальные швы панелей
    for (const yy of [-W / 2 + 0.3, W / 2 - 0.3]) p.box(sg * (L / 2 + 0.2), yy, 0.4, 0.3, 0.3, H - 0.4, 0xe6e4de); // водосточные трубы
  }
  p.box(0, 0, H, L + 0.3, W + 0.3, 0.4, 0xdddcd5, 'concrete', 2, true); // парапет
  p.box(0, 0, H + 0.4, L + 0.1, W + 0.1, 0.15, 0x9c9a92);
  p.box(-L * 0.28, 0, H + 0.4, 5, 3.6, 2.7, shade(wall, 0.05), 'concrete', 1, true); // машинное отделение
  p.box(-L * 0.28 + 2.55, 0, H + 0.4, 0.05, 1.4, 2.0, 0x3a3f44); // дверь
  for (let x = -L / 2 + 3; x < L / 2 - 2; x += 4.6) p.tube([x, W * 0.2, H + 0.4], [x, W * 0.2, H + 1.3 + R() * 0.6], 0.3, 0.26, 0xa4785f, 8, true);
  for (let i = 0; i < 6; i++) { const x = L * (0.02 + i * 0.07); p.beam([x, W * 0.32, H + 0.4], [x, W * 0.32, H + 4.6 + (i % 3)], 0.04, 0x40464c); p.beam([x - 0.6, W * 0.32, H + 3], [x + 0.6, W * 0.32, H + 3], 0.03, 0x40464c); }
  p.beam([L * 0.3, -W * 0.3, H + 0.4], [L * 0.3, -W * 0.3, H + 6], 0.05, 0xb0b5b8); // молниеприёмник
  p.tube([L * 0.4, 0, H + 0.4], [L * 0.4, 0, H + 2], 0.04, 0.04, 0x40464c, 6, true); // лестница-стремянка
  p.light(0, 0, H + 6, 0xff3040, 0.6);
}
