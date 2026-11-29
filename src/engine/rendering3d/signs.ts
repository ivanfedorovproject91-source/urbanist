/** Надписи на объектах: текст рисуется на canvas и накладывается на плоскость. */
import * as THREE from 'three';
import type { SignSpec } from './features/kit';

const FONT = '700 96px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function signCanvas(s: SignSpec): HTMLCanvasElement {
  const height = 128;
  const width = Math.max(64, Math.min(2048, Math.round((height * s.w) / s.h)));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  if (s.bg) {
    g.fillStyle = s.bg;
    g.fillRect(0, 0, width, height);
  }
  g.font = FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // длинное название сжимается по ширине, чтобы целиком поместиться на табличке
  const room = width - 16;
  const measured = g.measureText(s.text).width;
  const k = Math.min(1, room / Math.max(1, measured));
  g.translate(width / 2, height / 2 + 4);
  g.scale(k, Math.min(1, 0.55 + k * 0.45));
  if (!s.bg) {
    // тонкая тёмная или светлая кайма, чтобы буквы читались на любой стене
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = isLight(s.color) ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.55)';
    g.strokeText(s.text, 0, 0);
  }
  g.fillStyle = s.color;
  g.fillText(s.text, 0, 0);
  return c;
}

function isLight(color: string): boolean {
  const n = parseInt(color.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
}

export interface SignMeshes { meshes: THREE.Mesh[]; dispose: () => void }

export function buildSigns(signs: SignSpec[], anisotropy: number): SignMeshes {
  const meshes: THREE.Mesh[] = [];
  const cache = new Map<string, THREE.MeshBasicMaterial>();
  const geometries: THREE.BufferGeometry[] = [];
  for (const s of signs) {
    const key = `${s.text}|${s.color}|${s.bg}|${(s.w / s.h).toFixed(2)}`;
    let material = cache.get(key);
    if (!material) {
      const texture = new THREE.CanvasTexture(signCanvas(s));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      material = new THREE.MeshBasicMaterial({ map: texture, transparent: !s.bg, alphaTest: s.bg ? 0 : 0.05, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      // приглушается под общее освещение сцены
      material.color.setScalar(0.88);
      cache.set(key, material);
    }
    const geometry = new THREE.PlaneGeometry(s.w, s.h);
    // плоскость стоит вертикально и смотрит в −Y до поворота
    geometry.rotateX(Math.PI / 2);
    geometry.rotateZ(s.angle);
    geometry.translate(s.pos[0], s.pos[1], s.pos[2]);
    geometries.push(geometry);
    meshes.push(new THREE.Mesh(geometry, material));
  }
  return {
    meshes,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of cache.values()) { m.map?.dispose(); m.dispose(); }
    },
  };
}
