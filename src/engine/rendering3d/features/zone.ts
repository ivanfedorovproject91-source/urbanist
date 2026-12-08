/**
 * Припять и Чернобыль: заброшенные здания Зоны отчуждения. Все объекты строятся процедурно по размерам пятна,
 * как и остальные объекты окружения: выцветший бетон, подтёки, выбитые окна, облупившаяся штукатурка,
 * деревья, пробивающиеся сквозь крыши и балконы. Начало координат — центр пятна, передняя сторона смотрит в −Y;
 * вся геометрия лежит внутри прямоугольника length × width (деревья и будки — не дальше 2 м от него).
 */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel, face, glazing, panel, SIDES, signWidth, slab } from './arch';
import { rng, type Pen } from './kit';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const blankSides = (o: FeatureObject): Set<string> => new Set(o.blank.split(',').filter(Boolean));

// Палитра выцветших, закопчённых поверхностей.
const GREY = 0xa7a49b;
const GREY_DK = 0x8c897f;
const SOOT = 0x5a5853;
const HOLE = 0x15191b;
const RUSTY = 0x86533a;
const BRICK = 0x8d5a47;
const ROOF_DK = 0x403f3b;

/** Тёмные потёки от карнизов и подоконников. */
function streaks(q: Pen, len: number, z0: number, z1: number, wall: number, r: () => number, count: number): void {
  if (live) return;
  for (let i = 0; i < count; i++) {
    const w = 0.25 + r() * 0.5;
    const h = 2 + r() * Math.min(10, (z1 - z0) * 0.6);
    const u = -len / 2 + w + r() * Math.max(0.01, len - w * 2);
    const top = z0 + h + r() * Math.max(0.1, z1 - z0 - h);
    panel(q, u - w / 2, u + w / 2, top - h, top, 0.03, shade(wall, -0.26 - r() * 0.14));
  }
}

let live = false;
let wallY = 0;
/** Мелкие детали домов: подъезды, водостоки, кровельные надстройки, быт или разруха. */
function details(p: Pen, o: FeatureObject, ruin: boolean): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed + 7);
  const entries = clamp(Math.round(L / 22), 1, 6);
  const step = L / entries;
  for (let i = 0; i < entries; i++) {
    const x = -L / 2 + step * (i + 0.5);
    // машинное помещение лифта, вентшахты и антенна над каждой секцией
    p.box(x, W * 0.22, H, 3.6, 3, 2.4, 0x96938a, 'concrete', 2);
    p.box(x, W * 0.22, H + 2.4, 4, 3.4, 0.2, ROOF_DK);
    for (const dx of [-4, 4]) p.box(x + dx, 0, H, 0.9, 0.9, 1.1, 0x8c897f, 'brick', 1);
    const lean = live ? 0 : (r() - 0.5) * 1.6;
    p.beam([x + 1, W * 0.22, H + 2.6], [x + 1 + lean, W * 0.22, H + 6], 0.08, 0x55595b);
    for (const z of [4.6, 5.2, 5.8]) p.beam([x + 0.3 + lean, W * 0.22, H + z], [x + 1.7 + lean, W * 0.22, H + z], 0.05, 0x55595b);
    if (ruin) continue;
    // подъезд на тыльной стороне: крыльцо, дверь, козырёк на стойках, лавочка
    const y = W / 2;
    p.box(x, y + 0.7, 0, 3, 1.4, 0.3, 0x8f8c83, 'concrete', 1.5);
    p.box(x, y + 0.08, 0.3, 1.4, 0.14, 2.2, live ? 0x6b3f2c : 0x191c1d, 'metal', 1);
    p.box(x, y + 0.8, 2.75, 3.2, 1.7, 0.18, live ? 0x7d8488 : 0x77746c, 'concrete', 2);
    for (const dx of [-1.45, 1.45]) p.beam([x + dx, y + 1.5, 0.3], [x + dx, y + 1.5, 2.75], 0.1, 0x55595b);
    if (live) {
      for (const dz of [0.45, 0.85]) p.box(x + 2.6, y + 1, dz, 1.6, dz < 0.6 ? 0.45 : 0.08, 0.08, 0x8a6a42);
      for (const dx of [1.9, 3.3]) p.box(x + dx, y + 1, 0, 0.08, 0.4, 0.45, 0x44484a);
      p.box(x - 2.2, y + 1, 0, 0.4, 0.4, 0.7, 0x3f5c46, 'metal', 1);
    }
  }
  // водосточные трубы по углам: у заброшенных оборваны
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    p.tube([sx * (L / 2 + 0.1), sy * (W / 2 + 0.1), live ? 0.3 : H * (0.2 + r() * 0.4)], [sx * (L / 2 + 0.1), sy * (W / 2 + 0.1), H], 0.09, 0.09, live ? 0x9aa0a3 : RUSTY, 8, false, 'metal');
  }
  // жилой дом: кондиционеры и спутниковые тарелки; заброшенный: обломки у стен
  for (let i = 0; i < clamp(Math.round(L / 3), 6, 40); i++) {
    const x = (r() - 0.5) * (L - 3);
    if (live && !ruin) {
      const z = 3.2 + r() * Math.max(0.1, H - 5);
      if (i % 3) p.box(x, W / 2 + 0.2, z, 0.8, 0.35, 0.55, 0xe6e7e4, 'metal', 1);
      else p.tube([x, W / 2 + 0.25, z], [x, W / 2 + 0.34, z], 0.38, 0.38, 0xd5d8d9, 12, true, 'metal');
    } else if (!live) {
      const a = 0.2 + r() * 0.7;
      p.box(x, W / 2 + 0.3 + r() * 1.2, 0, a, a * 0.7, a * 0.4, i % 2 ? BRICK : GREY_DK, 'brick', 1);
    }
  }
}

/** Дом в двух состояниях: вариант с суффиксом -live — жилой, без суффикса — заброшенный. */
export const house = (draw: (p: Pen, o: FeatureObject) => void) => (p: Pen, o: FeatureObject): void => {
  live = o.variant.endsWith('-live'); wallY = o.width / 2;
  try { draw(p, { ...o, variant: o.variant.replace('-live', '') }); details(p, o, draw === zoneRuin); } finally { live = false; wallY = 0; }
};

/** Участки, где осыпалась штукатурка или плитка и виден кирпич. */
function patches(q: Pen, len: number, z0: number, z1: number, r: () => number, count: number): void {
  if (live) return;
  for (let i = 0; i < count; i++) {
    const w = 0.8 + r() * 2.2;
    const h = 0.6 + r() * 1.8;
    const u = -len / 2 + w + r() * Math.max(0.01, len - w * 2);
    const z = z0 + r() * Math.max(0.01, z1 - z0 - h);
    panel(q, u - w / 2, u + w / 2, z, z + h, 0.045, shade(BRICK, (r() - 0.5) * 0.2), 'brick', 1.2);
  }
}

interface HoleSpec { pitch: number; w: number; h: number; sill: number; margin?: number; broken: number; skip?: (floor: number, col: number) => boolean }

/** Окна по этажам: тёмные проёмы, у части уцелели рамы с мутным стеклом. */
function holes(q: Pen, len: number, z0: number, floors: number, floorH: number, s: HoleSpec, r: () => number): void {
  const margin = s.margin ?? 1.4;
  const n = clamp(Math.floor((len - margin * 2) / s.pitch), 1, 60);
  const step = (len - margin * 2) / n;
  for (let f = 0; f < floors; f++) {
    const zb = z0 + f * floorH + s.sill;
    for (let i = 0; i < n; i++) {
      if (s.skip?.(f, i)) continue;
      const u = -len / 2 + margin + step * (i + 0.5);
      const a = u - s.w / 2; const b = u + s.w / 2;
      panel(q, a, b, zb, zb + s.h, 0.03, HOLE);
      const roll = r();
      if (live) atlasPanel(q, a, b, zb, zb + s.h, 0.06, 'curtain', 0xffffff);
      else if (roll > s.broken) atlasPanel(q, a, b, zb, zb + s.h, 0.06, roll > 0.85 ? 'oldB' : 'oldA', 0x8a9092);
      slab(q, a - 0.08, b + 0.08, zb - 0.1, zb, 0.14, GREY_DK);
    }
  }
}

/** Деревья и кусты, выросшие на земле, крыше или балконе. */
function overgrow(p: Pen, spots: Array<[number, number, number]>, species: string[], r: () => number, hMin: number, hMax: number): void {
  for (const [x, y0, z] of spots) {
    // на балконах и крышах деревья проходили сквозь стены — оставляем только наземные
    if (z > 0.5) continue;
    const h = hMin + r() * (hMax - hMin);
    // отодвигаем ствол от фасада на ширину кроны
    const y = wallY && Math.abs(y0) >= wallY ? Math.sign(y0) * (wallY + h * 0.42 + 0.5) : y0;
    const [wx, wy, wz] = p.p([x, y, z]);
    p.scene.trees.push({ species: species[Math.floor(r() * species.length)], x: wx, y: wy, z: wz, height: h, crown: h * 0.42, rot: r() * 6, tone: r() });
  }
}

/** Растрескавшийся асфальт площадки с пробившейся травой. */
function apron(p: Pen, L: number, W: number, r: () => number, color = 0x6c6b66): void {
  p.quad([-L / 2, -W / 2, 0.04], [L / 2, -W / 2, 0.04], [L / 2, W / 2, 0.04], [-L / 2, W / 2, 0.04], color, 'asphalt', { u0: 0, v0: 0, u1: L / 4, v1: W / 4 });
  const n = clamp(Math.round((L * W) / 160), 3, 60);
  for (let i = 0; i < (live ? 0 : n); i++) {
    const w = 1.5 + r() * 4; const d = 1 + r() * 3;
    const x = (r() - 0.5) * (L - w); const y = (r() - 0.5) * (W - d);
    p.quad([x - w / 2, y - d / 2, 0.06], [x + w / 2, y - d / 2, 0.06], [x + w / 2, y + d / 2, 0.06], [x - w / 2, y + d / 2, 0.06], 0x66713f, 'grass', { u0: 0, v0: 0, u1: w / 2, v1: d / 2 });
  }
}

/** Плоская кровля с парапетом: тёмная просевшая гидроизоляция. */
function deck(p: Pen, cx: number, cy: number, z: number, L: number, W: number, edge: number, parapet = 0.5): void {
  p.quad([cx - L / 2, cy - W / 2, z + 0.02], [cx + L / 2, cy - W / 2, z + 0.02], [cx + L / 2, cy + W / 2, z + 0.02], [cx - L / 2, cy + W / 2, z + 0.02], ROOF_DK, 'roofFlat', { u0: 0, v0: 0, u1: L / 8, v1: W / 8 });
  if (parapet <= 0) return;
  for (const s of [-1, 1]) {
    p.box(cx, cy + (s * (W - 0.3)) / 2, z, L, 0.3, parapet, edge, 'concrete', 2);
    p.box(cx + (s * (L - 0.3)) / 2, cy, z, 0.3, W - 0.6, parapet, edge, 'concrete', 2);
  }
}

/** Двустороннее полотно: жесть, свисающая с козырька. */
function sheet(p: Pen, a: P3, b: P3, c: P3, d: P3, color: number): void {
  p.quad(a, b, c, d, color, 'metal', { u0: 0, v0: 0, u1: 2, v1: 1 });
  p.quad(d, c, b, a, shade(color, -0.2), 'metal', { u0: 0, v0: 0, u1: 2, v1: 1 });
}

/** Лоджии и балконы многоэтажного жилого дома: у части дверей уцелело стекло. */
function loggias(q: Pen, len: number, z0: number, floors: number, floorH: number, r: () => number, broken: number, trees?: Array<[number, number, number]>): void {
  const n = clamp(Math.floor((len - 2) / 3.6), 1, 34);
  const step = (len - 2) / n;
  for (let f = 0; f < floors; f++) {
    const zf = z0 + f * floorH;
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + 1 + step * (i + 0.5);
      const a = u - 1.3; const b = u + 1.3;
      panel(q, a, b, zf + 0.25, zf + floorH - 0.35, 0.03, 0x24282a);
      if (r() > broken || live) atlasPanel(q, a + 0.2, b - 0.2, zf + 0.3, zf + floorH - 0.45, 0.06, 'balconyDoor', live ? 0xffffff : 0x80868a);
      slab(q, a - 0.1, b + 0.1, zf, zf + 0.18, 0.75, 0x8f8c83, 'concrete', 2.4);
      panel(q, a - 0.1, b + 0.1, zf + 0.18, zf + 1.0, 0.75, 0x77746c, 'concrete', 2.4);
      if (trees && f > 1 && r() < 0.05) trees.push([u, -0.4, zf + 0.18]);
    }
  }
}

// ---------- бассейн «Лазурный» ----------

export function pripyatPool(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = colorOr(o.color, 0xa9a69c);
  const letters = colorOr(o.accent, 0x8a3b2a);
  const glass = o.variant !== 'plain';
  const blank = blankSides(o);
  apron(p, L, W, r);
  p.box(0, 0, 0, L, W, H, wall, 'panel', 3);
  deck(p, 0, 0, H, L, W, shade(wall, -0.08));
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    slab(q, -len / 2, len / 2, 0, 0.9, 0.1, SOOT, 'concrete', 2.4);
    slab(q, -len / 2 - 0.1, len / 2 + 0.1, H - 0.4, H, 0.18, shade(wall, -0.14), 'concrete', 2.4);
    if (blank.has(side)) { patches(q, len, 1, H - 1, r, 4); continue; }
    if (glass && side === 'right') {
      // остеклённая стена бассейна: стальной каркас, часть стёкол выбита
      const u0 = -len / 2 + 1.5; const u1 = len / 2 - 1.5;
      const z0 = 1.3; const z1 = H - 1.2;
      panel(q, u0, u1, z0, z1, 0.03, HOLE);
      const cols = clamp(Math.round((u1 - u0) / 3), 3, 40); const rows = clamp(Math.round((z1 - z0) / 2.4), 2, 8);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (r() < 0.38) continue;
        atlasPanel(q, u0 + ((u1 - u0) / cols) * i, u0 + ((u1 - u0) / cols) * (i + 1), z0 + ((z1 - z0) / rows) * j, z0 + ((z1 - z0) / rows) * (j + 1), 0.07, 'curtain', 0x7d8588);
      }
      for (let i = 0; i <= cols; i++) slab(q, u0 + ((u1 - u0) / cols) * i - 0.07, u0 + ((u1 - u0) / cols) * i + 0.07, z0, z1, 0.16, 0x4a4f52);
      for (let j = 0; j <= rows; j++) slab(q, u0, u1, z0 + ((z1 - z0) / rows) * j - 0.05, z0 + ((z1 - z0) / rows) * j + 0.05, 0.16, 0x4a4f52);
      slab(q, u0 - 0.6, u1 + 0.6, z1, z1 + 0.5, 1.9, shade(wall, -0.1), 'concrete', 2.4);
    } else {
      holes(q, len, 0.5, 2, (H - 0.5) / 2, { pitch: 3.2, w: 1.3, h: 1.4, sill: 1.3, broken: 0.45 }, r);
    }
    streaks(q, len, 0.9, H, wall, r, clamp(Math.round(len / 5), 3, 14));
    patches(q, len, 1, H - 1, r, clamp(Math.round(len / 10), 2, 7));
  }
  // вентиляционные шахты на крыше
  const stacks = clamp(Math.round(L / 8), 3, 8);
  for (let i = 0; i < stacks; i++) {
    const x = -L / 2 + 3 + ((L - 6) / Math.max(1, stacks - 1)) * i;
    const y = W / 2 - 3.2 - (i % 2) * 3.4;
    p.box(x, y, H + 0.02, 1.4, 1.4, 2.4, GREY_DK, 'concrete', 2);
    p.box(x, y, H + 2.42, 1.9, 1.9, 0.25, SOOT);
  }
  // буквы на ржавой раме вдоль переднего парапета
  if (o.sign) {
    const sh = clamp(H * 0.2, 1.3, 2.8);
    const sw = signWidth(o.sign, sh, L * 0.92);
    const z = H + 0.5 + sh / 2 + 0.4;
    for (const u of [-sw * 0.42, 0, sw * 0.42]) p.beam([u, -W / 2 + 0.3, H], [u, -W / 2 + 0.3, H + sh + 0.7], 0.14, RUSTY);
    p.beam([-sw / 2, -W / 2 + 0.3, H + 0.45], [sw / 2, -W / 2 + 0.3, H + 0.45], 0.12, RUSTY);
    p.sign(0, -W / 2 + 0.15, z, sw, sh, o.sign, `#${letters.toString(16).padStart(6, '0')}`);
  }
  overgrow(p, [[-L / 2 + 2, -W / 2 + 2, 0.05], [L / 2 - 2.5, W / 2 - 2, 0.05], [-L / 2 + 3, W / 2 - 3, H + 0.02], [L * 0.1, W / 2 - 2, H + 0.02]], ['birch', 'bush', 'poplar', 'bush'], r, 2.5, 6);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- гостиница «Полесье» ----------

export function pripyatHotel(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = colorOr(o.color, 0xbcb8a8);
  const letters = colorOr(o.accent, 0x7a3426);
  const blank = blankSides(o);
  apron(p, L, W, r);
  const pd = clamp(W * 0.42, 7, 16);
  const podH = clamp(H * 0.17, 3.8, 6);
  const TL = L * 0.9;
  const tw = W - pd + 2;
  const ty = W / 2 - tw / 2;

  // главный корпус
  p.box(0, ty, 0, TL, tw, H, wall, 'panel', 3);
  deck(p, 0, ty, H, TL, tw, shade(wall, -0.1));
  // более высокий блок лестниц и лифтов в глубине
  p.box(-TL * 0.3, ty + tw * 0.15, H, TL * 0.17, tw * 0.55, clamp(H * 0.14, 3, 6), shade(wall, -0.06), 'panel', 3);
  const floors = Math.max(1, Math.round((H - podH) / 3));
  const floorH = (H - podH) / floors;
  const tp = p.at(0, ty);
  for (const side of SIDES) {
    const { q, len } = face(tp, side, TL, tw);
    const z0 = side === 'front' ? podH : 0.5;
    const nf = side === 'front' ? floors : Math.round((H - 0.5) / floorH);
    // вертикальные рёбра сборных панелей
    const ribs = clamp(Math.round(len / 1.3), 4, 90);
    for (let i = 0; i <= ribs; i++) {
      const u = -len / 2 + (len / ribs) * i;
      slab(q, u - 0.1, u + 0.1, z0, H - 0.35, 0.22, shade(wall, i % 2 ? -0.12 : -0.04), 'concrete', 2.4);
    }
    if (!blank.has(side)) holes(q, len, z0, nf, floorH, { pitch: 3.2, w: 1.7, h: 1.45, sill: 0.9, margin: 2, broken: 0.4 }, r);
    slab(q, -len / 2 - 0.2, len / 2 + 0.2, H - 0.45, H, 0.45, shade(wall, -0.18), 'concrete', 2.4);
    if (side === 'front') {
      // верхний этаж: целые секции фасада обвалились
      for (let k = 0; k < 3; k++) {
        const w = 5 + r() * 6; const u = -len / 2 + 3 + r() * (len - w - 6);
        panel(q, u, u + w, H - 3.6, H - 0.5, 0.05, HOLE);
      }
    }
    streaks(q, len, z0, H, wall, r, clamp(Math.round(len / 4), 4, 20));
    patches(q, len, z0, H - 1, r, clamp(Math.round(len / 9), 2, 8));
  }

  // низкий входной корпус с широким козырьком на колоннах
  const body = pd - 4;
  p.box(0, -W / 2 + 4 + body / 2 - 0.2, 0, L, body + 0.4, podH, shade(wall, -0.04), 'concrete', 3);
  deck(p, 0, -W / 2 + 4 + body / 2 - 0.2, podH, L, body + 0.4, shade(wall, -0.12), 0.3);
  const f = p.at(0, -W / 2 + 4);
  glazing(f, -L / 2 + 2, L / 2 - 2, 0.4, podH - 0.7, 0.05, 2.2, 'shopfront', 0x6f7578);
  slab(f, -L / 2, L / 2, podH - 0.7, podH, 0.1, SOOT);
  p.box(0, -W / 2 + 2.4, podH - 0.9, L, 4.8, 0.9, shade(wall, -0.1), 'concrete', 3);
  const cols = clamp(Math.round(L / 5.5), 3, 40);
  for (let i = 0; i <= cols; i++) p.box(-L / 2 + 1 + ((L - 2) / cols) * i, -W / 2 + 0.9, 0, 0.7, 0.7, podH - 0.9, shade(wall, -0.2), 'concrete', 2);
  // вход
  slab(f, -3, 3, 0, 0.5, 1.8, GREY_DK, 'concrete', 3);
  panel(f, -2.4, 2.4, 0.5, podH - 0.9, 0.08, HOLE);

  if (o.sign) {
    const sh = clamp(H * 0.09, 1.4, 3);
    const sw = signWidth(o.sign, sh, TL * 0.92);
    for (const u of [-sw * 0.45, 0, sw * 0.45]) p.beam([u, ty - tw / 2 + 0.4, H], [u, ty - tw / 2 + 0.4, H + sh + 0.8], 0.16, RUSTY);
    p.sign(0, ty - tw / 2 + 0.3, H + 0.55 + sh / 2 + 0.4, sw, sh, o.sign, `#${letters.toString(16).padStart(6, '0')}`);
  }
  overgrow(p, [[-L / 2 + 3, -W / 2 + 7, 0.05], [L / 2 - 3, -W / 2 + 6, 0.05], [L * 0.25, -W / 2 + 1.5, 0.05], [-L * 0.2, ty + 1, H + 0.02], [L * 0.3, ty, H + 0.02]], ['birch', 'poplar', 'maple', 'bush', 'bush'], r, 3, 8);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- ДК «Энергетик» ----------

export function pripyatPalace(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const worn = o.variant === 'worn';
  const wall = colorOr(o.color, 0xc3baa3);
  const letters = colorOr(o.accent, 0x8a4a2a);
  const blank = blankSides(o);
  apron(p, L, W, r);
  const td = clamp(W * 0.24, 6, 14); // глубина террасы с колоннадой
  const lowH = clamp(H * 0.42, 3.5, 8);
  const bd = W - td;
  const by = td / 2;

  // основной объём зала
  p.box(0, by, 0, L, bd, H, wall, 'concrete', 3);
  deck(p, 0, by, H, L, bd, shade(wall, -0.1));
  // нижний этаж за террасой и сама терраса на пилонах
  glazing(p.at(0, -W / 2 + td), -L / 2 + 2, L / 2 - 2, 0.5, lowH - 0.5, 0.05, 2.4, 'shopfront', worn ? 0x6f7578 : 0x80868a);
  p.box(0, -W / 2 + td / 2, lowH - 0.6, L, td, 0.6, shade(wall, -0.08), 'concrete', 3);
  const n = clamp(Math.round(L / 3.4), 4, 60);
  const pw = clamp(L / n * 0.28, 0.4, 0.9);
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + 0.6 + ((L - 1.2) / n) * i;
    p.box(x, -W / 2 + td - 0.8, 0, pw, 0.9, lowH - 0.6, shade(wall, -0.12), 'concrete', 2);
    // тонкие колонны верхней колоннады от террасы до кровли
    p.box(x, -W / 2 + 0.7, lowH, pw * 0.8, 0.6, H - lowH, shade(wall, 0.04), 'concrete', 2);
  }
  // остеклённая стена верхнего этажа за колоннами
  const tf = p.at(0, -W / 2 + td);
  const gz0 = lowH + 0.3; const gz1 = H - 0.5;
  panel(tf, -L / 2 + 1.5, L / 2 - 1.5, gz0, gz1, 0.03, HOLE);
  const gc = clamp(Math.round((L - 3) / 2.6), 4, 50);
  for (let i = 0; i < gc; i++) {
    if (r() < (worn ? 0.35 : 0.55)) continue;
    atlasPanel(tf, -L / 2 + 1.5 + ((L - 3) / gc) * i, -L / 2 + 1.5 + ((L - 3) / gc) * (i + 1), gz0, gz1, 0.06, 'curtain', 0x7d8588);
  }
  // навес над колоннадой и фриз с названием
  p.box(0, -W / 2 + td / 2 - 0.1, H, L + 0.8, td + 0.8, 0.9, shade(wall, -0.06), 'concrete', 3);
  p.box(0, -W / 2 + 0.2, H + 0.9, L + 0.8, 0.5, 1.8, shade(wall, -0.14), 'concrete', 3);
  const fr = p.at(0, -W / 2 - 0.2);
  if (o.sign) {
    const sh = clamp(H * 0.2, 1.8, 3.4);
    const sw = signWidth(o.sign, sh, L * 0.6);
    fr.sign(L * 0.08, -0.1, H + 1.55, sw, sh, o.sign, `#${letters.toString(16).padStart(6, '0')}`);
    fr.sign(-L * 0.36, -0.1, H + 1.55, Math.min(L * 0.26, 14), 1, 'ДВОРЕЦ КУЛЬТУРЫ', '#6f5a48');
  }
  // стены по бокам и сзади
  for (const side of ['left', 'right', 'back'] as const) {
    const { q, len } = face(p.at(0, by), side, L, bd);
    if (!blank.has(side)) holes(q, len, 0.8, 2, H / 2 - 0.4, { pitch: 5, w: 1.6, h: 2, sill: 0.9, margin: 2.5, broken: 0.5 }, r);
    streaks(q, len, 0.5, H, wall, r, clamp(Math.round(len / 6), 3, 12));
    patches(q, len, 0.5, H - 1, r, clamp(Math.round(len / 12), 2, 6));
  }
  // клёны и берёзы, выросшие на террасе и вокруг
  const spots: Array<[number, number, number]> = [];
  const t = clamp(Math.round(L / 9), 3, 9);
  for (let i = 0; i < t; i++) spots.push([-L / 2 + 2.5 + ((L - 5) / Math.max(1, t - 1)) * i + (r() - 0.5) * 2, -W / 2 + td / 2 + (r() - 0.5), lowH + 0.01]);
  for (let i = 0; i < 4; i++) spots.push([-L / 2 + 3 + r() * (L - 6), -W / 2 + 1 + r() * 1.5, 0.05]);
  overgrow(p, spots, ['birch', 'maple', 'bush', 'birch'], r, 2, 6.5);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- 16-этажная башня с гербом («Дом из Чернобыля 1») ----------

export function zoneHouse1(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = colorOr(o.color, 0xaca89d);
  const emblem = colorOr(o.accent, 0x8f3a31);
  const blank = blankSides(o);
  apron(p, L, W, r);
  p.box(0, 0, 0, L, W, H, wall, 'panel', 3);
  deck(p, 0, 0, H, L, W, shade(wall, -0.1), 0.6);
  const floors = clamp(Math.round(H / 2.8), 2, 28);
  const floorH = H / floors;
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    slab(q, -len / 2, len / 2, 0, 1.0, 0.12, SOOT, 'concrete', 2.4);
    if (side === 'front' || side === 'back') {
      // ленточное остекление парами окон, между этажами светлые перемычки
      for (let f = 1; f < floors; f++) slab(q, -len / 2, len / 2, f * floorH - 0.08, f * floorH + 0.16, 0.1, shade(wall, f % 2 ? -0.16 : 0.06), 'concrete', 2.4);
      if (!blank.has(side)) holes(q, len, 0.2, floors, floorH, { pitch: 2.9, w: 1.6, h: 1.5, sill: 0.9, margin: 3.4, broken: 0.4 }, r);
      // лоджии вдоль торцевой секции
      for (let f = 0; f < floors; f++) {
        slab(q, -len / 2 + 0.3, -len / 2 + 2.9, f * floorH, f * floorH + 0.16, 1.1, 0x8f8c83, 'concrete', 2.4);
        panel(q, -len / 2 + 0.3, -len / 2 + 2.9, f * floorH + 0.16, f * floorH + 1.0, 1.1, 0x6f6c64, 'concrete', 2.4);
        panel(q, -len / 2 + 0.5, -len / 2 + 2.7, f * floorH + 0.2, f * floorH + floorH - 0.3, 0.03, 0x24282a);
      }
    } else {
      // торцы: узкие окна лестничных клеток
      holes(q, len, 0.2, floors, floorH, { pitch: 4, w: 0.8, h: 1.5, sill: 1.1, margin: len * 0.3, broken: 0.4 }, r);
    }
    streaks(q, len, 1, H, wall, r, clamp(Math.round(len / 3), 4, 22));
    patches(q, len, 1, H - 1, r, clamp(Math.round(len / 8), 2, 9));
  }
  // герб на кровле: бетонный постамент и круглая эмблема
  if (o.variant === 'plain') {
    p.tube([0, 0, H], [0, 0, H + 14], 0.3, 0.1, 0x6f7479, 6, false, 'metal');
    p.tube([0, 0, H + 9], [0, 0, H + 9.1], 1.8, 1.8, 0x6f7479, 6, true, 'metal');
  } else {
    const dz = clamp(W * 0.18, 1.6, 3);
    const rad = clamp(W * 0.19, 1.8, 3.6);
    p.box(0, 0, H, rad * 1.7, W * 0.3, dz, shade(wall, -0.1), 'concrete', 2);
    p.tube([0, 0.5, H + dz + rad], [0, -0.5, H + dz + rad], rad, rad, emblem, 28, true);
    p.tube([0, -0.5, H + dz + rad], [0, -0.62, H + dz + rad], rad * 0.78, rad * 0.78, shade(emblem, 0.28), 28, true);
    p.tube([0, -0.62, H + dz + rad], [0, -0.74, H + dz + rad], rad * 0.46, rad * 0.46, shade(emblem, -0.2), 20, true);
  }
  overgrow(p, [[-L / 2 + 2, -W / 2 - 0.2, 0.05], [L / 2 - 3, -W / 2 - 0.2, 0.05], [L * 0.15, W / 2 + 0.3, 0.05], [-L * 0.3, W / 2 + 0.3, 0.05]], ['poplar', 'birch', 'bush', 'poplar'], r, 4, 12);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- 16-этажная плита с лестничными балконами («Дом из Чернобыля») ----------

export function zoneSlab(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = colorOr(o.color, 0x9e9a8e);
  const blank = blankSides(o);
  apron(p, L, W, r);
  p.box(0, 0, 0, L, W, H, wall, 'concrete', 3);
  deck(p, 0, 0, H, L, W, shade(wall, -0.1), 0.6);
  const floors = clamp(Math.round(H / 2.8), 2, 28);
  const floorH = H / floors;
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    slab(q, -len / 2, len / 2, 0, 1.0, 0.12, SOOT, 'concrete', 2.4);
    if (side === 'front' || side === 'back') {
      if (!blank.has(side)) loggias(q, len, 0.4, floors, floorH, r, 0.4);
    } else {
      // торец из крупных бетонных блоков: швы, узкие окна, внешняя лестница с площадками
      const cols = clamp(Math.round(len / 2.4), 2, 12);
      for (let i = 1; i < cols; i++) panel(q, -len / 2 + (len / cols) * i - 0.03, -len / 2 + (len / cols) * i + 0.03, 0.5, H, 0.02, SOOT);
      for (let f = 1; f < floors; f++) panel(q, -len / 2, len / 2, f * floorH - 0.03, f * floorH + 0.03, 0.02, SOOT);
      if (!blank.has(side)) holes(q, len, 0.4, floors, floorH, { pitch: 5, w: 0.7, h: 1.5, sill: 1.2, margin: len * 0.34, broken: 0.35 }, r);
      if (side === 'right') {
        for (let f = 0; f <= floors; f++) {
          slab(q, len * 0.08, len * 0.46, f * floorH, f * floorH + 0.16, 1.6, 0x8a877e, 'concrete', 2.4);
          panel(q, len * 0.08, len * 0.46, f * floorH + 0.16, f * floorH + 1.05, 1.6, 0x33312e);
        }
      }
    }
    streaks(q, len, 1, H, wall, r, clamp(Math.round(len / 3.5), 4, 24));
    patches(q, len, 1, H - 1, r, clamp(Math.round(len / 9), 2, 10));
  }
  // кровля: надстройка выхода и антенна
  p.box(-L * 0.3, 0, H, 5, W * 0.5, 2.6, shade(wall, -0.06), 'concrete', 2);
  p.box(L * 0.25, 0, H, 4, W * 0.5, 2.4, shade(wall, -0.06), 'concrete', 2);
  p.tube([L * 0.38, 0, H], [L * 0.38, 0, H + 9], 0.12, 0.05, 0x6f7479, 6, false, 'metal');
  overgrow(p, [[-L / 2 + 4, -W / 2 - 0.3, 0.05], [L * 0.1, -W / 2 - 0.3, 0.05], [L / 2 - 5, W / 2 + 0.3, 0.05], [-L * 0.1, W / 2 + 0.3, 0.05]], ['poplar', 'birch', 'bush', 'maple'], r, 4, 11);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- «Заброшка»: угловой дом с магазинами внизу ----------

export function zoneRuin(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const wall = colorOr(o.color, 0xb4aca0);
  const blank = blankSides(o);
  apron(p, L, W, r, 0x75736c);
  const low = H < 8;
  const podH = low ? H : clamp(H * 0.16, 3.6, 5);
  const floors = low ? 0 : clamp(Math.round((H - podH) / 2.8), 1, 24);
  const floorH = floors > 0 ? (H - podH) / floors : 0;
  const trees: Array<[number, number, number]> = [];

  if (!low) {
    p.box(0, 0, podH, L, W, H - podH, wall, 'panel', 3);
    deck(p, 0, 0, H, L, W, shade(wall, -0.12), 0.5);
  }
  // нижний ярус с магазинами: колонны, провалы витрин и сорванный навес
  p.box(0, 0, 0, L - 1, W - 1, podH, shade(wall, -0.1), 'concrete', 3);
  if (low) deck(p, 0, 0, podH, L - 1, W - 1, shade(wall, -0.12), 0.4);
  const fp = p.at(0, -W / 2 + 0.5);
  const bays = clamp(Math.round(L / 5), 2, 40);
  for (let i = 0; i < bays; i++) {
    const u0 = -L / 2 + 1 + ((L - 2) / bays) * i + 0.6;
    const u1 = -L / 2 + 1 + ((L - 2) / bays) * (i + 1) - 0.6;
    panel(fp, u0, u1, 0.3, podH - 0.5, 0.03, HOLE);
    if (r() > 0.55) atlasPanel(fp, u0, u1, 0.4, podH - 0.9, 0.06, 'shopfront', 0x70767a);
    slab(fp, u1 - 0.1, u1 + 0.5, 0, podH - 0.4, 0.4, shade(wall, i % 2 ? -0.22 : -0.14), 'concrete', 2.4);
  }
  if (!blank.has('front')) {
    // навес над входами: жестяные листы, часть сорвана и свисает
    const cz = podH - 0.1;
    slab(fp, -L / 2, L / 2, cz - 0.3, cz, 2.6, 0x77746c, 'concrete', 2.4);
    const sheets = clamp(Math.round(L / 6), 2, 12);
    for (let i = 0; i < sheets; i++) {
      const u0 = -L / 2 + 1 + ((L - 2) / sheets) * i; const u1 = u0 + (L - 2) / sheets - 0.2;
      const hang = r() < 0.4;
      if (hang) sheet(fp, [u0, -2.6, cz + 0.1], [u1, -2.6, cz + 0.1], [u1, -0.2, cz + 1.4], [u0, -0.2, cz + 1.4], 0x7f8588);
      else sheet(fp, [u0, -2.6, cz + 0.05], [u1, -2.6, cz + 0.05], [u1, -0.2, cz + 0.4], [u0, -0.2, cz + 0.4], 0x8a8f92);
    }
    // две жёлтые телефонные будки у угла
    for (let k = 0; k < 2; k++) {
      const x = L * 0.12 + k * 1.15;
      p.box(x, -W / 2 - 0.3, 0.05, 1.0, 1.0, 2.3, 0xd3a928, 'metal', 1);
      p.box(x, -W / 2 - 0.82, 0.55, 0.8, 0.04, 1.5, 0x33362f);
    }
  }
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    if (low) {
      holes(q, len, 0.6, 1, H, { pitch: 4, w: 1.8, h: 1.3, sill: 1.2, margin: 2.4, broken: 0.6 }, r);
      streaks(q, len, 0.6, H, wall, r, 3);
      continue;
    }
    if (!blank.has(side)) {
      loggias(q, len, podH, floors, floorH, r, 0.55, side === 'front' ? trees : undefined);
    }
    streaks(q, len, podH, H, wall, r, clamp(Math.round(len / 3.5), 3, 18));
    patches(q, len, podH, H - 1, r, clamp(Math.round(len / 8), 3, 12));
  }
  for (let i = 0; i < 5; i++) trees.push([-L / 2 + 3 + r() * (L - 6), -W / 2 - 0.8 - r(), 0.05]);
  if (!low) for (let i = 0; i < 3; i++) trees.push([-L / 2 + 4 + r() * (L - 8), -W / 2 + 1 + r() * (W - 2), H + 0.02]);
  overgrow(p, trees.map(([x, y, z]) => [x, clamp(y, -W / 2 - 2, W / 2), z] as [number, number, number]), ['birch', 'poplar', 'bush', 'maple'], r, 2, 6);
  // груды обвалившегося кирпича
  for (let i = 0; i < 4; i++) p.box(-L / 2 + 3 + r() * (L - 6), -W / 2 - 1.4 - r() * 0.6, 0.04, 1.6 + r() * 1.5, 1 + r(), 0.35 + r() * 0.3, shade(BRICK, (r() - 0.5) * 0.2), 'brick', 1.2);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- колесо обозрения ----------

export function zoneWheel(p: Pen, o: FeatureObject): void {
  // Исторический «Круговой обзор» в парке Припяти: Ø 24,6 м, высота 27,5 м,
  // двадцать открытых жёлтых гондол. Для варианта small размеры остаются настраиваемыми.
  const D = o.length;
  const depth = o.width;
  const r = rng(o.seed);
  const rim = colorOr(o.color, 0x75402d);
  const cabinColor = colorOr(o.accent, 0xd5a51f);
  const rad = D / 2;
  const totalHeight = o.height > 0 ? o.height : D + 2.9;
  const hub = Math.max(rad + 1.2, totalHeight - rad);
  const phase = Math.PI / 2; // одна гондола строго в верхней точке, как на фронтальных фото
  const rimGap = clamp(depth * 0.135, 0.65, 0.95);
  const innerR = rad * 0.43;

  apron(p, D + 4, depth + 7, r, 0x77756f);

  // Две пространственные А-рамы. Каждая нога — не круглая труба, а широкая
  // клёпаная ферма с парными поясами и диагональными связями.
  const footX = D * 0.225;
  const frameY = depth * 0.34;
  const chordY = 0.34;
  for (const fy of [-frameY, frameY]) {
    for (const side of [-1, 1]) {
      const base: P3 = [side * footX, fy, 0.18];
      const top: P3 = [0, fy, hub - 0.25];
      const a: P3 = [base[0], fy - chordY, base[2]];
      const b: P3 = [top[0], fy - chordY, top[2]];
      const c: P3 = [base[0], fy + chordY, base[2]];
      const d: P3 = [top[0], fy + chordY, top[2]];
      p.tube(a, b, 0.34, 0.25, rim, 6, false, 'rust');
      p.tube(c, d, 0.34, 0.25, rim, 6, false, 'rust');
      // Решётка между поясами каждой наклонной ноги.
      const steps = 7;
      for (let j = 0; j < steps; j++) {
        const t0 = j / steps; const t1 = (j + 1) / steps;
        const lerp = (u: P3, v: P3, t: number): P3 =>
          [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
        const a0 = lerp(a, b, t0); const b0 = lerp(c, d, t0);
        const a1 = lerp(a, b, t1); const b1 = lerp(c, d, t1);
        p.beam(a0, b0, 0.15, shade(rim, -0.08));
        p.beam(a0, b1, 0.13, rim);
        p.beam(b0, a1, 0.13, rim);
      }
    }
    // Поперечные связи между левой и правой ногами одной А-рамы.
    for (let j = 1; j <= 5; j++) {
      const t = j / 6;
      const z = 0.18 + (hub - 0.43) * t;
      const x = footX * (1 - t);
      p.beam([-x, fy, z], [x, fy, z], 0.22, shade(rim, -0.12));
    }
  }
  // Пространственные связи между передней и задней А-рамами.
  for (const side of [-1, 1]) {
    for (let j = 1; j <= 4; j++) {
      const t = j / 5;
      const x = side * footX * (1 - t);
      const z = 0.18 + (hub - 0.43) * t;
      p.beam([x, -frameY, z], [x, frameY, z], 0.2, shade(rim, -0.1));
    }
  }

  // Ось, опорные подшипники и ступичные фланцы.
  p.tube([0, -depth * 0.58, hub], [0, depth * 0.58, hub], 0.42, 0.42, shade(rim, -0.24), 16, true, 'rust');
  for (const y of [-rimGap - 0.18, rimGap + 0.18]) {
    p.tube([0, y - 0.18, hub], [0, y + 0.18, hub], rad * 0.105, rad * 0.105, shade(rim, -0.28), 16, true, 'rust');
    p.tube([0, y - 0.28, hub], [0, y + 0.28, hub], rad * 0.055, rad * 0.055, shade(rim, 0.05), 12, true, 'rust');
  }

  // Парные наружные обода и внутреннее декоративно-силовое кольцо.
  const outer = (a: number, y: number): P3 => [Math.cos(a) * rad, y, hub + Math.sin(a) * rad];
  const inner = (a: number, y: number): P3 => [Math.cos(a) * innerR, y, hub + Math.sin(a) * innerR];
  const segments = 120;
  for (const y of [-rimGap, rimGap]) {
    for (let i = 0; i < segments; i++) {
      const a0 = phase + (i / segments) * Math.PI * 2;
      const a1 = phase + ((i + 1) / segments) * Math.PI * 2;
      p.tube(outer(a0, y), outer(a1, y), 0.105, 0.105, rim, 5, false, 'rust');
      p.tube(inner(a0, y), inner(a1, y), 0.12, 0.12, shade(rim, -0.08), 5, false, 'rust');
    }
  }

  // Сорок тонких радиальных тяг на каждой стороне: по две на каждую гондолу.
  // Они сходятся к ступице через внутреннее кольцо; никаких толстых спиц.
  for (const y of [-rimGap, rimGap]) {
    for (let i = 0; i < 20; i++) {
      const a = phase + (i / 20) * Math.PI * 2;
      for (const offset of [-0.026, 0.026]) {
        const angle = a + offset;
        p.tube([0, y, hub], outer(angle, y), 0.045, 0.045, shade(rim, 0.12), 4, false, 'rust');
      }
    }
    // Короткие диагональные связи внутреннего кольца и наружного обода.
    for (let i = 0; i < 40; i++) {
      const a = phase + (i / 40) * Math.PI * 2;
      p.tube(inner(a, y), outer(a + Math.PI / 40, y), 0.035, 0.035, shade(rim, -0.12), 4, false, 'rust');
    }
  }
  // Поперечные распорки связывают обе плоскости колеса в жёсткую пространственную систему.
  for (let i = 0; i < segments; i += 3) {
    const a = phase + (i / segments) * Math.PI * 2;
    p.tube(outer(a, -rimGap), outer(a, rimGap), 0.055, 0.055, shade(rim, -0.14), 4, false, 'rust');
    if (i % 6 === 0) p.tube(inner(a, -rimGap), inner(a, rimGap), 0.045, 0.045, rim, 4, false, 'rust');
  }

  // Гондолы открытого типа: жёлтая округлая нижняя ванна, тёмное ограждение,
  // тонкие стойки и дугообразная верхняя окантовка. Всего 20 штук у версии Припяти.
  const cabins = o.variant === 'small' ? clamp(Math.round(D * 0.8), 10, 16) : 20;
  const cabinW = clamp(D * 0.055, 1.15, 1.42);
  const cabinD = cabinW * 0.78;
  const bowlH = cabinW * 0.48;
  const railH = cabinW * 0.48;
  for (let i = 0; i < cabins; i++) {
    const a = phase + (i / cabins) * Math.PI * 2;
    const [cx, , cz] = outer(a, 0);
    const top = cz - 0.42;
    const bottom = top - bowlH - railH;
    const rx = cabinW / 2; const ry = cabinD / 2;
    const points = 12;
    const ringAt = (z: number, scale = 1): P3[] =>
      Array.from({ length: points }, (_, j) => {
        const t = (j / points) * Math.PI * 2;
        return [cx + Math.cos(t) * rx * scale, Math.sin(t) * ry * scale, z];
      });
    const floor = ringAt(bottom);
    const rimTop = ringAt(bottom + bowlH);
    for (let j = 0; j < points; j++) {
      const n = (j + 1) % points;
      p.tri([cx, 0, bottom], floor[j], floor[n], shade(cabinColor, -0.18), 'metal');
      p.quad(floor[j], floor[n], rimTop[n], rimTop[j], shade(cabinColor, (j % 3 - 1) * 0.045), 'metal');
    }
    // Тёмная окантовка по верху жёлтой чаши.
    for (let j = 0; j < points; j++) {
      const n = (j + 1) % points;
      p.tube(rimTop[j], rimTop[n], 0.035, 0.035, SOOT, 4, false, 'metal');
    }
    const guard = ringAt(bottom + bowlH + railH);
    const midRail = ringAt(bottom + bowlH + railH * 0.5);
    for (let j = 0; j < points; j++) {
      const n = (j + 1) % points;
      p.tube(guard[j], guard[n], 0.035, 0.035, SOOT, 4, false, 'metal');
      p.tube(midRail[j], midRail[n], 0.025, 0.025, SOOT, 4, false, 'metal');
      p.tube(rimTop[j], guard[j], 0.026, 0.026, SOOT, 4, false, 'metal');
    }
    // Двойная подвеска с шарнирными ушками на двух сторонах колеса.
    for (const y of [-rimGap * 0.82, rimGap * 0.82]) {
      p.tube([cx, y, cz], [cx, y, bottom + bowlH + railH * 0.72], 0.055, 0.055, SOOT, 5, false, 'metal');
      p.tube([cx - 0.22, y, cz - 0.06], [cx + 0.22, y, cz - 0.06], 0.045, 0.045, rim, 5, false, 'rust');
    }
  }

  // Небольшая сервисная площадка и лестница у основания опоры — без случайных
  // деревьев и посторонней билетной будки внутри геометрии самого аттракциона.
  const platformZ = 1.15;
  p.box(0, -frameY, platformZ, 3.8, 1.8, 0.16, shade(rim, -0.2), 'metal', 1);
  for (const side of [-1, 1]) {
    p.tube([side * 1.8, -frameY, platformZ], [side * 1.8, -frameY, platformZ + 1.05], 0.035, 0.035, SOOT, 5, false, 'metal');
    p.tube([side * 1.8, -frameY, platformZ + 1.05], [side * 1.8, -frameY + 1.0, platformZ + 1.05], 0.035, 0.035, SOOT, 5, false, 'metal');
  }
  p.shadow(0, 0, D * 0.36, depth / 2 + 1, 0.055);
}

// ---------- Чернобыльская АЭС ----------

/** Мачта-порталы открытого распределительного устройства. */
function portal(p: Pen, x: number, y: number, h: number, span: number): void {
  for (const s of [-1, 1]) p.beam([x + (s * span) / 2, y, 0], [x + (s * span) / 2, y, h], 0.4, 0x7c8286);
  p.beam([x - span / 2, y, h], [x + span / 2, y, h], 0.35, 0x7c8286);
  for (const dx of [-span * 0.3, 0, span * 0.3]) p.beam([x + dx, y, h], [x + dx, y, h - 1.2], 0.12, 0xb9bdbe);
}

export function zoneNpp(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const r = rng(o.seed);
  const shelter = o.variant !== 'blocks';
  const conc = colorOr(o.color, 0xa6a69e);
  const stripe = colorOr(o.accent, 0xb23a2e);
  p.quad([-L / 2, -W / 2, 0.04], [L / 2, -W / 2, 0.04], [L / 2, W / 2, 0.04], [-L / 2, W / 2, 0.04], 0x8b8a82, 'concrete', { u0: 0, v0: 0, u1: L / 12, v1: W / 12 });

  // машинный зал: очень длинный корпус с лентой окон и пилястрами
  const hl = L * 0.66; const hw = W * 0.2; const hh = H * 0.5;
  const hx = -L / 2 + hl / 2 + L * 0.02; const hy = W * 0.06;
  p.box(hx, hy, 0, hl, hw, hh, 0xb1b1aa, 'concrete', 4);
  deck(p, hx, hy, hh, hl, hw, 0x9a9a93, 0.5);
  const hf = p.at(hx, hy);
  for (const side of ['front', 'back'] as const) {
    const { q, len } = face(hf, side, hl, hw);
    const n = clamp(Math.round(len / 6), 4, 90);
    for (let i = 0; i <= n; i++) slab(q, -len / 2 + (len / n) * i - 0.25, -len / 2 + (len / n) * i + 0.25, 0, hh, 0.35, shade(conc, -0.1), 'concrete', 2.4);
    panel(q, -len / 2 + 1, len / 2 - 1, hh * 0.58, hh * 0.86, 0.04, 0x2a2f31);
    glazing(q, -len / 2 + 1, len / 2 - 1, hh * 0.6, hh * 0.84, 0.07, 2.4, 'ribbon', 0x7a8184);
    streaks(q, len, 0, hh, conc, r, clamp(Math.round(len / 12), 3, 20));
  }

  // реакторный блок
  const rx = L * 0.2; const ry = -W * 0.02;
  const rl = L * 0.2; const rw = W * 0.3;
  const STEEL = 0x666c6e;
  const front = ry - rw / 2;
  if (shelter) {
    p.box(rx, ry, 0, rl, rw, H * 0.72, shade(conc, -0.12), 'concrete', 4);
    // каскадная стена: массивные бетонные уступы
    for (let i = 0; i < 4; i++) {
      const d = W * 0.028; const y = front - d * (3.5 - i);
      const h = H * (0.2 + i * 0.14);
      p.box(rx - rl * 0.08, y, 0, rl * (0.82 - i * 0.05), d, h, shade(conc, i % 2 ? -0.08 : 0.02), 'concrete', 3);
      for (let k = 0; k <= 8; k++) p.beam([rx - rl * 0.45 + k * rl * 0.09, y - d / 2, h - H * 0.13], [rx - rl * 0.45 + k * rl * 0.09, y - d / 2, h], 0.35, shade(conc, -0.25));
    }
    // наклонная кровля из стальных труб большого диаметра
    const z0 = H * 0.74; const z1 = H * 0.94;
    for (let i = 0; i < 24; i++) {
      const x = rx - rl * 0.46 + (rl * 0.92 / 23) * i;
      p.tube([x, front, z0], [x, ry + rw * 0.12, z1], rl * 0.015, rl * 0.015, i % 5 === 0 ? 0x7d6a5c : STEEL, 8, true, 'metal');
    }
    p.box(rx, ry + rw * 0.31, H * 0.72, rl, rw * 0.38, H * 0.23, conc, 'concrete', 4);
    // контрфорсная стена у западного торца блока
    for (let i = 0; i < 9; i++) {
      const y = front + (rw / 8) * i; const x = rx + rl * 0.5;
      p.box(x + 1.5, y, 0, 3, 1.4, H * 0.78, 0x8f9496, 'metal', 2);
      p.beam([x + rl * 0.16, y, 0], [x + 3, y, H * 0.62], 0.8, STEEL);
    }
    const { q, len } = face(p.at(rx, ry), 'back', rl, rw);
    streaks(q, len, 1, H * 0.72, conc, r, 14);
    patches(q, len, 2, H * 0.6, r, 6);
  } else {
    for (const s of [-1, 1]) {
      const x = rx + s * rl * 0.58;
      p.box(x, ry, 0, rl * 0.9, rw, H * 0.7, shade(conc, s * 0.02), 'concrete', 4);
      deck(p, x, ry, H * 0.7, rl * 0.9, rw, 0x9a9a93, 0.5);
      p.box(x, ry - rw * 0.1, H * 0.7, rl * 0.5, rw * 0.5, H * 0.24, shade(conc, -0.06), 'concrete', 4);
      const { q, len } = face(p.at(x, ry), 'front', rl * 0.9, rw);
      for (const k of [0.15, 0.4]) glazing(q, -len / 2 + 2, len / 2 - 2, H * k, H * (k + 0.18), 0.06, 3, 'ribbon', 0x7a8184);
    }
  }

  // труба ВТ-2: стоит на кровле, верх на высоте около 2,15 высоты здания, вокруг — трубчатый каркас
  const sx = shelter ? rx - rl * 0.36 : rx; const sy = ry + rw * 0.31;
  const base = shelter ? H * 0.95 : H * 0.7; const top = H * 2.15;
  const tier = (top - base) / 7;
  const pr = H * 0.04;
  p.box(sx, sy, shelter ? H * 0.72 : 0, pr * 5, pr * 5, base - (shelter ? H * 0.72 : 0), shade(conc, -0.06), 'concrete', 4);
  const corner = (k: number, z: number): P3 => {
    const d = pr * (2.5 - 1.1 * ((z - base) / (top - base)));
    const a = (Math.PI / 3) * k;
    return [sx + Math.cos(a) * d, sy + Math.sin(a) * d, z];
  };
  for (let i = 0; i < 7; i++) {
    const a = base + tier * i; const b = a + tier;
    const col = i % 2 === 0 ? stripe : 0xe8e6de;
    p.tube([sx, sy, a], [sx, sy, b + (i === 6 ? tier * 0.25 : 0)], pr, pr, col, 24, i === 6);
    for (let k = 0; k < 6; k++) {
      p.beam(corner(k, a), corner(k, b), 0.7, col);
      p.beam(corner(k, b), corner(k + 1, b), 0.45, STEEL);
      p.beam(corner(k, a), corner(k + 1, b), 0.28, col);
      p.beam(corner(k + 1, a), corner(k, b), 0.28, col);
      p.beam(corner(k, b), [sx, sy, b], 0.22, STEEL);
      // перила смотровой площадки
      const [x1, y1] = corner(k, b); const [x2, y2] = corner(k + 1, b);
      p.beam([x1, y1, b + 1.1], [x2, y2, b + 1.1], 0.12, STEEL);
      p.beam([x1, y1, b], [x1, y1, b + 1.1], 0.12, STEEL);
    }
  }

  // галереи, трубы и подсобные корпуса
  p.box(hx + hl * 0.5 + 6, ry + 4, hh * 0.5, rx - rl * 0.6 - (hx + hl * 0.5 + 6), 5, 5, 0xb9b8b0, 'concrete', 4);
  for (let i = 0; i < 4; i++) p.tube([-L / 2 + L * 0.05, -W * 0.3 + i * 1.6, 1.2 + (i % 2) * 0.8], [L * 0.1, -W * 0.3 + i * 1.6, 1.2 + (i % 2) * 0.8], 0.55, 0.55, 0xc4c6c4, 10, false, 'metal');
  const bw = clamp(W * 0.08, 6, 30);
  for (let i = 0; i < 6; i++) {
    const x = -L / 2 + L * 0.08 + r() * L * 0.8; const y = -W / 2 + W * 0.06 + r() * W * 0.14;
    const bl = bw * (1 + r() * 1.4); const bhh = 3 + r() * 5;
    p.box(x, y, 0, bl, bw * 0.7, bhh, shade(conc, (r() - 0.5) * 0.12), 'concrete', 3);
    p.box(x, y, bhh, bl + 0.4, bw * 0.7 + 0.4, 0.3, i % 2 ? 0x8a5a3a : 0x5f625f);
  }
  // резервуары
  for (let i = 0; i < 3; i++) p.cylinder(-L * 0.4 + i * 14, -W * 0.18, 0.05, 5, 8, i % 2 ? 0xe4e2da : stripe, 16);
  // открытое распределительное устройство
  const nOry = clamp(Math.round(L / 28), 4, 16);
  for (let i = 0; i < nOry; i++) portal(p, -L * 0.42 + ((L * 0.84) / Math.max(1, nOry - 1)) * i, W * 0.38, 14, 8);
  p.wire([-L * 0.42, W * 0.38, 14], [L * 0.42, W * 0.38, 14], 2, 8);
  p.shadow(0, 0, L / 2, W / 2, 0.055);
}
