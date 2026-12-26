import { markIce } from '../Atmosphere';
import * as THREE from 'three';
import { mulberry32 } from '@/modules/city/synthetic';
import { ATLAS_CELL, ATLAS_SIZE, ATLAS_TILES, type AtlasTile } from './atlas';
import type { MaterialKey } from './MeshBuilder';
import { SURFACE_TEXTURES, waterNormalTexture } from '../features/textures';

/**
 * Фактуры рисуются кодом на canvas: приложению не нужны файлы изображений.
 * Фактуры стен почти белые — цвет фасада из карточки здания умножается на них.
 */
type G = CanvasRenderingContext2D;

function canvas(size: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

const grey = (v: number): string => `rgb(${v},${v},${v})`;

function speckle(g: G, size: number, rng: () => number, count: number, alpha: number, r = 2): void {
  for (let i = 0; i < count; i++) {
    g.fillStyle = rng() < 0.5 ? `rgba(0,0,0,${alpha * rng()})` : `rgba(255,255,255,${alpha * rng()})`;
    g.fillRect(rng() * size, rng() * size, 1 + rng() * r, 1 + rng() * r);
  }
}

/** Потёки и пятна — следы времени; повторяются бесшовно по горизонтали. */
function stains(g: G, size: number, rng: () => number, count: number, alpha: number): void {
  for (let i = 0; i < count; i++) {
    const x = rng() * size; const y = rng() * size; const w = 4 + rng() * 22; const h = 20 + rng() * 80;
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, `rgba(40,32,24,${alpha * rng()})`);
    grad.addColorStop(1, 'rgba(40,32,24,0)');
    g.fillStyle = grad;
    g.fillRect(x, y, w, h);
    g.fillRect(x - size, y, w, h);
  }
}

function brickTexture(): HTMLCanvasElement {
  // повтор 2,4 × 1,2 м: 10 кирпичей и 16 рядов
  const [c, g] = canvas(512);
  const rng = mulberry32(11);
  g.fillStyle = grey(196);
  g.fillRect(0, 0, 512, 512);
  const cols = 10; const rows = 16;
  const bw = 512 / cols; const bh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let i = -1; i < cols; i++) {
      const x = i * bw + (r % 2 ? bw / 2 : 0);
      const seed = mulberry32(r * 100 + ((i + cols) % cols));
      g.fillStyle = grey(Math.round(212 + seed() * 43 - (seed() < 0.12 ? 30 : 0)));
      g.fillRect(x + 2, r * bh + 3, bw - 4, bh - 6);
    }
  }
  speckle(g, 512, rng, 3500, 0.12);
  return c;
}

function panelTexture(): HTMLCanvasElement {
  // один повтор — одна панель: пролёт × этаж, по краям — тёмный шов с герметиком
  const [c, g] = canvas(256);
  const rng = mulberry32(23);
  g.fillStyle = grey(238);
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, rng, 5000, 0.14, 1.5);
  stains(g, 256, rng, 9, 0.12);
  g.fillStyle = grey(132);
  g.fillRect(0, 0, 256, 4);
  g.fillRect(0, 0, 3, 256);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.fillRect(0, 4, 256, 2);
  g.fillRect(3, 0, 2, 256);
  return c;
}

function plasterTexture(): HTMLCanvasElement {
  const [c, g] = canvas(512);
  const rng = mulberry32(37);
  g.fillStyle = grey(236);
  g.fillRect(0, 0, 512, 512);
  speckle(g, 512, rng, 9000, 0.1);
  for (let i = 0; i < 26; i++) {
    const x = 30 + rng() * 452; const y = 30 + rng() * 452; const r = 8 + rng() * 28;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rng() < 0.7 ? 'rgba(90,80,64,0.13)' : 'rgba(255,255,255,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  stains(g, 512, rng, 14, 0.1);
  return c;
}

function blockTexture(): HTMLCanvasElement {
  const [c, g] = canvas(256);
  const rng = mulberry32(41);
  g.fillStyle = grey(232);
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, rng, 4000, 0.18);
  g.fillStyle = grey(165);
  for (let r = 0; r < 4; r++) {
    g.fillRect(0, r * 64, 256, 3);
    for (let i = 0; i < 4; i++) g.fillRect(i * 64 + (r % 2 ? 32 : 0), r * 64, 3, 64);
  }
  return c;
}

function metalTexture(): HTMLCanvasElement {
  // профлист: вертикальные рёбра
  const [c, g] = canvas(256);
  const rng = mulberry32(43);
  for (let x = 0; x < 256; x += 16) {
    const grad = g.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, grey(190));
    grad.addColorStop(0.35, grey(250));
    grad.addColorStop(0.7, grey(222));
    grad.addColorStop(1, grey(178));
    g.fillStyle = grad;
    g.fillRect(x, 0, 16, 256);
  }
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.fillRect(0, 0, 256, 2);
  stains(g, 256, rng, 8, 0.12);
  return c;
}

function roofSheetTexture(): HTMLCanvasElement {
  // шифер / фальцевая кровля: волны вдоль ската и ряды листов
  const [c, g] = canvas(256);
  const rng = mulberry32(47);
  for (let x = 0; x < 256; x += 16) {
    const grad = g.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, grey(184));
    grad.addColorStop(0.45, grey(246));
    grad.addColorStop(1, grey(190));
    g.fillStyle = grad;
    g.fillRect(x, 0, 16, 256);
  }
  for (let y = 0; y < 256; y += 128) {
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 30; i++) {
    g.fillStyle = rng() < 0.7 ? `rgba(60,52,40,${0.12 * rng()})` : `rgba(255,255,255,${0.14 * rng()})`;
    g.fillRect(Math.floor(rng() * 8) * 32, Math.floor(rng() * 2) * 128 + 3, 32, 30 + rng() * 90);
  }
  speckle(g, 256, rng, 2500, 0.14);
  return c;
}

function roofFlatTexture(): HTMLCanvasElement {
  // рулонная кровля: полотнища и заплаты
  const [c, g] = canvas(256);
  const rng = mulberry32(53);
  g.fillStyle = grey(225);
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.12)';
    g.fillRect(rng() * 220, rng() * 220, 14 + rng() * 55, 10 + rng() * 40);
  }
  speckle(g, 256, rng, 5000, 0.22);
  g.fillStyle = 'rgba(0,0,0,0.2)';
  for (let x = 0; x < 256; x += 43) g.fillRect(x, 0, 1.5, 256);
  return c;
}

// ---------------------------------------------------------------- атлас окон и дверей

const S = ATLAS_CELL;

function glass(g: G, x: number, y: number, w: number, h: number, rng: () => number, top = '#5d6e7d', bottom = '#222c35'): void {
  const grad = g.createLinearGradient(x, y, x + w * 0.5, y + h);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(x, y, w, h);
  g.fillStyle = `rgba(255,255,255,${0.05 + rng() * 0.07})`;
  g.beginPath();
  g.moveTo(x + w * 0.15, y);
  g.lineTo(x + w * 0.45, y);
  g.lineTo(x + w * 0.1, y + h);
  g.lineTo(x, y + h);
  g.lineTo(x, y + h * 0.5);
  g.fill();
}

/** Рама с переплётом: cols створок, transom — высота горизонтального импоста (доля) или 0. */
function windowArt(g: G, rng: () => number, frame: string, thick: number, cols: number[], transom: number, curtain: boolean): void {
  g.fillStyle = '#26231f';
  g.fillRect(0, 0, S, S);
  g.fillStyle = frame;
  g.fillRect(8, 8, S - 16, S - 16);
  const inner = S - 16 - thick * 2;
  const total = cols.reduce((a, b) => a + b, 0);
  let x = 8 + thick;
  cols.forEach((share, i) => {
    const w = (inner * share) / total - (i < cols.length - 1 ? thick : 0);
    glass(g, x, 8 + thick, w, inner, rng);
    if (curtain && rng() < 0.6) {
      g.fillStyle = ['rgba(222,214,196,0.5)', 'rgba(190,170,140,0.42)', 'rgba(235,235,230,0.38)'][Math.floor(rng() * 3)];
      const ch = inner * (0.35 + rng() * 0.6);
      g.fillRect(x, 8 + thick, w * (0.4 + rng() * 0.6), ch);
    }
    x += w + thick;
  });
  if (transom > 0) {
    g.fillStyle = frame;
    g.fillRect(8 + thick, 8 + thick + inner * transom, inner, thick * 0.8);
  }
  // тень от откоса сверху
  const sh = g.createLinearGradient(0, 0, 0, S * 0.2);
  sh.addColorStop(0, 'rgba(0,0,0,0.55)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, S, S * 0.2);
}

const PAINTERS: Record<AtlasTile, (g: G, rng: () => number) => void> = {
  oldA: (g, r) => windowArt(g, r, '#6e4d3a', 15, [1, 1], 0.3, true),
  oldB: (g, r) => windowArt(g, r, '#cfc9b8', 13, [1, 1.4], 0.3, true),
  plasticA: (g, r) => windowArt(g, r, '#e6e8e6', 17, [1, 1], 0, true),
  plasticB: (g, r) => windowArt(g, r, '#dfe2e2', 15, [1, 1, 1], 0, true),
  tall: (g, r) => windowArt(g, r, '#d8d2c0', 12, [1, 1], 0.28, false),
  wide: (g, r) => windowArt(g, r, '#e2e4e0', 9, [1, 1, 1, 1], 0.27, false),
  industrial: (g, r) => {
    g.fillStyle = '#3c3d3b';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 6; j++) {
        const broken = r() < 0.07;
        glass(g, 10 + i * 48, 10 + j * 40, 43, 35, r, broken ? '#2a2e2f' : '#728089', broken ? '#16191a' : '#39454c');
      }
    }
  },
  curtain: (g, r) => {
    glass(g, 0, 0, S, S, r, '#b9d0df', '#5c7487');
    g.fillStyle = 'rgba(20,30,40,0.55)';
    g.fillRect(0, S * 0.8, S, S * 0.2);
    g.fillStyle = '#c4ccd2';
    g.fillRect(0, 0, 5, S);
    g.fillRect(S - 5, 0, 5, S);
    g.fillRect(0, 0, S, 6);
    g.fillRect(0, S * 0.8, S, 4);
  },
  ribbon: (g, r) => {
    g.fillStyle = '#4a4f53';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 3; i++) glass(g, 6 + i * 84, 12, 76, S - 24, r, '#6d8190', '#2b363f');
  },
  stair: (g, r) => {
    g.fillStyle = '#b9b5a8';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 7; j++) glass(g, 12 + i * 59, 12 + j * 34, 54, 29, r, '#7e929b', '#43535c');
    }
  },
  balconyDoor: (g, r) => {
    g.fillStyle = '#2b2723';
    g.fillRect(0, 0, S, S);
    g.fillStyle = '#cdc8b8';
    g.fillRect(8, 8, 92, S - 8);
    glass(g, 20, 20, 68, 138, r);
    g.fillStyle = '#cdc8b8';
    g.fillRect(100, 8, 148, 164);
    glass(g, 112, 20, 58, 140, r);
    glass(g, 178, 20, 58, 140, r);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(100, 172, 156, 84);
    g.fillRect(0, 0, S, 20);
  },
  glazing: (g, r) => {
    g.fillStyle = '#d5d6d0';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2; i++) {
      const x = 10 + i * 122;
      glass(g, x, 12, 112, S - 24, r, '#8fa1ac', '#445560');
      if (r() < 0.65) {
        g.fillStyle = 'rgba(220,208,186,0.4)';
        g.fillRect(x + r() * 40, 12, 40 + r() * 60, S - 24);
      }
    }
    g.fillStyle = '#d5d6d0';
    g.fillRect(0, 74, S, 7);
  },
  door: (g) => {
    g.fillStyle = '#2d2b28';
    g.fillRect(0, 0, S, S);
    g.fillStyle = '#5b3b30';
    g.fillRect(14, 14, S - 28, S - 14);
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 5;
    g.strokeRect(34, 38, 74, 190);
    g.strokeRect(148, 38, 74, 190);
    g.fillStyle = '#1c1a18';
    g.fillRect(125, 14, 6, S);
    g.fillStyle = '#c4b99a';
    g.fillRect(108, 128, 10, 26);
  },
  shopfront: (g, r) => {
    g.fillStyle = '#33383d';
    g.fillRect(0, 0, S, S);
    glass(g, 7, 30, 117, 196, r, '#8aa0ad', '#33434e');
    glass(g, 132, 30, 117, 196, r, '#8aa0ad', '#33434e');
    g.fillStyle = 'rgba(255,224,170,0.14)';
    g.fillRect(7, 120, 242, 106);
  },
  gate: (g, r) => {
    g.fillStyle = '#8b9092';
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 21) {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(0, y, S, 3);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(0, y + 3, S, 3);
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(125, 0, 6, S);
    stains(g, S, r, 10, 0.3);
  },
  railing: (g) => {
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#3a3532';
    g.fillRect(0, 0, S, 22);
    g.fillRect(0, S - 30, S, 18);
    for (let x = 8; x < S; x += 32) g.fillRect(x, 0, 9, S);
  },
};

function atlasTexture(): HTMLCanvasElement {
  const [c, g] = canvas(ATLAS_SIZE);
  ATLAS_TILES.forEach((name, i) => {
    g.save();
    g.translate((i % 4) * ATLAS_CELL, Math.floor(i / 4) * ATLAS_CELL);
    g.beginPath();
    g.rect(0, 0, ATLAS_CELL, ATLAS_CELL);
    g.clip();
    PAINTERS[name](g, mulberry32(100 + i));
    g.restore();
  });
  return c;
}

export interface FacadeMaterials {
  get: (k: MaterialKey) => THREE.Material;
  dispose: () => void;
}

export function createFacadeMaterials(anisotropy: number): FacadeMaterials {
  const textures: THREE.Texture[] = [];
  const texture = (source: HTMLCanvasElement, repeat: boolean): THREE.Texture => {
    const t = new THREE.CanvasTexture(source);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
    textures.push(t);
    return t;
  };
  const lambert = (map: THREE.Texture | null, extra: THREE.MeshLambertMaterialParameters = {}): THREE.Material =>
    new THREE.MeshLambertMaterial({ vertexColors: true, map, ...extra });

  const ground = (name: keyof typeof SURFACE_TEXTURES, layer: number): THREE.Material =>
    lambert(texture(SURFACE_TEXTURES[name](), true), { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer });

  const factories: Record<MaterialKey, () => THREE.Material> = {
    brick: () => lambert(texture(brickTexture(), true)),
    panel: () => lambert(texture(panelTexture(), true)),
    plaster: () => lambert(texture(plasterTexture(), true)),
    block: () => lambert(texture(blockTexture(), true)),
    metal: () => lambert(texture(metalTexture(), true)),
    roofSheet: () => lambert(texture(roofSheetTexture(), true), { side: THREE.DoubleSide }),
    roofFlat: () => lambert(texture(roofFlatTexture(), true)),
    // окна чуть «светятся», чтобы теневые фасады не превращались в чёрные пятна
    atlas: () => {
      const t = texture(atlasTexture(), false);
      return lambert(t, { alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0x161a1e });
    },
    solid: () => lambert(null, { side: THREE.DoubleSide }),
    shadow: () => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    // плоские слои различаются смещением полигонов, чтобы не мерцать вдали
    soil: () => ground('soil', 1),
    wheat: () => ground('wheat', 1),
    plowed: () => ground('plowed', 1),
    beds: () => ground('beds', 1),
    grass: () => ground('grass', 1),
    meadow: () => ground('meadow', 1),
    sand: () => ground('sand', 1.5),
    gravel: () => ground('gravel', 2),
    asphalt: () => ground('asphalt', 2.5),
    tile: () => ground('tile', 2.5),
    cobble: () => ground('cobble', 2.5),
    // разметка всегда поверх фактурных покрытий
    paint: () => lambert(null, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    // разметка на дороге (зебра, стоп-линии, знаки на «лежачем»): смещение сильнее, чем у покрытий дорог, поэтому не мигает при вращении камеры
    decal: () => lambert(null, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 }),
    rust: () => lambert(texture(SURFACE_TEXTURES.rust(), true), { side: THREE.DoubleSide }),
    concrete: () => lambert(texture(SURFACE_TEXTURES.concrete(), true), { side: THREE.DoubleSide }),
    chainlink: () => lambert(texture(SURFACE_TEXTURES.chainlink(), true), { alphaTest: 0.3, side: THREE.DoubleSide }),
    water: () => {
      const normal = waterNormalTexture();
      normal.anisotropy = anisotropy;
      textures.push(normal);
      const wm = new THREE.MeshPhongMaterial({
        vertexColors: true, normalMap: normal, normalScale: new THREE.Vector2(0.55, 0.55), shininess: 70, specular: 0x8a9aa6,
        emissive: 0x0c151a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2.2, polygonOffsetUnits: -2.2,
      });
      markIce(wm);
      return wm;
    },
  };
  const cache = new Map<MaterialKey, THREE.Material>();
  return {
    get: (k) => {
      let m = cache.get(k);
      if (!m) { m = factories[k](); cache.set(k, m); }
      return m;
    },
    dispose: () => {
      for (const m of cache.values()) m.dispose();
      for (const t of textures) t.dispose();
      cache.clear();
    },
  };
}
