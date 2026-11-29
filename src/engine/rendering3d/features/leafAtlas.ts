/** Атлас листвы 2×2: лиственная веточка, берёзовые «серёжки», пучок сосновой хвои, еловая лапа. */
import * as THREE from 'three';
import { rng } from './kit';
import { canvas } from './textures';

const CELL = 256;

function leaf(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a: number, v: number): void {
  g.fillStyle = `rgb(${v},${v},${v})`;
  g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); g.fill();
}

function broadleaf(g: CanvasRenderingContext2D, ox: number, oy: number): void {
  const r = rng(5);
  for (let i = 0; i < 270; i++) {
    const a = r() * Math.PI * 2; const d = Math.pow(r(), 0.62) * 108 * (0.85 + 0.3 * Math.sin(a * 5) * r());
    const x = ox + 128 + Math.cos(a) * d; const y = oy + 128 + Math.sin(a) * d * 0.92;
    leaf(g, x, y, 11 + r() * 6, 6 + r() * 3.5, r() * Math.PI, Math.round(165 + r() * 90 - (y - oy - 128) * 0.18));
  }
}

function hanging(g: CanvasRenderingContext2D, ox: number, oy: number): void {
  const r = rng(9);
  for (let s = 0; s < 26; s++) {
    let x = ox + 34 + r() * 188; let y = oy + 20 + r() * 70 + Math.abs(x - ox - 128) * 0.25;
    const len = 5 + Math.floor(r() * 9);
    for (let i = 0; i < len && y < oy + 238; i++) {
      for (const side of [-1, 1]) leaf(g, x + side * (4 + r() * 5), y + r() * 5, 7.5, 4.2, side * 0.8 + 0.9, Math.round(175 + r() * 80));
      x += (r() - 0.5) * 7; y += 10 + r() * 3;
    }
  }
  for (let i = 0; i < 90; i++) leaf(g, ox + 128 + (r() - 0.5) * 150, oy + 90 + (r() - 0.5) * 100, 8, 5, r() * 3, Math.round(165 + r() * 90));
}

function needles(g: CanvasRenderingContext2D, ox: number, oy: number): void {
  const r = rng(13);
  for (let c = 0; c < 46; c++) {
    const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * 82;
    const x = ox + 128 + Math.cos(a) * d; const y = oy + 128 + Math.sin(a) * d * 0.78;
    leaf(g, x, y, 13, 9, r() * 3, 160);
    for (let i = 0; i < 24; i++) {
      const t = r() * Math.PI * 2; const l = 17 + r() * 17; const v = Math.round(170 + r() * 85);
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l * 0.85); g.stroke();
    }
  }
}

/** Лапа растёт вдоль оси u: основание слева, кончик справа. */
function spruceBough(g: CanvasRenderingContext2D, ox: number, oy: number): void {
  const r = rng(17);
  const cy = oy + 128;
  for (let x = 6; x < 246; x += 5.5) {
    const k = 1 - x / 256;
    for (const side of [-1, 1]) {
      const len = 18 + 100 * k * (0.75 + r() * 0.35);
      const ex = ox + x + len * 0.55; const ey = cy + side * len * 0.82;
      const v = Math.round(165 + r() * 85);
      g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 6.5;
      g.beginPath(); g.moveTo(ox + x, cy); g.lineTo(Math.min(ox + 252, ex), ey); g.stroke();
      g.lineWidth = 2;
      for (let t = 0.25; t < 1; t += 0.12) {
        const px = ox + x + (ex - ox - x) * t; const py = cy + (ey - cy) * t;
        g.beginPath(); g.moveTo(px, py); g.lineTo(Math.min(ox + 253, px + 11), py - 3 + r() * 6); g.stroke();
        g.beginPath(); g.moveTo(px, py); g.lineTo(px - 1 + r() * 4, py + side * 10); g.stroke();
      }
    }
  }
  g.strokeStyle = 'rgb(150,150,150)'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(ox, cy); g.lineTo(ox + 250, cy); g.stroke();
}

export function leafAtlasTexture(anisotropy: number): THREE.Texture {
  const [c, g] = canvas(CELL * 2);
  broadleaf(g, 0, 0);
  hanging(g, CELL, 0);
  needles(g, 0, CELL);
  spruceBough(g, CELL, CELL);
  // прозрачным пикселям даётся цвет листвы, чтобы вдали по краям не появлялась тёмная кайма
  const img = g.getImageData(0, 0, CELL * 2, CELL * 2);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] === 0) { img.data[i] = 195; img.data[i + 1] = 195; img.data[i + 2] = 195; }
  }
  const t = new THREE.DataTexture(img.data, CELL * 2, CELL * 2, THREE.RGBAFormat);
  // строки canvas идут сверху вниз, а у DataTexture — снизу вверх
  t.flipY = false;
  const flipped = new Uint8Array(img.data.length);
  const row = CELL * 2 * 4;
  for (let y = 0; y < CELL * 2; y++) flipped.set(img.data.subarray(y * row, (y + 1) * row), (CELL * 2 - 1 - y) * row);
  t.image = { data: flipped, width: CELL * 2, height: CELL * 2 };
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}
