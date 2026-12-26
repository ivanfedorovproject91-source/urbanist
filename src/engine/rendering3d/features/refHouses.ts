/**
 * Три дома по референсам обновления 1.4: «Дом с надписью» (девятиэтажка), «Шлаковый дом» (вальмовая крыша)
 * и «Панельная девятиэтажка с полосами». У каждого есть жилой и заброшенный вид. Этажи, окна, балконы и подъезды
 * строятся по размерам, поэтому дом можно растягивать и надстраивать. На крыше — светодиодная надпись, на углах —
 * синие адресные таблички, на стенах — баннеры с картинкой игрока. Передняя сторона смотрит в −Y.
 */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel, face, glazing, panel, railing, SIDES, signWidth, slab, type Side } from './arch';
import { rng, type Pen } from './kit';
import { vdisc } from './roadgear';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const blankSides = (o: FeatureObject): Set<string> => new Set(o.blank.split(',').filter(Boolean));
const HOLE = 0x15191b; const SOOT = 0x55534e; const CONC = 0x8f8c83; const PLY = 0x86683f;
const isLive = (o: FeatureObject): boolean => o.variant.endsWith('-live');
const CURTAINS = [0xffffff, 0xf2e6c9, 0xe4e9ef, 0xf5d9c4, 0xd9e3d1, 0xe9d4dc];

// ---------- общие детали ----------

/** Светодиодная строка на крыше: тёмный короб на раме с раскосами, светящиеся буквы (цвет — «подсветка» объекта). */
function ledSign(p: Pen, o: FeatureObject, zBase: number, y: number, slope = 0): void {
  const text = (o.sign || '').trim();
  if (!text) return;
  const h = clamp(o.height * 0.07, 1.1, 2.1);
  const w = signWidth(text, h, o.length * 0.9);
  const lift = 1.0;
  const n = Math.max(2, Math.round(w / 3.2));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.4 + ((w - 0.8) * i) / (n - 1);
    p.box(x, y, zBase - 0.05, 0.5, 0.5, 0.14, 0x4a4d50, 'metal', 1);
    p.box(x, y, zBase, 0.14, 0.14, lift + 0.1, 0x3a3d40, 'metal', 1);
    p.beam([x, y + 0.07, zBase + 0.1], [x, y + 1.5 + slope, zBase - 0.02], 0.08, 0x3a3d40);
  }
  p.box(0, y + 0.07, zBase + lift - 0.05, w + 0.3, 0.16, 0.12, 0x3a3d40, 'metal', 1);
  p.box(0, y + 0.1, zBase + lift + 0.05, w + 0.4, 0.34, h + 0.3, 0x15171a);
  const color = o.signLightColor || '#ff3b2f';
  p.sign(0, y - 0.09, zBase + lift + 0.05 + (h + 0.3) / 2, w, h, text, color, '#120606');
  const s = p.scene.signs[p.scene.signs.length - 1];
  if (s) { s.light = 'letters'; s.lightColor = color; }
}

/** Адресная табличка на выбранной стороне дома (у угла); «Без таблички» — не ставится. */
function plates(p: Pen, o: FeatureObject): void {
  const side = (o.plate || 'front') as Side | 'none';
  if (side === 'none') return;
  const { q, len } = face(p, side, o.length, o.width);
  addressPlate(q, -len / 2 + 1.1, Math.min(2.9, Math.max(1.2, o.height - 1.5)), o.street, o.houseNo);
}

/** Синяя адресная табличка: название улицы и номер дома (формат российских домовых знаков). */
function addressPlate(q: Pen, u: number, z: number, street: string, no: string): void {
  if (!street.trim() && !no.trim()) return;
  const w = street.trim() ? 1.05 : 0.5; const h = 0.42;
  q.box(u, -0.03, z, w + 0.06, 0.04, h + 0.06, 0xe9ebec);
  q.box(u, -0.05, z + 0.03, w, 0.03, h, 0x1d4f9e);
  if (street.trim()) {
    q.sign(u - w * 0.18, -0.072, z + 0.03 + h / 2, w * 0.58, h * 0.78, street.trim(), '#ffffff');
    q.box(u + w * 0.12, -0.066, z + 0.07, 0.012, 0.01, h - 0.08, 0xe9ebec);
    if (no.trim()) q.sign(u + w * 0.31, -0.072, z + 0.03 + h / 2, w * 0.32, h * 0.88, no.trim(), '#ffffff');
  } else q.sign(u, -0.072, z + 0.03 + h / 2, w * 0.8, h * 0.88, no.trim(), '#ffffff');
}

/** Где на стене висит баннер (null — стороны нет в списке). Ширина и высота заданы игроком и ограничены размерами стены. */
function bannerRect(o: FeatureObject, side: Side, len: number, H: number, entrySide: Side | null): Rect | null {
  if (!o.banner.split(',').includes(side)) return null;
  const bw = clamp(o.spacing, 1, Math.max(1, len - 0.6)); const bh = clamp(o.beach, 1, Math.max(1, H - 1.2));
  const minZ = side === entrySide ? 3.4 : 0.6;
  const zc = clamp(o.density * H, minZ + bh / 2, Math.max(minZ + bh / 2, H - bh / 2 - 0.5));
  return { u0: -bw / 2, u1: bw / 2, z0: zc - bh / 2, z1: zc + bh / 2 };
}

/** Что есть на стене: окна (центры по длине и ширина) и лоджии, подъезды (центры, занимают ±1,7 м): за это кронштейны баннера не крепятся. */
interface WallInfo { windows: number[]; windowW: number; blocked: number[]; floorH: number }

/**
 * Баннер с картинкой игрока: висит на каркасе перед стеной на вынесенных кронштейнах, без ножек до земли. Кронштейны
 * крепятся к глухим участкам стены — в простенках между окнами, на уровне перекрытий; окна и лоджии за баннером остаются на месте.
 * Каркас: рама, горизонтальные кронштейны с закладными пластинами, подвесы к раме, прожекторы сверху (реклама на домах 2000-х).
 */
function banners(p: Pen, o: FeatureObject, L: number, W: number, H: number, entrySide: Side | null, wallOf: (side: Side, len: number) => WallInfo): void {
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    const r = bannerRect(o, side, len, H, entrySide);
    if (!r) continue;
    const bw = r.u1 - r.u0; const bh = r.z1 - r.z0; const zc = (r.z0 + r.z1) / 2; const z0 = r.z0;
    const off = side === 'front' || side === 'back' ? 1.7 : 0.7; // вынос от стены: перед лоджиями и балконами
    const steel = 0x4c5156;
    q.box(0, -off, z0 - 0.05, bw + 0.3, 0.16, 0.12, steel, 'metal', 1);
    q.box(0, -off, z0 + bh - 0.05, bw + 0.3, 0.16, 0.12, steel, 'metal', 1);
    for (const x of [-bw / 2 - 0.1, bw / 2 + 0.1]) q.box(x, -off, z0 - 0.05, 0.14, 0.16, bh + 0.12, steel, 'metal', 1);
    q.box(0, -off + 0.02, z0, bw, 0.05, bh, 0xf2f2f2);
    q.image(0, -off - 0.012, zc, bw, bh, o.adImage || 'white', 0, o.adImage ? [o.adZoom, o.adX, o.adY] : undefined, true);
    // кронштейны: в простенках между окнами и не у лоджий
    const info = wallOf(side, len);
    const free = (u: number): boolean => info.windows.every((c) => Math.abs(u - c) > info.windowW / 2 + 0.3) && info.blocked.every((c) => Math.abs(u - c) > 1.8);
    const wanted: number[] = [];
    const nArm = Math.max(2, Math.ceil(bw / 3.6) + 1);
    for (let i = 0; i < nArm; i++) wanted.push(-bw / 2 + 0.3 + ((bw - 0.6) * i) / (nArm - 1));
    const used = new Set<string>();
    const fl = info.floorH;
    for (const w of wanted) {
      let found: number | null = null;
      for (let d = 0; d <= 1.9 && found === null; d += 0.2) for (const s of [1, -1]) { const u = w + s * d; if (u > -bw / 2 - 0.2 && u < bw / 2 + 0.2 && free(u)) { found = u; break; } }
      if (found === null) continue;
      const key = found.toFixed(1);
      if (used.has(key)) continue;
      used.add(key);
      // два кронштейна на каждый простенок: у нижней и у верхней балки; уровень — ближайшее перекрытие (глухая полоса стены)
      for (const zBeam of [z0, z0 + bh]) {
        const k = Math.round((zBeam - 0.3) / fl);
        const zArm = Math.max(0.6, k * fl + 0.3);
        q.box(found, -0.04, zArm - 0.17, 0.34, 0.06, 0.34, 0x6b7176, 'metal', 1);      // закладная пластина на стене
        q.beam([found, -0.06, zArm], [found, -off + 0.02, zArm], 0.1, steel);          // горизонтальный кронштейн
        if (Math.abs(zBeam - zArm) > 0.05) q.beam([found, -off + 0.02, zArm], [found, -off + 0.02, zBeam], 0.1, steel); // подвес к раме
        else q.box(found, -off + 0.02, zBeam - 0.1, 0.12, 0.12, 0.2, steel, 'metal', 1);
        q.beam([found, -0.06, zArm + (zBeam > zArm ? -0.9 : 0.9)], [found, -off + 0.02, zArm], 0.07, steel); // раскос
      }
    }
    const lamps = Math.max(2, Math.round(bw / 2.5));
    for (let i = 0; i < lamps; i++) {
      const x = -bw / 2 + (bw * (i + 0.5)) / lamps;
      q.beam([x, -off - 0.05, z0 + bh + 0.05], [x, -off - 0.75, z0 + bh + 0.35], 0.04, 0x30353a);
      q.box(x, -off - 0.75, z0 + bh + 0.3, 0.3, 0.22, 0.14, 0x23262a, 'metal', 1, true);
    }
  }
}

interface Rect { u0: number; u1: number; z0: number; z1: number }
interface WinCfg { avoid?: Rect | null; pitch: number; w: number; h: number; sill: number; margin: number; broken: number; skip?: (i: number, f: number) => boolean; tile?: 'oldA' | 'oldB' | 'plasticA' | 'plasticB' | 'wide'; live: boolean; frame?: number }
const hits = (r: Rect | null | undefined, u0: number, u1: number, z0: number, z1: number): boolean => !!r && u0 < r.u1 && u1 > r.u0 && z0 < r.z1 && z1 > r.z0;

/** Окна рядами с наличниками, шторами и подоконниками; в заброшенном доме — выбитые и заколоченные. */
function windows(q: Pen, len: number, fh: number, floors: number, r: () => number, c: WinCfg): void {
  const n = Math.max(1, Math.floor((len - c.margin * 2) / c.pitch));
  const step = (len - c.margin * 2) / n;
  // окно целиком под карнизом: на верхнем этаже оно не заходит на крышу
  const sill = Math.min(c.sill, fh - 0.62 - c.h);
  for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
    if (c.skip?.(i, f)) continue;
    const u = -len / 2 + c.margin + step * (i + 0.5);
    const zb = f * fh + sill;
    if (hits(c.avoid, u - c.w / 2 - 0.2, u + c.w / 2 + 0.2, zb - 0.2, zb + c.h + 0.2)) continue;
    panel(q, u - c.w / 2 - 0.1, u + c.w / 2 + 0.1, zb - 0.06, zb + c.h + 0.08, 0.03, c.frame ?? (c.live ? 0xe4e2db : 0x6e6a62));
    panel(q, u - c.w / 2, u + c.w / 2, zb, zb + c.h, 0.05, HOLE);
    const dice = r();
    if (!c.live && dice < c.broken * 0.5) {
      panel(q, u - c.w / 2, u + c.w / 2, zb, zb + c.h, 0.09, shade(PLY, (r() - 0.5) * 0.2));
      panel(q, u - c.w / 2, u + c.w / 2, zb + c.h * 0.3, zb + c.h * 0.36, 0.1, 0x3d2f1c);
      panel(q, u - c.w / 2, u + c.w / 2, zb + c.h * 0.65, zb + c.h * 0.71, 0.1, 0x3d2f1c);
    } else if (c.live || dice >= c.broken) {
      atlasPanel(q, u - c.w / 2, u + c.w / 2, zb, zb + c.h, 0.07, c.tile ?? 'oldA', c.live ? CURTAINS[Math.floor(r() * CURTAINS.length)] : 0xc2c6c8);
    }
    slab(q, u - c.w / 2 - 0.16, u + c.w / 2 + 0.16, zb - 0.12, zb - 0.02, 0.16, c.live ? 0xb8b5ac : 0x77746c, 'concrete', 2);
  }
}

/** Потёки, заплаты и трещины на стене заброшенного дома. */
function weather(q: Pen, len: number, z0: number, z1: number, wall: number, r: () => number, count: number, dark = 0.2): void {
  for (let i = 0; i < count; i++) {
    const w = 0.25 + r() * 0.8; const h = 1.5 + r() * Math.min(9, (z1 - z0) * 0.6);
    const u = -len / 2 + w + r() * Math.max(0.01, len - w * 2); const top = z0 + h + r() * Math.max(0.1, z1 - z0 - h);
    panel(q, u - w / 2, u + w / 2, top - h, top, 0.04, shade(wall, -dark - r() * 0.16));
  }
  for (let i = 0; i < Math.ceil(count / 2); i++) {
    const w = 0.8 + r() * 1.8; const h = 0.6 + r() * 1.4;
    const u = -len / 2 + w + r() * Math.max(0.01, len - w * 2); const z = z0 + r() * Math.max(0.1, z1 - z0 - h);
    panel(q, u - w / 2, u + w / 2, z, z + h, 0.045, shade(wall, r() > 0.5 ? 0.12 : -0.1));
  }
  for (let i = 0; i < Math.ceil(count / 2); i++) {
    let x = -len / 2 + 1 + r() * Math.max(0.1, len - 2); let zz = z0 + r() * Math.max(0.1, z1 - z0 - 3);
    for (let k = 0; k < 4; k++) { const nx = x + (r() - 0.5) * 0.7; const nz = zz + 0.4 + r() * 0.6; q.beam([x, -0.035, zz], [nx, -0.035, nz], 0.018, 0x2b2a27); x = nx; zz = nz; }
  }
}

/** Кондиционеры и спутниковые тарелки на стене. */
function acUnits(q: Pen, len: number, fh: number, floors: number, r: () => number, count: number): void {
  for (let i = 0; i < count; i++) {
    const u = -len / 2 + 1.5 + r() * Math.max(0.1, len - 3); const z = 1.6 + Math.floor(r() * floors) * fh + 0.1;
    if (r() < 0.55) { q.box(u, -0.2, z, 0.8, 0.3, 0.55, 0xd9dbdc, 'metal', 1); q.box(u, -0.36, z + 0.1, 0.5, 0.02, 0.32, 0x8d9396, 'metal', 1); }
    else { vdisc(q, u, -0.55, z + 0.3, 0.3, -Math.PI / 2, 0xd0d0cc); q.beam([u, -0.04, z + 0.2], [u, -0.5, z + 0.3], 0.03, 0x555a5e); }
  }
}

/** Боковые стенки лоджии: нижняя часть — парапет, выше — остекление (в плоскости, перпендикулярной фасаду); сверху на последнем этаже — плита-козырёк. */
function loggiaSides(q: Pen, u: number, hw: number, zf: number, fh: number, depth: number, live: boolean, wallColor: number, topFloor: boolean): void {
  for (const s of [-1, 1]) {
    const q2 = q.at(u + s * hw, 0, s > 0 ? 90 : -90);
    const a = s > 0 ? -depth : 0; const b = s > 0 ? 0 : depth;
    panel(q2, a, b, zf + 0.18, zf + 0.95, 0.01, wallColor, 'concrete', 2);
    atlasPanel(q2, a, b, zf + 0.95, zf + fh - 0.3, 0.01, 'glazing', live ? 0xffffff : 0xb9c4c8);
    panel(q2, a, b, zf + fh - 0.3, zf + fh, 0.01, wallColor, 'concrete', 2);
  }
  if (topFloor) slab(q, u - hw - 0.08, u + hw + 0.08, zf + fh - 0.02, zf + fh + 0.12, depth + 0.08, shade(wallColor, -0.08), 'concrete', 2); // козырёк над верхней лоджией: сверху не пусто
}

type BalconyKind = 'glass' | 'wood' | 'metal' | 'orange' | 'open';
function balcony(q: Pen, u: number, zf: number, fh: number, kind: BalconyKind, w: number, depth: number, live: boolean, dead = false, topFloor = false): void {
  const a = u - w / 2; const b = u + w / 2;
  slab(q, a - 0.1, b + 0.1, zf, zf + 0.2, depth + 0.1, live ? 0xa7a49b : 0x85827a, 'concrete', 2.4);
  const top = zf + fh - 0.35;
  panel(q, a, b, zf + 0.25, top, 0.03, 0x24282a);
  if (kind === 'glass') {
    glazing(q, a, b, zf + 0.5, top, depth, 1.1, 'glazing', live ? 0xffffff : 0xb9c4c8);
    panel(q, a, b, zf + 0.2, zf + 0.55, depth, live ? 0xc9c7bf : 0x77746c, 'concrete', 2.4);
  } else if (kind === 'wood' || kind === 'orange') {
    const c = kind === 'wood' ? 0x8a6a45 : 0xc27a31;
    panel(q, a, b, zf + 0.2, zf + 1.3, depth, c); panel(q, a, b, zf + 1.3, top, depth, shade(c, -0.25));
    atlasPanel(q, a + 0.2, b - 0.2, zf + 1.35, top - 0.1, depth - 0.02, 'glazing', 0xa8a39a);
  } else if (kind === 'metal') {
    atlasPanel(q, a, b, zf + 0.2, zf + 1.15, depth, 'railing', live ? 0x8f969a : 0x6d6a63);
    if (!live) panel(q, a, b, zf + 1.15, top, depth, 0x3a3836);
  } else {
    atlasPanel(q, a, b, zf + 0.2, zf + 1.1, depth, 'railing', 0x77746c);
  }
  for (const s of [a, b]) q.box(s, -depth / 2, zf + 0.2, 0.05, depth, kind === 'open' || kind === 'metal' ? 0.9 : fh - 0.55, 0x7b7871);
  if (kind === 'glass') loggiaSides(q, u, w / 2, zf, fh, depth, live, live ? 0xc9c7bf : 0x77746c, topFloor);
  else if (topFloor) slab(q, a - 0.08, b + 0.08, zf + fh - 0.02, zf + fh + 0.12, depth + 0.08, 0x77746c, 'concrete', 2);
  if (dead) q.beam([a, -depth, zf + 0.2], [a + (b - a) * 0.5, -depth * 0.55, zf - 0.35], 0.05, 0x4a3a2a);
}

/** Подъезд: крыльцо со ступенями, козырёк, дверь с домофоном, номер, фонарь и окна лестничной клетки. */
function entrance(q: Pen, u: number, _no: number, fh: number, floors: number, wall: number, o: { live: boolean; modern: boolean; width?: number; lift?: number }, r: () => number): void {
  const w = o.width ?? 2.6;
  if (o.lift) {
    // дом на цоколе: от земли к двери ведут ступени
    const n = 5;
    for (let k = 0; k < n; k++) q.box(u, -1.0 - 0.38 * k, -o.lift, w + 0.6 - k * 0.04, 0.5, o.lift * (1 - k / (n - 0.2)) + 0.02, o.live ? 0xaeaba2 : 0x7f7c74, 'concrete', 1.5);
    q.box(u, -0.5, -o.lift, w + 0.8, 1.0, o.lift + 0.2, o.live ? 0xaeaba2 : 0x7f7c74, 'concrete', 1.5);
  }
  q.box(u, -0.9, 0, w + 0.8, 1.8, 0.2, o.live ? 0xaeaba2 : 0x7f7c74, 'concrete', 1.5);
  q.box(u, -1.45, 0, w + 0.4, 0.5, 0.1, o.live ? 0xb9b6ad : 0x85827a, 'concrete', 1.5);
  const doorC = o.live ? (o.modern ? 0x39424a : 0x5e3c2a) : 0x16191a;
  panel(q, u - w / 2, u + w / 2, 0.2, 2.35, 0.1, shade(wall, -0.18));
  panel(q, u - w * 0.36, u + w * 0.36, 0.2, 2.2, 0.12, doorC);
  if (o.live) atlasPanel(q, u - w * 0.3, u + w * 0.3, 1.1, 2.1, 0.14, 'glazing', 0xffffff);
  panel(q, u + w * 0.38, u + w * 0.46, 1.1, 1.5, 0.14, 0xc9ccce);
  q.box(u, -0.85, 2.55, w + 0.7, 1.7, o.modern && o.live ? 0.08 : 0.16, o.live ? (o.modern ? 0x9fb0b8 : 0x8f8c83) : 0x6d665d, o.modern && o.live ? 'solid' : 'concrete', 1.5);
  for (const s of [-1, 1]) q.beam([u + s * (w / 2 + 0.25), -1.6, 2.55], [u + s * (w / 2 + 0.25), -1.6, 0.2], 0.07, 0x5a5e62);
  if (!o.live && r() < 0.5) q.beam([u - w / 2, -1.6, 2.55], [u - w / 2 - 0.4, -1.5, 2.0], 0.06, 0x5a5e62);
  if (o.live) q.box(u, -0.2, 2.45, 0.3, 0.18, 0.08, 0xf2eed8);
  for (let f = 1; f < floors; f++) {
    const zb = f * fh + fh * 0.3;
    panel(q, u - 0.6, u + 0.6, zb - 0.05, zb + 1.3, 0.03, o.live ? 0xe4e2db : 0x6e6a62);
    panel(q, u - 0.52, u + 0.52, zb, zb + 1.25, 0.05, HOLE);
    if (o.live || r() > 0.4) atlasPanel(q, u - 0.52, u + 0.52, zb, zb + 1.25, 0.07, o.live ? 'plasticA' : 'oldA', o.live ? 0xe9eef2 : 0xaab0b3);
  }
}

function roofKit(p: Pen, o: FeatureObject, r: () => number, parapet: number): void {
  const { length: L, width: W, height: H } = o; const live = isLive(o);
  p.box(0, 0, H, L + 0.2, W + 0.2, 0.15, live ? 0x4a4b49 : 0x3a3b39, 'roofFlat', 8);
  for (const s of [-1, 1]) {
    p.box(0, (s * (W - 0.3)) / 2, H, L, 0.3, parapet, shade(CONC, live ? 0.02 : -0.08), 'concrete', 2);
    p.box((s * (L - 0.3)) / 2, 0, H, 0.3, W - 0.6, parapet, shade(CONC, live ? 0.02 : -0.08), 'concrete', 2);
  }
  const n = clamp(Math.round(L / 22), 1, 8);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (L / n) * (i + 0.5);
    p.box(x, W * 0.12, H, 3.4, 3, 2.3, 0x96938a, 'concrete', 2); p.box(x, W * 0.12, H + 2.3, 3.8, 3.4, 0.2, 0x403f3b);
    p.box(x + 1.7, W * 0.12 + 1.52, H + 0.1, 0.9, 0.12, 1.9, live ? 0x4d5358 : 0x23201d, 'metal', 1);
    p.tube([x - 1.2, -W * 0.18, H], [x - 1.2, -W * 0.18, H + 1.5], 0.16, 0.16, 0x7f8588, 8, true, 'metal');
    for (let a = 0; a < 3; a++) {
      const lean = live ? 0 : (r() - 0.5) * 1.4;
      p.beam([x + 1 + a * 0.5, W * 0.12, H + 2.5], [x + 1 + a * 0.5 + lean, W * 0.12, H + 6 + a * 0.5], 0.07, 0x55595b);
      p.beam([x + 0.3 + a * 0.5 + lean, W * 0.12, H + 5 + a * 0.4], [x + 1.7 + a * 0.5 + lean, W * 0.12, H + 5 + a * 0.4], 0.05, 0x55595b);
    }
  }
  railing(p, [-L / 2, -W / 2, H + parapet], [L / 2, -W / 2, H + parapet], 0.6, 0x50585d, 2);
}

/** Основа стены: цоколь, швы панелей, потёки. */
function wallBase(q: Pen, len: number, H: number, floors: number, fh: number, wall: number, live: boolean, r: () => number): void {
  slab(q, -len / 2, len / 2, 0, 1.1, 0.07, live ? shade(wall, -0.3) : SOOT, 'concrete', 2);
  for (let f = 1; f < floors; f++) panel(q, -len / 2, len / 2, f * fh - 0.03, f * fh + 0.03, 0.025, shade(wall, live ? -0.1 : -0.22));
  for (let u = -len / 2 + 3; u < len / 2 - 0.5; u += 3) panel(q, u - 0.03, u + 0.03, 0, H, 0.025, shade(wall, live ? -0.08 : -0.18));
  if (!live) weather(q, len, 1, H - 0.5, wall, r, clamp(Math.round(len / 3.2), 4, 22));
}

/** Подъезды на заданной длинной стороне; возвращает номера колонок окон, которые они занимают. */
function entranceCols(len: number, pitch: number, margin: number, spacing: number): { n: number; step: number; cols: number[]; entries: number } {
  const n = Math.max(1, Math.floor((len - margin * 2) / pitch)); const step = (len - margin * 2) / n;
  const entries = clamp(Math.round(len / spacing), 1, 14);
  const cols: number[] = [];
  for (let e = 0; e < entries; e++) cols.push(clamp(Math.round(((e + 0.5) / entries) * n - 0.5), 0, n - 1));
  return { n, step, cols, entries };
}


// ---------- что на стенах (для кронштейнов баннера) ----------

const winCenters = (len: number, pitch: number, margin: number): { n: number; step: number; centers: number[] } => {
  const n = Math.max(1, Math.floor((len - margin * 2) / pitch)); const step = (len - margin * 2) / n;
  return { n, step, centers: Array.from({ length: n }, (_, i) => -len / 2 + margin + step * (i + 0.5)) };
};
const fh0 = (H: number): number => H / clamp(Math.round(H / 2.8), 2, 60);

function block9Wall(o: FeatureObject, side: Side, len: number, fh: number): WallInfo {
  if (side === 'left' || side === 'right') return { windows: [0], windowW: 1.2, blocked: [], floorH: fh };
  const w = winCenters(len, 3.4, 1.5); const g = entranceCols(len, 3.4, 1.5, 20);
  const entry = new Set(side === 'back' ? g.cols : []);
  const cols = new Set<number>(); for (let i = 1; i < g.n; i += 3) if (!entry.has(i)) cols.add(i);
  const blocked = [...cols].map((i) => w.centers[i]).concat([...entry].map((i) => w.centers[i]));
  return { windows: w.centers.filter((_, i) => !cols.has(i)), windowW: 1.35, blocked, floorH: fh };
}

function slagWall(o: FeatureObject, side: Side, len: number): WallInfo {
  const fh = o.height / clamp(Math.round(o.height / 3.7), 1, 16);
  const long = side === 'front' || side === 'back';
  const pitch = long ? 3.5 : 4.2;
  const w = winCenters(len, pitch, 1.5); const g = entranceCols(len, pitch, 1.5, 18);
  const entry = new Set(side === 'front' ? g.cols : []);
  const bal = new Set<number>(); if (long && g.n >= 4) for (let i = 1; i < g.n - 1; i += 3) if (!entry.has(i)) bal.add(i);
  return { windows: w.centers.filter((_, i) => !bal.has(i)), windowW: 1.2, blocked: [...bal, ...entry].map((i) => w.centers[i]), floorH: fh };
}

function stripeWall(o: FeatureObject, side: Side, len: number): WallInfo {
  const fh = o.height / clamp(Math.round(o.height / 2.8), 3, 60);
  if (side === 'left' || side === 'right') return { windows: [0], windowW: 1.2, blocked: [], floorH: fh };
  const w = winCenters(len, 3.3, 1.5); const g = entranceCols(len, 3.3, 1.5, 20);
  const ent = new Set(side === 'back' ? g.cols : []);
  const loggia = new Set<number>(); for (let i = 0; i < g.n; i += 3) if (!ent.has(i)) loggia.add(i);
  return { windows: w.centers.filter((_, i) => !loggia.has(i)), windowW: 1.5, blocked: [...loggia, ...ent].map((i) => w.centers[i]), floorH: fh };
}

// ---------- 1. «Дом с надписью» (девятиэтажка) ----------

export function refBlock9(p0: Pen, o: FeatureObject): void {
  // дом стоит на цоколе: первый этаж приподнят над землёй, остальное строится как раньше
  const LIFT = 1.2;
  const p = p0.at(0, 0, 0, LIFT);
  const L = o.length; const W = o.width; const H = o.height; const live = isLive(o);
  const r = rng(o.seed);
  const wall = colorOr(o.color, live ? 0xd8d4c8 : 0x8e8a80);
  const accent = colorOr(o.accent, live ? 0x7c8e9c : 0x5d5a54);
  const floors = clamp(Math.round(H / 2.8), 2, 60); const fh = H / floors;
  const blank = blankSides(o);
  p.box(0, 0, 0, L, W, H, wall, live ? 'panel' : 'concrete', 3);
  roofKit(p, o, r, 0.9);
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    wallBase(q, len, H, floors, fh, wall, live, r);
    if (blank.has(side)) continue;
    const rect = bannerRect(o, side, len, H, 'back');
    if (side === 'front' || side === 'back') {
      const pitch = 3.4;
      const g = entranceCols(len, pitch, 1.5, 20);
      const entry = side === 'back' ? new Set(g.cols) : new Set<number>();
      const cols = new Set<number>();
      for (let i = 1; i < g.n; i += 3) if (!entry.has(i)) cols.add(i);
      windows(q, len, fh, floors, r, { pitch, w: 1.35, h: 1.55, sill: 0.95, margin: 1.5, broken: live ? 0 : 0.5, skip: (i, f) => cols.has(i) || (f === 0 && entry.has(i)), live, tile: 'plasticA' });
      const kinds: BalconyKind[] = ['glass', 'wood', 'metal', 'orange', 'open', 'glass'];
      for (const i of cols) {
        const u = -len / 2 + 1.5 + g.step * (i + 0.5);
        for (let f = 1; f < floors; f++) {
          const kind: BalconyKind = live ? 'glass' : kinds[Math.floor(r() * kinds.length)];
          balcony(q, u, f * fh, fh, kind, 2.3, 0.95 + (live ? 0 : r() * 0.25), live, !live && r() < 0.08, f === floors - 1);
        }
        if (live) { panel(q, u - 1.55, u - 1.4, fh, H - 0.4, 0.06, accent); panel(q, u + 1.4, u + 1.55, fh, H - 0.4, 0.06, accent); }
      }
      if (live) panel(q, -len / 2, len / 2, H - 1.1, H - 0.4, 0.07, accent);
      if (side === 'back') for (let e = 0; e < g.cols.length; e++) entrance(q, -len / 2 + 1.5 + g.step * (g.cols[e] + 0.5), e + 1, fh, floors, wall, { live, modern: live, lift: LIFT }, r);
      if (!rect) acUnits(q, len, fh, floors, r, live ? Math.round(len / 9) : Math.round(len / 5));
    } else {
      windows(q, len, fh, floors, r, { pitch: len, w: 1.2, h: 1.5, sill: 1.1 + fh * 0.2, margin: len / 2 - 0.6, broken: live ? 0 : 0.5, live, tile: 'plasticA' });
      if (live) panel(q, -len / 2 + 0.2, -len / 2 + 0.7, 1.2, H - 0.4, 0.06, accent);
    }
    slab(q, -len / 2 - 0.1, len / 2 + 0.1, H - 0.35, H, 0.2, shade(wall, -0.1), 'concrete', 2);
  }
  plates(p, o);
  banners(p, o, L, W, H, 'back', (side, len) => block9Wall(o, side, len, fh0(H)));
  ledSign(p, o, H + 0.9, -W / 2 + 0.7);
  // цоколь: бетонный пояс под первым этажом на всю площадь дома
  p0.box(0, 0, 0, L + 0.14, W + 0.14, LIFT + 0.05, live ? 0x8d8a83 : 0x55534e, 'concrete', 2);
  p0.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}

// ---------- 2. «Шлаковый дом» (вальмовая крыша) ----------

export function refStalin3(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height; const live = isLive(o);
  const r = rng(o.seed);
  const wall = colorOr(o.color, live ? 0xd8c07a : 0xb9a56d);
  const roofC = colorOr(o.accent, live ? 0x6b4a3a : 0x4a423d);
  const floors = clamp(Math.round(H / 3.7), 1, 16); const fh = H / floors;
  const blank = blankSides(o);
  const base = 1.1;
  p.box(0, 0, 0, L, W, H, wall, 'plaster', 3);
  p.box(0, 0, 0, L + 0.12, W + 0.12, base, live ? 0x8d8a82 : 0x726d63, 'concrete', 2);
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    panel(q, -len / 2, len / 2, base, Math.min(fh, H), 0.03, shade(wall, live ? 0.1 : 0.06), 'plaster', 3);
    for (let f = 1; f < floors; f++) slab(q, -len / 2 - 0.05, len / 2 + 0.05, f * fh - 0.1, f * fh + 0.1, 0.12, shade(wall, 0.05), 'plaster', 2);
    slab(q, -len / 2 - 0.5, len / 2 + 0.5, H - 0.55, H, 0.55, shade(wall, -0.1), 'plaster', 2);
    if (blank.has(side)) { if (!live) weather(q, len, 1, H - 0.5, wall, r, 8); continue; }
    const rect = bannerRect(o, side, len, H, 'front');
    const long = side === 'front' || side === 'back';
    const pitch = long ? 3.5 : 4.2;
    const g = entranceCols(len, pitch, 1.5, 18);
    const entry = side === 'front' ? new Set(g.cols) : new Set<number>();
    const bal = new Set<number>();
    if (long && g.n >= 4) for (let i = 1; i < g.n - 1; i += 3) if (!entry.has(i)) bal.add(i);
    windows(q, len, fh, floors, r, { pitch, w: 1.2, h: 1.7, sill: 0.95, margin: 1.5, broken: live ? 0 : 0.3, skip: (i, f) => (bal.has(i) && f > 0) || (entry.has(i) && f === 0), live, tile: 'oldA', frame: live ? 0xf0eee8 : 0x5e5a52 });
    for (const i of bal) {
      const u = -len / 2 + 1.5 + g.step * (i + 0.5);
      for (let f = 1; f < floors; f++) {
        const zf = f * fh;
        slab(q, u - 1.55, u + 1.55, zf, zf + 0.22, 1.25, live ? 0xb1ada2 : 0x8e8a80, 'concrete', 2);
        const rail = live ? 0x6f7479 : 0x7d776b;
        for (let k = 0; k < 11; k++) { const x = u - 1.45 + k * 0.29; if (!live && r() < 0.15) continue; q.box(x, -1.17, zf + 0.22, 0.04, 0.04, 0.95, rail); }
        q.box(u, -1.2, zf + 1.15, 3.1, 0.07, 0.06, rail); q.box(u, -1.2, zf + 0.3, 3.1, 0.05, 0.05, rail);
        for (const s of [-1, 1]) { q.box(u + s * 1.5, -0.6, zf + 1.15, 0.06, 1.2, 0.06, rail); q.box(u + s * 1.5, -0.6, zf + 0.3, 0.05, 1.2, 0.05, rail); }
        panel(q, u - 0.55, u + 0.55, zf + 0.25, zf + 2.3, 0.05, HOLE);
        if (live || r() > 0.3) atlasPanel(q, u - 0.5, u + 0.5, zf + 0.3, zf + 2.2, 0.07, 'balconyDoor', live ? 0xffffff : 0x8a8a88);
      }
    }
    if (side === 'front') for (let e = 0; e < g.cols.length; e++) entrance(q, -len / 2 + 1.5 + g.step * (g.cols[e] + 0.5), e + 1, fh, floors, wall, { live, modern: false, width: 2.3 }, r);
    if (!live) weather(q, len, 1, H - 0.5, wall, r, clamp(Math.round(len / 3), 4, 16), 0.16);
  }
  plates(p, o);
  const ov = 0.9; const rise = clamp(2.2 + W * 0.18, 2.5, 7);
  const ex = L / 2 + ov; const ey = W / 2 + ov; const rx = Math.max(0.6, L / 2 - W * 0.45);
  const A: P3 = [-ex, -ey, H]; const B: P3 = [ex, -ey, H]; const C: P3 = [ex, ey, H]; const D: P3 = [-ex, ey, H];
  const R1: P3 = [-rx, 0, H + rise]; const R2: P3 = [rx, 0, H + rise];
  p.quad(A, B, R2, R1, roofC, 'roofSheet', { u0: 0, v0: 0, u1: L / 2, v1: 3 });
  p.quad(C, D, R1, R2, shade(roofC, -0.05), 'roofSheet', { u0: 0, v0: 0, u1: L / 2, v1: 3 });
  p.tri(B, C, R2, shade(roofC, 0.03)); p.tri(D, A, R1, shade(roofC, 0.03));
  // кровля из профнастила: рёбра по скату, коньковый и вальмовые гребни, карнизная доска, водосток и трубы, торцы стропил
  const seamC = shade(roofC, -0.28);
  const seam = (a: P3, b: P3): void => p.beam([a[0], a[1], a[2] + 0.035], [b[0], b[1], b[2] + 0.035], 0.035, seamC);
  const seamStep = L > 70 ? 1.2 : 0.8;
  for (let x = -ex + 0.4; x < ex - 0.3; x += seamStep) {
    const rxp = x < -rx ? -rx : x > rx ? rx : x;
    seam([x, -ey, H], [rxp, 0, H + rise]); seam([x, ey, H], [rxp, 0, H + rise]);
  }
  for (let y = -ey + 0.5; y < ey - 0.4; y += seamStep) { seam([-ex, y, H], [-rx, 0, H + rise]); seam([ex, y, H], [rx, 0, H + rise]); }
  p.beam(R1, R2, 0.3, 0x3a3532);                                              // коньковый элемент
  for (const [a, b] of [[A, R1], [D, R1], [B, R2], [C, R2]] as Array<[P3, P3]>) p.beam(a, b, 0.2, 0x3a3532); // гребни вальм
  const fas = 0xe9e6dc;
  p.box(0, -ey, H - 0.22, 2 * ex, 0.16, 0.34, fas); p.box(0, ey, H - 0.22, 2 * ex, 0.16, 0.34, fas);
  p.box(-ex, 0, H - 0.22, 0.16, 2 * ey, 0.34, fas); p.box(ex, 0, H - 0.22, 0.16, 2 * ey, 0.34, fas);
  const gut = 0x8d9396;
  p.beam([-ex, -ey - 0.12, H - 0.3], [ex, -ey - 0.12, H - 0.3], 0.1, gut); p.beam([-ex, ey + 0.12, H - 0.3], [ex, ey + 0.12, H - 0.3], 0.1, gut);
  p.beam([-ex - 0.12, -ey, H - 0.3], [-ex - 0.12, ey, H - 0.3], 0.1, gut); p.beam([ex + 0.12, -ey, H - 0.3], [ex + 0.12, ey, H - 0.3], 0.1, gut);
  for (const [sx, sy] of [[-1, -1], [1, 1]] as Array<[number, number]>) p.beam([sx * (ex + 0.13), sy * (ey + 0.13), H - 0.3], [sx * (ex + 0.13), sy * (ey + 0.13), 0.35], 0.09, gut); // водосточные трубы по углам
  for (let x = -ex + 0.5; x < ex - 0.3; x += 0.9) { p.box(x, -ey + 0.45, H - 0.16, 0.08, 0.9, 0.1, 0x6b5238); p.box(x, ey - 0.45, H - 0.16, 0.08, 0.9, 0.1, 0x6b5238); } // торцы стропил под свесом
  const zRoof = (y: number): number => H + (rise * (ey - Math.abs(y))) / ey;
  const chim = clamp(Math.round(L / 16), 1, 8);
  for (let i = 0; i < chim; i++) {
    const x = -L / 2 + (L / chim) * (i + 0.5); const y = W * 0.12;
    p.box(x, y, zRoof(y) - 0.3, 1.1, 0.9, rise * 0.7, 0x8d5a47, 'brick', 1); p.box(x, y, zRoof(y) - 0.3 + rise * 0.7, 1.4, 1.2, 0.18, 0x403f3b);
  }
  const dorm = clamp(Math.floor(L / 14), 1, 10);
  for (let i = 0; i < dorm; i++) {
    const x = -L / 2 + (L / dorm) * (i + 0.5); const y = -W * 0.32; const zb = zRoof(y) - 0.25;
    p.box(x, y, zb, 1.7, 1.4, 1.4, wall, 'plaster', 3);
    p.quad([x - 1.0, y - 0.8, zb + 1.35], [x + 1.0, y - 0.8, zb + 1.35], [x + 1.0, y + 0.1, zb + 2.15], [x - 1.0, y + 0.1, zb + 2.15], roofC, 'roofSheet');
    p.tri([x - 0.85, y - 0.72, zb + 1.4], [x + 0.85, y - 0.72, zb + 1.4], [x, y - 0.72, zb + 2.0], wall);
    const dq = p.at(x, y, 0);
    panel(dq, -0.62, 0.62, zb + 0.08, zb + 1.28, 0.715, live ? 0xe9e6dc : 0x6e6a62);
    panel(dq, -0.5, 0.5, zb + 0.16, zb + 1.2, 0.72, HOLE);
    atlasPanel(dq, -0.5, 0.5, zb + 0.16, zb + 1.2, 0.73, 'oldA', live ? 0xf2e6c9 : 0xaab0b3);
  }
  banners(p, o, L, W, H, 'front', (side, len) => slagWall(o, side, len));
  const yS = -W * 0.28;
  ledSign(p, o, zRoof(yS) - 0.05, yS, -(rise / ey));
  p.shadow(0, 0, L / 2 + 1.5, W / 2 + 1.5, 0.055);
}

// ---------- 3. «Панельная девятиэтажка с полосами» ----------

export function refStripe10(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height; const live = isLive(o);
  const r = rng(o.seed);
  const cream = colorOr(o.color, live ? 0xd6c9ae : 0xb8a98a);
  const brown = colorOr(o.accent, live ? 0x8a6a56 : 0x6b5a46);
  const floors = clamp(Math.round(H / 2.8), 3, 60); const fh = H / floors;
  const blank = blankSides(o);
  p.box(0, 0, 0, L, W, H, cream, 'panel', 3);
  roofKit(p, o, r, 0.8);
  for (const side of SIDES) {
    const { q, len } = face(p, side, L, W);
    wallBase(q, len, H, floors, fh, cream, live, r);
    if (blank.has(side)) continue;
    const rect = bannerRect(o, side, len, H, 'back');
    if (side === 'front' || side === 'back') {
      for (let f = 1; f <= floors; f++) panel(q, -len / 2, len / 2, f * fh - 0.7, f * fh - 0.05, 0.05, brown);
      const pitch = 3.3;
      const g = entranceCols(len, pitch, 1.5, 20);
      const ent = side === 'back' ? new Set(g.cols) : new Set<number>();
      const loggia = new Set<number>(); for (let i = 0; i < g.n; i += 3) if (!ent.has(i)) loggia.add(i);
      const floorWin = (i: number, f: number): boolean => (loggia.has(i) && f > 0) || (ent.has(i) && f === 0);
      windows(q, len, fh, floors, r, { pitch, w: 1.5, h: 1.45, sill: 0.8, margin: 1.5, broken: live ? 0 : 0.45, skip: floorWin, live, tile: 'plasticA', frame: live ? 0xf0efe9 : 0x6a655a });
      for (const i of loggia) {
        const u = -len / 2 + 1.5 + g.step * (i + 0.5);
        for (let f = 0; f < floors; f++) {
          const zf = f * fh;
          slab(q, u - 1.3, u + 1.3, zf, zf + 0.18, 1.05, shade(cream, -0.06), 'concrete', 2);
          panel(q, u - 1.3, u + 1.3, zf + 0.18, zf + 0.95, 1.05, shade(cream, -0.04), 'panel', 2.4);
          if (live || r() > 0.2) glazing(q, u - 1.3, u + 1.3, zf + 0.95, zf + fh - 0.3, 1.05, 1.1, 'glazing', live ? 0xffffff : 0xb9c4c8);
          panel(q, u - 1.3, u + 1.3, zf + fh - 0.3, zf + fh, 1.05, brown);
          loggiaSides(q, u, 1.3, zf, fh, 1.05, live, shade(cream, -0.04), f === floors - 1);
          for (const s of [-1, 1]) q.box(u + s * 0.0, -1.05, zf + 0.95, 0.04, 0.03, fh - 1.25, 0x8d9396, 'metal', 1); // средний импост остекления
        }
      }
      if (side === 'back') for (let e = 0; e < g.cols.length; e++) entrance(q, -len / 2 + 1.5 + g.step * (g.cols[e] + 0.5), e + 1, fh, floors, cream, { live, modern: false }, r);
    } else {
      for (let f = 0; f < floors; f++) if (f % 2 === 0) panel(q, -len / 2, len / 2, f * fh + fh * 0.25, f * fh + fh * 0.62, 0.05, brown);
      windows(q, len, fh, floors, r, { pitch: len, w: 1.2, h: 1.4, sill: 1.0, margin: len / 2 - 0.6, broken: live ? 0 : 0.4, live, tile: 'plasticA' });
    }
    slab(q, -len / 2 - 0.1, len / 2 + 0.1, H - 0.4, H, 0.18, brown, 'concrete', 2);
  }
  plates(p, o);
  banners(p, o, L, W, H, 'back', (side, len) => stripeWall(o, side, len));
  ledSign(p, o, H + 0.8, -W / 2 + 0.7);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}
