/** Дорожное оборудование: светофор (корпус), лежачий полицейский, пешеходный переход, знак въезда, указатель. */
import { lensSpots } from './signalLayout';
import { trafficHeads } from '@/modules/features/traffic';
import type { FeatureObject } from '@/types/objects';
import { hexColor } from '../facade/MeshBuilder';
import { Pen } from './kit';
import { roadSign } from './extras';

const BLACK = 0x1b1c1e; const STEEL = 0x8d9296; const WHITE = 0xf4f4f0; const YELLOW = 0xf0c419; const ASPHALT = 0x4a4d50;
const DIM = { r: 0x3b1111, y: 0x3b3210, g: 0x0f3a1c, stop: 0x3b1111, walk: 0x0f3a1c } as const;

/** Вертикальный диск, повёрнутый лицом в сторону face (радианы), на расстоянии offset вперёд от точки. */
export function vdisc(p: Pen, x: number, y: number, z: number, r: number, face: number, color: number, sides = 14): void {
  const tx = -Math.sin(face); const ty = Math.cos(face);
  const pt = (i: number): [number, number, number] => { const a = (i / sides) * Math.PI * 2; return [x + tx * Math.cos(a) * r, y + ty * Math.cos(a) * r, z + Math.sin(a) * r]; };
  for (let i = 0; i < sides; i++) p.tri([x, y, z], pt(i), pt(i + 1), color);
}

export function trafficLight(p: Pen, o: FeatureObject): void {
  const H = o.height;
  const poles = new Set<string>();
  for (const h of trafficHeads(o)) {
    const key = `${h.x}:${h.y}`;
    if (poles.has(key)) continue;
    poles.add(key);
    p.tube([h.x, h.y, 0], [h.x, h.y, H], 0.09, 0.07, 0x7e868b, 8, true, 'metal');
    p.box(h.x, h.y, 0, 0.4, 0.4, 0.12, 0x7b7d7c);
  }
  const { lenses, housings } = lensSpots(o);
  for (const h of housings) {
    const hh = h.car ? 1.05 : 0.7;
    const q = p.at(h.x, h.y, (h.face * 180) / Math.PI);
    // корпус: чёрный ящик; локальная +X пера смотрит на водителя
    q.box(0, 0, h.z, 0.3, 0.34, hh, BLACK);
    q.box(-0.1, 0, h.z - 0.05, 0.03, 0.62, hh + 0.2, BLACK); // задний щит
    q.box(-0.1, 0, h.z - 0.05, 0.034, 0.58, hh + 0.12, 0x2a2b2d);
    // кронштейн к столбу
    q.box(-0.17, 0, h.z + hh * 0.5, 0.24, 0.07, 0.07, STEEL);
  }
  for (const l of lenses) {
    vdisc(p, l.x, l.y, l.z, l.r, l.face, DIM[l.kind]);
    // козырёк над линзой
    const q = p.at(l.x, l.y, (l.face * 180) / Math.PI);
    q.box(0.06, 0, l.z + l.r * 0.9, 0.2, l.r * 2.3, 0.025, BLACK);
  }
  p.shadow(0, 0, 0.5, 0.5, 0.05);
}

/**
 * Лежачий полицейский по российским правилам: невысокий асфальтовый валик, на склонах и вершине — белая
 * разметка 1.25 (ряд равнобедренных треугольников вершинами навстречу движению).
 */
export function speedBump(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = Math.max(0.6, o.width); const top = 0.1;
  const ramp = Math.min(W * 0.3, 0.55);
  const body = 0x55585b;
  p.quad([-L / 2, -W / 2, 0.02], [L / 2, -W / 2, 0.02], [L / 2, -W / 2 + ramp, top], [-L / 2, -W / 2 + ramp, top], body, 'decal');
  p.quad([-L / 2, -W / 2 + ramp, top], [L / 2, -W / 2 + ramp, top], [L / 2, W / 2 - ramp, top], [-L / 2, W / 2 - ramp, top], body, 'decal');
  p.quad([-L / 2, W / 2 - ramp, top], [L / 2, W / 2 - ramp, top], [L / 2, W / 2, 0.02], [-L / 2, W / 2, 0.02], body, 'decal');
  const n = Math.max(2, Math.round(L / 0.9)); const step = L / n; const half = step * 0.36;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + step * (i + 0.5);
    for (const s of [-1, 1]) {
      p.tri([x - half, s * (W / 2 - ramp * 0.15), top + 0.012], [x + half, s * (W / 2 - ramp * 0.15), top + 0.012], [x, s * (W * 0.04), top + 0.012], WHITE, 'decal');
    }
  }
}

/** Пешеходный переход: разметка 1.14.1 («зебра»); со знаками 5.19.1 и 5.19.2 или приподнятый. */
export function crosswalk(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const raised = o.variant === 'raised';
  const z = raised ? 0.162 : 0.1;
  if (raised) {
    const r = Math.min(1.2, W * 0.3);
    const asph = 0x55585b;
    p.quad([-L / 2, -W / 2 + r, 0.15], [L / 2, -W / 2 + r, 0.15], [L / 2, W / 2 - r, 0.15], [-L / 2, W / 2 - r, 0.15], asph, 'decal');
    p.quad([-L / 2, -W / 2 - r, 0.03], [L / 2, -W / 2 - r, 0.03], [L / 2, -W / 2 + r, 0.15], [-L / 2, -W / 2 + r, 0.15], asph, 'decal');
    p.quad([-L / 2, W / 2 - r, 0.15], [L / 2, W / 2 - r, 0.15], [L / 2, W / 2 + r, 0.03], [-L / 2, W / 2 + r, 0.03], asph, 'decal');
  }
  // «зебра» 1.14.1: полосы вдоль движения шириной 0.5 м с шагом 1 м
  const n = Math.max(2, Math.floor(L / 1.0));
  const pitch = L / n; const sw = pitch * 0.5;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + pitch * (i + 0.5);
    p.quad([x - sw / 2, -W / 2, z], [x + sw / 2, -W / 2, z], [x + sw / 2, W / 2, z], [x - sw / 2, W / 2, z], WHITE, 'decal');
  }
  if (o.variant === 'signed') {
    const base = { ...o, variant: 'crossing', height: 2.6 } as FeatureObject;
    roadSign(p.at(-L / 2 - 1.4, -W / 2 - 0.9, 0), base);
    roadSign(p.at(L / 2 + 1.4, W / 2 + 0.9, 180), base);
  }
}

const textWidth = (text: string, h: number): number => Math.max(1.2, text.length * h * 0.62 + 0.5);

/** Знак въезда в населённый пункт: белый 5.22, синий 5.23.1 или стела; с тыльной стороны — знак окончания 5.24. */
export function townSign(p: Pen, o: FeatureObject): void {
  const name = (o.sign || o.name || '').toUpperCase();
  if (o.variant === 'stela') {
    const L = o.length; const H = o.height; const D = o.width;
    const concrete = o.color ? hexColor(o.color) : 0xb9b6ad;
    for (const s of [-1, 1]) p.box(s * (L / 2 - 0.55), 0, 0, 1.1, D, H, concrete, 'solid', 1.5, true);
    p.box(0, 0, H - 0.55, L, D * 1.1, 0.55, 0x8d8a82);
    p.box(0, 0, 0, L - 2.2, D * 0.55, 0.9, 0xa6a39a);
    const bw = L - 2.4;
    for (const [rot, y] of [[0, -D * 0.28], [180, -D * 0.28]] as Array<[number, number]>) {
      const q = p.at(0, 0, rot);
      q.box(0, y + 0.015, H - 3.1, bw, 0.03, 2.2, 0x1d6b43);
      q.sign(0, y - 0.01, H - 2.0, bw * 0.92, 1.15, name, '#ffffff');
      q.sign(0, y - 0.01, H - 2.85, bw * 0.55, 0.38, 'ДОБРО ПОЖАЛОВАТЬ', '#e9e2c0');
    }
    return;
  }
  const H = o.height; const h = 0.95;
  const w = Math.max(o.length, textWidth(name, 0.32));
  const zc = H - h / 2 - 0.1; const zb = zc - h / 2;
  const blue = o.variant === 'blue';
  const bg = blue ? 0x1c5fb0 : 0xf4f4f0; const fg = blue ? '#ffffff' : '#17181a';
  // стойки зажаты между двумя щитами и не видны ни спереди, ни сзади
  for (const s of [-1, 1]) p.tube([s * (w / 2 - 0.3), 0, 0], [s * (w / 2 - 0.3), 0, zb + h - 0.1], 0.04, 0.04, STEEL, 8, true, 'metal');
  const board = (q: Pen, panel: number, ink: string, exit: boolean): void => {
    q.box(0, -0.06, zb, w, 0.03, h, 0x2a2c2e);
    q.box(0, -0.077, zb + 0.03, w - 0.06, 0.008, h - 0.06, panel);
    q.sign(0, -0.088, zc + 0.04, w - 0.3, h * 0.55, name, ink);
    if (!exit) q.sign(0, -0.088, zc - h * 0.3, w * 0.7, h * 0.22, 'НАЧАЛО НАСЕЛЁННОГО ПУНКТА', blue ? '#dfe9f8' : '#333b44');
    else q.beam([-w / 2 + 0.25, -0.092, zb + 0.12], [w / 2 - 0.25, -0.092, zb + h - 0.12], 0.045, 0xc8201c);
  };
  board(p, bg, fg, false);
  board(p.at(0, 0, 180), 0xf4f4f0, '#17181a', true); // оборот: знак окончания населённого пункта
}

/** Дорожная вывеска-указатель на двух стойках: зелёная на магистрали, синяя в населённом пункте. */
export function roadBoard(p: Pen, o: FeatureObject): void {
  const text = (o.sign || '').toUpperCase();
  const green = o.variant !== 'blue';
  const bg = green ? 0x0d6e3f : 0x1c5fb0;
  const w = Math.max(o.length, textWidth(text, 0.4)); const h = 1.6; const H = o.height;
  for (const s of [-1, 1]) p.tube([s * (w / 2 - 0.4), 0.05, 0], [s * (w / 2 - 0.4), 0.05, H], 0.06, 0.06, STEEL, 8, true, 'metal');
  p.box(0, 0.02, H - h, w, 0.05, h, 0x2a2c2e);
  p.box(0, -0.012, H - h + 0.03, w - 0.06, 0.012, h - 0.06, bg);
  p.box(0, -0.02, H - h + 0.14, w - 0.4, 0.008, h - 0.28, bg);
  // белая окантовка
  const e = 0.07;
  p.box(0, -0.026, H - h + 0.1, w - 0.28, 0.006, e, WHITE); p.box(0, -0.026, H - 0.1 - e, w - 0.28, 0.006, e, WHITE);
  p.box(-(w / 2 - 0.14), -0.026, H - h + 0.1, e, 0.006, h - 0.2, WHITE); p.box(w / 2 - 0.14, -0.026, H - h + 0.1, e, 0.006, h - 0.2, WHITE);
  p.sign(0, -0.04, H - h / 2, w - 0.6, h * 0.55, text, '#ffffff');
}

/** Разметка стоянки: места идут вдоль length, глубина места — width. */
export function parkingMark(p: Pen, o: FeatureObject): void {
  const L = o.length, D = o.width, v = o.variant, W = 0xe8e8e2;
  p.uvShift = 16;
  const line = (x0: number, y0: number, x1: number, y1: number, w = 0.1, c = W): void => {
    const d = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / d) * (w / 2), ny = ((x1 - x0) / d) * (w / 2);
    p.quad([x0 - nx, y0 - ny, 0.066], [x1 - nx, y1 - ny, 0.066], [x1 + nx, y1 + ny, 0.066], [x0 + nx, y0 + ny, 0.066], c);
  };
  const step = v === 'parallel' ? 6 : v === 'disabled' ? 3.6 : 2.6;
  const lean = v === 'angled' ? D * 0.6 : 0;
  const n = Math.max(1, Math.floor((L - lean) / step)), x0 = -L / 2;
  for (let i = 0; i <= n; i++) line(x0 + i * step, -D / 2, x0 + i * step + lean, D / 2);
  line(x0 + lean, D / 2, x0 + n * step + lean, D / 2);
  if (v === 'disabled') for (let i = 0; i < n; i++) p.quad([x0 + i * step + 0.3, -D / 2 + 0.4, 0.063], [x0 + (i + 1) * step - 0.3, -D / 2 + 0.4, 0.063], [x0 + (i + 1) * step - 0.3, D / 2 - 0.4, 0.063], [x0 + i * step + 0.3, D / 2 - 0.4, 0.063], 0x2f62b0);
}
