/** Типовые российские школа и детский сад в плане буквой «Н». Главный вход смотрит в -y. */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel } from './arch';
import { rng, type Pen } from './kit';

const WHITE = 0xf2f0ea; const ROOF = 0x6b6f72; const DARK = 0x35393d;

export function schoolH(p: Pen, o: FeatureObject): void {
  const kg = o.variant === 'kindergarten';
  const old = o.variant === 'panel';
  const R = rng(o.seed);
  const L = o.length; const W = o.width;
  const floor = 3.3; const floors = o.tiers > 1 ? o.tiers : kg ? 2 : 3; const H = floors * floor + 0.8;
  const wall = o.color ? hexColor(o.color) : kg ? 0xf4dc9c : old ? 0xa9a69c : 0xb8694a;
  const accents = kg ? [0xd9534a, 0x4a90c8, 0x6cae5a, 0xe8b530] : [shade(wall, -0.18)];
  /** Корпус с цоколем, окнами по всем фасадам, карнизом и кровлей. */
  const block = (cx: number, cy: number, lx: number, ly: number): void => {
    p.box(cx, cy, 0, lx + 0.2, ly + 0.2, 0.8, DARK, 'concrete', 3);
    p.box(cx, cy, 0.8, lx, ly, H - 0.8, wall, 'concrete', 3);
    p.box(cx, cy, H, lx + 0.8, ly + 0.8, 0.3, WHITE, 'solid', 0, true);
    for (const x of [-lx / 2 + 0.25, lx / 2 - 0.25]) for (const y of [-ly / 2 - 0.12, ly / 2 + 0.12]) p.tube([cx + x, cy + y, 0.3], [cx + x, cy + y, H], 0.1, 0.1, 0x9aa0a4, 8, false, 'metal'); // водостоки
    if (kg) hip(cx, cy, lx + 0.8, ly + 0.8); else flat(cx, cy, lx, ly);
    const front = p.at(cx, cy - ly / 2, 0);
    for (const [q, w] of [[front, lx], [p.at(cx, cy + ly / 2, 180), lx], [p.at(cx + lx / 2, cy, 90), ly], [p.at(cx - lx / 2, cy, -90), ly]] as Array<[Pen, number]>) {
      const n = Math.max(1, Math.floor(w / 3.4)); const bay = w / n;
      for (let i = 0; i < n; i++) {
        const u = -w / 2 + bay * (i + 0.5);
        for (let f = 0; f < floors; f++) {
          const z = 1.5 + f * floor;
          if (kg && f > 0 && q === front && ly < lx && Math.abs(u) < 2.6) continue; // простенок под солнце
          const frame = kg ? accents[(i + f) % accents.length] : old ? (R() < 0.5 ? 0x6e5240 : 0x8f8b80) : WHITE;
          q.box(u, -0.04, z - 0.14, 2.34, 0.08, 2.1, shade(wall, -0.3)); // откос
          atlasPanel(q, u - 1.02, u + 1.02, z, z + 1.8, 0.1, 'tall');
          for (const dx of [-1.05, -0.35, 0.35, 1.05]) q.box(u + dx, -0.15, z, 0.08, 0.06, 1.82, frame); // стойки рамы
          for (const dz of [0, 1.3, 1.78]) q.box(u, -0.15, z + dz, 2.18, 0.06, 0.07, frame); // переплёты и фрамуга
          q.box(u, -0.2, z - 0.16, 2.5, 0.34, 0.07, 0xc9ccce); // отлив
          if (!kg) q.box(u, -0.14, z + 1.86, 2.5, 0.22, 0.2, WHITE); // перемычка
        }
        if (old) { // швы панелей и ржавые потёки
          q.box(u + bay / 2, -0.03, 0.8, 0.09, 0.04, H - 0.8, 0x4f4d49);
          if (R() < 0.45) q.box(u + (R() - 0.5) * 2, -0.025, 1 + R() * (H - 3), 0.25 + R() * 0.3, 0.02, 0.8 + R() * 1.6, R() < 0.5 ? 0x7a5a40 : 0x76736b);
          if (R() < 0.3) q.box(u + bay / 2 - 0.3, -0.035, 0.8 + R() * (H - 2), 0.5 + R(), 0.02, 0.4 + R() * 0.5, 0x8a6a58);
        }
        if (kg && i % 2 === 0) q.box(u + bay / 2, -0.06, 0.8, 0.7, 0.08, H - 0.8, accents[(i / 2) % accents.length]); // цветные вставки
      }
      for (let f = 1; f < floors; f++) q.box(0, -0.04, 0.8 + f * floor, w, 0.07, old ? 0.09 : 0.16, old ? 0x4f4d49 : accents[0]);
    }
  };
  /** Плоская кровля школы: парапет, вентшахты, выходы на крышу, антенна. */
  const flat = (cx: number, cy: number, lx: number, ly: number): void => {
    p.box(cx, cy, H + 0.3, lx - 0.3, ly - 0.3, 0.08, 0x54575a, 'asphalt', 3);
    for (const s of [-1, 1]) {
      p.box(cx + (s * (lx - 0.2)) / 2, cy, H + 0.3, 0.3, ly, 0.6, wall, 'concrete', 2);
      p.box(cx, cy + (s * (ly - 0.2)) / 2, H + 0.3, lx, 0.3, 0.6, wall, 'concrete', 2);
    }
    const along = lx > ly; const len = Math.max(lx, ly);
    for (let d = -len / 2 + 4; d < len / 2 - 3; d += 7) {
      const x = cx + (along ? d : 0); const y = cy + (along ? 0 : d);
      p.box(x, y, H + 0.38, 1.1, 0.8, 1, 0xa4785f, 'concrete', 1);
      p.box(x, y, H + 1.5, 1.4, 1.1, 0.1, 0x8d9296, 'metal', 1, true);
    }
    p.box(cx + (along ? len / 4 : 1.5), cy + (along ? 1.5 : len / 4), H + 0.38, 2.6, 2.6, 2.2, shade(wall, 0.1), 'concrete', 2);
    p.tube([cx - 1.5, cy - 1.5, H + 0.38], [cx - 1.5, cy - 1.5, H + 3.4], 0.04, 0.03, DARK, 6, false);
  };
  /** Вальмовая металлическая крыша садика с фальцами и трубой. */
  const hip = (cx: number, cy: number, lx: number, ly: number): void => {
    const z = H + 0.3; const h = Math.min(lx, ly) * 0.24; const along = lx > ly;
    const rx = along ? (lx - ly) / 2 : 0; const ry = along ? 0 : (ly - lx) / 2; const red = 0x989a98; // серый шифер
    const c: P3[] = [[cx - lx / 2, cy - ly / 2, z], [cx + lx / 2, cy - ly / 2, z], [cx + lx / 2, cy + ly / 2, z], [cx - lx / 2, cy + ly / 2, z]];
    const a: P3 = [cx - rx, cy - ry, z + h]; const b: P3 = [cx + rx, cy + ry, z + h];
    const faces: P3[][] = along ? [[c[0], c[1], b, a], [c[1], c[2], b], [c[2], c[3], a, b], [c[3], c[0], a]] : [[c[0], c[1], a], [c[1], c[2], b, a], [c[2], c[3], b], [c[3], c[0], a, b]];
    faces.forEach((q, i) => {
      // листы шифера своих оттенков и волны вдоль ската
      const hi1 = q[2]; const hi0 = q.length === 4 ? q[3] : q[2];
      const mix = (m: P3, n: P3, t: number): P3 => [m[0] + (n[0] - m[0]) * t, m[1] + (n[1] - m[1]) * t, m[2] + (n[2] - m[2]) * t];
      const at = (u: number, v: number, lift = 0): P3 => { const x = mix(mix(q[0], q[1], u), mix(hi0, hi1, u), v); return [x[0], x[1], x[2] + lift]; };
      const cols = Math.max(4, Math.round(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 1.1));
      for (let cu = 0; cu < cols; cu++) {
        for (let rw = 0; rw < 4; rw++) p.quad(at(cu / cols, rw / 4, 0.03), at((cu + 1) / cols, rw / 4, 0.03), at((cu + 1) / cols, (rw + 1) / 4), at(cu / cols, (rw + 1) / 4), R() < 0.07 ? 0x747a62 : shade(red, (R() - 0.5) * 0.18 + (i % 2 ? -0.06 : 0.02)));
        for (const k of [0.1, 0.43, 0.76]) p.beam(at((cu + k) / cols, 0, 0.06), at((cu + k) / cols, 1, 0.04), 0.07, shade(red, 0.12));
      }
      for (let rw = 0; rw < 4; rw++) p.beam(at(0, rw / 4, 0.05), at(1, rw / 4, 0.05), 0.05, shade(red, -0.35));
      p.beam(q[0], hi0, 0.26, shade(red, -0.2));
    });
    p.beam(a, b, 0.4, shade(red, -0.2));
    p.box(cx + rx / 2, cy + ry / 2, z + h * 0.5, 0.8, 0.8, h * 0.9, 0x9c6b55, 'concrete', 1);
  };
  p.box(0, 0, 0, L + 8, W + (kg ? 24 : 10), 0.06, 0x8b8d8c, 'asphalt', 5);
  const wing = Math.min(14, L * 0.24);
  for (const s of [-1, 1]) block((s * (L - wing)) / 2, 0, wing, W); // боковые крылья
  const mid = Math.min(14, W * 0.4);
  block(0, 0, L - wing * 2 - 0.1, mid); // перемычка
  // парадный вход: крыльцо, ступени, козырёк, двери, вывеска, флаг
  const y = -mid / 2;
  for (let i = 0; i < 3; i++) p.box(0, y - 2 + i * 0.35, i * 0.27, 9 - i * 0.7, 4 - i * 0.7, 0.27, 0xa9a59d, 'concrete', 2);
  p.box(0, y - 0.15, 0.8, 4.2, 0.2, 2.8, DARK);
  for (const x of [-1.4, 0, 1.4]) p.box(x, y - 0.28, 0.85, 1.2, 0.08, 2.5, kg ? 0x4a90c8 : 0x7a4a2e);
  p.box(0, y - 1.8, 3.8, 8, 3.8, 0.3, kg ? accents[0] : WHITE, 'solid', 0, true);
  for (const x of [-3.7, 3.7]) p.tube([x, y - 3.4, 0.8], [x, y - 3.4, 3.8], 0.16, 0.16, WHITE, 10, true);
  const text = o.sign || (kg ? 'Детский сад №7' : old ? 'Школа №3' : 'Школа №21');
  p.box(0, y - 3.75, 4.1, 7, 0.1, 1.1, kg ? 0x2f6fa8 : 0x7c2f28, 'solid', 0, true);
  p.sign(0, y - 3.82, 4.65, 6.4, 0.85, text, '#ffffff');
  if (old) { // бетонный козырёк, ржавые стойки, крошка
    p.box(0, y - 2.2, 5.4, 11, 4.6, 0.55, 0x8b887f, 'concrete', 2, true);
    for (const x of [-5, 5]) p.tube([x, y - 4.2, 0.8], [x, y - 4.2, 5.4], 0.14, 0.14, 0x7a4b32, 8, true);
    for (let i = 0; i < 9; i++) p.box((R() - 0.5) * 12, y - 4 - R() * 2, 0.06, 0.3 + R() * 0.4, 0.3, 0.08, 0x77746d);
  } else if (!kg) {
    for (const x of [-4.6, -2.4, 2.4, 4.6]) { // колонны портика
      p.tube([x, y - 1.1, 0.8], [x, y - 1.1, 7], 0.28, 0.22, WHITE, 14, true);
      p.box(x, y - 1.1, 7, 0.75, 0.75, 0.2, WHITE);
    }
    p.box(0, y - 0.9, 7.2, 10.6, 1.8, 0.7, WHITE, 'solid', 0, true);
    for (let i = 0; i < 12; i++) p.tri([-5.3 + i * 0.01, y - 1.8, 7.9], [5.3, y - 1.8, 7.9], [0, y - 1.8, 9.4], WHITE);
    p.tube([0, y - 1.82, 8.4], [0, y - 1.95, 8.4], 0.45, 0.45, DARK, 20, true); // часы
    p.tube([0, y - 1.95, 8.4], [0, y - 2, 8.4], 0.37, 0.37, WHITE, 20, true);
    p.beam([0, y - 2.05, 8.4], [0, y - 2.05, 8.7], 0.06, DARK);
    for (const s of [-1, 1]) { // перила и лавочки
      p.beam([s * 3.6, y - 3.9, 1], [s * 3.6, y - 2.4, 1.8], 0.07, DARK);
      p.box(s * 8, y - 3, 0.45, 2.4, 0.5, 0.08, 0x8c6a45, 'solid', 0, true);
      for (const dx of [-1, 1]) p.box(s * 8 + dx, y - 3, 0, 0.1, 0.4, 0.45, DARK);
      p.box(s * 5.6, y - 3.2, 0, 0.6, 0.6, 0.6, 0x6b6965);
      p.tube([s * 5.6, y - 3.2, 0.6], [s * 5.6, y - 3.2, 1.5], 0.35, 0.05, 0x2f6b3a, 10, false);
    }
  } else {
    for (const s of [-1, 1]) { // игровая площадка перед садиком
      const x = s * L * 0.3; const gy = -W / 2 - 8;
      p.tube([x, gy, 0], [x, gy, 1.8], 0.12, 0.12, WHITE, 8, true);
      p.tube([x, gy, 1.7], [x, gy, 2.5], 1.2, 0.05, s > 0 ? 0xd9534a : 0xe8b530, 12, false); // грибок
      for (let k = 0; k < 3; k++) p.box(x - s * (2.5 + k * 0.9), gy, 0.06, 0.7, 0.7, 0.35 + k * 0.2, accents[k]);
    }
    p.tube([0, y - 0.3, H - 1.4], [0, y - 0.45, H - 1.4], 1, 1, 0xf6c915, 20, true); // солнышко
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; p.beam([Math.cos(a) * 1.15, y - 0.42, H - 1.4 + Math.sin(a) * 1.15], [Math.cos(a) * 1.6, y - 0.42, H - 1.4 + Math.sin(a) * 1.6], 0.12, 0xf6c915); }
    for (const s of [-1, 1]) { // теневые веранды и песочницы
      const x = s * L * 0.18; const vy = W / 2 + 7;
      p.box(x, vy, 2.5, 7, 4, 0.2, accents[s > 0 ? 1 : 2], 'metal', 1, true);
      for (const dx of [-3.2, 3.2]) for (const dy of [-1.7, 1.7]) p.box(x + dx, vy + dy, 0, 0.15, 0.15, 2.5, WHITE);
      p.box(x, vy, 0.06, 2, 2, 0.3, 0xd8c17a);
    }
  }
  for (const s of [-1, 1]) {
    p.light(s * 3, y - 4, 3.4, 0xffe2b0, 8);
  }
}

/** Старый советский павильон детского сада: кирпичные стенки, шифер, облезлые лавки. */
export function kgPavilion(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width; const R = rng(o.seed);
  const paint = o.color ? hexColor(o.color) : [0x7fa3a8, 0xb9a06a, 0x8f9f78][o.seed % 3];
  p.box(0, 0, 0, L + 0.6, W + 0.6, 0.2, 0x7d7a73, 'concrete', 2);
  for (let x = -L / 2 + 0.2; x < L / 2; x += 0.32) if (R() > 0.06) p.box(x, 0, 0.2, 0.28, W - 0.2, 0.08, shade(0x7b624a, (R() - 0.5) * 0.35));
  const wall = (x: number, y: number, lx: number, ly: number, h: number): void => {
    p.box(x, y, 0.2, lx, ly, h, 0x9a6350, 'concrete', 1);
    p.box(x, y, 0.9, lx + 0.04, ly + 0.04, h - 1, shade(paint, -0.05));
  };
  wall(0, W / 2 - 0.15, L, 0.3, 2.5);
  for (const s of [-1, 1]) wall(s * (L / 2 - 0.15), W / 4, 0.3, W / 2, 2.4);
  for (const f of [W / 2 - 0.34, W / 2 + 0.02]) for (let i = 0; i < 16; i++) p.box((R() - 0.5) * (L - 1), f, 0.9 + R() * 1.3, 0.2 + R() * 0.7, 0.02, 0.15 + R() * 0.45, R() < 0.5 ? 0x9a6350 : 0xb4b0a4);
  p.tube([0, W / 2 - 0.3, 1.8], [0, W / 2 - 0.36, 1.8], 0.45, 0.45, 0xc9a23a, 14, true);
  for (let x = -L / 2 + 0.2; x <= L / 2; x += (L - 0.4) / 3) p.tube([x, -W / 2 + 0.2, 0.2], [x, -W / 2 + 0.2, 2.5], 0.07, 0.07, R() < 0.5 ? 0x7a4b32 : shade(paint, -0.2), 8, false);
  p.beam([-L / 2, -W / 2 + 0.2, 2.5], [L / 2, -W / 2 + 0.2, 2.5], 0.14, 0x6b4a36);
  const n = Math.round(L / 0.9);
  for (let i = 0; i < n; i++) {
    const x0 = -L / 2 - 0.3 + (i * (L + 0.6)) / n; const x1 = x0 + (L + 0.6) / n; const c = shade(0x8f9190, (R() - 0.5) * 0.25);
    p.quad([x0, -W / 2 - 0.4, 2.55], [x1, -W / 2 - 0.4, 2.55], [x1, W / 2 + 0.3, 3], [x0, W / 2 + 0.3, 3], c);
    p.quad([x0, W / 2 + 0.3, 2.98], [x1, W / 2 + 0.3, 2.98], [x1, -W / 2 - 0.4, 2.53], [x0, -W / 2 - 0.4, 2.53], shade(c, -0.3));
    for (const k of [0.2, 0.6]) p.beam([x0 + (x1 - x0) * k, -W / 2 - 0.4, 2.59], [x0 + (x1 - x0) * k, W / 2 + 0.3, 3.04], 0.07, shade(c, 0.12));
  }
  p.box(0, W / 2 - 0.65, 0.62, L - 1, 0.4, 0.07, shade(paint, -0.15), 'solid', 0, true);
  for (let x = -L / 2 + 0.7; x <= L / 2 - 0.6; x += (L - 1.4) / 3) p.box(x, W / 2 - 0.65, 0.28, 0.08, 0.3, 0.34, 0x5a4438);
}
