/** Кроны деревьев сверху: светлые спрайты, окрашиваемые в цвет породы. */
import { Texture } from 'pixi.js';
import { rng } from '@/engine/rendering3d/features/kit';
import { TREE_LOOKS } from '@/engine/rendering3d/features/treeGeometry';

const S = 96;

function draw(paint: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  paint(c.getContext('2d')!);
  const t = Texture.from(c);
  t.source.autoGenerateMipmaps = true;
  t.source.scaleMode = 'linear';
  return t;
}

/** Лиственная крона: гроздья «листвы», свет сверху-слева. */
function broad(g: CanvasRenderingContext2D): void {
  const r = rng(3);
  const clump = (x: number, y: number, rad: number, v: number): void => {
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2; const k = rad * (0.82 + r() * 0.32);
      if (i) g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else g.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.fill();
  };
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; clump(48 + Math.cos(a) * 30, 48 + Math.sin(a) * 30, 13, 150); }
  for (let i = 0; i < 60; i++) {
    const a = r() * 6.28; const d = Math.sqrt(r()) * 32;
    const x = 48 + Math.cos(a) * d; const y = 48 + Math.sin(a) * d;
    clump(x, y, 6 + r() * 6, Math.max(120, Math.min(255, Math.round(205 - (x - 48 + y - 48) * 1.1 + (r() - 0.5) * 60))));
  }
}

function conifer(g: CanvasRenderingContext2D): void {
  for (let layer = 0; layer < 4; layer++) {
    const rad = 46 - layer * 10; const n = 13 - layer;
    const v = 140 + layer * 32;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + layer * 0.4; const k = i % 2 ? rad * 0.58 : rad;
      if (i) g.lineTo(48 + Math.cos(a) * k, 48 + Math.sin(a) * k); else g.moveTo(48 + Math.cos(a) * k, 48 + Math.sin(a) * k);
    }
    g.fill();
  }
}

let cache: { broad: Texture; conifer: Texture; shadow: Texture } | null = null;

export function treeTextures(): { broad: Texture; conifer: Texture; shadow: Texture } {
  cache ??= {
    broad: draw(broad),
    conifer: draw(conifer),
    shadow: draw((g) => {
      const gr = g.createRadialGradient(48, 48, 14, 48, 48, 47);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, S, S);
    }),
  };
  return cache;
}

/** Оттенок кроны породы с небольшим разбросом от дерева к дереву. */
export function crownTint(species: string, tone: number): number {
  const color = (TREE_LOOKS[species] ?? TREE_LOOKS.linden).color;
  const k = 1.02 + tone * 0.26;
  const f = (v: number): number => Math.min(255, Math.round(v * k));
  return (f((color >> 16) & 255) << 16) | (f((color >> 8) & 255) << 8) | f(color & 255);
}
