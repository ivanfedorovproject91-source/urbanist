/**
 * Текстуры блоков 16×16 рисуются кодом (файлы изображений не нужны). Одна текстура — один слой массива.
 * Так рисунок повторяется на неполных блоках без швов, а весь мир рисуется одним материалом.
 */
import { BLOCKS } from '@/modules/voxel/blocks';
import { mulberry32 } from '@/modules/city/synthetic';

export const TEX = 16;
type Rgb = [number, number, number];
type G = CanvasRenderingContext2D;
type Rng = () => number;

const cl = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));

function px(g: G, x: number, y: number, c: Rgb, d = 0, a = 1): void {
  g.fillStyle = `rgba(${cl(c[0] + d)},${cl(c[1] + d)},${cl(c[2] + d)},${a})`;
  g.fillRect(x, y, 1, 1);
}

function fill(g: G, rng: Rng, c: Rgb, amp = 10): void {
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) px(g, x, y, c, (rng() - 0.5) * 2 * amp);
}

const rect = (g: G, x: number, y: number, w: number, h: number, c: Rgb, a = 1): void => {
  g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  g.fillRect(x, y, w, h);
};

function bricks(g: G, rng: Rng, c: Rgb, mortar: Rgb, rowH = 4, brickW = 8): void {
  for (let y = 0; y < TEX; y++) {
    const row = Math.floor(y / rowH);
    for (let x = 0; x < TEX; x++) {
      const seam = (x + (row % 2 ? brickW / 2 : 0)) % brickW === brickW - 1;
      if (y % rowH === rowH - 1 || seam) px(g, x, y, mortar, (rng() - 0.5) * 8);
      else px(g, x, y, c, (rng() - 0.5) * 14 + ((row * 7 + Math.floor((x + (row % 2 ? 4 : 0)) / brickW) * 5) % 3) * 4 - 4);
    }
  }
}

function boards(g: G, rng: Rng, c: Rgb): void {
  for (let y = 0; y < TEX; y++) {
    const b = Math.floor(y / 4);
    const tone = ((b * 37) % 5) * 4 - 8;
    for (let x = 0; x < TEX; x++) {
      if (y % 4 === 3) px(g, x, y, c, -34);
      else px(g, x, y, c, tone + (rng() - 0.5) * 8 + (((x + b * 5) % 7 === 0) ? -8 : 0));
    }
  }
}

function blobs(g: G, rng: Rng, base: Rgb, spot: Rgb, count: number): void {
  fill(g, rng, base, 12);
  for (let n = 0; n < count; n++) {
    const x = Math.floor(rng() * 14); const y = Math.floor(rng() * 14);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (rng() < 0.85) px(g, x + dx, y + dy, spot, (rng() - 0.5) * 16);
  }
}

function cobble(g: G, rng: Rng, c: Rgb): void {
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      const cx = Math.floor(x / 5); const cy = Math.floor(y / 5);
      const edge = x % 5 === 4 || y % 5 === 4;
      const tone = ((cx * 31 + cy * 17) % 7) * 6 - 18;
      px(g, x, y, c, edge ? -48 : tone + (rng() - 0.5) * 10);
    }
  }
}

function glassFrame(g: G, tint: Rgb, alpha: number, frame: Rgb, frameW: number, cross: boolean): void {
  rect(g, 0, 0, TEX, TEX, tint, alpha);
  rect(g, 0, 0, TEX, frameW, frame); rect(g, 0, TEX - frameW, TEX, frameW, frame);
  rect(g, 0, 0, frameW, TEX, frame); rect(g, TEX - frameW, 0, frameW, TEX, frame);
  if (cross) { rect(g, 7, 0, 2, TEX, frame); rect(g, 0, 7, TEX, 2, frame); }
  rect(g, frameW + 1, frameW + 1, 2, 5, [255, 255, 255], 0.35);
}

function door(g: G, rng: Rng, c: Rgb, top: boolean, windowed: boolean): void {
  fill(g, rng, c, 6);
  rect(g, 0, 0, TEX, 1, [0, 0, 0], 0.4); rect(g, 0, TEX - 1, TEX, 1, [0, 0, 0], 0.4);
  rect(g, 0, 0, 1, TEX, [0, 0, 0], 0.4); rect(g, TEX - 1, 0, 1, TEX, [0, 0, 0], 0.4);
  if (top) {
    if (windowed) { rect(g, 3, 3, 10, 8, [30, 40, 50]); rect(g, 4, 4, 8, 6, [150, 190, 215], 0.8); }
    else { rect(g, 3, 3, 10, 5, [0, 0, 0], 0.18); rect(g, 3, 9, 10, 5, [0, 0, 0], 0.18); }
  } else {
    rect(g, 3, 2, 10, 5, [0, 0, 0], 0.18); rect(g, 3, 8, 10, 6, [0, 0, 0], 0.18);
    rect(g, 12, 7, 2, 2, [230, 200, 90]);
  }
}

const roof = (g: G, rng: Rng, c: Rgb): void => {
  for (let y = 0; y < TEX; y++) {
    for (let x = 0; x < TEX; x++) {
      const row = Math.floor(y / 4);
      const scallop = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 7;
      px(g, x, y, c, scallop ? -38 : (y % 4) * 5 - 6 + (rng() - 0.5) * 8);
    }
  }
};

const ore = (g: G, rng: Rng, spot: Rgb): void => blobs(g, rng, [128, 128, 128], spot, 7);

type Painter = (g: G, rng: Rng) => void;

const PAINT: Record<string, Painter> = {
  brick: (g, r) => bricks(g, r, [160, 70, 55], [190, 180, 165]),
  brick_white: (g, r) => bricks(g, r, [228, 224, 214], [170, 168, 160]),
  brick_yellow: (g, r) => bricks(g, r, [214, 176, 92], [190, 180, 150]),
  concrete: (g, r) => { fill(g, r, [138, 140, 142], 5); },
  concrete_white: (g, r) => { fill(g, r, [226, 228, 230], 4); },
  concrete_black: (g, r) => { fill(g, r, [34, 36, 40], 4); },
  concrete_red: (g, r) => { fill(g, r, [170, 62, 56], 5); },
  concrete_yellow: (g, r) => { fill(g, r, [226, 188, 60], 5); },
  concrete_green: (g, r) => { fill(g, r, [86, 140, 76], 5); },
  concrete_blue: (g, r) => { fill(g, r, [66, 112, 176], 5); },
  panel: (g, r) => { fill(g, r, [208, 208, 204], 6); rect(g, 0, 0, TEX, 1, [110, 110, 110]); rect(g, 0, 0, 1, TEX, [110, 110, 110]); rect(g, 0, 8, TEX, 1, [150, 150, 150], 0.5); },
  plaster: (g, r) => { fill(g, r, [220, 205, 172], 5); },
  planks: (g, r) => boards(g, r, [188, 148, 92]),
  planks_dark: (g, r) => boards(g, r, [110, 76, 46]),
  log_side: (g, r) => { for (let x = 0; x < TEX; x++) for (let y = 0; y < TEX; y++) px(g, x, y, [104, 80, 50], (x % 4 === 0 ? -22 : 0) + (r() - 0.5) * 12); },
  log_top: (g, r) => { for (let x = 0; x < TEX; x++) for (let y = 0; y < TEX; y++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); px(g, x, y, d > 6 ? [100, 76, 48] : [176, 142, 92], (Math.floor(d) % 2 ? -14 : 0) + (r() - 0.5) * 6); } },
  cobble: (g, r) => cobble(g, r, [124, 124, 124]),
  stone_brick: (g, r) => bricks(g, r, [126, 126, 128], [84, 84, 86], 8, 16),
  metal: (g, r) => { fill(g, r, [158, 164, 170], 5); for (let y = 3; y < TEX; y += 8) rect(g, 0, y, TEX, 1, [100, 106, 112]); for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) px(g, x, y, [90, 96, 100]); },
  asphalt: (g, r) => { fill(g, r, [58, 60, 64], 7); for (let n = 0; n < 14; n++) px(g, Math.floor(r() * 16), Math.floor(r() * 16), [150, 150, 150], 0); },
  tiles: (g, r) => { fill(g, r, [232, 232, 228], 4); for (let i = 0; i < TEX; i += 8) { rect(g, i + 7, 0, 1, TEX, [150, 150, 150]); rect(g, 0, i + 7, TEX, 1, [150, 150, 150]); } },
  bookshelf: (g, r) => { boards(g, r, [188, 148, 92]); const cols: Rgb[] = [[150, 50, 50], [60, 90, 150], [70, 130, 80], [200, 170, 70], [120, 70, 130]]; for (const y0 of [1, 9]) for (let x = 0; x < TEX; x++) rect(g, x, y0, 1, 6, cols[(x * 3 + y0) % cols.length]); },
  crate: (g, r) => { boards(g, r, [170, 130, 78]); rect(g, 0, 0, TEX, 2, [90, 62, 36]); rect(g, 0, TEX - 2, TEX, 2, [90, 62, 36]); rect(g, 0, 0, 2, TEX, [90, 62, 36]); rect(g, TEX - 2, 0, 2, TEX, [90, 62, 36]); },
  grass_top: (g, r) => { fill(g, r, [96, 152, 64], 14); },
  grass_side: (g, r) => { fill(g, r, [124, 88, 58], 12); for (let x = 0; x < TEX; x++) { const h = 3 + Math.floor(r() * 3); rect(g, x, 0, 1, h, [96, 152, 64]); } },
  dirt: (g, r) => { fill(g, r, [124, 88, 58], 14); },
  stone: (g, r) => { fill(g, r, [128, 128, 128], 12); },
  sand: (g, r) => { fill(g, r, [220, 206, 150], 8); },
  gravel: (g, r) => { blobs(g, r, [136, 130, 126], [96, 92, 90], 18); },
  coal_ore: (g, r) => ore(g, r, [30, 30, 30]),
  iron_ore: (g, r) => ore(g, r, [214, 170, 140]),
  gold_ore: (g, r) => ore(g, r, [250, 210, 60]),
  bedrock: (g, r) => { fill(g, r, [60, 60, 62], 22); },
  leaves: (g, r) => { for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { if (r() < 0.16) continue; px(g, x, y, [56, 118, 48], (r() - 0.5) * 36); } },
  flower_red: (g) => { rect(g, 7, 6, 2, 10, [70, 140, 60]); rect(g, 5, 2, 6, 5, [210, 50, 50]); rect(g, 7, 3, 2, 3, [250, 220, 80]); },
  flower_yellow: (g) => { rect(g, 7, 6, 2, 10, [70, 140, 60]); rect(g, 5, 2, 6, 5, [245, 210, 50]); rect(g, 7, 3, 2, 3, [200, 120, 30]); },
  tall_grass: (g, r) => { for (let x = 1; x < TEX; x += 2) { const h = 6 + Math.floor(r() * 9); rect(g, x, TEX - h, 1, h, [92, 150, 64]); } },
  roof_red: (g, r) => roof(g, r, [176, 74, 56]),
  roof_dark: (g, r) => roof(g, r, [74, 76, 84]),
  roof_green: (g, r) => roof(g, r, [66, 128, 98]),
  glass: (g) => glassFrame(g, [190, 225, 240], 0.28, [210, 235, 245], 1, false),
  window_white: (g) => glassFrame(g, [170, 210, 235], 0.4, [245, 245, 240], 2, true),
  window_wood: (g) => glassFrame(g, [170, 210, 235], 0.4, [120, 84, 50], 2, true),
  bars: (g) => { for (let x = 1; x < TEX; x += 4) rect(g, x, 0, 1, TEX, [70, 74, 80]); rect(g, 0, 3, TEX, 1, [70, 74, 80]); rect(g, 0, 12, TEX, 1, [70, 74, 80]); },
  door_wood_top: (g, r) => door(g, r, [140, 98, 58], true, true),
  door_wood_bottom: (g, r) => door(g, r, [140, 98, 58], false, false),
  door_white_top: (g, r) => door(g, r, [232, 232, 228], true, true),
  door_white_bottom: (g, r) => door(g, r, [232, 232, 228], false, false),
  door_metal_top: (g, r) => door(g, r, [120, 126, 132], true, false),
  door_metal_bottom: (g, r) => door(g, r, [120, 126, 132], false, false),
  ladder: (g) => { rect(g, 2, 0, 2, TEX, [140, 98, 58]); rect(g, 12, 0, 2, TEX, [140, 98, 58]); for (let y = 1; y < TEX; y += 4) rect(g, 3, y, 10, 2, [170, 124, 74]); },
  torch: (g) => { rect(g, 7, 8, 2, 8, [120, 84, 48]); rect(g, 7, 6, 2, 2, [255, 200, 60]); px(g, 7, 6, [255, 120, 30]); px(g, 8, 6, [255, 240, 150]); },
  lantern: (g, r) => { fill(g, r, [255, 214, 110], 10); rect(g, 0, 0, TEX, 2, [50, 50, 54]); rect(g, 0, TEX - 2, TEX, 2, [50, 50, 54]); rect(g, 0, 0, 2, TEX, [50, 50, 54]); rect(g, TEX - 2, 0, 2, TEX, [50, 50, 54]); },
  lamp: (g, r) => { fill(g, r, [255, 226, 150], 10); rect(g, 7, 0, 2, TEX, [255, 250, 220], 0.6); rect(g, 0, 7, TEX, 2, [255, 250, 220], 0.6); },
};

/** Имена всех используемых текстур; номер в списке — слой массива. */
export const TEXTURE_NAMES: readonly string[] = [...new Set(BLOCKS.flatMap((b) => [b.tex.top, b.tex.side, b.tex.bottom]))].sort();
const layerByName = new Map(TEXTURE_NAMES.map((n, i) => [n, i]));
export const textureLayer = (name: string): number => layerByName.get(name) ?? 0;

const seedOf = (name: string): number => { let h = 7; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0; return h; };
const cache = new Map<string, HTMLCanvasElement>();

export function paintTexture(name: string): HTMLCanvasElement {
  let c = cache.get(name);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = TEX; c.height = TEX;
  const g = c.getContext('2d')!;
  (PAINT[name] ?? ((gg: G, r: Rng) => fill(gg, r, [255, 0, 255], 20)))(g, mulberry32(seedOf(name)));
  cache.set(name, c);
  return c;
}
