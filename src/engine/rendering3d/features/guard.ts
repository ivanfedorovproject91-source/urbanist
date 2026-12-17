/** Охраняемые объекты: блокпост, шлагбаум, бетонные ограждения, вышка. Передняя сторона смотрит в −Y. */
import type { FeatureObject } from '@/types/objects';
import type { Pen } from './kit';

const CONC = 0xaaa79e; const RED = 0xb8322a; const WHITE = 0xe9e7df; const STEEL = 0x5f666a; const GREEN = 0x59634a; const GLASS = 0x2d3b44;

/** Стрела шлагбаума с красно-белыми полосами, тумбой, противовесом и приёмной стойкой. */
function boom(p: Pen, x0: number, x1: number, y: number): void {
  p.box(x0, y, 0, 0.5, 0.45, 1.15, RED, 'metal', 1);
  p.box(x0 - 0.65, y, 0.8, 0.7, 0.3, 0.35, STEEL, 'metal', 1);
  const n = Math.max(4, Math.round((x1 - x0) / 0.6));
  const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) p.box(x0 + s * (i + 0.5), y - 0.28, 0.95, s, 0.09, 0.14, i % 2 ? WHITE : RED, 'metal', 1);
  p.box(x1, y - 0.28, 0, 0.14, 0.14, 0.95, STEEL, 'metal', 1);
}

/** Фундаментный блок ФБС с монтажными петлями. */
function block(p: Pen, x: number, y: number, z: number, len: number): void {
  p.box(x, y, z, len - 0.04, 0.6, 0.58, CONC, 'concrete', 1.5);
  for (const d of [-0.3, 0.3]) p.beam([x + d * len, y, z + 0.58], [x + d * len, y, z + 0.68], 0.04, STEEL);
}

export function barrierGate(p: Pen, o: FeatureObject): void {
  boom(p, -o.length / 2 + 1, o.length / 2 - 0.2, 0);
}

export function checkpoint(p: Pen, o: FeatureObject): void {
  const L = o.length; const W = o.width;
  const x = -L / 2 + 2;
  // будка охраны: цоколь, окна по кругу, дверь, козырёк, прожектор
  p.box(x, 0, 0, 3, 3, 0.3, CONC, 'concrete', 1.5);
  p.box(x, 0, 0.3, 2.8, 2.8, 2.5, GREEN, 'metal', 1.5);
  p.box(x, 0, 1.35, 2.84, 2.3, 0.9, GLASS);
  p.box(x, 0, 1.35, 2.3, 2.84, 0.9, GLASS);
  p.box(x + 0.8, -1.43, 0.3, 0.8, 0.05, 2, STEEL, 'metal', 1);
  p.box(x, 0, 2.8, 3.5, 3.5, 0.18, STEEL, 'metal', 1);
  p.tube([x, 0, 2.98], [x, 0, 4.2], 0.06, 0.06, STEEL, 6, false, 'metal');
  p.box(x, -0.15, 4.2, 0.4, 0.3, 0.25, WHITE, 'metal', 1);
  // защита из блоков в два ряда с перевязкой
  for (let k = 0; k < 3; k++) block(p, x - 1 + k * 1.2, -W / 2 + 0.4, 0, 1.2);
  for (let k = 0; k < 2; k++) block(p, x - 0.4 + k * 1.2, -W / 2 + 0.4, 0.58, 1.2);
  for (let k = 0; k < 3; k++) block(p, L / 2 - 1, -W / 2 + 0.6 + k * 1.3, 0, 1.2);
  if (o.variant !== 'open') boom(p, x + 2.6, L / 2 - 2.2, 0.6);
  p.shadow(x, 0, 1.8, 1.8, 0.05);
}

export function blockWall(p: Pen, o: FeatureObject): void {
  const L = o.length;
  if (o.variant === 'panel') {
    // забор ПО-2: плиты с ромбами и колючая проволока
    const n = Math.max(1, Math.round(L / 3)); const s = L / n;
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + s * (i + 0.5);
      p.box(x, 0, 0, s - 0.05, 0.16, 2.4, CONC, 'concrete', 2);
      for (const side of [-0.1, 0.1]) for (let c = -1; c <= 1; c++) for (const z of [0.7, 1.55]) {
        const u = x + c * s * 0.3;
        p.beam([u - 0.28, side, z], [u, side, z + 0.35], 0.05, 0x8e8b83);
        p.beam([u, side, z + 0.35], [u + 0.28, side, z], 0.05, 0x8e8b83);
        p.beam([u + 0.28, side, z], [u, side, z - 0.35], 0.05, 0x8e8b83);
        p.beam([u, side, z - 0.35], [u - 0.28, side, z], 0.05, 0x8e8b83);
      }
      p.beam([x - s / 2, 0, 2.4], [x - s / 2, -0.3, 2.85], 0.06, STEEL);
    }
    for (const k of [0.33, 0.66, 1]) p.beam([-L / 2, -0.3 * k, 2.4 + 0.45 * k], [L / 2, -0.3 * k, 2.4 + 0.45 * k], 0.025, STEEL);
  } else {
    const n = Math.max(1, Math.round(L / 2.4)); const s = L / n;
    for (let i = 0; i < n; i++) block(p, -L / 2 + s * (i + 0.5), 0, 0, s);
  }
}

export function guardTower(p: Pen, o: FeatureObject): void {
  const H = o.height; const wood = o.variant === 'wood';
  const c = wood ? 0x7a5b3c : STEEL; const d = 1.5;
  const legs = [[-d, -d], [d, -d], [d, d], [-d, d]] as const;
  legs.forEach(([x, y], i) => {
    const [x2, y2] = legs[(i + 1) % 4];
    p.beam([x, y, 0], [x, y, H], 0.18, c);
    for (let z = 0; z < H - 0.1; z += H / 3) {
      p.beam([x, y, z], [x2, y2, z + H / 3], 0.08, c);
      p.beam([x2, y2, z], [x, y, z + H / 3], 0.08, c);
    }
    p.beam([x * 1.3, y * 1.3, H + 1.1], [x2 * 1.3, y2 * 1.3, H + 1.1], 0.08, c);
    p.beam([x * 1.3, y * 1.3, H], [x * 1.3, y * 1.3, H + 2.4], 0.1, c);
  });
  p.box(0, 0, H, 4, 4, 0.16, c, wood ? 'concrete' : 'metal', 1, true);
  legs.forEach(([x, y], i) => {
    const [x2, y2] = legs[(i + 1) % 4];
    p.box(x, y, 0, 0.6, 0.6, 0.25, 0x8a8880, 'concrete', 1); // бетонный башмак
    for (let z = H / 3; z <= H + 0.01; z += H / 3) p.beam([x, y, z - 0.05], [x2, y2, z - 0.05], 0.12, c); // пояса жёсткости
    p.beam([x, y, H - 1.2], [x * 1.3, y * 1.3, H], 0.12, c); // подкос площадки
    p.beam([x * 1.3, y * 1.3, H + 0.6], [x2 * 1.3, y2 * 1.3, H + 0.6], 0.06, c); // средний поручень
    p.beam([x * 1.3, y * 1.3, H + 0.08], [x2 * 1.3, y2 * 1.3, H + 0.08], 0.14, c); // край настила
  });
  // кабина с остеклением и шатровой крышей
  const cab = wood ? 0x8b6a47 : GREEN;
  p.box(0, 0, H + 0.16, 2.6, 2.6, 1, cab, 'metal', 1);
  p.box(0, 0, H + 1.16, 2.5, 2.5, 0.8, GLASS);
  for (const [x, y] of legs) p.beam([x * 0.85, y * 0.85, H + 1.1], [x * 0.85, y * 0.85, H + 2.2], 0.12, cab);
  p.box(0, 0, H + 1.96, 3.4, 3.4, 0.18, STEEL, 'metal', 1, true);
  p.tube([0, 0, H + 2.14], [0, 0, H + 3], 2.1, 0.1, STEEL, 4, true, 'metal');
  p.box(1.5, -1.5, H + 1.2, 0.4, 0.4, 0.35, WHITE, 'metal', 1);
  // лестница
  for (const x of [-0.3, 0.3]) p.beam([x, -d - 1.2, 0], [x, -d - 0.1, H], 0.08, c);
  for (let z = 0.3; z < H; z += 0.3) {
    const y = -d - 1.2 + (1.1 * z) / H;
    p.beam([-0.3, y, z], [0.3, y, z], 0.05, c);
  }
  p.shadow(0, 0, 2, 2, 0.05);
}
