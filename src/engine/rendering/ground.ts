import * as THREE from 'three';
import { mulberry32 } from '@/modules/city/synthetic';

/** «Зелёное поле»: спокойный приглушённый оттенок, общий для 2D и 3D. */
export const GROUND_COLORS = {
  grass: 0x6b7658,
  sky: 0xb4bdc4,
  gridMinor: 0xc9d1b8,
  gridMajor: 0xeef1e4,
} as const;

/** Размер повтора фактуры травы, м. */
export const GROUND_TILE_M = 96;

/** Бесшовная фактура: мягкие пятна и мелкое зерно, без ярких деталей. */
export function createGroundCanvas(size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d')!;
  const rng = mulberry32(71);
  g.fillStyle = `#${GROUND_COLORS.grass.toString(16).padStart(6, '0')}`;
  g.fillRect(0, 0, size, size);
  const tones = ['84,98,66', '122,130,94', '96,108,76', '128,124,96'];
  for (let i = 0; i < 170; i++) {
    const x = rng() * size; const y = rng() * size; const r = 14 + rng() * 60;
    const tone = tones[Math.floor(rng() * tones.length)];
    // копии по соседним плиткам делают край незаметным
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        grad.addColorStop(0, `rgba(${tone},0.3)`);
        grad.addColorStop(1, `rgba(${tone},0)`);
        g.fillStyle = grad;
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(40,52,30,0.16)' : 'rgba(170,176,130,0.14)';
    g.fillRect(rng() * (size - 2), rng() * (size - 2), 1.5, 1.5);
  }
  return c;
}

export function createGroundTexture(): THREE.Texture {
  const t = new THREE.CanvasTexture(createGroundCanvas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
