/**
 * Праздничная подсветка высотных объектов: яркие огни в заданных точках (углы крыш, кольца Останкино) с режимами
 * страбоскопов, бегущих огней, радуги, пульсации и триколора. Горит только ночью, тонет в тумане, не меняет сами здания.
 */
import * as THREE from 'three';
import type { CityModel } from '@/modules/city/model';
import { buildFeature } from './features/build';
import { emittersFromPositions, bookEmitters, emittersOfBuilding, emittersOfFeature, fxOfBuilding, fxOfFeature, type Emitter, type FxSettings } from '@/modules/features/fx';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import { ANIM, CLOCK, NIGHT } from './Atmosphere';

/** Пикселей на единицу вида (задаётся Renderer3D вместе с остальными светящимися элементами). */
export const FX_PX = { value: 600 };

const VERT = `
uniform float uTime; uniform float uNight; uniform float uMode; uniform float uSpeed; uniform float uInt; uniform vec3 uCol; uniform float uPx; uniform float uSize;
uniform float fogDensity;
attribute float aH; attribute float aI;
varying vec3 vC; varying float vA;
float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float t = uTime * uSpeed;
  float k = 0.0; vec3 c = uCol;
  if (uMode < 2.5) {          // страбоскопы: двойная вспышка, у каждого огня своя фаза
    float ph = fract(t * 0.8 + aH * 0.6 + hash(aI) * 0.35);
    k = step(0.86, ph) * (1.0 - step(0.90, ph)) + step(0.94, ph) * (1.0 - step(0.98, ph));
    k += 0.05;
  } else if (uMode < 3.5) {   // бегущие огни снизу вверх
    float d = fract(aH * 1.0 - t * 0.22);
    k = exp(-d * 7.0) + 0.06;
  } else if (uMode < 4.5) {   // радуга
    c = hsv(fract(aH * 0.9 + t * 0.07), 0.9, 1.0); k = 0.8;
  } else if (uMode < 5.5) {   // плавная пульсация
    k = 0.12 + 0.88 * (0.5 + 0.5 * sin(t * 1.7 + aH * 3.0 + hash(aI) * 0.6));
  } else {                    // авиационные заградительные огни: ровное красное свечение с медленным «дыханием»
    k = 0.7 + 0.3 * sin(t * 1.3 + hash(aI) * 6.0);
  }
  float fogK = exp(-fogDensity * (-mv.z));
  vC = c; vA = k * uInt * uNight * fogK;
  gl_PointSize = clamp(uSize * uPx / max(1.0, -mv.z), 3.0, 44.0);
}`;
const FRAG = `
varying vec3 vC; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0 || vA < 0.01) discard;
  float g = pow(1.0 - d, 2.0);
  gl_FragColor = vec4(vC * g * vA * 2.2, 1.0);
}`;

interface Item { points: THREE.Points; material: THREE.ShaderMaterial; geometry: THREE.BufferGeometry }

export class TowerFx3D {
  readonly group = new THREE.Group();
  private items = new Map<string, Item>();
  private unsub: () => void;
  onChange: () => void = () => {};

  constructor(private readonly model: CityModel) {
    this.rebuildAll();
    this.unsub = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuildAll();
      else for (const id of e.ids) this.rebuild(id);
    });
  }

  get count(): number { return this.items.size; }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.drop(id);
    // подсветка редка: сначала быстрый отбор, и только потом сборка огней
    for (const o of this.model.visibleKind('feature')) if (o.kind === 'feature' && o.tiers >= 2) this.make(o);
    for (const o of this.model.visibleKind('building')) if (o.kind === 'building' && o.fx) this.make(o);
    this.onChange();
  }

  private rebuild(id: string): void { this.drop(id); const o = this.model.get(id); if (o) this.make(o); this.onChange(); }

  private drop(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    this.group.remove(it.points); it.geometry.dispose(); ANIM.active.delete(it.material); it.material.dispose();
    this.items.delete(id);
  }

  private make(o: CityObject): void {
    const id = o.id;
    if (o.deletedAt !== null || !this.model.isVisible(o)) return;
    let fx: FxSettings | null = null; let em: Emitter[] = []; let at: Vec2; let rot = 0; let size = 1.4;
    if (o.kind === 'feature') {
      fx = fxOfFeature(o); if (!fx) return;
      // огни берутся с настоящей геометрии модели: на уступах, крышах и площадках, а не в воздухе
      try { em = o.type === 'refSeries' && o.variant === 'book' ? bookEmitters(o.length, o.width, o.height) : emittersFromPositions([...buildFeature(o).mesh.buckets.values()].map((b) => b.pos), o.height); } catch { em = []; }
      if (em.length === 0) em = emittersOfFeature(o);
      at = o.points[0]; rot = o.rotation; size = o.type === 'ostankino' ? 1.6 : 1.2;
    }
    else if (o.kind === 'building') { fx = fxOfBuilding(o); if (!fx) return; em = emittersOfBuilding(o); at = o.center; rot = o.rotation; size = 1.3; }
    else return;
    if (em.length === 0) return;
    const a = (rot * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a);
    const pos = new Float32Array(em.length * 3); const aH = new Float32Array(em.length); const aI = new Float32Array(em.length);
    em.forEach((e, i) => { pos.set([at.x + e.x * c - e.y * s, at.y + e.x * s + e.y * c, e.z], i * 3); aH[i] = Math.min(1, Math.max(0, e.h)); aI[i] = i + 1; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.BufferAttribute(aH, 1)); g.setAttribute('aI', new THREE.BufferAttribute(aI, 1));
    const col = new THREE.Color(fx.color);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: CLOCK, uNight: NIGHT, uPx: FX_PX, uMode: { value: fx.mode }, uSpeed: { value: fx.speed }, uInt: { value: fx.intensity }, uCol: { value: new THREE.Vector3(col.r, col.g, col.b) }, uSize: { value: size } },
      vertexShader: VERT, fragmentShader: FRAG,
    });
    const points = new THREE.Points(g, material);
    points.frustumCulled = false;
    this.group.add(points);
    ANIM.active.add(material); // пока подсветка в кадре, сцена перерисовывается
    this.items.set(id, { points, material, geometry: g });
  }

  destroy(): void {
    this.unsub();
    for (const id of [...this.items.keys()]) this.drop(id);
  }
}
