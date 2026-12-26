/** Памятники: Ленин, Пушкин, Гагарин, «Рабочий и колхозница», «Родина-мать». Лицом к -y. */
import type { FeatureObject } from '@/types/objects';
import { shade, type P3 } from '../facade/MeshBuilder';
import type { Pen } from './kit';

const BRONZE = 0x54685a; const DARK = 0x3f4a42; const STEEL = 0xbfc6cc; const TITAN = 0xaeb4bc; const STONE = 0xb9b4aa;
const RED = 0x8c4a40; const GRANITE = 0x6e6a67;

/** Кольцо сечения: x, y, z, полуширина, полуглубина. */
type Ring = [number, number, number, number, number];

/** Плавный объём по эллиптическим сечениям; folds — глубина складок ткани. */
function loft(p: Pen, rings: Ring[], c: number, folds = 0): void {
  const N = 18;
  const at = ([x, y, z, rx, ry]: Ring, i: number): P3 => {
    const a = (i / N) * Math.PI * 2; const k = 1 + (i % 2 ? folds : -folds);
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k, z];
  };
  for (let n = 1; n < rings.length; n++) for (let i = 0; i < N; i++) {
    p.quad(at(rings[n - 1], i), at(rings[n - 1], i + 1), at(rings[n], i + 1), at(rings[n], i), shade(c, folds && i % 2 ? -0.08 : 0));
  }
  const top = rings[rings.length - 1];
  for (let i = 0; i < N; i++) p.tri([top[0], top[1], top[2]], at(top, i), at(top, i + 1), c);
}

/** Конечность по суставам с утолщениями на сгибах. */
function limb(p: Pen, pts: P3[], r: number[], c: number): void {
  for (let i = 1; i < pts.length; i++) p.tube(pts[i - 1], pts[i], r[i - 1], r[i], c, 12, true);
}

interface Pose {
  /** Локти и кисти [слева, справа]; стопы [x, y] — всё в долях роста. */
  arms: [[P3, P3], [P3, P3]]; feet: [[number, number], [number, number]];
  /** Низ пальто или юбки (доля роста), bow — наклон головы. */
  hem?: number; bow?: number;
  /** Только грудь и голова (бюст): ноги, руки и низ пальто не строятся. */
  bust?: boolean;
}

/** Человеческая фигура ростом H, стоящая в точке (x, y, z). */
function figure(p: Pen, x: number, y: number, z: number, H: number, c: number, pose: Pose): void {
  const at = (u: number, v: number, w: number): P3 => [x + u * H, y + v * H, z + w * H];
  const ring = (w: number, rx: number, ry: number, v = 0, u = 0): Ring => [x + u * H, y + v * H, z + w * H, rx * H, ry * H];
  if (!pose.bust) pose.feet.forEach(([fx, fy], i) => {
    const s = i ? 1 : -1;
    limb(p, [at(fx, fy, 0.045), at((fx + s * 0.055) / 2, fy * 0.55, 0.27), at(s * 0.055, 0, 0.5)], [0.028 * H, 0.038 * H, 0.062 * H], shade(c, -0.06));
    loft(p, [ring(0, 0.038, 0.085, fy - 0.03, fx), ring(0.03, 0.036, 0.08, fy - 0.03, fx), ring(0.055, 0.028, 0.035, fy, fx)], shade(c, -0.18));
  });
  if (pose.hem && !pose.bust) loft(p, [ring(pose.hem, 0.15, 0.105, 0.015), ring(0.45, 0.118, 0.085), ring(0.6, 0.097, 0.07)], c, 0.06);
  // торс: таз, талия, грудь, плечи, шея
  const torso: Ring[] = [ring(0.47, 0.095, 0.065), ring(0.6, 0.09, 0.062), ring(0.71, 0.118, 0.078, -0.008), ring(0.79, 0.135, 0.07), ring(0.825, 0.095, 0.055), ring(0.845, 0.036, 0.036), ring(0.875, 0.03, 0.03, -(pose.bow ?? 0) / 2)];
  loft(p, pose.bust ? torso.slice(1) : torso, c, 0.015);
  if (!pose.bust) pose.arms.forEach(([el, hand], i) => {
    const s = i ? 1 : -1; const sh = at(s * 0.128, 0, 0.79); const e = at(el[0], el[1], el[2]); const h = at(hand[0], hand[1], hand[2]);
    limb(p, [sh, e, h], [0.042 * H, 0.03 * H, 0.019 * H], c);
    const d: P3 = [h[0] - e[0], h[1] - e[1], h[2] - e[2]]; const k = (0.07 * H) / Math.hypot(...d);
    const tip: P3 = [h[0] + d[0] * k, h[1] + d[1] * k, h[2] + d[2] * k];
    limb(p, [h, tip], [0.022 * H, 0.012 * H], shade(c, 0.05)); // кисть
    p.tube(h, [(h[0] + tip[0]) / 2 - s * 0.02 * H, (h[1] + tip[1]) / 2 - 0.015 * H, (h[2] + tip[2]) / 2], 0.009 * H, 0.006 * H, c, 6, true); // большой палец
  });
  // голова с лицом
  const hy = -(pose.bow ?? 0); const hz = 0.933; const F = shade(c, 0.06);
  loft(p, [ring(0.867, 0.022, 0.026, hy - 0.012), ring(0.885, 0.042, 0.048, hy - 0.006), ring(0.915, 0.05, 0.058, hy), ring(0.95, 0.053, 0.063, hy), ring(0.98, 0.045, 0.054, hy + 0.003), ring(0.998, 0.022, 0.028, hy + 0.004)], F);
  p.tube(at(0, hy - 0.056, hz + 0.012), at(0, hy - 0.076, hz - 0.018), 0.006 * H, 0.012 * H, F, 8, true); // нос
  p.beam(at(-0.034, hy - 0.058, hz + 0.018), at(0.034, hy - 0.058, hz + 0.018), 0.008 * H, shade(c, -0.15)); // брови
  p.beam(at(-0.018, hy - 0.056, hz - 0.033), at(0.018, hy - 0.056, hz - 0.033), 0.006 * H, shade(c, -0.25)); // рот
  for (const s of [-1, 1]) {
    p.box(x + s * 0.02 * H, y + (hy - 0.058) * H, z + (hz + 0.001) * H, 0.014 * H, 0.006 * H, 0.009 * H, shade(c, -0.3));
    p.tube(at(s * 0.05, hy, hz - 0.012), at(s * 0.058, hy, hz + 0.012), 0.009 * H, 0.01 * H, F, 6, true); // уши
  }
}

/** Шапка волос; curls добавляет кудри и бакенбарды. */
function hair(p: Pen, x: number, y: number, z: number, H: number, c: number, curls: boolean): void {
  const ring = (w: number, rx: number, ry: number, v: number): Ring => [x, y + v * H, z + w * H, rx * H, ry * H];
  loft(p, [ring(0.9, 0.04, 0.035, 0.035), ring(0.94, 0.059, 0.05, 0.022), ring(0.975, 0.058, 0.062, 0.008), ring(1.008, 0.032, 0.042, 0.004)], c, curls ? 0.16 : 0.03);
  if (curls) for (const s of [-1, 1]) for (const [w, v] of [[0.935, -0.02], [0.9, -0.035]]) p.tube([x + s * 0.052 * H, y + v * H, z + (w - 0.018) * H], [x + s * 0.056 * H, y + v * H, z + (w + 0.018) * H], 0.012 * H, 0.014 * H, c, 7, true);
}

function steps(p: Pen, w: number, n: number, c: number): void {
  for (let i = 0; i < n; i++) p.box(0, 0, i * 0.3, w - i * 0.9, w - i * 0.9, 0.3, shade(c, i % 2 ? 0.08 : 0), 'concrete', 3);
}

const caption = (p: Pen, y: number, z: number, w: number, text: string): void => p.sign(0, y, z, w, w * 0.14, text, '#e8c872');

function lenin(p: Pen): void {
  steps(p, 9, 3, GRANITE);
  p.box(0, 0, 0.9, 3.4, 3.4, 0.6, RED, 'concrete', 2);
  p.box(0, 0, 1.5, 2.6, 2.6, 4, RED, 'concrete', 2);
  p.box(0, 0, 5.5, 3, 3, 0.4, shade(RED, 0.1), 'concrete', 2);
  caption(p, -1.36, 3.8, 2, 'ЛЕНИН');
  const z = 5.9; const H = 5;
  figure(p, 0, 0, z, H, BRONZE, { hem: 0.3, feet: [[-0.08, 0.02], [0.085, -0.07]], arms: [
    [[-0.19, 0.01, 0.63], [-0.06, -0.09, 0.7]], // левая рука у лацкана
    [[0.27, -0.09, 0.82], [0.42, -0.19, 0.9]], // правая вытянута вперёд
  ] });
  for (const s of [-1, 1]) p.beam([0, -0.42, z + 0.6 * H], [s * 0.3, -0.38, z + 0.8 * H], 0.1, DARK); // лацканы
  p.beam([0, -0.4, z + 0.6 * H], [0, -0.55, z + 0.32 * H], 0.05, DARK); // борт пальто
  for (let i = 0; i < 3; i++) p.box(0.06, -0.45 - i * 0.02, z + (0.56 - i * 0.07) * H, 0.1, 0.06, 0.1, DARK);
  p.tube([0, -0.27, z + 0.89 * H], [0, -0.33, z + 0.845 * H], 0.11, 0.02, DARK, 8, true); // бородка
  p.beam([-0.13, -0.3, z + 0.907 * H], [0.13, -0.3, z + 0.907 * H], 0.05, DARK); // усы
}

function pushkin(p: Pen): void {
  steps(p, 8, 3, GRANITE);
  loft(p, [[0, 0, 0.9, 1.9, 1.9], [0, 0, 1.3, 1.6, 1.6], [0, 0, 1.6, 1.35, 1.35], [0, 0, 4.6, 1.25, 1.25], [0, 0, 4.9, 1.55, 1.55], [0, 0, 5.2, 1.3, 1.3]], RED);
  caption(p, -1.36, 3.3, 1.9, 'ПУШКИН');
  const z = 5.2; const H = 4.6;
  figure(p, 0, 0, z, H, BRONZE, { hem: 0.3, bow: 0.035, feet: [[-0.07, 0], [0.1, -0.06]], arms: [
    [[-0.17, 0.07, 0.62], [-0.07, 0.11, 0.49]], // шляпа за спиной
    [[0.18, -0.04, 0.63], [0.02, -0.085, 0.68]], // рука за бортом сюртука
  ] });
  // плащ-крылатка складками за спиной
  loft(p, [[0, 0.55, z + 0.2 * H, 0.85, 0.3], [0, 0.48, z + 0.45 * H, 0.7, 0.26], [0, 0.34, z + 0.7 * H, 0.65, 0.24], [0, 0.14, z + 0.82 * H, 0.62, 0.3]], DARK, 0.14);
  p.tube([-0.32, 0.58, z + 0.43 * H], [-0.32, 0.58, z + 0.5 * H], 0.3, 0.17, DARK, 14, true);
  hair(p, 0, -0.035 * H, z, H, DARK, true);
}

function gagarin(p: Pen): void {
  steps(p, 14, 3, GRANITE);
  // ребристый титановый столб расширяется кверху
  loft(p, [[0, 0, 0.9, 2.6, 2.6], [0, 0, 5, 1.5, 1.5], [0, 0, 14, 1.25, 1.25], [0, 0, 22, 1.55, 1.55], [0, 0, 29, 2.3, 2.3], [0, 0, 30, 1.6, 1.6]], TITAN, 0.12);
  caption(p, -2.8, 2.2, 3.4, 'ГАГАРИН');
  const z = 30;
  for (const s of [-1, 1]) limb(p, [[s * 0.5, 0, z], [s * 0.55, -0.1, z + 3], [s * 0.6, 0, z + 5.6]], [0.42, 0.55, 0.8], STEEL);
  loft(p, [[0, 0, z + 5.2, 1.35, 0.9], [0, 0, z + 6.5, 1.1, 0.8], [0, -0.25, z + 8.8, 2, 1.1], [0, -0.1, z + 9.6, 1.5, 0.8], [0, -0.1, z + 10, 0.5, 0.5]], STEEL);
  for (const s of [-1, 1]) { // руки отведены назад и вниз, как крылья
    limb(p, [[s * 1.7, 0, z + 9], [s * 3, 0.5, z + 7], [s * 4, 0.9, z + 4.6]], [0.7, 0.45, 0.25], STEEL);
    p.tri([s * 1.3, 0.4, z + 8.8], [s * 3.6, 0.9, z + 5.2], [s * 1.1, 0.6, z + 5.5], TITAN);
    p.tri([s * 3.6, 0.9, z + 5.2], [s * 1.3, 0.4, z + 8.8], [s * 1.1, 0.6, z + 5.5], TITAN);
  }
  loft(p, [[0, -0.2, z + 9.9, 0.45, 0.45], [0, -0.25, z + 10.5, 0.66, 0.74], [0, -0.25, z + 11.2, 0.7, 0.78], [0, -0.2, z + 11.8, 0.48, 0.55], [0, -0.2, z + 12, 0.1, 0.1]], STEEL); // гермошлем
  p.tube([0, -0.9, z + 11.1], [0, -1.03, z + 11.08], 0.46, 0.4, DARK, 16, true); // лицевое окно
  for (const s of [-1, 1]) p.beam([s * 0.3, -1, z + 9.6], [s * 0.9, -1.15, z + 8], 0.16, TITAN); // ремни
}

function workerAndKolkhoz(p: Pen): void {
  // ступенчатый павильон-постамент
  p.box(0, 0, 0, 26, 16, 3, GRANITE, 'concrete', 4);
  p.box(0, 0, 3, 18, 11, 21, STONE, 'concrete', 4);
  for (let x = -7.5; x <= 7.5; x += 3) p.box(x, -5.7, 3, 1.1, 0.5, 20, shade(STONE, 0.12));
  p.box(0, 0, 24, 19, 12, 2, shade(STONE, 0.1), 'concrete', 4);
  p.box(0, 0, 26, 12, 8, 7, STONE, 'concrete', 4);
  const z = 33; const H = 19;
  for (const s of [-1, 1]) { // s=-1 рабочий, s=1 колхозница
    const x = s * 3;
    const up: [P3, P3] = [[-s * 0.12, -0.08, 0.99], [-s * 0.1, -0.12, 1.14]];
    const back: [P3, P3] = [[s * 0.19, 0.09, 0.72], [s * 0.29, 0.17, 0.62]];
    figure(p, x, -0.6, z, H, STEEL, { hem: s > 0 ? 0.24 : undefined, feet: [[-0.05, s > 0 ? -0.17 : 0.13], [0.05, s > 0 ? 0.13 : -0.17]], arms: s < 0 ? [back, up] : [up, back] });
    hair(p, x, -0.6, z, H, shade(STEEL, -0.08), false);
    const flag: P3[] = [[x + s * 1, 1, z + 15], [x + s * 4.5, 8, z + 16.5], [x + s * 4.5, 8.5, z + 12.5], [x + s * 0.5, 1, z + 10.5]];
    p.quad(flag[0], flag[1], flag[2], flag[3], shade(STEEL, -0.1)); p.quad(flag[3], flag[2], flag[1], flag[0], shade(STEEL, -0.1));
  }
  // молот рабочего и серп колхозницы
  p.tube([-1.1, -2.2, z + 22.6], [-0.4, -2.2, z + 27], 0.22, 0.22, STEEL, 8, true);
  p.beam([-1.9, -2.2, z + 27.1], [1.1, -2.2, z + 26.7], 0.9, STEEL);
  p.tube([1.1, -2.3, z + 22.8], [0.8, -2.3, z + 24.4], 0.22, 0.22, STEEL, 8, true);
  for (let i = 0; i < 12; i++) {
    const at = (k: number): P3 => { const a = -1.9 + (k / 12) * 4.1; return [-0.2 + Math.cos(a) * 2.4, -2.3, z + 25.6 + Math.sin(a) * 2.2]; };
    p.beam(at(i), at(i + 1), 0.55 - i * 0.035, STEEL);
  }
}

function motherland(p: Pen): void {
  loft(p, [[0, 0, 0, 30, 30], [0, 0, 4, 24, 24], [0, 0, 7, 16, 16], [0, 0, 8, 11, 11]], 0x5f7d42); // курган
  p.box(0, 0, 8, 14, 14, 2, STONE, 'concrete', 4);
  const z = 10;
  loft(p, [[0, 0, z, 7.5, 6], [0, 0, z + 6, 5.5, 4.4], [0, -0.3, z + 15, 4, 3], [0, -0.5, z + 24, 3.3, 2.5], [0, -0.8, z + 31, 4.6, 2.8], [0, -0.8, z + 35, 3.6, 2], [0, -0.9, z + 37, 1.2, 1.1]], STONE, 0.1); // развевающееся платье
  loft(p, [[0, -1.3, z + 37, 0.8, 0.9], [0, -1.5, z + 38.2, 1.6, 1.8], [0, -1.4, z + 40, 1.9, 2.1], [0, -1.3, z + 41.8, 1.6, 1.8], [0, -1.2, z + 42.6, 0.7, 0.8]], STONE); // голова
  p.tube([0, -3.4, z + 40.2], [0, -3.9, z + 39.4], 0.2, 0.45, STONE, 8, true); // нос
  for (const q of [-0.75, 0.75]) p.box(q, -3.3, z + 40.3, 0.55, 0.3, 0.28, shade(STONE, -0.3));
  p.box(0, -3.25, z + 38.5, 0.9, 0.3, 0.55, DARK); // открытый в крике рот
  loft(p, [[0, 0.2, z + 38.5, 1.5, 1.2], [0, -0.3, z + 41.5, 2.3, 2.2], [0, -0.7, z + 43, 1.2, 1.3]], shade(STONE, -0.12), 0.14); // волосы
  limb(p, [[3.4, -0.8, z + 34], [5.6, -1, z + 41], [6, -1.4, z + 49]], [1.6, 1.15, 0.7], STONE); // рука с мечом
  p.tube([6, -1.4, z + 48], [6, -1.4, z + 52], 0.5, 0.5, DARK, 8, true);
  p.beam([4.6, -1.4, z + 52], [7.4, -1.4, z + 52], 0.6, STEEL);
  loft(p, [[6, -1.4, z + 52, 0.95, 0.18], [6.3, -1.4, z + 66, 0.8, 0.16], [6.7, -1.4, z + 78, 0.5, 0.12], [6.9, -1.4, z + 82, 0.05, 0.05]], STEEL); // меч
  limb(p, [[-3.4, -0.8, z + 34], [-9, -2.5, z + 33], [-15, -4.5, z + 34.5]], [1.5, 1, 0.55], STONE); // зовущая рука
  for (let i = 0; i < 3; i++) { // шарф по ветру
    const q: P3[] = [[-2 + i * 2, 1, z + 34], [-4 + i * 4, 9 + i * 2, z + 36 + i], [-3 + i * 4, 10 + i * 2, z + 33 + i], [-1 + i * 2, 1, z + 30]];
    p.quad(q[0], q[1], q[2], q[3], shade(STONE, -0.06)); p.quad(q[3], q[2], q[1], q[0], shade(STONE, -0.06));
  }
}

/** Универсальный памятник-бюст: гранитный постамент, бронзовый бюст и табличка с именем (имя задаёт игрок). */
function bust(p: Pen, name: string): void {
  steps(p, 4.6, 2, GRANITE);
  p.box(0, 0, 0.6, 2.4, 2.4, 0.5, shade(RED, 0.05), 'concrete', 2);
  p.box(0, 0, 1.1, 1.7, 1.7, 2.3, RED, 'concrete', 2);
  p.box(0, 0, 3.4, 2.1, 2.1, 0.22, shade(RED, 0.12), 'concrete', 2);
  p.box(0, 0, 3.62, 1.9, 1.9, 0.1, GRANITE, 'concrete', 2);
  // бронзовая табличка и надпись
  p.box(0, -0.86, 1.75, 1.46, 0.05, 0.86, DARK);
  p.box(0, -0.884, 1.79, 1.34, 0.012, 0.78, shade(BRONZE, 0.1));
  caption(p, -0.9, 2.28, 1.3, (name || 'ИМЯ').toUpperCase());
  p.beam([-0.58, -0.9, 1.9], [0.58, -0.9, 1.9], 0.03, 0xe8c872);
  const H = 4.2; const z = 3.72 - 0.6 * H;
  figure(p, 0, 0, z, H, BRONZE, { bust: true, bow: 0.015, feet: [[0, 0], [0, 0]], arms: [[[0, 0, 0], [0, 0, 0]], [[0, 0, 0], [0, 0, 0]]] });
  // воротник и лацканы пиджака, галстук
  for (const s of [-1, 1]) p.beam([s * 0.09 * H, -0.065 * H, z + 0.84 * H], [s * 0.04 * H, -0.075 * H, z + 0.7 * H], 0.07, DARK);
  p.beam([0, -0.07 * H, z + 0.84 * H], [0, -0.08 * H, z + 0.68 * H], 0.05, shade(BRONZE, -0.25));
  p.tube([0, 0, z + 0.58 * H], [0, 0, z + 0.62 * H], 0.14 * H, 0.1 * H, shade(BRONZE, -0.1), 18, true); // срез груди на постаменте
  hair(p, 0, -0.035 * H, z, H, DARK, false);
}

const KINDS: Record<string, [(p: Pen, o: FeatureObject) => void, number]> = {
  bust: [(p, o) => bust(p, o.sign), 3.2],
  lenin: [lenin, 5], pushkin: [pushkin, 5], gagarin: [gagarin, 9], worker: [workerAndKolkhoz, 16], motherland: [motherland, 30],
};

export function monument(p: Pen, o: FeatureObject): void {
  const [build, r] = KINDS[o.variant] ?? KINDS.lenin;
  build(p, o);
  if (o.variant === 'lenin' || o.variant === 'pushkin' || o.variant === 'gagarin' || !o.variant) {
    const w = o.variant === 'gagarin' ? 8 : 5.2;
    for (let i = 0; i < 32; i++) { // столбики с провисающими цепями
      const at = (n: number): [number, number] => { const t = (n % 32) / 8; const e = t % 1; const s = Math.floor(t); const q: Array<[number, number]> = [[-w + 2 * w * e, -w], [w, -w + 2 * w * e], [w - 2 * w * e, w], [-w, w - 2 * w * e]]; return q[s]; };
      const [x, y] = at(i); const [x2, y2] = at(i + 1);
      p.tube([x, y, 0], [x, y, 0.8], 0.09, 0.07, 0x23262a, 8, true);
      p.beam([x, y, 0.75], [(x + x2) / 2, (y + y2) / 2, 0.5], 0.05, 0x23262a); p.beam([(x + x2) / 2, (y + y2) / 2, 0.5], [x2, y2, 0.75], 0.05, 0x23262a);
    }
    for (let i = 0; i < 70; i++) { // цветы у подножия
      const x = ((i * 37) % 41) / 10 - 2; const y = -w + 0.7 + ((i * 17) % 11) / 12;
      p.tube([x, y, 0], [x, y, 0.45], 0.03, 0.03, 0x2f6b3a, 5, false);
      p.tube([x, y, 0.4], [x, y, 0.55], 0.12, 0.05, i % 5 ? 0xc8201c : 0xf4f4f0, 7, true);
    }
  }
  for (const s of [-1, 1]) p.light(s * r, -r, 0.6, 0xfff0d0, r * 1.6); // прожекторы
  p.shadow(0, 0, r, r, 0.05);
}
