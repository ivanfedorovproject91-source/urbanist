/** Надписи на объектах: текст рисуется на canvas и накладывается на плоскость. */
import * as THREE from 'three';
import type { SignSpec } from './features/kit';
import { ANIM, CLOCK, NIGHT } from './Atmosphere';

/** Круговой светодиодный экран: надпись бежит по кольцу, ночью ярче. */
function ringScreen(s: SignSpec): { mesh: THREE.Mesh; material: THREE.ShaderMaterial; geometry: THREE.BufferGeometry } {
  const { r, h } = s.ring!;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = s.lightColor || '#1b3fc4'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 170px Arial, sans-serif';
  g.fillText(s.text, 512, 136, 940);
  g.fillStyle = 'rgba(0,0,0,0.28)'; // точки светодиодов
  for (let x = 0; x < 1024; x += 8) g.fillRect(x, 0, 2, 256);
  for (let y = 0; y < 256; y += 8) g.fillRect(0, y, 1024, 2);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
  // бегущая строка тоже попадает в туман и дымку атмосферы, как и всё остальное
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, uNight: NIGHT, uTime: CLOCK },
    vertexShader: 'varying vec2 vU;\n#include <fog_pars_vertex>\nvoid main(){ vU = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform sampler2D map; uniform float uNight; uniform float uTime; varying vec2 vU;
      #include <fog_pars_fragment>
      void main(){ vec4 t = texture2D(map, vec2(vU.x * 2.0 - uTime * 0.12, vU.y)); gl_FragColor = vec4(t.rgb * (0.55 + 0.75 * uNight), 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const geometry = new THREE.CylinderGeometry(r, r, h, 40, 1, true).rotateX(Math.PI / 2).translate(s.pos[0], s.pos[1], s.pos[2]);
  const mesh = new THREE.Mesh(geometry, material);
  ANIM.active.add(material);
  return { mesh, material, geometry };
}

/** Ночное свечение: прибавляется поверх обычной вывески и растёт с темнотой. */
function glowMaterial(s: SignSpec, anisotropy: number): THREE.ShaderMaterial {
  let c: HTMLCanvasElement;
  if (s.light === 'backlight') c = signCanvas(s.lightColor ? { ...s, bg: s.lightColor } : s);
  else {
    const neon = s.light === 'neon';
    const color = s.lightColor || (isLight(s.color) ? s.color : neon ? '#ff4fd8' : '#fff1c4');
    // без двойной засветки: тень даёт ореол, а сами буквы остаются насыщенными
    const src = signCanvas({ ...s, bg: null, color });
    c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d')!;
    g.shadowColor = color; g.shadowBlur = neon ? 22 : 10;
    g.drawImage(src, 0, 0); g.shadowBlur = 0; g.drawImage(src, 0, 0);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  // ночное свечение гаснет в тумане так же, как и всё, что в тумане
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, blending: s.light === 'backlight' ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, uNight: NIGHT },
    vertexShader: 'varying vec2 vU;\n#include <fog_pars_vertex>\nvoid main(){ vU = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform sampler2D map; uniform float uNight; varying vec2 vU;
      #ifdef USE_FOG
        uniform float fogDensity; varying float vFogDepth;
      #endif
      void main(){ vec4 t = texture2D(map, vU);
        float fogK = 1.0;
        #ifdef USE_FOG
          fogK = exp( - fogDensity * vFogDepth );
        #endif
        gl_FragColor = ${s.light === 'backlight' ? 'vec4(t.rgb * t.a * uNight * fogK, 1.0)' : 'vec4(t.rgb, t.a * uNight * fogK)'};
        #include <colorspace_fragment>
      }`,
  });
}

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
  const cache = new Map<string, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial>();
  const geometries: THREE.BufferGeometry[] = [];
  const glows: THREE.ShaderMaterial[] = [];
  const images = new Map<string, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial>();
  let dim = false;
  // dim: освещаемый материал, ночью надпись темнеет вместе со стеной
  const add = (m: THREE.Mesh): void => {
    const b = m.material;
    m.userData.src = b;
    if (dim && b instanceof THREE.MeshBasicMaterial) m.material = new THREE.MeshLambertMaterial({ map: b.map, color: b.color, transparent: b.transparent, alphaTest: b.alphaTest, depthWrite: b.depthWrite, side: b.side, polygonOffset: b.polygonOffset, polygonOffsetFactor: b.polygonOffsetFactor, polygonOffsetUnits: b.polygonOffsetUnits });
    meshes.push(m);
  };
  for (const sign of signs) {
    dim = !!sign.dim;
    if (sign.ring) {
      const screen = ringScreen(sign);
      glows.push(screen.material); geometries.push(screen.geometry); add(screen.mesh);
      continue;
    }
    
    if (sign.image) { // рекламный щит: картинка по размеру щита
      const fit = sign.fit ?? [1, 0, 0];
      const url = sign.image === 'donate' ? `${import.meta.env.BASE_URL}ad-donate.jpg` : sign.image;
      const aspect = Math.max(0.2, Math.min(5, sign.w / sign.h));
      const mkey = `${url.length}:${url.slice(-30)}|${fit.join(',')}|${aspect.toFixed(2)}|${sign.cover ? 'c' : 'f'}`;
      let mat = images.get(mkey) as THREE.MeshBasicMaterial | undefined;
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color: sign.image === 'white' ? 0xf4f4f4 : 0xffffff, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
        if (sign.image === 'donate') {
          new THREE.TextureLoader().load(url, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = anisotropy; mat!.map = tex; mat!.needsUpdate = true; ANIM.on = true; });
        } else if (sign.image !== 'white') {
          // картинка игрока: рисуем на холсте 16:9 с выбранным масштабом и сдвигом
          // холст повторяет пропорции плоскости, поэтому картинка не растягивается: вертикальный баннер — вертикальный холст
          const cw = aspect >= 1 ? 1024 : Math.max(256, Math.round(1024 * aspect)); const ch = aspect >= 1 ? Math.max(256, Math.round(1024 / aspect)) : 1024;
          const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
          const g = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv);
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = anisotropy;
          if (g) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, cw, ch); }
          const im = new Image();
          im.onload = () => {
            if (!g) return;
            const base = sign.cover ? Math.max(cw / im.width, ch / im.height) : Math.min(cw / im.width, ch / im.height);
            const sc = base * fit[0]; const w = im.width * sc; const h = im.height * sc;
            g.fillStyle = '#ffffff'; g.fillRect(0, 0, cw, ch);
            g.drawImage(im, (cw - w) / 2 + fit[1] * (cw / 2), (ch - h) / 2 - fit[2] * (ch / 2), w, h);
            tex.needsUpdate = true; mat!.map = tex; mat!.needsUpdate = true; for (const m of meshes) { const l = m.material; if (l instanceof THREE.MeshLambertMaterial && m.userData.src === mat) { l.map = tex; l.needsUpdate = true; } } ANIM.on = true;
          };
          im.src = url;
        }
        images.set(mkey, mat);
      }
      const g = new THREE.PlaneGeometry(sign.w, sign.h).rotateX(Math.PI / 2).rotateZ(sign.angle).translate(sign.pos[0], sign.pos[1], sign.pos[2]);
      geometries.push(g); add(new THREE.Mesh(g, mat));
      continue;
    }
    const s = sign;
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
    add(new THREE.Mesh(geometry, material));
    if (s.light) {
      const glow = glowMaterial(s, anisotropy);
      const front = geometry.clone().translate(Math.sin(s.angle) * 0.02, -Math.cos(s.angle) * 0.02, 0);
      glows.push(glow);
      geometries.push(front);
      add(new THREE.Mesh(front, glow));
    }
  }
  return {
    meshes,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of images.values()) { m.map?.dispose(); m.dispose(); }
      for (const m of glows) { ANIM.active.delete(m); (m.uniforms.map.value as THREE.Texture).dispose(); m.dispose(); }
      for (const m of cache.values()) { m.map?.dispose(); m.dispose(); }
    },
  };
}
