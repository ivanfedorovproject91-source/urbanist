/** Госномера (белая табличка с регионом и флагом) спереди и сзади «Жигулей». */
import * as THREE from 'three';

const DEFAULT = 'А000АА78';
const LATIN: Record<string, string> = { A: 'А', B: 'В', E: 'Е', K: 'К', M: 'М', H: 'Н', O: 'О', P: 'Р', C: 'С', T: 'Т', Y: 'У', X: 'Х' };

/** «а 123 вс 777» → буквы, цифры и регион; непонятная запись заменяется образцом. */
export function parsePlate(text: string): { first: string; num: string; last: string; region: string } {
  const clean = text.toUpperCase().replace(/[^0-9A-ZА-ЯЁ]/g, '').replace(/[A-Z]/g, (c) => LATIN[c] ?? c);
  const re = /^([А-ЯЁ])(\d{3})([А-ЯЁ]{2})(\d{2,3})$/;
  const [, first, num, last, region] = re.exec(clean) ?? re.exec(DEFAULT)!;
  return { first, num, last, region };
}

function draw(text: string): THREE.Texture {
  const { first, num, last, region } = parsePlate(text);
  const c = document.createElement('canvas');
  c.width = 520; c.height = 112;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 520, 112);
  g.strokeStyle = g.fillStyle = '#111';
  g.lineWidth = 6; g.strokeRect(5, 5, 510, 102);
  g.beginPath(); g.moveTo(380, 5); g.lineTo(380, 107); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const put = (s: string, x: number, y: number, size: number, w: number): void => { g.font = `bold ${size}px Arial, sans-serif`; g.fillText(s, x, y, w); };
  put(first, 26, 90, 76, 54); put(num, 88, 90, 98, 164); put(last, 262, 90, 76, 108);
  g.textAlign = 'center';
  put(region, 447, 66, 64, 120);
  put('RUS', 423, 96, 28, 56);
  ['#fff', '#1c57a7', '#d52b1e'].forEach((color, i) => { g.fillStyle = color; g.fillRect(458, 76 + i * 7, 36, 7); });
  g.lineWidth = 1; g.strokeRect(458, 76, 36, 21);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const geometry = new THREE.PlaneGeometry(0.52, 0.112).rotateX(Math.PI / 2);
const materials = new Map<string, THREE.MeshLambertMaterial>();

/** Две таблички в метрах от центра машины; нос модели смотрит в -x. */
export function plates(text: string): THREE.Mesh[] {
  if (typeof document === 'undefined') return [];
  let material = materials.get(text);
  if (!material) materials.set(text, (material = new THREE.MeshLambertMaterial({ map: draw(text) })));
  return [[-2.056, 0.405, -Math.PI / 2], [2.004, 0.585, Math.PI / 2]].map(([x, z, turn]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, 0, z);
    mesh.rotation.z = turn;
    mesh.userData.plate = true;
    return mesh;
  });
}
