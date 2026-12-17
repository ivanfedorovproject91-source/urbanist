/** Советские машины: ВАЗ-2101, ВАЗ-2109, УАЗ-452 «Буханка», автобус ПАЗ-3205. Нос смотрит в +x. */
import { shade, type P3 } from '../facade/MeshBuilder';
import type { Pen } from './kit';

/** Точка бокового профиля: x — доля длины (-0.5…0.5), z — доля высоты. */
type XZ = [number, number];

const GLASS = 0x2a3b47; const CHROME = 0xc9ced2; const BLACK = 0x17181a; const LAMP = 0xf6f0d4; const TAIL = 0xb52a22;

export function sovietCar(p: Pen, variant: string, L: number, W: number, H: number, color: number): void {
  const bus = variant === 'bus'; const van = variant === 'van'; const hatch = variant === 'hatch';
  const at = ([x, z]: XZ, y: number): P3 => [x * L, y, z * H];
  /** Плоская фигура на обоих бортах. */
  const sides = (pts: XZ[], w: number, c: number, only = 0): void => {
    const m: XZ = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]; const b = pts[(i + 1) % pts.length];
      if (only <= 0) p.tri(at(m, -w), at(a, -w), at(b, -w), c);
      if (only >= 0) p.tri(at(m, w), at(b, w), at(a, w), c);
    }
  };
  const hw = W / 2;
  const sedan = variant === 'sedan';
  const wr = bus ? 0.5 : van ? 0.41 : 0.3;
  const axles = bus ? [0.24, -0.27] : van ? [0.27, -0.27] : [0.31, -0.29];
  const rim = sedan ? CHROME : BLACK;
  // профили: [доля длины, доля высоты] крыши/капота по средней линии
  const roofLine: XZ[] = bus
    ? [[-0.5, 0.84], [-0.48, 0.95], [-0.43, 0.99], [0.42, 1], [0.466, 0.96], [0.478, 0.9], [0.497, 0.52], [0.5, 0.45]]
    : van
      ? [[-0.5, 0.82], [-0.48, 0.94], [-0.43, 0.99], [0.3, 1], [0.38, 0.97], [0.42, 0.92], [0.475, 0.62], [0.492, 0.55], [0.5, 0.45]]
      : sedan
        ? [[-0.5, 0.59], [-0.48, 0.64], [-0.31, 0.655], [-0.295, 0.66], [-0.2, 0.98], [-0.12, 1], [0.04, 1], [0.1, 0.975], [0.22, 0.665], [0.235, 0.66], [0.47, 0.6], [0.5, 0.54]]
        : [[-0.5, 0.56], [-0.485, 0.68], [-0.455, 0.7], [-0.34, 0.95], [-0.27, 0.98], [-0.1, 1], [0.04, 0.99], [0.23, 0.68], [0.25, 0.66], [0.47, 0.53], [0.5, 0.45]];
  const belt = bus ? 0.5 : van ? 0.6 : 0.64;
  const base = bus ? 0.2 : van ? 0.22 : 0.19;
  const windows: XZ[] = bus
    ? [[-0.465, -0.395], [-0.375, -0.245], [-0.225, -0.095], [-0.075, 0.035], [0.215, 0.265], [0.285, 0.455]]
    : van ? [[0.235, 0.4]] : sedan ? [[-0.215, -0.055], [-0.035, 0.16]] : [[-0.33, -0.25], [-0.23, -0.07], [-0.05, 0.15]];
  const panes: XZ[] = bus ? [[0.478, 0.497]] : van ? [[0.42, 0.475], [-0.499, -0.485]] : sedan ? [[0.1, 0.22], [-0.295, -0.2]] : [[0.04, 0.23], [-0.455, -0.34]];
  const lerp = (x: number): number => {
    let n = 1; while (n < roofLine.length - 1 && roofLine[n][0] < x) n++;
    const [a, b] = [roofLine[n - 1], roofLine[n]];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  };
  const R = (wr * 1.18) / L;
  /** Низ борта: над колёсами вырезана круглая арка. */
  const sill = (x: number): number => axles.reduce((z, ax) => {
    const d = (x - ax) / R;
    return Math.abs(d) < 1 ? Math.max(z, (wr + wr * 1.18 * Math.sqrt(1 - d * d)) / H) : z;
  }, base);
  /** Половина поперечного сечения: от порога до середины крыши. */
  const section = (x: number): P3[] => {
    const e = Math.max(0, (Math.abs(x) - 0.44) / 0.06);
    const w = hw * (1 - (bus ? 0.04 : van ? 0.1 : 0.07) * e * e);
    const top = lerp(x); const bl = Math.min(belt, top - 0.035); const cab = Math.max(0, Math.min(1, (top - belt) / 0.3));
    const low = sill(x);
    const z = (v: number): number => Math.max(v, low) * H;
    const g = 0.94 - (bus || van ? 0.03 : 0.17) * cab;
    const pts: Array<[number, number]> = [
      [w * 0.93, low * H], [w, z(base + 0.07)], [w, z(belt * 0.86)], [w * 0.95, z(bl)],
      [w * (g + 0.015), Math.max(z(bl), (top - 0.045) * H)], [w * (g - 0.08), z(top - 0.008)], [0, z(top + 0.006)],
    ];
    return pts.map(([y, h]): P3 => [x * L, y, h]);
  };
  const xs = [...new Set([
    ...roofLine.map((q) => q[0]), ...windows.flat(), -0.47, 0.47,
    ...axles.flatMap((ax) => [-1, -0.92, -0.7, -0.38, 0, 0.38, 0.7, 0.92, 1].map((k) => ax + k * R)),
  ])].filter((x) => x >= -0.5 && x <= 0.5).sort((a, b) => a - b);
  const inside = (list: XZ[], x: number): boolean => list.some(([a, b]) => x > a && x < b);
  const flip = (q: P3): P3 => [q[0], -q[1], q[2]];
  for (let n = 1; n < xs.length; n++) {
    const A = section(xs[n - 1]); const B = section(xs[n]); const mid = (xs[n - 1] + xs[n]) / 2;
    const glazed = lerp(mid) > belt + 0.08;
    for (let k = 0; k < 6; k++) {
      let c = color;
      if (k === 0) c = bus || van ? shade(color, -0.12) : BLACK;
      if (k === 3 && glazed && inside(windows, mid)) c = GLASS;
      if ((k === 4 || k === 5) && inside(panes, mid)) c = GLASS;
      p.quad(B[k], A[k], A[k + 1], B[k + 1], c);
      p.quad(flip(A[k]), flip(B[k]), flip(B[k + 1]), flip(A[k + 1]), c);
    }
    for (const q of [1, -1]) { // рамки стёкол и водосток
      const f = (v: P3): P3 => [v[0], v[1] * q * 1.004, v[2]];
      if (glazed && inside(windows, mid)) { p.beam(f(A[3]), f(B[3]), 0.045, rim); p.beam(f(A[4]), f(B[4]), 0.045, rim); }
      if (inside(panes, mid)) p.beam(f(A[5]), f(B[5]), 0.06, rim);
    }
  }
  for (const x of windows.flat()) { // стойки
    const A = section(x);
    if (lerp(x) > belt + 0.08) for (const q of [1, -1]) p.beam([A[3][0], A[3][1] * q * 1.006, A[3][2]], [A[4][0], A[4][1] * q * 1.006, A[4][2]], 0.05, rim);
  }
  for (const [x, dir] of [[-0.5, -1], [0.5, 1]]) { // торцы
    const A = section(x); const ring = [...A, ...A.slice(0, -1).reverse().map(flip)];
    const m: P3 = [x * L, 0, ((base + lerp(x)) / 2) * H];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]; const b = ring[(i + 1) % ring.length];
      if (dir > 0) p.tri(m, a, b, color); else p.tri(m, b, a, color);
    }
  }
  for (const ax of axles) p.box(ax * L, 0, base * H, wr * 2.3, W - 0.66, wr * 1.35, BLACK); // ниши колёс
  const panel = (a: number, b: number, z0: number, z1: number, c: number, only = 0, off = 0.008): void => {
    sides([[a, z0], [b, z0], [b, z1], [a, z1]], hw + off, c, only);
  };
  const seam = (x: number, z0: number, z1: number): void => panel(x, x + 0.003, z0, z1, shade(color, -0.45));

  if (bus) {
    for (const [z0, z1] of [[0.462, 0.476], [0.43, 0.444]]) panel(-0.495, 0.47, z0, z1, BLACK);
    for (const [a, b] of [[-0.495, -0.335], [-0.205, 0.175], [0.31, 0.47]]) panel(a, b, 0.29, 0.33, BLACK);
    for (const x of [0.055, 0.115]) { panel(x, x + 0.052, 0.43, 0.84, BLACK, -1, 0.012); panel(x + 0.008, x + 0.044, 0.45, 0.82, GLASS, -1, 0.018); }
    for (const x of [0.05, 0.11, 0.17]) seam(x, base, 0.86);
    for (const s of [-1, 1]) {
      p.beam([0.5 * L + 0.02, s * 0.03, 0.46 * H], [0.48 * L + 0.02, s * 0.03, 0.91 * H], 0.07, BLACK);
      p.beam([0.5 * L + 0.04, s * 0.6, 0.5 * H], [0.49 * L + 0.04, s * 0.25, 0.7 * H], 0.025, BLACK);
      p.beam([0.46 * L, s * hw, 0.72 * H], [0.52 * L, s * (hw + 0.2), 0.7 * H], 0.035, BLACK);
      p.box(0.52 * L, s * (hw + 0.22), 0.55 * H, 0.09, 0.18, 0.45, BLACK);
      p.box(L / 2 + 0.012, s * W * 0.33, 0.27 * H, 0.02, W * 0.24, 0.5, BLACK);
      p.tube([L / 2, s * W * 0.3, 0.32 * H], [L / 2 + 0.05, s * W * 0.3, 0.32 * H], 0.11, 0.11, LAMP, 14, true);
      p.box(L / 2 + 0.03, s * W * 0.415, 0.3 * H, 0.02, 0.11, 0.13, 0xe8861c);
    }
    p.box(L / 2 + 0.012, 0, 0.38 * H, 0.02, W * 0.4, 0.22, BLACK);
    p.box(0.466 * L + 0.02, 0, 0.92 * H, 0.04, W * 0.72, 0.09, BLACK);
    p.at(L / 2 + 0.02, 0, 90).sign(0, -0.02, 0.31 * H, 0.6, 0.17, 'П А З', '#17181a');
  } else if (van) {
    for (const x of [0.21, 0.415, 0.02, -0.19]) seam(x, sill(x), 0.91);
    for (const [a, b] of [[0.04, 0.19], [-0.17, 0], [-0.45, -0.21]]) {
      panel(a, b, 0.65, 0.67, shade(color, 0.12)); panel(a, b, 0.87, 0.885, shade(color, -0.3));
      panel(a, b, 0.4, 0.55, shade(color, 0.04));
    }
    for (const x of [-0.11, -0.34]) panel(x, x + 0.055, 0.74, 0.84, 0x2b2f33, 0, 0.012);
    p.beam([0.45 * L, 0, 0.62 * H], [0.425 * L, 0, 0.91 * H], 0.001, color);
    for (const s of [-1, 1]) {
      p.box(0.24 * L, s * (hw + 0.02), 0.53 * H, 0.17, 0.04, 0.05, CHROME);
      p.beam([0.42 * L, s * hw, 0.62 * H], [0.43 * L, s * (hw + 0.14), 0.68 * H], 0.03, BLACK);
      p.box(0.43 * L, s * (hw + 0.16), 0.63 * H, 0.05, 0.15, 0.27, shade(color, -0.1));
      p.tube([0.465 * L, s * hw * 0.92, 0.66 * H], [0.465 * L + 0.14, s * hw * 0.92, 0.66 * H], 0.11, 0.11, BLACK, 14, true);
      p.tube([0.465 * L + 0.14, s * hw * 0.92, 0.66 * H], [0.465 * L + 0.16, s * hw * 0.92, 0.66 * H], 0.085, 0.085, LAMP, 14, true);
      p.tube([L / 2 - 0.02, s * W * 0.29, 0.43 * H], [L / 2 + 0.035, s * W * 0.29, 0.43 * H], 0.14, 0.14, BLACK, 16, true);
      p.tube([L / 2 + 0.03, s * W * 0.29, 0.43 * H], [L / 2 + 0.055, s * W * 0.29, 0.43 * H], 0.105, 0.105, LAMP, 16, true);
      p.tube([L / 2 - 0.02, s * W * 0.31, 0.32 * H], [L / 2 + 0.04, s * W * 0.31, 0.32 * H], 0.07, 0.055, 0xe8861c, 12, true);
    }
    p.box(L / 2 + 0.008, 0, 0.3 * H, 0.02, W * 0.34, 0.3, BLACK);
    p.box(L / 2 + 0.012, 0, 0.46 * H, 0.02, 0.44, 0.13, shade(color, -0.15));
  } else {
    for (const x of [-0.235, -0.045, 0.175]) seam(x, sill(x) + 0.02, belt - 0.01);
    for (const x of [-0.22, -0.03]) panel(x, x + 0.045, 0.55, 0.575, rim, 0, 0.016);
    if (sedan) panel(-0.22, 0.23, 0.3, 0.318, CHROME, 0, 0.012);
    else { panel(-0.22, 0.23, 0.22, 0.29, BLACK, 0, 0.012); panel(-0.47, 0.47, 0.47, 0.477, shade(color, -0.25)); }
    for (const s of [-1, 1]) {
      p.beam([0.215 * L, s * 0.45, 0.685 * H], [0.19 * L - 0.04, s * 0.08, 0.73 * H], 0.02, BLACK);
      p.box(0.175 * L, s * (hw + 0.06), 0.65 * H, sedan ? 0.08 : 0.17, sedan ? 0.11 : 0.15, 0.09, rim);
      p.box(-L / 2 - 0.008, s * W * 0.35, 0.42 * H, 0.02, 0.22, 0.17, TAIL);
    }
  }
  // ——— мелкие детали ———
  for (const s of [-1, 1]) {
    const y = s * (hw + 0.012);
    for (const ax of axles) for (let i = 0; i < 10; i++) { // кромки колёсных арок
      const pt = (k: number): P3 => [ax * L - Math.cos((k / 10) * Math.PI) * wr * 1.2, y, wr + Math.sin((k / 10) * Math.PI) * wr * 1.2];
      p.beam(pt(i), pt(i + 1), bus ? 0.08 : 0.035, bus || !sedan ? BLACK : shade(color, -0.25));
    }
    for (const [a, b] of windows) { // блики на стёклах
      const top = Math.min(lerp(a), lerp(b));
      if (top < belt + 0.2) continue;
      const g = hw * (bus || van ? 0.975 : 0.93);
      p.beam([(a + (b - a) * 0.25) * L, s * g, (belt + 0.04) * H], [(a + (b - a) * 0.6) * L, s * g * 0.985, (belt + (top - belt) * 0.6) * H], 0.018, 0x8fa9ba);
    }
    p.box(axles[1] * L - wr * 1.25, s * (hw - 0.14), wr * 0.35, 0.03, 0.24, wr * 0.9, BLACK); // брызговики
    p.box(axles[0] * L - wr * 1.45, y, (belt * 0.72) * H, 0.09, 0.02, 0.05, 0xe8861c); // боковые повторители
    // капот, багажник, желобки
    for (let k = 1; k < roofLine.length; k++) {
      const [a, za] = roofLine[k - 1]; const [b, zb2] = roofLine[k];
      if (!bus && !van && Math.min(a, b) >= 0.21) p.beam([a * L, s * hw * 0.66, za * H + 0.012], [b * L, s * hw * 0.66, zb2 * H + 0.012], 0.012, shade(color, -0.35));
    }
  }
  if (!bus) p.beam([0.19 * L, -hw * 0.9, belt * H + 0.04], [0.17 * L, -hw * 0.92, belt * H + 0.55], 0.012, CHROME); // антенна
  p.tube([-L / 2 + 0.25, -hw * 0.6, base * H - 0.02], [-L / 2 - 0.1, -hw * 0.6, base * H - 0.02], 0.035, 0.035, 0x55595e, 8, true); // выхлоп
  p.box(-0.36 * L, hw + 0.012, (belt * 0.78) * H, 0.13, 0.015, 0.13, shade(color, -0.18)); // лючок бака
  p.at(L / 2 + 0.11, 0, 90).sign(0, -0.02, (bus ? 0.17 : 0.27) * H + 0.055, 0.46, 0.1, 'а 197 вс', '#17181a');
  p.at(-L / 2 - 0.11, 0, -90).sign(0, -0.02, (bus ? 0.17 : 0.27) * H + 0.055, 0.46, 0.1, 'а 197 вс', '#17181a');
  if (bus) {
    for (const x of [-0.22, 0.12]) p.box(x * L, 0, H + 0.005, 0.8, 0.9, 0.07, 0xd4d6d2); // люки
    for (const s of [-1, 1]) {
      for (const [a, b] of windows) p.beam([a * L, s * (hw * 0.975), 0.74 * H], [b * L, s * (hw * 0.975), 0.74 * H], 0.03, BLACK); // форточки
      for (let i = 0; i < 5; i++) p.box(L / 2 + 0.028, s * W * 0.33, (0.385 + i * 0.017) * H, 0.012, W * 0.22, 0.012, 0x7b8085);
      p.box(0.485 * L + 0.02, s * W * 0.37, 0.915 * H, 0.03, 0.14, 0.07, LAMP);
    }
    for (const s of [-1, 1]) p.box(-L / 2 - 0.012, s * W * 0.22, 0.54 * H, 0.015, W * 0.36, 0.28 * H, GLASS); // задние окна
    for (const z of [0.31, 0.44, 0.47]) p.box(-L / 2 - 0.014, 0, z * H, 0.012, W * 0.86, 0.04, BLACK);
    p.box(-L / 2 - 0.016, 0, 0.9 * H, 0.015, W * 0.5, 0.07, BLACK);
    for (let i = -4; i <= 4; i++) p.box(L / 2 + 0.028, i * 0.11, 0.39 * H, 0.012, 0.035, 0.17, 0x6d7277);
    p.beam([0.285 * L, -hw * 0.95, 0.66 * H], [0.455 * L, -hw * 0.95, 0.66 * H], 0.025, 0xd8b020); // жёлтый поручень
  } else if (van) {
    for (let x = -0.38; x <= 0.26; x += 0.11) p.box(x * L, 0, H + 0.008, 0.07, W * 0.68, 0.025, shade(color, 0.06)); // рёбра крыши
    for (let i = -3; i <= 3; i++) p.box(L / 2 + 0.022, i * 0.1, 0.305 * H, 0.012, 0.02, 0.27, 0x60656a);
    p.tube([-L / 2 - 0.16, 0.35, 0.55 * H], [-L / 2 - 0.02, 0.35, 0.55 * H], 0.36, 0.36, BLACK, 16, true); // запаска
    p.beam([-L / 2 - 0.01, 0, 0.27 * H], [-L / 2 - 0.01, 0, 0.9 * H], 0.025, shade(color, -0.4));
    for (const s of [-1, 1]) p.box(-L / 2 - 0.012, s * 0.4, 0.66 * H, 0.012, 0.45, 0.32, GLASS);
  } else {
    for (const s of [-1, 1]) {
      const z = sedan ? 0.45 * H : 0.365 * H + 0.08; // рассеиватели фар
      p.box(L / 2 + 0.048, s * W * (sedan ? 0.39 : 0.33), z - 0.004, 0.006, sedan ? 0.18 : W * 0.2, 0.008, 0xa9a58e);
      p.box(L / 2 + 0.048, s * W * (sedan ? 0.39 : 0.33), z - 0.07, 0.006, 0.008, 0.14, 0xa9a58e);
      p.box(-L / 2 - 0.022, s * W * 0.37, 0.42 * H + 0.09, 0.006, 0.22, 0.055, 0xe8861c);
    }
  }

  // морда и корма легковых, бамперы и номера
  const zb = (bus ? 0.17 : van ? 0.27 : 0.27) * H;
  const bumper = sedan ? CHROME : bus ? color : BLACK;
  for (const s of [-1, 1]) {
    p.box(s * (L / 2 + 0.03), 0, zb, 0.12, W + 0.04, variant === 'hatch' ? 0.22 : bus ? 0.2 : 0.09, bumper, 'solid', 0, true);
    if (sedan) for (const k of [-0.27, 0.27]) p.box(s * (L / 2 + 0.1), k * W, zb - 0.04, 0.05, 0.06, 0.2, CHROME);
    p.box(s * (L / 2 + 0.1), 0, zb, 0.012, 0.5, 0.11, variant === 'hatch' && s > 0 ? BLACK : 0xf4f4f0);
  }
  if (bus || van) for (const s of [-1, 1]) p.box(-L / 2 - 0.01, s * W * 0.4, 0.33 * H, 0.02, 0.14, 0.24, TAIL);
  else if (sedan) {
    p.box(L / 2 + 0.002, 0, 0.36 * H, 0.012, W * 0.64, 0.25, 0x33363a);
    for (let i = 0; i < 7; i++) p.box(L / 2 + 0.012, 0, 0.37 * H + i * 0.032, 0.012, W * 0.62, 0.012, CHROME);
    p.box(L / 2 + 0.022, 0, 0.43 * H, 0.012, 0.09, 0.11, TAIL);
    for (const s of [-1, 1]) {
      const y = s * W * 0.39; const z = 0.45 * H;
      p.tube([L / 2 - 0.02, y, z], [L / 2 + 0.03, y, z], 0.13, 0.13, CHROME, 16, true);
      p.tube([L / 2 + 0.025, y, z], [L / 2 + 0.045, y, z], 0.1, 0.1, LAMP, 16, true);
    }
  } else {
    p.box(L / 2 - 0.005, 0, 0.37 * H, 0.015, W * 0.42, 0.14, 0x23262a);
    for (let i = 0; i < 3; i++) p.box(L / 2 + 0.01, 0, 0.375 * H + i * 0.048, 0.012, W * 0.42, 0.02, color);
    for (const s of [-1, 1]) {
      p.box(L / 2 + 0.005, s * W * 0.33, 0.365 * H, 0.03, W * 0.22, 0.16, LAMP);
      p.box(L / 2 + 0.008, s * W * 0.46, 0.365 * H, 0.03, W * 0.06, 0.16, 0xe8861c);
    }
  }
  // колёса с арками: хром у «копейки», светлые диски у «девятки», чёрные у автобуса и «буханки»
  const rimColor = sedan ? CHROME : variant === 'hatch' ? 0xd8dade : 0x26282b;
  for (const ax of axles) for (const s of [-1, 1]) {
    const x = ax * L; const y = s * (hw - 0.14);
    p.tube([x, y - s * 0.12, wr], [x, y + s * 0.13, wr], wr, wr, BLACK, 16, true);
    p.tube([x, y + s * 0.125, wr], [x, y + s * 0.145, wr], wr * 0.6, wr * 0.6, rimColor, 14, true);
    for (let i = 0; i < 6; i++) { // болты и прорези диска
      const a = (i / 6) * Math.PI * 2; const d = wr * 0.42;
      p.tube([x + Math.cos(a) * d, y + s * 0.14, wr + Math.sin(a) * d], [x + Math.cos(a) * d, y + s * 0.152, wr + Math.sin(a) * d], wr * 0.07, wr * 0.07, sedan || variant === 'hatch' ? 0x5a5e63 : 0x6b6f74, 6, true);
    }
    for (let i = 0; i < 16; i++) { // боковина шины
      const q = (k: number): P3 => [x + Math.cos((k / 16) * Math.PI * 2) * wr * 0.8, y + s * 0.136, wr + Math.sin((k / 16) * Math.PI * 2) * wr * 0.8];
      p.beam(q(i), q(i + 1), 0.014, 0x3a3c3f);
    }
    p.tube([x, y + s * 0.14, wr], [x, y + s * 0.18, wr], wr * (sedan ? 0.36 : 0.22), wr * 0.14, sedan ? 0xe6e9ec : 0x55595e, 10, true);
  }
  p.shadow(0, 0, L / 2 + 0.2, hw + 0.2);
}
