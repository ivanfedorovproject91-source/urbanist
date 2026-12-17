/** Радиотелескоп РТ-64 (Медвежьи Озёра): круглое здание, опорно-поворотная башня и зеркало 64 м. */
import type { FeatureObject } from '@/types/objects';
import { shade, type P3 } from '../facade/MeshBuilder';
import { atlasPanel } from './arch';
import type { Pen } from './kit';

const WALL = 0xe6d9b8; const STEEL = 0x55595e; const RUST = 0x7a5040; const DISH = 0xc9c3a0;

export function rt64(p: Pen, _o: FeatureObject): void {
  // двухэтажный круглый корпус: 24 грани с окнами
  p.tube([0, 0, 0], [0, 0, 0.6], 23, 23, 0x8f5f50, 24, true, 'concrete');
  p.tube([0, 0, 0.6], [0, 0, 9], 21, 21, WALL, 24, true);
  p.tube([0, 0, 9], [0, 0, 10], 22, 22, 0x6e716c, 24, true, 'metal');
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * 360; const r = 21 * Math.cos(Math.PI / 24);
    const q = p.at(Math.cos((a * Math.PI) / 180) * r, Math.sin((a * Math.PI) / 180) * r, a + 90);
    for (const z of [2, 5.8]) for (const u of [-1.3, 1.3]) atlasPanel(q, u - 1, u + 1, z, z + 2, 0.15, 'tall');
  }
  // башня, поворотные пояса, ржавая труба и лестничная ферма
  p.tube([0, 0, 10], [0, 0, 22], 9, 9, WALL, 16, true);
  for (const [z, r] of [[22, 11], [27, 10], [33, 8.5]]) p.tube([0, 0, z], [0, 0, z + 1.4], r, r, STEEL, 20, true, 'metal');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2; const b = a + Math.PI / 4;
    p.beam([Math.cos(a) * 8, Math.sin(a) * 8, 23], [Math.cos(a) * 7, Math.sin(a) * 7, 34], 0.9, STEEL);
    p.beam([Math.cos(a) * 8, Math.sin(a) * 8, 23], [Math.cos(b) * 7, Math.sin(b) * 7, 34], 0.4, RUST);
  }
  p.tube([13, 4, 10], [13, 4, 42], 2, 2, RUST, 12, true, 'metal');
  p.box(13, 4, 42, 5, 5, 3, STEEL, 'metal', 1, true);
  for (let z = 10; z < 40; z += 3) { p.beam([9.5, 7, z], [12, 7, z + 3], 0.2, STEEL); p.beam([12, 7, z], [9.5, 7, z + 3], 0.2, STEEL); }
  for (const x of [9.5, 12]) p.beam([x, 7, 10], [x, 7, 40], 0.3, STEEL);
  // оси угла места и зубчатые полукольца
  for (const x of [-9, 9]) {
    p.box(x, 2, 34, 2.5, 6, 10, STEEL, 'metal', 1, true);
    for (let i = 0; i < 14; i++) {
      const at = (k: number): P3 => { const a = -Math.PI / 2 + (k / 14) * Math.PI * 1.25; return [x, 2 + Math.cos(a) * 13, 42 + Math.sin(a) * 13]; };
      p.beam(at(i), at(i + 1), 1.6, RUST);
    }
  }
  p.beam([-11, 1, 43], [11, 1, 43], 2.2, STEEL);
  // зеркало-параболоид: ось наклонена на 30° к горизонту
  const c = Math.cos(Math.PI / 6); const s = 0.5;
  /** Точка зеркала: радиус r, угол a, смещение d вдоль оси. */
  const at = (r: number, a: number, d = (r * r) / 88): P3 => {
    const u = r * Math.cos(a); const v = r * Math.sin(a);
    return [u, -8 + v * s - d * c, 46 + v * c + d * s];
  };
  const N = 40; const radii = [0, 6, 12, 18, 23, 28, 32];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2; const b = ((i + 1) / N) * Math.PI * 2;
    for (let k = 0; k < radii.length - 1; k++) {
      const [r0, r1] = [radii[k], radii[k + 1]];
      const q: P3[] = [at(r0, a), at(r1, a), at(r1, b), at(r0, b)];
      const color = shade(DISH, ((i + k) % 2) * 0.05);
      p.quad(q[0], q[1], q[2], q[3], color);
      p.quad(q[3], q[2], q[1], q[0], shade(DISH, -0.35));
    }
    p.beam(at(32, a), at(32, b), 0.8, STEEL);
  }
  // решётчатый каркас с тыльной стороны
  const back = (r: number, a: number): P3 => at(r, a, (r * r) / 88 - 9 * (1 - r / 34));
  const M = 20;
  for (let i = 0; i < M; i++) {
    const a = (i / M) * Math.PI * 2; const b = ((i + 1) / M) * Math.PI * 2;
    for (let k = 1; k < radii.length; k++) {
      const [r0, r1] = [radii[k - 1], radii[k]];
      p.beam(back(r0, a), back(r1, a), 0.45, STEEL);
      p.beam(back(r1, a), back(r1, b), 0.3, STEEL);
      p.beam(back(r1, a), at(r1, a), 0.25, STEEL);
      p.beam(back(r0, a), at(r1, a), 0.2, STEEL);
      p.beam(back(r0, a), back(r1, b), 0.2, STEEL);
    }
  }
  // облучатель на четырёх решётчатых опорах
  const feed = (x: number, y: number, d: number): P3 => { const q = at(0, 0, d); return [q[0] + x, q[1] + y * s, q[2] + y * c]; };
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const from = at(23, a); const to = feed(Math.cos(a) * 3, Math.sin(a) * 3, 27);
    const off = (q: P3): P3 => [q[0], q[1], q[2] + 1.6];
    p.beam(from, to, 0.5, STEEL); p.beam(off(from), off(to), 0.35, STEEL);
    for (let k = 0; k < 8; k++) {
      const mix = (t: number): P3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
      p.beam(mix(k / 8), off(mix((k + 1) / 8)), 0.2, STEEL);
    }
    p.beam(to, feed(Math.cos(a + Math.PI / 2) * 3, Math.sin(a + Math.PI / 2) * 3, 27), 0.6, STEEL);
  }
  p.tube(feed(0, 0, 24), feed(0, 0, 29), 2.4, 3, 0xd8d8d2, 12, true);
  p.tube(at(0, 0, 0), at(0, 0, 7), 2.2, 1, STEEL, 10, true);
  // ночь: красные огни и подсветка основания
  const top = feed(0, 0, 30);
  p.light(top[0], top[1], top[2], 0xff2a20, 7);
  p.light(13, 4, 46, 0xff2a20, 6);
  for (let i = 0; i < 6; i++) p.light(Math.cos(i) * 26, Math.sin(i) * 26, 3, 0xffe0b0, 10);
  p.shadow(0, 0, 30, 30, 0.05);
}
