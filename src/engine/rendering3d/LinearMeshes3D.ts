import { nightPatch, nightReady } from './Atmosphere';
import * as THREE from 'three';
import { bandTriangles, offsetPolyline } from '@/engine/geometry/polyline';
import type { CityModel } from '@/modules/city/model';
import { BALLAST_WIDTH, centerline, railBundleWidth, roadWidth, trackCenterlines } from '@/modules/linear/linear';
import { DISTRICT_COLORS, ENTERPRISE_COLOR } from '@/modules/areas/areas';
import type { DistrictObject, EnterpriseObject, FeatureObject, PointsObject, RoadSurface } from '@/types/objects';

const SURFACE: Record<RoadSurface, number> = { asphalt: 0x3b3f44, concrete: 0x6a6d70, cobble: 0x57534e, gravel: 0x77736b, dirt: 0x5d5143 };
const COLORS = { sidewalk: 0x5b6067, median: 0x4a5a46, ballast: 0x6c6a66, rail: 0xb9bec3, bridge: 0x9aa0a6 };
const BRIDGE_HEIGHT = 6; // м над землёй
const RAIL_WIDTH = 0.14; // м
const SLEEPER_STEP = 0.6; // м между осями шпал
const SLEEPER_WIDTH = 0.26; // м

/** Шпалы поперёк оси пути: прямоугольники с равным шагом по всей длине линии. */
function sleeperTriangles(pts: { x: number; y: number }[], length: number, closed: boolean): number[] {
  const t: number[] = [];
  const line = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
  let next = SLEEPER_STEP / 2;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]; const b = line[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
    const hx = -uy * length / 2; const hy = ux * length / 2;
    const wx = ux * SLEEPER_WIDTH / 2; const wy = uy * SLEEPER_WIDTH / 2;
    for (; next <= len; next += SLEEPER_STEP) {
      const x = a.x + ux * next; const y = a.y + uy * next;
      const p = [x - wx - hx, y - wy - hy, x + wx - hx, y + wy - hy, x + wx + hx, y + wy + hy, x - wx + hx, y - wy + hy];
      t.push(p[0], p[1], p[2], p[3], p[4], p[5], p[0], p[1], p[4], p[5], p[6], p[7]);
    }
    next -= len;
  }
  return t;
}

/**
 * Дороги и пути в 3D: плоские поверхности из тех же осей и ширин, что и в 2D (покрытие, тротуары,
 * разделительная полоса, балласт и рельсы). Мосты и эстакады приподняты; подземные участки не рисуются.
 * Рельсы показываются только при небольшом расстоянии до камеры (оптимизация дальности).
 */
export class LinearMeshes3D {
  readonly group = new THREE.Group();
  private items = new Map<string, { root: THREE.Group; rails: THREE.Group }>();
  private materials = new Map<string, THREE.MeshLambertMaterial>();
  private railDetail = true;
  private unsubscribe: () => void;
  onChange: () => void = () => {};

  constructor(private model: CityModel) {
    this.rebuildAll();
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuildAll();
      else for (const id of e.ids) this.rebuild(id);
      this.onChange();
    });
  }

  setRailDetail(on: boolean): void {
    if (on === this.railDetail) return;
    this.railDetail = on;
    for (const it of this.items.values()) it.rails.visible = on;
  }

  private material(color: number, layer: number): THREE.MeshLambertMaterial {
    const key = `${color}:${layer}`;
    let m = this.materials.get(key);
    if (!m) {
      // слои различаются смещением полигонов: без него поверхности на разной «высоте» мерцали бы вдали
      m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer });
      // зимой дороги почти как летом, только чуть светлее: у них свой вариант сезонного шейдера
      m.customProgramCacheKey = () => (nightReady() ? 'road-s' : 'road-0');
      m.onBeforeCompile = (sh) => { if (nightReady()) nightPatch(sh, false, true); };
      this.materials.set(key, m);
    }
    return m;
  }

  private mesh(tris: number[], z: number, color: number, layer: number): THREE.Mesh | null {
    if (tris.length === 0) return null;
    const n = tris.length / 2;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = tris[i * 2];
      pos[i * 3 + 1] = tris[i * 2 + 1];
      pos[i * 3 + 2] = z;
      nor[i * 3 + 2] = 1;
    }
    // все треугольники — против часовой стрелки: «вывернутые» освещались бы как изнанка (тёмные пятна на стыках)
    for (let i = 0; i + 2 < n; i += 3) {
      const a = i * 3; const b = a + 3; const c = a + 6;
      if ((pos[b] - pos[a]) * (pos[c + 1] - pos[a + 1]) - (pos[b + 1] - pos[a + 1]) * (pos[c] - pos[a]) >= 0) continue;
      for (let k = 0; k < 3; k++) { const v = pos[b + k]; pos[b + k] = pos[c + k]; pos[c + k] = v; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    const m = new THREE.Mesh(g, this.material(color, layer));
    m.frustumCulled = false;
    return m;
  }

  private dispose(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    it.root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) o.geometry.dispose(); });
    this.group.remove(it.root);
    this.items.delete(id);
  }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.dispose(id);
    for (const kind of ['road', 'railway', 'district', 'enterprise'] as const) for (const o of this.model.visibleKind(kind)) this.rebuild(o.id);
  }

  private rebuild(id: string): void {
    this.dispose(id);
    const o = this.model.get(id);
    if (!o || o.kind === 'building' || o.kind === 'feature' || !this.model.isVisible(o)) return;
    const root = new THREE.Group();
    const rails = new THREE.Group();
    rails.visible = this.railDetail;
    root.add(rails);
    const add = (parent: THREE.Group, m: THREE.Mesh | null): void => { if (m) parent.add(m); };
    this.build(o, root, rails, add);
    this.group.add(root);
    this.items.set(id, { root, rails });
  }

  private areaMaterial = new Map<number, THREE.MeshBasicMaterial>();
  private lineMaterial = new Map<number, THREE.LineBasicMaterial>();

  /** Район или территория: полупрозрачная заливка у земли и контур. */
  private buildArea(o: DistrictObject | EnterpriseObject, root: THREE.Group): void {
    const color = o.kind === 'district' ? DISTRICT_COLORS[o.districtType] : ENTERPRISE_COLOR;
    let fill = this.areaMaterial.get(color);
    if (!fill) {
      fill = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
      this.areaMaterial.set(color, fill);
    }
    let line = this.lineMaterial.get(color);
    if (!line) { line = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }); this.lineMaterial.set(color, line); }
    const shape = new THREE.Shape(o.points.map((p) => new THREE.Vector2(p.x, p.y)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), fill);
    mesh.position.z = 0.01;
    mesh.frustumCulled = false;
    root.add(mesh);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.points.flatMap((p) => [p.x, p.y, 0.12])), 3));
    const loop = new THREE.LineLoop(g, line);
    loop.frustumCulled = false;
    root.add(loop);
  }

  private build(o: Exclude<PointsObject, FeatureObject>, root: THREE.Group, rails: THREE.Group, add: (p: THREE.Group, m: THREE.Mesh | null) => void): void {
    if (o.kind === 'district' || o.kind === 'enterprise') { this.buildArea(o, root); return; }
    if (o.kind === 'road') {
      if (o.level === 'tunnel') return;
      const pts = centerline(o);
      const w = roadWidth(o);
      const z0 = o.level === 'bridge' ? BRIDGE_HEIGHT : 0;
      if (o.level === 'ground' && o.sidewalk > 0) add(root, this.mesh(bandTriangles(pts, w + 2 * o.sidewalk, o.closed), 0.02, COLORS.sidewalk, 1));
      if (o.level === 'bridge') add(root, this.mesh(bandTriangles(pts, w + 1.2, o.closed), z0 - 0.02, COLORS.bridge, 1));
      add(root, this.mesh(bandTriangles(pts, w, o.closed), z0 + 0.04, SURFACE[o.surface], 2));
      if (o.median > 0 && o.lanes >= 2) add(root, this.mesh(bandTriangles(pts, o.median, o.closed), z0 + 0.08, COLORS.median, 3));
      return;
    }
    const half = o.gauge / 2000;
    const tie = o.sleepers === 'wood' ? 0x4a3a2c : 0x9d9a92;
    for (const tr of trackCenterlines(o)) {
      add(rails, this.mesh(sleeperTriangles(tr, o.gauge / 1000 + 1.15, false), 0.11, tie, 2));
      add(root, this.mesh(bandTriangles(tr, BALLAST_WIDTH), 0.08, COLORS.ballast, 1));
      for (const s of [1, -1]) add(rails, this.mesh(bandTriangles(offsetPolyline(tr, s * half), RAIL_WIDTH, false, 4), 0.14, COLORS.rail, 3));
    }
    void railBundleWidth;
  }

  destroy(): void {
    this.unsubscribe();
    for (const id of [...this.items.keys()]) this.dispose(id);
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    for (const m of this.areaMaterial.values()) m.dispose();
    for (const m of this.lineMaterial.values()) m.dispose();
  }
}
