/** Фактуры поверхностей и листвы: рисуются на canvas при первом использовании, файлов нет. */
import * as THREE from 'three';
import { rng } from './kit';

export function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  return [c, c.getContext('2d')!];
}

/** Рисует пятно так, чтобы фактура стыковалась по краям плитки. */
function wrap(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    const px = x + dx; const py = y + dy;
    if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
    draw(px, py);
  }
}

const gray = (v: number, a = 1): string => `rgba(${v},${v},${v},${a})`;

/** Светлая зернистая фактура: цвет задаётся вершинами, поэтому текстура почти белая. */
function speckled(seed: number, base: number, spread: number, dots: number, blotches: number, dot = 1.6): HTMLCanvasElement {
  const S = 256;
  const [c, g] = canvas(S);
  const r = rng(seed);
  g.fillStyle = gray(base); g.fillRect(0, 0, S, S);
  for (let i = 0; i < blotches; i++) {
    const x = r() * S; const y = r() * S; const rad = 8 + r() * 34; const v = base + (r() - 0.5) * spread * 1.6;
    wrap(S, x, y, rad, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, rad);
      gr.addColorStop(0, gray(Math.max(0, Math.min(255, Math.round(v))), 0.45)); gr.addColorStop(1, gray(Math.round(v), 0));
      g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
  for (let i = 0; i < dots; i++) {
    const v = Math.max(0, Math.min(255, Math.round(base + (r() - 0.5) * spread * 2)));
    g.fillStyle = gray(v, 0.85);
    const s = 0.7 + r() * dot;
    g.fillRect(r() * (S - 2), r() * (S - 2), s, s);
  }
  return c;
}

function sandTexture(): HTMLCanvasElement {
  const c = speckled(11, 238, 30, 5200, 60);
  const g = c.getContext('2d')!;
  // лёгкая рябь, как на сухом песке
  g.strokeStyle = 'rgba(190,190,190,0.22)'; g.lineWidth = 1.4;
  for (let y = 8; y < 256; y += 16) {
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) { const yy = y + Math.sin((x / 256) * Math.PI * 6 + y) * 2.4; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
    g.stroke();
  }
  return c;
}

function grassTufts(seed: number): HTMLCanvasElement {
  const c = speckled(seed, 226, 34, 1500, 80);
  const g = c.getContext('2d')!;
  const r = rng(seed + 1);
  for (let i = 0; i < 2600; i++) {
    const x = r() * 256; const y = r() * 256; const v = Math.round(175 + r() * 80);
    g.strokeStyle = gray(v, 0.75); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 2 - r() * 4); g.stroke();
  }
  return c;
}

function rows(seed: number, period: number, dark: number, light: number, clumps: number): HTMLCanvasElement {
  const c = speckled(seed, 220, 30, 1600, 30);
  const g = c.getContext('2d')!;
  const r = rng(seed + 5);
  for (let y = 0; y < 256; y += period) {
    g.fillStyle = gray(dark, 0.7); g.fillRect(0, y, 256, period * 0.4);
    g.fillStyle = gray(light, 0.55); g.fillRect(0, y + period * 0.55, 256, period * 0.25);
  }
  for (let i = 0; i < clumps; i++) {
    const row = Math.floor(r() * (256 / period));
    g.fillStyle = gray(Math.round(150 + r() * 105), 0.8);
    g.fillRect(r() * 254, row * period + period * 0.4 + r() * period * 0.35, 1.5 + r() * 2, 1.5 + r() * 2.5);
  }
  return c;
}

/** Огороды: прямоугольные грядки разных оттенков. */
function bedsTexture(): HTMLCanvasElement {
  const [c, g] = canvas(256);
  const r = rng(31);
  g.fillStyle = '#d8cdb8'; g.fillRect(0, 0, 256, 256);
  const tones = ['#b7d79a', '#e8e2c4', '#a9c987', '#cbb89b', '#d4e6a8', '#bfa98c', '#9fbe82'];
  for (let y = 0; y < 256; y += 32) {
    let x = 0;
    while (x < 256) {
      const w = Math.min(256 - x, 40 + Math.floor(r() * 5) * 16);
      g.fillStyle = tones[Math.floor(r() * tones.length)]; g.fillRect(x + 2, y + 3, w - 4, 26);
      g.fillStyle = 'rgba(90,100,60,0.35)';
      for (let k = y + 7; k < y + 28; k += 6) for (let i = x + 5; i < x + w - 4; i += 5) g.fillRect(i + r() * 2, k + r() * 2, 2.5, 2.5);
      x += w;
    }
  }
  return c;
}

function asphaltTexture(): HTMLCanvasElement {
  const c = speckled(41, 224, 52, 6500, 40);
  const g = c.getContext('2d')!;
  const r = rng(43);
  g.strokeStyle = 'rgba(120,120,120,0.45)'; g.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    let x = 30 + r() * 196; let y = 30 + r() * 196;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 18; y += (r() - 0.5) * 18; g.lineTo(x, y); }
    g.stroke();
  }
  return c;
}

function tileTexture(): HTMLCanvasElement {
  const [c, g] = canvas(256);
  const r = rng(51);
  g.fillStyle = '#a6a6a6'; g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 12; row++) for (let col = -1; col < 8; col++) {
    const x = col * 32 + (row % 2) * 16; const v = Math.round(212 + r() * 40);
    g.fillStyle = gray(v); g.fillRect(x + 1, row * (256 / 12) + 1, 30, 256 / 12 - 2);
    if (x + 31 > 256) g.fillRect(x + 1 - 256, row * (256 / 12) + 1, 30, 256 / 12 - 2);
  }
  return c;
}

/** Сетка-рабица: ромбы из проволоки на прозрачном фоне. */
function chainlinkTexture(): HTMLCanvasElement {
  const [c, g] = canvas(128);
  g.strokeStyle = '#e4e8ea'; g.lineWidth = 3.2;
  for (let i = -128; i <= 256; i += 21.333) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke();
  }
  return c;
}

/** Карта нормалей ряби: сумма плавных волн с целыми частотами (бесшовная). */
export function waterNormalTexture(): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S);
  const img = g.createImageData(S, S);
  const r = rng(61);
  const waves = Array.from({ length: 14 }, () => {
    const fx = Math.round((r() - 0.5) * 14); const fy = Math.round((r() - 0.5) * 14) || 3;
    return { fx, fy, phase: r() * 6.28, amp: 1 / (1 + Math.hypot(fx, fy)) };
  });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let dx = 0; let dy = 0;
    for (const w of waves) {
      const d = Math.cos(((w.fx * x + w.fy * y) / S) * Math.PI * 2 + w.phase) * w.amp;
      dx += d * w.fx * 0.16; dy += d * w.fy * 0.16;
    }
    const len = Math.hypot(dx, dy, 1);
    const i = (y * S + x) * 4;
    img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Брусчатка: ряды скруглённых камней с тёмными швами. */
function cobbleTexture(): HTMLCanvasElement {
  const [c, g] = canvas(256);
  const r = rng(53);
  g.fillStyle = '#8d8a86'; g.fillRect(0, 0, 256, 256);
  const rowH = 256 / 16;
  for (let row = 0; row < 16; row++) {
    let x = (row % 2) * 11;
    const end = x + 256;
    while (x < end - 4) {
      const w = Math.min(end - x, 18 + r() * 12);
      const v = Math.round(190 + r() * 62);
      for (const dx of [0, -256]) {
        g.fillStyle = gray(v);
        g.beginPath(); g.roundRect(x + 1.2 + dx, row * rowH + 1.2, w - 2.4, rowH - 2.4, 4.5); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.fillRect(x + 4 + dx, row * rowH + 2.5, w - 9, 2.2);
      }
      x += w;
    }
  }
  return c;
}

/** Ржавое железо: светлая основа (цвет задаётся вершинами) с бурыми пятнами и потёками. */
function rustTexture(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = canvas(S);
  const r = rng(59);
  g.fillStyle = '#e9e4dc'; g.fillRect(0, 0, S, S);
  const tones = ['150,74,34', '116,56,28', '176,104,46', '92,52,34'];
  for (let i = 0; i < 46; i++) {
    const x = r() * S; const y = r() * S; const rad = 5 + r() * r() * 36; const tone = tones[Math.floor(r() * tones.length)];
    wrap(S, x, y, rad, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, rad);
      gr.addColorStop(0, `rgba(${tone},${0.25 + r() * 0.4})`); gr.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(110,55,25,${0.1 + r() * 0.3})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 2.5, 12 + r() * 50);
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(80,40,20,${r() * 0.5})`; g.fillRect(r() * S, r() * S, 1.5, 1.5); }
  // гофр листа
  for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x, 0, 3, S); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 3, 0, 2, S); }
  return c;
}

export const SURFACE_TEXTURES = {
  cobble: cobbleTexture,
  rust: rustTexture,
  sand: sandTexture,
  soil: () => speckled(21, 222, 50, 3000, 60, 2.4),
  grass: () => grassTufts(71),
  meadow: () => grassTufts(81),
  wheat: () => rows(91, 8, 188, 252, 2600),
  plowed: () => rows(93, 16, 150, 246, 900),
  beds: bedsTexture,
  asphalt: asphaltTexture,
  tile: tileTexture,
  gravel: () => speckled(23, 224, 62, 4200, 50, 2.6),
  concrete: () => speckled(27, 234, 22, 2600, 40),
  chainlink: chainlinkTexture,
};
