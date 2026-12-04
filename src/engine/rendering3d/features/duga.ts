/**
 * Загоризонтная радиолокационная станция «Дуга» (комплекс «Чернобыль-2» под Припятью).
 * Настоящая «Дуга» — два плоских антенных полотна из стальных решётчатых колонн, расставленных вдоль линии:
 * низкочастотное около 150 м высотой и 500 м длиной и высокочастотное около 90 м высотой и 230 м длиной.
 * Колонны связаны горизонтальными решётчатыми ригелями, между ними натянуты ряды проводов с белыми изоляторами,
 * а с тыльной стороны каждое полотно подпирают наклонные решётчатые контрфорсы. Рядом стоит отдельная мачта.
 * Здесь всё строится из размеров: число колонн, ярусов ригелей и контрфорсов растёт вместе с длиной и высотой.
 */
import type { FeatureObject } from '@/types/objects';
import { hexColor, shade, type P3 } from '../facade/MeshBuilder';
import { Pen, rng } from './kit';

const RUST = 0x8b5b3d;
const GALVANIZED = 0xa2abb0;
const INSULATOR = 0xe9e6dd;
const BETON = 0xa6a398;

export interface DugaArray {
  /** Границы полотна вдоль X. */
  x0: number;
  x1: number;
  /** Высота колонн. */
  h: number;
  /** Положения колонн вдоль X. */
  masts: number[];
  /** Отметка Y основания тыловых контрфорсов. */
  back: number;
}

export interface DugaLayout {
  /** Линия колонн (ось Y передней грани). */
  front: number;
  arrays: DugaArray[];
  /** Сторона сечения колонны, м. */
  side: number;
  /** Положение и высота отдельной мачты. */
  tower: { x: number; y: number; h: number };
}

type LayoutSource = Pick<FeatureObject, 'length' | 'width' | 'height' | 'tiers'>;

/** Раскладка полотен: общая для 3D и условного знака на плане. */
export function dugaLayout(o: LayoutSource): DugaLayout {
  const L = o.length; const W = o.width; const H = o.height;
  const two = Math.round(o.tiers) >= 2;
  const gap = two ? Math.min(90, Math.max(20, L * 0.06)) : 0;
  const mainLen = two ? (L - gap) * 0.685 : L;
  const front = -W / 2 + Math.min(10, W * 0.1);
  const side = Math.min(3.2, Math.max(1.3, H * 0.02));
  const array = (x0: number, x1: number, h: number): DugaArray => {
    const len = x1 - x0;
    const bay = Math.min(28, Math.max(14, len / 22));
    const n = Math.max(2, Math.round(len / bay));
    return {
      x0, x1, h,
      masts: Array.from({ length: n + 1 }, (_, i) => x0 + (len * i) / n),
      back: Math.min(W / 2 - 3, front + Math.max(h * 0.4, 12)),
    };
  };
  const arrays = [array(-L / 2, -L / 2 + mainLen, H)];
  if (two) arrays.push(array(L / 2 - (L - gap - mainLen), L / 2, Math.max(20, H * 0.6)));
  const towerX = two ? -L / 2 + mainLen + gap / 2 : L / 2 + 6;
  return { front, arrays, side, tower: { x: towerX, y: front, h: Math.max(30, H * 1.12) } };
}

/** Решётчатая колонна квадратного сечения: четыре пояса, горизонтальные кольца и крестовые раскосы по граням. */
function mast(p: Pen, x: number, y: number, h: number, s: number, panelH: number, color: number, r: () => number): void {
  const c = s / 2;
  const legs: Array<[number, number]> = [[-c, -c], [c, -c], [c, c], [-c, c]];
  const col = shade(color, (r() - 0.5) * 0.2);
  const z0 = 0.6;
  for (const [lx, ly] of legs) p.beam([x + lx, y + ly, z0], [x + lx, y + ly, h], Math.max(0.3, s * 0.12), col);
  const np = Math.max(2, Math.round((h - z0) / panelH));
  for (let k = 0; k < np; k++) {
    const za = z0 + ((h - z0) * k) / np; const zb = z0 + ((h - z0) * (k + 1)) / np;
    if (k > 0) for (let i = 0; i < 4; i++) {
      const a = legs[i]; const b = legs[(i + 1) % 4];
      p.beam([x + a[0], y + a[1], za], [x + b[0], y + b[1], za], Math.max(0.16, s * 0.06), col);
    }
    for (let i = 0; i < 4; i++) {
      const a = legs[i]; const b = legs[(i + 1) % 4];
      const flip = (k + i) % 2 === 0;
      p.beam([x + (flip ? a[0] : b[0]), y + (flip ? a[1] : b[1]), za], [x + (flip ? b[0] : a[0]), y + (flip ? b[1] : a[1]), zb], Math.max(0.13, s * 0.05), col);
    }
  }
  p.box(x, y, h, s + 0.7, s + 0.7, 0.28, shade(col, -0.18));
  p.box(x, y, 0, s + 2.2, s + 2.2, 0.6, BETON, 'concrete', 3);
}

/** Горизонтальный решётчатый ригель между соседними колоннами: два пояса и раскос. */
function girder(p: Pen, xa: number, xb: number, y: number, z: number, depth: number, color: number): void {
  p.beam([xa, y, z], [xb, y, z], 0.22, color);
  p.beam([xa, y, z + depth], [xb, y, z + depth], 0.22, color);
  const n = Math.max(1, Math.round((xb - xa) / (depth * 1.6)));
  for (let i = 0; i < n; i++) {
    const a = xa + ((xb - xa) * i) / n; const b = xa + ((xb - xa) * (i + 1)) / n;
    p.beam([a, y, i % 2 ? z + depth : z], [b, y, i % 2 ? z : z + depth], 0.12, color);
  }
}

/** Тыловой контрфорс: наклонная стойка от вершины колонны к земле с горизонтальными распорками. */
function buttress(p: Pen, x: number, yFront: number, yBack: number, h: number, color: number): void {
  const t = 0.3;
  const tip: P3 = [x, yFront, h]; const foot: P3 = [x, yBack, 0.6];
  p.beam(tip, foot, t, color);
  p.beam([x, yFront, 0.6], foot, t * 0.8, color);
  const levels = Math.max(2, Math.round(h / 22));
  for (let k = 1; k <= levels; k++) {
    const f = k / (levels + 1);
    const z = 0.6 + (h - 0.6) * f;
    const y = yFront + (yBack - yFront) * (1 - f);
    p.beam([x, yFront, z], [x, y, z], 0.15, color);
    const lower = 0.6 + (h - 0.6) * ((k - 1) / (levels + 1));
    const yl = yFront + (yBack - yFront) * (1 - (k - 1) / (levels + 1));
    p.beam([x, yFront, lower], [x, y, z], 0.1, color);
    if (k === 1) p.beam([x, yl, lower], [x, y, z], 0.1, color);
  }
  p.box(x, yBack, 0, 2.4, 2.4, 0.6, BETON, 'concrete', 3);
}

function array(p: Pen, lay: DugaLayout, a: DugaArray, steel: number, insulator: number, r: () => number): void {
  const { front, side } = lay;
  const panelH = Math.min(8, Math.max(4.5, a.h / 18));
  const wireY = front - side / 2 - 0.35;
  const levelStep = Math.max(3, a.h / 36);
  const girderStep = panelH * 2;
  const bays = a.masts.length - 1;
  for (const x of a.masts) mast(p, x, front, a.h, side, panelH, steel, r);
  for (let i = 0; i < bays; i++) {
    const xa = a.masts[i] + side / 2; const xb = a.masts[i + 1] - side / 2;
    for (let z = girderStep; z < a.h - 1; z += girderStep) girder(p, xa, xb, front - side / 2, z, Math.min(1.8, panelH * 0.3), steel);
    // ряды проводов антенных элементов и изоляторы
    let level = 0;
    for (let z = 5; z < a.h - 2; z += levelStep, level++) {
      p.wire([xa, wireY, z], [xb, wireY, z]);
      if (level % 2 === 0) p.box((xa + xb) / 2, wireY, z - 0.5, 0.45, 0.35, 1.0, insulator);
    }
    p.wire([xa, wireY, a.h - 1], [xb, wireY, a.h - 1]);
  }
  // контрфорсы — на каждой второй колонне и на крайних
  a.masts.forEach((x, i) => { if (i % 2 === 0 || i === a.masts.length - 1) buttress(p, x, front + side / 2, a.back, a.h, steel); });
  // кабельные домики у подножия
  const cx = (a.x0 + a.x1) / 2;
  p.box(cx, a.back - 6, 0, Math.min(18, (a.x1 - a.x0) * 0.1), 7, 4, 0xb9b5a8, 'concrete', 4);
  p.box(cx, a.back - 6, 4, Math.min(18, (a.x1 - a.x0) * 0.1) + 0.6, 7.6, 0.3, 0x5c5953);
  // предупредительные огни на вершинах крайних колонн
  for (const x of [a.masts[0], a.masts[a.masts.length - 1]]) p.cylinder(x, front, a.h + 0.28, 0.35, 0.7, 0xc4382a, 6);
}

/** Отдельная решётчатая мачта с горизонтальными траверсами: служебная башня рядом с полотнами. */
function serviceTower(p: Pen, lay: DugaLayout, steel: number, insulator: number, r: () => number): void {
  const { x, y, h } = lay.tower;
  const s = lay.side * 1.4;
  const panelH = Math.min(9, Math.max(5, h / 18));
  mast(p, x, y, h, s, panelH, steel, r);
  for (let z = panelH * 2; z < h - 2; z += panelH * 2) {
    p.beam([x + s / 2, y, z], [x + s / 2 + 3.4, y, z], 0.14, steel);
    p.box(x + s / 2 + 3.4, y, z - 0.3, 0.32, 0.32, 0.8, insulator);
  }
  p.cylinder(x, y, h + 0.28, 0.35, 0.7, 0xc4382a, 6);
}

export function duga(p: Pen, o: FeatureObject): void {
  const steel = o.color ? hexColor(o.color) : o.variant === 'galv' ? GALVANIZED : RUST;
  const insulator = o.accent ? hexColor(o.accent) : INSULATOR;
  const lay = dugaLayout(o);
  const r = rng(o.seed + 11);
  p.shadow(0, 0, o.length * 0.5, o.width * 0.5);
  for (const a of lay.arrays) array(p, lay, a, steel, insulator, r);
  serviceTower(p, lay, steel, insulator, r);
}
