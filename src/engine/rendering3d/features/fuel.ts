/**
 * Автозаправка нового образца: навес на колоннах с подсвеченной кромкой, острова с подробными колонками (дисплей, кнопки сортов,
 * шланги, пистолеты, отбойники), магазин со стеклянным фасадом, стела с ценами, люки резервуаров, дыхательные трубы, пожарный щит,
 * урны, фонари и разметка. Машин на участке нет. Передняя сторона — к дороге (−Y).
 */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade } from '../facade/MeshBuilder';
import { atlasPanel, face, glazing, inkOn, panel, railing, roof, signWidth, slab } from './arch';
import type { Pen } from './kit';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const colorOr = (s: string, d: number): number => (s ? hexColor(s) : d);
const WHITE = 0xeceeea; const STEELC = 0x8a9195; const DARKC = 0x1d242a; const CONC = 0xb9b7ae;

const GRADES: Array<[string, number, string]> = [['АИ-92', 0x2e7d4f, '54.90'], ['АИ-95', 0xd8b42a, '59.80'], ['АИ-98', 0xc2453b, '72.40'], ['ДТ', 0x35527a, '66.20']];

/** Колонка: корпус, дисплей, кнопки сортов, шланг на крюке, пистолет; с обеих сторон. */
function dispenser(p: Pen, x: number, y: number, accent: number, seed: number): void {
  p.box(x, y, 0.2, 0.82, 0.62, 1.5, WHITE, 'metal', 1);
  p.box(x, y, 1.7, 0.92, 0.72, 0.5, accent, 'solid', 0, true);   // верхняя часть с логотипом
  p.box(x, y, 0.2, 0.9, 0.7, 0.12, 0x6d7276);                    // цоколь колонки
  for (const s of [-1, 1]) {
    const ys = y + s * 0.33;
    p.box(x, ys, 1.18, 0.56, 0.03, 0.3, DARKC);                    // дисплей
    p.box(x, ys + s * 0.016, 1.2, 0.5, 0.01, 0.08, 0x7cf0a0);      // светящаяся строка суммы
    p.box(x, ys, 0.82, 0.5, 0.03, 0.22, 0x2b3238);                 // панель кнопок
    GRADES.slice(0, 3).forEach(([, c], i) => p.box(x - 0.17 + i * 0.17, ys + s * 0.02, 0.88, 0.1, 0.02, 0.1, c));
    p.box(x, ys, 1.62, 0.36, 0.04, 0.06, 0xf0efe9);                // «шапка» с названием вида топлива
    for (const k of [-1, 1]) {
      const hx = x + k * 0.43;
      p.box(hx, y + s * 0.2, 0.7, 0.09, 0.16, 0.34, 0x24282b);     // кронштейн-кобура
      p.beam([hx, y + s * 0.24, 0.95], [hx + k * 0.1, y + s * 0.5, 0.52], 0.05, 0x1b1d1f);   // шланг
      p.beam([hx + k * 0.1, y + s * 0.5, 0.52], [hx + k * 0.06, y + s * 0.55, 0.2], 0.05, 0x1b1d1f);
      p.box(hx, y + s * 0.2, 0.95, 0.08, 0.11, 0.2, GRADES[(seed + (k > 0 ? 1 : 0) + (s > 0 ? 2 : 0)) % 4][1]); // пистолет нужного цвета
    }
  }
}

/** Остров: бетонное основание с закруглёнными торцами, жёлтые отбойники, две колонки, ведро и стойка для стёкол. */
function island(p: Pen, x: number, y: number, len: number, accent: number, seed: number): void {
  p.box(x, y, 0, 1.4, len, 0.2, CONC, 'concrete', 3);
  for (const s of [-1, 1]) p.cylinder(x, y + s * len / 2, 0, 0.7, 0.2, CONC, 14);
  p.box(x, y, 0.2, 1.42, len, 0.02, 0xf0efe9);
  for (const s of [-1, 1]) {
    p.cylinder(x, y + s * (len / 2 + 0.3), 0, 0.16, 0.95, 0xe3b52b, 10);        // отбойник
    p.cylinder(x, y + s * (len / 2 + 0.3), 0.95, 0.17, 0.05, 0x1a1a1a, 10);
    dispenser(p, x, y + s * Math.min(len / 4, 1.8), accent, seed + (s > 0 ? 1 : 0));
  }
  p.box(x + 0.5, y, 0.2, 0.34, 0.5, 0.3, 0x35527a); p.box(x + 0.5, y, 0.5, 0.06, 0.06, 1.1, 0x9aa0a4);   // ведро и стойка со скребком
  p.box(x + 0.5, y, 1.5, 0.34, 0.06, 0.1, 0x9aa0a4);
}

export function gasStationPro(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const H = o.height;
  const compact = o.variant === 'compact';
  const accent = colorOr(o.accent, 0xd8321f);
  const wall = colorOr(o.color, 0xe8e6df);
  const front = -W / 2;
  const verge = clamp(W * 0.12, 3, 5);
  const inner = front + verge;
  const ramp = clamp(L * 0.18, 7, 13);
  const name = (o.sign || 'АЗС').toUpperCase();

  // ---- покрытия: асфальт участка, бетонная площадка под навесом, въезды, бордюр, газон
  const asph = 0x4f5256;
  p.quad([-L / 2, inner, 0.06], [L / 2, inner, 0.06], [L / 2, W / 2, 0.06], [-L / 2, W / 2, 0.06], asph, 'asphalt', { u0: 0, v0: 0, u1: L / 9, v1: (W - verge) / 9 });
  for (const s of [-1, 1]) {
    const a = s * (L / 2 - ramp - 0.6); const b = s * (L / 2 - 0.4);
    const x0 = Math.min(a, b); const x1 = Math.max(a, b);
    p.quad([x0 - 1.8, front - 0.3, 0.06], [x1 + 1.8, front - 0.3, 0.06], [x1, inner, 0.06], [x0, inner, 0.06], asph, 'asphalt', { u0: 0, v0: 0, u1: ramp / 9, v1: verge / 9 });
  }
  const gx = L / 2 - ramp - 0.6;
  if (gx > 2) {
    p.quad([-gx + 1.4, front + 0.2, 0.1], [gx - 1.4, front + 0.2, 0.1], [gx - 0.2, inner - 0.15, 0.1], [-gx + 0.2, inner - 0.15, 0.1], 0x66813f, 'grass', { u0: 0, v0: 0, u1: gx / 3, v1: 1 });
    p.box(0, inner - 0.1, 0, gx * 2 - 0.4, 0.25, 0.2, 0xbab7ac, 'concrete', 2);
    p.box(0, front + 0.18, 0, gx * 2 - 2.8, 0.25, 0.2, 0xbab7ac, 'concrete', 2);
    for (let i = 0; i < Math.floor(gx); i += 3) { const bx = -gx + 3 + i * 2; if (Math.abs(bx) < gx - 2) p.cylinder(bx, (front + inner) / 2, 0.1, 0.45, 0.9, 0x4d7a32, 8); } // кусты
  }
  const cl = clamp(L * (compact ? 0.4 : 0.56), 14, 56); const cd = clamp(W * (compact ? 0.3 : 0.36), 9, 16);
  const cy = inner + 3.4 + cd / 2;
  p.quad([-cl / 2 - 1, cy - cd / 2 - 0.5, 0.09], [cl / 2 + 1, cy - cd / 2 - 0.5, 0.09], [cl / 2 + 1, cy + cd / 2 + 0.5, 0.09], [-cl / 2 - 1, cy + cd / 2 + 0.5, 0.09], 0x9a9892, 'concrete', { u0: 0, v0: 0, u1: (cl + 2) / 6, v1: (cd + 1) / 6 });

  // ---- навес: колонны, настил, кромка, светодиодная лента, светильники
  const islands = clamp(Math.floor((cl - 3) / 7.5) + 1, 1, 6);
  const ilen = Math.min(cd - 2.6, 7);
  for (let i = 0; i < islands; i++) {
    const x = islands === 1 ? 0 : -cl / 2 + 3.4 + (i * (cl - 6.8)) / (islands - 1);
    island(p, x, cy, ilen, accent, i);
  }
  const cols = Math.max(2, Math.round(cl / 14) + 1);
  for (let i = 0; i < cols; i++) {
    const x = -cl / 2 + 1.2 + (i * (cl - 2.4)) / (cols - 1);
    for (const s of [-1, 1]) {
      const y = cy + s * (cd / 2 - 1.2);
      p.cylinder(x, y, 0.1, 0.34, H - 0.1, 0xdfe1de, 16);
      p.cylinder(x, y, 0.1, 0.4, 0.9, accent, 16);
      p.cylinder(x, y, 0.1, 0.44, 0.12, 0x6d7276, 16);
    }
  }
  p.box(0, cy, H, cl, cd, 0.28, WHITE, 'solid', 0, true);                              // настил
  p.box(0, cy, H + 0.28, cl + 0.6, cd + 0.6, 0.9, accent, 'solid', 0, true);          // фирменная кромка
  p.box(0, cy, H + 1.18, cl + 0.4, cd + 0.4, 0.07, 0x8f9497);
  for (const s of [-1, 1]) {
    p.box(0, cy + s * (cd / 2 + 0.32), H + 0.28, cl + 0.6, 0.05, 0.1, 0xfff6d0);        // светодиодная лента по кромке
    p.box(0, cy + s * (cd / 2 + 0.3), H - 0.02, cl + 0.6, 0.04, 0.06, WHITE);
  }
  const lamps = Math.max(2, Math.floor(cl / 3));
  for (let i = 0; i < lamps; i++) for (const s of [-0.27, 0.27]) {
    const x = -cl / 2 + 1.5 + (i * (cl - 3)) / Math.max(1, lamps - 1);
    p.quad([x - 0.45, cy + s * cd - 0.45, H - 0.02], [x - 0.45, cy + s * cd + 0.45, H - 0.02], [x + 0.45, cy + s * cd + 0.45, H - 0.02], [x + 0.45, cy + s * cd - 0.45, H - 0.02], 0xfffbe0);
    if (i % 2 === 0) p.light(x, cy + s * cd, H - 0.3, 0xfff1c9, 6.5);
  }
  const lw = signWidth(name, 0.62, cl - 1);
  p.sign(0, cy - cd / 2 - 0.37, H + 0.73, lw, 0.62, name, inkOn(accent));
  p.sign(0, cy + cd / 2 + 0.37, H + 0.73, lw, 0.62, name, inkOn(accent));
  p.at(cl / 2 + 0.37, cy, 90).sign(0, 0, H + 0.73, signWidth(name, 0.55, cd - 0.6), 0.55, name, inkOn(accent));
  p.at(-cl / 2 - 0.37, cy, 270).sign(0, 0, H + 0.73, signWidth(name, 0.55, cd - 0.6), 0.55, name, inkOn(accent));

  // ---- магазин оператора: стеклянный фасад, козырёк, дверь, вывеска, кондиционеры на кровле, банкомат
  const bl = clamp(L * (compact ? 0.34 : 0.4), 9, 22); const bd = clamp(W * 0.22, 5, 9); const bh = 3.8;
  const bx = -L / 2 + 2 + bl / 2; const by = Math.min(W / 2 - bd / 2 - 0.6, Math.max(cy + cd / 2 + bd / 2 + 1.5, W / 2 - bd / 2 - 0.6));
  const b = p.at(bx, by);
  b.box(0, 0, 0, bl, bd, bh, wall, 'panel', 3);
  const bf = face(b, 'front', bl, bd).q;
  panel(bf, -bl / 2 + 0.3, bl / 2 - 0.3, 0.3, bh - 0.95, 0.03, DARKC);
  glazing(bf, -bl / 2 + 0.4, bl / 2 - 0.4, 0.4, bh - 1.0, 0.05, 1.6, 'shopfront');
  panel(bf, -0.9, 0.9, 0.0, 2.35, 0.09, 0x30383e);
  glazing(bf, -0.8, 0.8, 0.05, 2.25, 0.12, 1.5, 'shopfront');
  slab(bf, -bl / 2 - 0.3, bl / 2 + 0.3, bh - 0.9, bh + 0.1, 0.7, accent);                 // фриз и козырёк над входом
  slab(bf, -bl / 2 - 0.3, bl / 2 + 0.3, bh + 0.1, bh + 0.2, 0.75, 0x8f9497);
  bf.sign(0, -0.72, bh - 0.4, Math.min(bl - 1, 7), 0.56, name === 'АЗС' ? 'МАГАЗИН · КАФЕ' : `${name} · МАГАЗИН`, inkOn(accent));
  for (const s of [-1, 1]) bf.box(s * (bl / 2 - 1.2), -0.2, 0, 0.9, 0.5, 1.6, 0x2b3238);   // зона торговых автоматов
  bf.box(bl / 2 - 1.4, -0.12, 0.0, 0.7, 0.4, 1.9, 0x39424a); bf.sign(bl / 2 - 1.4, -0.33, 1.6, 0.6, 0.3, 'ATM', '#ffffff', '#1d4f9e');
  roof(b, 'flat', bl, bd, bh, 0.35, 0x6f6e68, wall, shade(accent, -0.2), o.seed);
  for (let i = 0; i < Math.max(1, Math.floor(bl / 6)); i++) b.box(-bl / 2 + 2 + i * 5, bd * 0.1, bh + 0.35, 0.9, 0.8, 0.6, 0xd9dbdc, 'metal', 1);
  // боковая стена с окнами
  const bs = face(b, 'right', bl, bd).q;
  for (let i = 0; i < 2; i++) { panel(bs, -bd / 4 - 0.8 + i * 3, -bd / 4 + 0.8 + i * 3, 1.0, 2.6, 0.04, DARKC); atlasPanel(bs, -bd / 4 - 0.7 + i * 3, -bd / 4 + 0.7 + i * 3, 1.05, 2.55, 0.06, 'plasticA', 0xffffff); }
  p.light(bx, by - bd / 2 - 1.6, 2.6, 0xfff1c9, 7);

  // ---- ценовая стела: тёмный короб с названием и четырьмя строками цен
  const sx = gx > 4 ? gx - 3 : L / 2 - 4; const sy = front + verge / 2;
  p.box(sx, sy, 0, 0.5, 0.5, 6.4, 0x6d7276, 'metal', 1);
  p.box(sx, sy, 6.4, 3.0, 0.7, 1.2, accent, 'solid', 0, true);
  p.box(sx, sy, 3.3, 2.8, 0.55, 3.1, 0x1a2128, 'solid', 0, true);
  for (const [dy, deg] of [[-0.4, 0], [0.4, 180]] as Array<[number, number]>) {
    const s = p.at(sx, sy + dy, deg);
    s.sign(0, 0, 7.0, 2.85, 0.78, name, inkOn(accent));
    GRADES.forEach(([fuel, , price], i) => {
      s.sign(-0.75, 0, 5.95 - i * 0.7, 1.15, 0.5, fuel, '#ffffff', '#1a2128');
      s.sign(0.7, 0, 5.95 - i * 0.7, 1.2, 0.5, price, '#ffd23f', '#10161b');
    });
  }
  p.light(sx, sy, 7, 0xfff1c9, 8);

  // ---- резервуары и служебное: люки, дыхательные трубы, пожарный щит, воздух и вода, урны, фонари
  const tx = L / 2 - 3; const ty = W / 2 - 3.4;
  GRADES.forEach(([, c], i) => { p.cylinder(tx - i * 1.7, ty, 0.06, 0.5, 0.12, c, 16); p.cylinder(tx - i * 1.7, ty, 0.18, 0.36, 0.04, shade(c, -0.25), 16); });
  for (let i = 0; i < 3; i++) { p.tube([tx - 7.5 - i * 0.6, W / 2 - 1.2, 0], [tx - 7.5 - i * 0.6, W / 2 - 1.2, 4.2], 0.06, 0.05, 0x7a8286, 8, true, 'metal'); p.box(tx - 7.5 - i * 0.6, W / 2 - 1.2, 4.2, 0.18, 0.18, 0.1, 0x7a8286); }
  p.box(tx - 10.5, W / 2 - 1.4, 0, 1.6, 0.35, 1.7, 0xb23a2c);                       // пожарный щит
  p.box(tx - 10.5, W / 2 - 1.6, 1.7, 1.8, 0.5, 0.08, 0x7a8286);
  p.box(L / 2 - 1.4, W / 2 - 1.4, 0, 0.6, 0.5, 1.3, 0x3f6f9a);                      // воздух и вода
  for (const x of [-cl / 2 - 2, cl / 2 + 2, bx + bl / 2 + 1.5]) { p.cylinder(x, cy + cd / 2 + 1.2, 0, 0.3, 0.8, 0x2f3438, 10); p.cylinder(x, cy + cd / 2 + 1.2, 0.8, 0.32, 0.06, 0x555b60, 10); } // урны
  const poleY = [inner + 1.2, W / 2 - 1.5];
  for (const x of [-L / 2 + 3, 0, L / 2 - 3]) for (const y of poleY) {
    p.tube([x, y, 0], [x, y, 8.5], 0.11, 0.07, 0x7a8286, 8, true, 'metal');
    p.beam([x, y, 8.4], [x + 1.2, y, 8.55], 0.08, 0x7a8286); p.box(x + 1.3, y, 8.4, 0.7, 0.26, 0.14, 0xf0efe9);
    p.light(x + 1.3, y, 8.3, 0xffe6b0, 7);
  }
  // разметка: стрелки въезда и выезда, стоп-линия перед дорогой
  for (const s of [-1, 1]) {
    const ax = s * (L / 2 - ramp / 2 - 0.3);
    p.quad([ax - 0.1, inner - verge / 2 - 1.2, 0.1], [ax + 0.1, inner - verge / 2 - 1.2, 0.1], [ax + 0.1, inner - verge / 2 + 0.6, 0.1], [ax - 0.1, inner - verge / 2 + 0.6, 0.1], 0xe8e8e0, 'decal');
    p.tri([ax - 0.45, inner - verge / 2 - 1.2, 0.1], [ax + 0.45, inner - verge / 2 - 1.2, 0.1], [ax, inner - verge / 2 - 2.2, 0.1], 0xe8e8e0, 'decal');
  }
  railing(p, [-L / 2, W / 2, 0], [L / 2, W / 2, 0], 0.9, 0x7a8286, 2.5);
  p.shadow(0, 0, L / 2 + 1, W / 2 + 1, 0.055);
}
