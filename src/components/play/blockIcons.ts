/** Значки блоков для панели и инвентаря: рисуются из тех же текстур. */
import { paintTexture } from '@/engine/voxel/textures';
import type { BlockDef } from '@/modules/voxel/blocks';

const SIZE = 32;
const cache = new Map<string, string>();

type Ctx = CanvasRenderingContext2D;

function cube(g: Ctx, def: BlockDef, h: number): void {
  const top = paintTexture(def.tex.top); const side = paintTexture(def.tex.side);
  const fh = 15.5 * h; const y0 = 2 + 15.5 * (1 - h);
  g.save(); g.setTransform(13 / 16, 7.5 / 16, -13 / 16, 7.5 / 16, 16, y0); g.drawImage(top, 0, 0); g.restore();
  g.save(); g.setTransform(13 / 16, 7.5 / 16, 0, fh / 16, 3, y0 + 7.5); g.drawImage(side, 0, 0); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 0, 16, 16); g.restore();
  g.save(); g.setTransform(13 / 16, -7.5 / 16, 0, fh / 16, 16, y0 + 15); g.drawImage(side, 0, 0); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 16, 16); g.restore();
}

function silhouette(g: Ctx, def: BlockDef, pts: Array<[number, number]>): void {
  g.save();
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
  g.clip();
  g.drawImage(paintTexture(def.tex.side), 4, 4, 24, 24);
  g.restore();
}

export function blockIcon(def: BlockDef): string {
  const hit = cache.get(def.id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  switch (def.shape) {
    case 'cube': cube(g, def, 1); break;
    case 'slab': cube(g, def, 0.5); break;
    case 'stairs': silhouette(g, def, [[4, 28], [28, 28], [28, 4], [16, 4], [16, 16], [4, 16]]); break;
    case 'wedge': silhouette(g, def, [[4, 28], [28, 28], [28, 6]]); break;
    case 'corner': silhouette(g, def, [[4, 28], [28, 28], [20, 8], [14, 6]]); break;
    case 'pyramid': silhouette(g, def, [[3, 28], [29, 28], [16, 5]]); break;
    case 'pane':
      g.fillStyle = 'rgba(30,40,50,0.55)'; g.fillRect(4, 4, 24, 24);
      g.drawImage(paintTexture(def.tex.side), 4, 4, 24, 24);
      break;
    case 'door':
      g.drawImage(paintTexture(def.tex.top), 9, 1, 14, 15);
      g.drawImage(paintTexture(def.tex.side), 9, 16, 14, 15);
      break;
    case 'fence':
      g.drawImage(paintTexture(def.tex.side), 6, 4, 4, 26);
      g.drawImage(paintTexture(def.tex.side), 22, 4, 4, 26);
      g.drawImage(paintTexture(def.tex.side), 10, 9, 12, 4);
      g.drawImage(paintTexture(def.tex.side), 10, 19, 12, 4);
      break;
    default: g.drawImage(paintTexture(def.tex.side), 4, 4, 24, 24);
  }
  const url = c.toDataURL();
  cache.set(def.id, url);
  return url;
}
