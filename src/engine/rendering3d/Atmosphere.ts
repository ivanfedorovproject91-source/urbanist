/** Время суток и погода: небо, солнце, луна, звёзды, облака, туман, дождь, ночные окна. Не входит в сохранения. */
import { street } from '@/modules/traffic/shared';
import * as THREE from 'three';

export type Weather = 'clear' | 'cloudy' | 'fog' | 'rain';
export type Season = 'summer' | 'autumn' | 'winter' | 'spring';
const SEASON = { value: 0 }; const SNOW = { value: 0 };
const SEASON_IDX: Record<Season, number> = { summer: 0, autumn: 1, winter: 2, spring: 3 };
export interface AtmoSettings { on: boolean; hour: number; auto: boolean; weather: Weather; lite: boolean; autoWeather: boolean; speed: number; season: Season; carLights: boolean }
const KEY = 'urbanist.atmosphere.v2';
const DEFAULTS: AtmoSettings = { on: false, hour: 19, auto: false, weather: 'clear', autoWeather: false, speed: 0.04, season: 'summer', carLights: true, lite: typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches };
export const NIGHT = { value: 0 }; export const LIT = { value: 0 }; export const TIME = { value: 0 }; export const CLOCK = { value: 0 };
export const ANIM = { on: false, active: new Set<object>() }; const WET = { value: 0 };
const KC = new Map<number, THREE.Color>();
const K = (h: number): THREE.Color => { let c = KC.get(h); if (!c) { c = new THREE.Color(h); KC.set(h, c); } return c; };
const LIT_KEYS: Array<[number, number]> = [[0, 0.2], [1, 0.14], [2, 0.09], [3, 0.06], [4, 0.05], [5, 0.08], [6, 0.28], [7, 0.34], [8, 0.1], [9, 0], [16, 0], [17, 0.1], [18, 0.32], [19, 0.55], [20, 0.68], [21, 0.72], [22, 0.66], [23, 0.46], [24, 0.2]];
const litAt = (h: number): number => { for (let i = 1; i < LIT_KEYS.length; i++) { const [h1, v1] = LIT_KEYS[i]; if (h <= h1) { const [h0, v0] = LIT_KEYS[i - 1]; return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0); } } return 0.2; };
const winterMats = new Set<THREE.Material>();
/** Материалы, которые видны только зимой (сугробы). */
export function registerWinter(m: THREE.Material): void { m.visible = false; winterMats.add(m); }
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };


const RAINA = { value: 0 }; const AIR = { value: 1 }; const PX = { value: 800 };
/** Свет фонарей: мягкие ореолы (как блик на объективе) и световые пятна на земле. Видны только ночью. */
class GlowLayer {
  readonly group = new THREE.Group();
  garland = false; // есть гирлянды: ночью кадр нужно перерисовывать
  private halos: THREE.Points | null = null; private pools: THREE.InstancedMesh | null = null;
  private haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexColors: true,
    uniforms: { uNight: NIGHT, uPx: PX, uAir: AIR, uTime: TIME },
    vertexShader: `attribute float size; varying vec3 vC; varying float vF; uniform float uPx; uniform float uAir; uniform float uTime;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0);
        float hh = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453); float k;
        if (hh < 0.05) k = step(0.45, fract(sin(floor(uTime * 7.0 + hh * 400.0) * 91.7) * 437.5));
        else if (hh > 0.985) k = 0.0; else k = 0.8 + 0.2 * fract(hh * 37.0);
        if (size < 1.2) k = 0.55 + 0.45 * sin(uTime * 3.0 + hh * 40.0);
        vF = k; gl_PointSize = clamp(size * uAir * uPx / d, 0.0, 260.0); vC = color; mv.z += 0.45; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vF; uniform float uNight;
      void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q); if (r > 1.0) discard;
        float fade = 1.0 - smoothstep(0.35, 1.0, r); fade *= fade;
        float core = exp(-r * r * 110.0); float glow = exp(-r * r * 7.0); float halo = exp(-r * 2.6) * 0.22;
        vec3 c = (vC * (glow * 1.3 + halo) + vec3(1.0, 0.97, 0.9) * core * 1.5) * fade;
        gl_FragColor = vec4(c * uNight * vF, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  private poolMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { uNight: NIGHT, uWet: WET },
    vertexShader: `varying vec2 vU; varying vec3 vC; varying float vK;
      void main(){ vU = position.xy * 2.0; vC = instanceColor; vec2 lp = instanceMatrix[3].xy;
        float hh = fract(sin(dot(lp, vec2(12.9898, 78.233))) * 43758.5453); vK = hh < 0.05 ? 0.55 : hh > 0.985 ? 0.0 : 0.8 + 0.2 * fract(hh * 37.0);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vC; varying float vK; uniform float uNight; uniform float uWet;
      void main(){ float r = length(vU); if (r > 1.0) discard; float f = exp(-r * r * 4.0) * (1.0 - smoothstep(0.55, 1.0, r));
        gl_FragColor = vec4(vC * f * vK * (0.75 + 0.35 * uWet) * uNight, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  setRange(h: number, lite: boolean): void { if (this.pools) this.pools.visible = h < (lite ? 160 : 450); if (this.halos) this.halos.visible = h < 1500; }
  set(lights: Array<{ x: number; y: number; z: number; color: number; r: number }>): void {
    for (const o of [this.halos, this.pools]) if (o) { this.group.remove(o); o.geometry.dispose(); }
    this.halos = null; this.pools = null;
    street.lamps = lights;
    const list = lights.slice(0, 4000); const n = list.length; this.garland = list.some((l) => l.r < 1); if (n === 0) return;
    const pos = new Float32Array(n * 3); const col = new Float32Array(n * 3); const size = new Float32Array(n);
    const pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.poolMat, n);
    const m = new THREE.Matrix4(); const c = new THREE.Color();
    list.forEach((l, i) => {
      const big = l.r > 18;
      c.set(l.color); const dim = (l as { k?: number }).k ?? 1; const k = (big ? 0.5 : 1) * dim;
      const ex = l as { air?: boolean; halo?: boolean; pool?: boolean; pz?: number };
      pos.set([l.x, l.y, l.z], i * 3); col.set([c.r * k, c.g * k, c.b * k], i * 3); size[i] = ex.halo === false ? 0 : l.r < 1 ? 1.1 : big ? 1.8 : Math.min(5.5, Math.max(1.3, l.r * 0.3));
      const k2 = ex.air || ex.pool === false ? 0 : big ? 2.0 : 2.6;
      m.makeScale(l.r * k2, l.r * k2, 1).setPosition(l.x, l.y, ex.pz ?? 0.09); pm.setMatrixAt(i, m); pm.setColorAt(i, c.clone().multiplyScalar(big ? 0.1 : (c.r + c.g + c.b) / 3 > 0.88 ? 0.4 : dim));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.halos = new THREE.Points(g, this.haloMat); this.halos.frustumCulled = false; this.halos.renderOrder = 50;
    pm.frustumCulled = false; pm.renderOrder = 40; this.pools = pm;
    this.group.add(this.halos, pm);
  }
}

/** Окна ночью: светятся только тёмные стёкла, у каждого окна своя случайная «жизнь». */
let patched = false;
export function installNightShader(): void {
  if (patched) return;
  patched = true;
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(/1\.0 - exp\(\s*-\s*fogDensity \* fogDensity \* vFogDepth \* vFogDepth\s*\)/, '1.0 - exp( - fogDensity * vFogDepth )');
  const proto = THREE.MeshLambertMaterial.prototype;
  proto.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms): void => nightPatch(shader, false);
}

/** Сезонный шейдер листвы деревьев: осенние цвета, облетевшие кроны, голые ветки зимой с снегом, хвойные остаются зелёными. */
export function leafSeasonPatch(shader: THREE.WebGLProgramParametersWithUniforms, cls: number): void {
  shader.uniforms.uSeason = SEASON; shader.uniforms.uCls = { value: cls };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vNW; varying vec3 vOrg;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 nwp = vec4(transformed, 1.0);
    vec3 org = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
    nwp = instanceMatrix * nwp;
    org = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
    #endif
    vNW = (modelMatrix * nwp).xyz; vOrg = org;`);
  if (!shader.vertexShader.includes('vOrg = org')) return;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
    varying vec3 vNW; varying vec3 vOrg; uniform float uSeason; uniform float uCls;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float h31(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a; vec2 ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
    float twig(vec2 p, float s0){
      float s = s0 - 0.5; float bend = 0.22 * s;
      float d = seg(p, vec2(0.5, 0.02), vec2(0.5 + bend * 0.5, 0.5)) * 0.5;
      d = min(d, seg(p, vec2(0.5 + bend * 0.5, 0.5), vec2(0.5 + bend, 0.98)) * 0.6);
      for (int i = 0; i < 5; i++) {
        float y = 0.12 + 0.17 * float(i); float x = 0.5 + bend * y * y; float sd = (i % 2 == 0) ? 1.0 : -1.0;
        float L = 0.38 - 0.04 * float(i);
        vec2 b0 = vec2(x, y); vec2 e1 = vec2(x + sd * L, y + 0.24); vec2 b1 = vec2(x, y + 0.05); vec2 e2 = vec2(x - sd * L * 0.75, y + 0.3);
        d = min(d, seg(p, b0, e1) * 0.8); d = min(d, seg(p, b1, e2) * 0.85);
        d = min(d, seg(p, mix(b0, e1, 0.55), mix(b0, e1, 0.55) + vec2(sd * 0.12, 0.16)));
        d = min(d, seg(p, mix(b0, e1, 0.8), mix(b0, e1, 0.8) + vec2(-sd * 0.05, 0.18)));
        d = min(d, seg(p, mix(b1, e2, 0.6), mix(b1, e2, 0.6) + vec2(-sd * 0.1, 0.14)));
      }
      return d;
    }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    if (uSeason > 0.5) {
      float sl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); bool conifer = uCls > 0.5 && uCls < 1.5; bool bush = uCls > 1.5;
      float th = h21(floor(vOrg.xy * 0.37)); float fv = h31(floor(vNW * 2.2));
      vec3 sn = normalize(cross(dFdx(vNW), dFdy(vNW)));
      if (uSeason < 1.5) {
        if (!conifer) {
          if (th > 0.8 && th < 0.9 && fv > 0.5) discard;
          if (th < 0.8) {
            vec3 a = th < 0.25 ? vec3(0.96, 0.76, 0.14) : th < 0.45 ? vec3(0.92, 0.46, 0.1) : th < 0.6 ? vec3(0.68, 0.2, 0.1) : vec3(0.62, 0.56, 0.14);
            diffuseColor.rgb = mix(a, vec3(0.78, 0.58, 0.12), fv * 0.6) * clamp(sl * 2.2 + 0.25, 0.3, 1.1);
          }
        }
      } else if (uSeason < 2.5) {
        if (conifer) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.99), smoothstep(-0.15, 0.45, sn.z) * 0.92);
        else if (bush || th < 0.7) {
          vec2 lp = fract(vMapUv * 2.0);
          float d = twig(lp, h21(floor(vNW.xy * 1.3) + th));
          if (bush) d = min(d, twig(vec2(lp.y, lp.x), h21(floor(vNW.xy * 1.7) + 4.1)));
          if (d > (bush ? 0.024 : 0.017) + length(fwidth(lp)) * 0.7) discard;
          diffuseColor.a = 1.0;
          diffuseColor.rgb = mix(vec3(0.17, 0.12, 0.09), vec3(0.93, 0.95, 0.98), smoothstep(-0.55, 0.35, sn.z) * 0.92);
        }
        else diffuseColor.rgb = mix(vec3(0.46, 0.34, 0.17) * (sl * 1.6 + 0.5), vec3(0.93, 0.95, 0.98), smoothstep(0.0, 0.5, sn.z) * 0.8);
      } else if (!conifer) {
        if (th > 0.78 && !bush) {
          vec2 lp = fract(vMapUv * 2.0); float d = twig(lp, h21(floor(vNW.xy * 1.3) + th));
          if (d > 0.017 + length(fwidth(lp)) * 0.7) discard;
          diffuseColor.a = 1.0; diffuseColor.rgb = vec3(0.2, 0.14, 0.1);
          if (h21(floor(lp * 16.0) + th) > 0.94) diffuseColor.rgb = vec3(0.5, 0.65, 0.2);
        } else diffuseColor.rgb = diffuseColor.rgb * vec3(1.15, 1.25, 0.7);
      }
    }`);
}
export const LEAFCLS = { value: 0 };
const OFF = { value: 0 };
export const nightReady = (): boolean => patched;
export function nightPatch(shader: THREE.WebGLProgramParametersWithUniforms, noGlow: boolean, road = false): void {
  {
    shader.uniforms.uSeason = SEASON; shader.uniforms.uRoad = { value: road ? 1 : 0 };
    shader.uniforms.uNight = noGlow ? OFF : NIGHT; shader.uniforms.uLit = LIT; shader.uniforms.uTime = TIME; shader.uniforms.uWet = WET;
    shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vNW; varying vec3 vOrg;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 org = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      org = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      #endif
      vOrg = org;
      vec4 nwp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      nwp = instanceMatrix * nwp;
      #endif
      vNW = (modelMatrix * nwp).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vNW; varying vec3 vOrg; uniform float uSeason; uniform float uRoad; uniform float uNight; uniform float uLit; uniform float uTime; uniform float uWet;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uSeason > 0.5) {
        float sl = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        bool leaf = false;
        bool conifer = sl < 0.17;
        vec3 sn = normalize(cross(dFdx(vNW), dFdy(vNW)));
        float th = h21(floor(vOrg.xy * 0.37));
        if (leaf) {
          if (uSeason < 1.5) {
            if (!conifer && th < 0.82) {
              vec3 pal = th < 0.28 ? vec3(0.96, 0.76, 0.14) : th < 0.5 ? vec3(0.92, 0.46, 0.1) : th < 0.66 ? vec3(0.66, 0.2, 0.1) : vec3(0.62, 0.55, 0.14);
              diffuseColor.rgb = pal * clamp(sl * 2.2 + 0.25, 0.3, 1.1);
            }
          } else if (uSeason < 2.5) {
            if (!conifer) discard;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.96), clamp(sn.z * 0.8 + 0.2, 0.0, 1.0) * 0.75);
          } else if (!conifer) {
            vec3 sp = diffuseColor.rgb * vec3(1.15, 1.25, 0.7);
            diffuseColor.rgb = th > 0.86 ? vec3(0.97, 0.8, 0.86) * (sl * 2.0 + 0.5) : sp;
          }
        }
        if (uSeason > 1.5 && uSeason < 2.5) {
          bool grn = diffuseColor.g > diffuseColor.r * 1.2 && diffuseColor.g > diffuseColor.b * 1.3;
          if (grn) diffuseColor.rgb = mix(vec3(0.43, 0.39, 0.28) * (sl * 1.6 + 0.35), vec3(0.88, 0.92, 0.96), 0.35);
          bool wd = diffuseColor.r > diffuseColor.b * 1.25 && sl < 0.3;
          if (wd) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), smoothstep(-0.2, 0.4, sn.z) * 0.9);
          float mxv = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float mnv = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          bool road = sl < 0.26 && (mxv - mnv) < 0.07; float up = smoothstep(0.35, 0.8, sn.z);
          bool ice = diffuseColor.b > diffuseColor.r * 1.2 && diffuseColor.g > diffuseColor.r * 1.05 && sl < 0.4 && sn.z > 0.97;
          diffuseColor.rgb = uRoad > 0.5 ? mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.72), up * 0.05) : ice ? mix(diffuseColor.rgb, vec3(0.74, 0.84, 0.92) * (0.85 + 0.3 * h21(floor(vNW.xy * 0.5))), 0.9) : road ? mix(diffuseColor.rgb * 0.95, vec3(0.5, 0.54, 0.6), up * 0.1) : (vNW.z < 0.7 ? mix(diffuseColor.rgb * 0.92, vec3(0.45, 0.49, 0.55), up * 0.12) : mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), up * 0.8));
        }
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#if defined(USE_MAP) && defined(USE_COLOR)
      if (abs(vMapUv.x - 9999.0) < 0.5) { diffuseColor.rgb = vColor.rgb; totalEmissiveRadiance += vColor.rgb * uNight * 2.2; }
      if (abs(vMapUv.x - 8888.0) < 0.5) { diffuseColor.rgb = vColor.rgb; totalEmissiveRadiance += vColor.rgb * uNight * 0.42; }
      if (abs(vMapUv.x - 7777.0) < 0.5) totalEmissiveRadiance += vColor.rgb * uNight * 1.7; // светодиодные ленты
      if (uNight > 0.02 && vMapUv.x >= 0.0 && vMapUv.x <= 1.0 && vMapUv.y >= 0.0 && vMapUv.y <= 1.0) {
        vec2 ac = floor(vMapUv * 4.0); float ai = ac.x + (3.0 - ac.y) * 4.0;
        bool dead = abs(vColor.r - 0.502) < 0.003 && abs(vColor.g - 0.502) < 0.003 && abs(vColor.b - 0.498) < 0.003;
        bool wnd = ai < 12.0 && ai != 9.0 && !dead;
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        if (wnd && lum < 0.30 && diffuseColor.b > diffuseColor.r * 1.04) {
          vec3 nn = normalize(cross(dFdx(vNW), dFdy(vNW)));
          if (abs(nn.z) < 0.5) {
            float u = abs(nn.x) > abs(nn.y) ? vNW.y : vNW.x;
            vec2 cell = vec2(floor(u / 3.0), floor(vNW.z / 3.0)) + floor(vNW.xy * 0.02);
            float h = h21(cell); float k = h21(cell + 7.3);
            float on = smoothstep(h - 0.03, h + 0.03, uLit);
            vec3 warm = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.82, 0.52), k);
            vec3 tv = vec3(0.45, 0.62, 1.0) * (0.75 + 0.25 * sin(uTime * (2.0 + k * 3.0) + h * 40.0));
            vec3 glow = k > 0.86 ? tv : warm;
            float gt = h21(cell + 3.7) * 0.8; float gate = smoothstep(gt, gt + 0.12, uNight);
            bool sky = vNW.z > 60.0 && diffuseColor.b > diffuseColor.r * 1.6; // небоскрёбы: холодный спокойный свет
            if (sky) glow = mix(vec3(0.35, 0.8, 0.85), vec3(0.75, 0.88, 1.0), k);
            totalEmissiveRadiance += glow * on * gate * (sky ? 0.45 + 0.35 * k : 0.8 + 0.6 * k);
          }
        }
      }
#endif`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.78, 0.84, 0.92), uWet * 0.5);`);
  }
}

const SKY_VS = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }';
const SKY_FS = `varying vec3 vD; uniform vec3 uSun, uMoon, uTop, uHor, uSunCol; uniform vec3 uFogCol; uniform float uFogH; uniform float uStars, uTime, uCloud, uDay, uLite;
float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = fract(sin(dot(i, vec2(127.1,311.7)))*43758.5), b = fract(sin(dot(i+vec2(1,0), vec2(127.1,311.7)))*43758.5);
  float c = fract(sin(dot(i+vec2(0,1), vec2(127.1,311.7)))*43758.5), d = fract(sin(dot(i+vec2(1,1), vec2(127.1,311.7)))*43758.5);
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++){ if (i == 2 && uLite > 0.5) break; s += a*n2(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vD); float h = d.z;
  vec3 col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  float sd = max(dot(d, uSun), 0.0);
  col += uSunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 220.0) * 1.6) * (0.3 + 0.7 * uDay + 0.7);
  float md = max(dot(d, uMoon), 0.0);
  col += vec3(0.55, 0.62, 0.8) * pow(md, 40.0) * 0.18 * (1.0 - uDay) + vec3(0.95, 0.96, 1.0) * smoothstep(0.9993, 0.9996, md) * (1.0 - uDay);
  vec3 q = floor(d * 260.0); float s = h3(q);
  float sp = length(fwidth(vD / length(vD)));
  float dot1 = 1.0 - smoothstep(0.6 * sp, 1.5 * sp, length(d - normalize(q + 0.5)));
  col += vec3(1.0) * step(0.996, s) * dot1 * (0.8 + 0.2 * sin(uTime * 0.7 + s * 90.0)) * uStars * smoothstep(0.02, 0.25, h);
  if (h > 0.0 && uCloud > 0.01) {
    vec2 uv = d.xy / (h + 0.25) * 1.3 + vec2(uTime * 0.006, uTime * 0.0015);
    float c = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.25, fbm(uv * 2.2)) * smoothstep(0.0, 0.18, h);
    vec3 cc = mix(uHor * 0.85 + 0.12, uSunCol * 0.6 + 0.4, uDay * 0.5) * mix(0.35, 1.0, uDay);
    col = mix(col, cc * mix(1.0, 0.55, uCloud), c * (0.55 + 0.4 * uCloud));
  }
  col = mix(uFogCol, col, smoothstep(0.0, uFogH, h));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;


/** Снегопад: хлопья привязаны к миру (не к камере), падают и покачиваются, ближние крупнее. */
function makeSnow(): THREE.Points {
  const n = 12000; const pos = new Float32Array(n * 3); const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([Math.random(), Math.random(), Math.random()], i * 3); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(100, 100, 80) }, uTime: TIME, uPx: PX, uA: RAINA },
    vertexShader: `attribute float seed; uniform vec3 uCam; uniform vec3 uBox; uniform float uTime; uniform float uPx; uniform float uA; varying float vA;
      void main(){
        vec3 q = position * uBox; q.z -= uTime * (0.9 + seed * 0.9);
        q.x += sin(uTime * 0.6 + seed * 40.0) * 0.9; q.y += cos(uTime * 0.5 + seed * 31.0) * 0.9;
        vec3 rel = mod(q - uCam + uBox * 0.5, uBox) - uBox * 0.5; vec3 w = uCam + rel;
        vec4 mv = viewMatrix * vec4(w, 1.0); float d = max(-mv.z, 1.0);
        gl_PointSize = clamp((0.05 + 0.1 * seed) * uPx / d, 1.6, 18.0);
        vA = uA * (0.45 + 0.55 * seed) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, length(rel.xy)));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA;
      void main(){ vec2 c = gl_PointCoord * 2.0 - 1.0; float r = length(c); if (r > 1.0) discard;
        gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), vA * (1.0 - r * r));
        #include <colorspace_fragment>
      }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; return p;
}
const iceMats = new Set<THREE.MeshPhongMaterial>();
/** Вода зимой становится льдом: гладкая светлая поверхность вместо волн. */
export function markIce(m: THREE.MeshPhongMaterial): void {
  iceMats.add(m);
  m.customProgramCacheKey = () => (nightReady() ? 'ice-s' : 'ice-0');
  m.onBeforeCompile = (sh) => {
    if (!nightReady()) return;
    sh.uniforms.uSeason = SEASON;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSeason;').replace('#include <color_fragment>', `#include <color_fragment>
      if (uSeason > 1.5 && uSeason < 2.5) {
        vec2 q = vNormalMapUv * 4.0; float n = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.84, 0.92) * (0.88 + 0.2 * n), 0.93);
      }`);
  };
}

export class Atmosphere {
  s: AtmoSettings = { ...DEFAULTS };
  private listeners = new Set<() => void>();
  private glow = new GlowLayer();
  private sky: THREE.Mesh; private rain: THREE.LineSegments; private fog = new THREE.FogExp2(0xffffff, 0.0001);
  private last = 0; private base = { hemi: 0, sun: 0, hc: new THREE.Color(), hg: new THREE.Color(), sc: new THREE.Color(), pos: new THREE.Vector3() };
  private ground = new THREE.Color(); private baseSet = false; private wasOn = false;

  constructor() {
    try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* значения по умолчанию */ }
    const mat = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: { uSun: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
        uSunCol: { value: new THREE.Color() }, uStars: { value: 0 }, uTime: TIME, uCloud: { value: 0.4 }, uDay: { value: 1 }, uLite: { value: 0 }, uFogCol: { value: new THREE.Color() }, uFogH: { value: 0.05 } },
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    this.sky.renderOrder = 1000; this.sky.frustumCulled = false; this.sky.visible = false;
    const pos: number[] = []; const kind: number[] = [];
    for (let i = 0; i < 2200; i++) {
      const x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random();
      pos.push(x, y, z, x, y, z); kind.push(0, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: TIME, uRainA: RAINA, uSnow: SNOW },
      vertexShader: `attribute float kind; uniform float uTime; uniform float uSnow; varying float vA;
        void main(){ vec3 p = position; p.z = fract(p.z - uTime * mix(1.1 + fract(p.x * 91.7) * 0.4, 0.07 + fract(p.x * 91.7) * 0.05, uSnow));
          p.xy += vec2(0.03, 0.0) * kind * (1.0 - uSnow) + uSnow * 0.012 * vec2(sin(uTime * 0.8 + p.y * 40.0), cos(uTime * 0.6 + p.x * 40.0));
          p.z += kind * mix(0.035, 0.007, uSnow); vA = 0.25 + 0.5 * fract(p.y * 53.1);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying float vA; uniform float uRainA; uniform float uSnow; void main(){ gl_FragColor = vec4(vec3(0.72, 0.8, 0.9) + uSnow * vec3(0.25, 0.2, 0.1), vA * (0.5 + uSnow * 0.5) * uRainA);
      #include <colorspace_fragment>
    }`,
    }));
    this.rain.frustumCulled = false; this.rain.visible = false;
  }

  private w = { cloud: 0.38, dull: 0, visP: 900, visO: 16, fogT: 0, fogH: 0.07, air: 1, rain: 0 };
  private moving = false; private wLast = 0; private nextWx = 0;
  private smooth(): typeof this.w {
    const snow = this.s.weather === 'rain' && this.s.season === 'winter';
    const T: Record<Weather, typeof this.w> = {
      clear: { cloud: 0.38, dull: 0, visP: 900, visO: 16, fogT: 0, fogH: 0.07, air: 1, rain: 0 },
      cloudy: { cloud: 0.9, dull: 0.5, visP: 700, visO: 12, fogT: 0.5, fogH: 0.2, air: 1.15, rain: 0 },
      fog: { cloud: 0.7, dull: 0.45, visP: 130, visO: 2.4, fogT: 1, fogH: 0.65, air: 1.9, rain: 0 },
      rain: { cloud: 0.98, dull: 0.9, visP: 320, visO: 5, fogT: 1, fogH: 0.45, air: 1.45, rain: 1 },
    };
    const t = snow ? { cloud: 0.97, dull: 0.7, visP: 420, visO: 9, fogT: 0.6, fogH: 0.3, air: 1.3, rain: 1 } : T[this.s.weather]; const now = performance.now(); const dt = this.wLast ? Math.min(0.5, (now - this.wLast) / 1000) : 1; this.wLast = now;
    const k = 1 - Math.exp(-dt * 0.5); let diff = 0;
    for (const key of Object.keys(t) as Array<keyof typeof t>) { const dv = t[key] - this.w[key]; diff = Math.max(diff, Math.abs(dv) / (Math.abs(t[key]) + 1)); this.w[key] += dv * k; }
    this.moving = diff > 0.004; return this.w;
  }
  /** Погода меняется сама, логично: ясно → облачно → дождь или туман → облачно → ясно. */
  private pickWeather(now: number): void {
    const next: Record<Weather, Array<[Weather, number]>> = {
      clear: [['clear', 4], ['cloudy', 6]], cloudy: [['clear', 4], ['cloudy', 1.5], ['rain', 3], ['fog', 1.5]],
      rain: [['cloudy', 7], ['rain', 3]], fog: [['clear', 4], ['cloudy', 5]],
    };
    const opts = next[this.s.weather]; let r = Math.random() * opts.reduce((x, o) => x + o[1], 0); let pick = opts[0][0];
    for (const [wn, wt] of opts) { r -= wt; if (r <= 0) { pick = wn; break; } }
    this.nextWx = now + 70000 + Math.random() * 80000;
    if (pick !== this.s.weather) this.set({ weather: pick });
  }
  private snow = makeSnow();
  private snowC = new THREE.Color(); private tv = new THREE.Vector3(); private tf = new THREE.Vector3();
  private flare = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uS: { value: new THREE.Vector2() }, uA: { value: 1 }, uI: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `varying vec2 vP; uniform vec2 uS; uniform float uA; uniform float uI;
      void main(){
        vec2 p = vec2(vP.x * uA, vP.y); vec2 s = vec2(uS.x * uA, uS.y); vec2 d = p - s; float L = length(d);
        vec3 col = vec3(1.0, 0.88, 0.66) * (exp(-L * 2.2) * 0.16 + exp(-L * 9.0) * 0.2);
        col += vec3(1.0, 0.9, 0.7) * exp(-abs(d.y) * 55.0) * exp(-abs(d.x) * 2.2) * 0.09;
        gl_FragColor = vec4(col * uI, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  private ready = false;
  /** Первое включение: подключаем шейдер окон и слои неба, пересобираем материалы. До этого нагрузки нет совсем. */
  private enable(scene: THREE.Scene, ground: THREE.Mesh): void {
    this.ready = true; installNightShader();
    const gmat = ground.material as THREE.MeshBasicMaterial;
    gmat.customProgramCacheKey = () => 'ground-season';
    gmat.onBeforeCompile = (sh) => {
      sh.uniforms.uSeason = SEASON;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xy;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSeason; varying vec2 vGW; float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y); }')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uSeason > 0.5 && uSeason < 1.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.12, 0.97, 0.68), 0.38);
        else if (uSeason > 1.5 && uSeason < 2.5) { float tl = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)); float nz = 0.5 * vn(vGW * 0.12) + 0.3 * vn(vGW * 0.7) + 0.2 * vn(vGW * 3.5); gl_FragColor.rgb = diffuse * mix(vec3(0.9, 0.95, 1.04), vec3(1.0), nz) * (0.95 + 0.06 * tl); }
        else if (uSeason > 2.5) gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(1.2, 1.25, 0.75), 0.3);`);
    };
    gmat.needsUpdate = true;
    this.flare.frustumCulled = false; this.flare.renderOrder = 1001; this.flare.visible = false;
    scene.add(this.sky, this.rain, this.glow.group, this.flare, this.snow);
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x instanceof THREE.MeshLambertMaterial || x instanceof THREE.MeshPhongMaterial) x.needsUpdate = true;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x instanceof THREE.MeshPhongMaterial && x.normalMap) iceMats.add(x);
    });
  }
  attach(_scene: THREE.Scene, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight): void {
    this.base = { hemi: hemi.intensity, sun: sun.intensity, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), sc: sun.color.clone(), pos: sun.position.clone() };
    this.baseSet = true;
  }
  private lastGlow = 0;
  setLights(l: Array<{ x: number; y: number; z: number; color: number; r: number }>): boolean {
    const t = performance.now(); if (t - this.lastGlow < 700) return false;
    this.lastGlow = t; this.glow.set(this.s.carLights ? l : l.filter((x) => !(x as { car?: boolean }).car)); return true;
  }
  setPx(px: number): void { PX.value = px; }
  get active(): boolean { return this.s.on; }
  get winter(): boolean { return this.s.on && this.s.season === 'winter'; }
  get(): AtmoSettings { return this.s; }
  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  set(p: Partial<AtmoSettings>): void {
    Object.assign(this.s, p);
    if (p.carLights !== undefined) this.lastGlow = 0;
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* память недоступна */ }
    this.listeners.forEach((f) => f());
    this.onChange();
  }
  onChange: () => void = () => {};
  /** true — картинка меняется сама, нужен следующий кадр. */
  tick(now: number): boolean {
    const dt = this.last ? Math.min(0.2, (now - this.last) / 1000) : 0; this.last = now;
    if (!this.s.on) return false;
    if (this.s.auto) { this.s.hour = (this.s.hour + dt * this.s.speed) % 24; this.listeners.forEach((f) => f()); }
    if (this.s.autoWeather && now > this.nextWx) this.pickWeather(now);
    return this.s.auto || this.w.rain > 0.05 || this.moving || (this.glow.garland && NIGHT.value > 0.05);
  }

  /** фоторежим: дымка почти не мешает смотреть вдаль */
  photo = false;
  apply(scene: THREE.Scene, cam: THREE.PerspectiveCamera, ground: THREE.Mesh, hemi: THREE.HemisphereLight, sun: THREE.DirectionalLight, dist: number, play: boolean, skyHex: number): void {
    if (this.s.on && !this.ready) this.enable(scene, ground);
    if (!this.s.on && !this.wasOn) return;
    const on = this.s.on && this.baseSet;
    this.sky.visible = on; this.rain.visible = on && this.w.rain > 0.05;
    const gm = ground.material as THREE.MeshBasicMaterial;
    if (!on && this.wasOn) {
      // возвращаем обычный вид: фон, туман и цвет земли как были
      this.wasOn = false;
      scene.background = new THREE.Color(skyHex);
      scene.fog = this.photo ? new THREE.Fog(skyHex, 2500, 12000) : play ? new THREE.Fog(skyHex, 140, 560) : new THREE.Fog(skyHex, dist * 3, dist * 22);
      gm.color.copy(this.ground);
    }
    if (!on) {
      NIGHT.value = 0; WET.value = 0; SEASON.value = 0; SNOW.value = 0; for (const m of winterMats) m.visible = false; this.flare.visible = false; this.snow.visible = false; for (const im of iceMats) { im.normalScale.setScalar(0.55); im.shininess = 70; im.emissive.set(0x0c151a); im.specular.set(0x8a9aa6); }
      if (this.baseSet) { hemi.intensity = this.base.hemi; sun.intensity = this.base.sun; hemi.color.copy(this.base.hc); hemi.groundColor.copy(this.base.hg); sun.color.copy(this.base.sc); sun.position.copy(this.base.pos); }
      return;
    }
    if (!this.wasOn) { this.ground.copy(gm.color); this.wasOn = true; }
    TIME.value = performance.now() / 1000;
    const hr = this.s.hour; const a = ((hr - 6) / 24) * Math.PI * 2;
    const sd = new THREE.Vector3(Math.cos(a) * 0.85, -0.45, Math.sin(a)).normalize();
    const e = sd.z; const day = sstep(-0.1, 0.3, e); const twi = Math.max(0, 1 - Math.abs(e) / 0.22);
    const wx = this.s.weather; const w = this.smooth(); const cloud = w.cloud; const dull = w.dull;
    const top = new THREE.Color(0x0a1630).lerp(K(0x3d7bd0), day);
    const hor = new THREE.Color(0x1a2c55).lerp(K(0xbcd7ee), day).lerp(K(0xff8c52), twi * 0.85 * (1 - dull));
    const gray = new THREE.Color(0x8d98a3).multiplyScalar(mix(0.18, 1, day) * (1 - dull * 0.4));
    top.lerp(gray, dull); hor.lerp(gray.clone().multiplyScalar(1.1), dull * 0.8);
    const sunCol = new THREE.Color(0xfff2dc).lerp(K(0xff7a38), twi);
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    u.uSun.value.copy(sd); u.uMoon.value.copy(sd).negate(); u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uSunCol.value.copy(sunCol);
    u.uStars.value = (1 - day) * (1 - dull); u.uCloud.value = this.s.lite ? 0 : cloud; u.uDay.value = day;
    {
      // блик: виден только когда солнце в кадре, над горизонтом, не закрыто тучами; рисуется лишь поверх неба
      this.tv.copy(sd).multiplyScalar(1000).add(cam.position); cam.getWorldDirection(this.tf);
      const inFront = sd.dot(this.tf) > 0.1; this.tv.project(cam);
      const edge = Math.max(Math.abs(this.tv.x), Math.abs(this.tv.y));
      const fl = inFront && e > 0.03 && edge < 1.4 && !this.s.lite ? Math.min(1, Math.max(0, 1 - Math.max(0, edge - 0.6) / 0.8)) * Math.min(1, Math.max(0, 1 - dull * 1.8)) * sstep(0.03, 0.2, e) : 0;
      this.flare.visible = fl > 0.01;
      const fu = (this.flare.material as THREE.ShaderMaterial).uniforms; fu.uS.value.set(this.tv.x, this.tv.y); fu.uA.value = cam.aspect; fu.uI.value = fl;
    }
    this.sky.position.copy(cam.position); this.sky.scale.setScalar(cam.far * 0.9);
    // освещение: днём солнце, ночью луна
    const moon = day < 0.05 || e < 0;
    const ldir = moon ? sd.clone().negate() : sd;
    ldir.z = Math.max(ldir.z, 0.18);
    sun.position.copy(ldir.normalize());
    sun.color.copy(moon ? new THREE.Color(0x8aa0e0) : sunCol);
    sun.intensity = moon ? 0.9 * (1 - dull * 0.5) : this.base.sun * sstep(-0.02, 0.35, e) * (1 - dull * 0.75);
    hemi.color.set(0x2c3d6e).lerp(K(0xe6edf5), day).lerp(K(0xffa66a), twi * 0.4 * (1 - dull));
    hemi.groundColor.set(0x0e1220).lerp(K(0x6a665e), day);
    hemi.intensity = mix(1.2, this.base.hemi, day) * (1 - dull * 0.4);
    gm.color.copy(this.ground).multiplyScalar(mix(this.s.season === 'winter' ? 0.55 : 0.36, 1, day) * (1 - dull * 0.3)).lerp(K(0x2a3140), (1 - day) * 0.25);
    NIGHT.value = 1 - sstep(-0.06, 0.24, e); SEASON.value = SEASON_IDX[this.s.season]; for (const m of winterMats) m.visible = this.s.season === 'winter'; SNOW.value = this.s.season === 'winter' ? 1 : 0; WET.value = w.rain * (1 - SNOW.value);
    AIR.value = w.air; this.glow.group.visible = NIGHT.value > 0.02; this.glow.setRange(cam.position.z, this.s.lite); this.rain.geometry.setDrawRange(0, SNOW.value ? (this.s.lite ? 2800 : 4400) : this.s.lite ? 1200 : 4400);
    // доля горящих окон: вечером растёт, к полуночи падает, под утро почти ноль
    const lit = litAt(hr);
    LIT.value = lit;
    // туман и дымка
    const d = Math.max(60, dist); const vis = play ? w.visP : d * w.visO;
    this.fog.color.copy(hor).lerp(top, mix(0.15, 0.05, w.fogT)); this.fog.density = (this.photo ? 0.45 : 3.0) / vis; scene.fog = this.fog;
    if (SNOW.value) { this.snowC.set(0xc3d0e0).multiplyScalar(mix(0.1, 1, day)); this.fog.color.lerp(this.snowC, 0.45 * w.rain); }
    u.uFogCol.value.copy(this.fog.color); u.uFogH.value = w.fogH; RAINA.value = w.rain; u.uLite.value = this.s.lite ? 1 : 0;
    gm.fog = true; ground.visible = true;
    scene.background = null;
    const isSnow = SNOW.value > 0.5; this.snow.visible = this.rain.visible && isSnow; if (isSnow) this.rain.visible = false;
    if (this.snow.visible) {
      const bh = Math.min(200, Math.max(36, cam.position.z * 0.9)); const su = (this.snow.material as THREE.ShaderMaterial).uniforms;
      su.uCam.value.copy(cam.position); su.uBox.value.set(bh * 1.4, bh * 1.4, bh); this.snow.geometry.setDrawRange(0, this.s.lite ? 4500 : 12000);
    }
    for (const im of iceMats) { const ice = this.s.season === 'winter'; im.normalScale.setScalar(ice ? 0.05 : 0.55); im.shininess = ice ? 140 : 70; im.emissive.set(ice ? 0x7d93a3 : 0x0c151a); im.specular.set(ice ? 0xcfe0ee : 0x8a9aa6); }
    // дождь: коробка капель перед камерой
    if (this.rain.visible) {
      const s = Math.min(260, Math.max(30, cam.position.z * 0.55)) * (SNOW.value ? 0.45 : 1); const f = new THREE.Vector3(); cam.getWorldDirection(f);
      this.rain.scale.set(s, s, s * 0.8); this.rain.position.set(cam.position.x + f.x * s * 0.45 - s / 2, cam.position.y + f.y * s * 0.45 - s / 2, Math.max(0, cam.position.z - s * 0.8));
    }
  }
}
