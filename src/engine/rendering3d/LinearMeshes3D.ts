import { nightPatch, nightReady } from './Atmosphere';
import * as THREE from 'three';
import { bandTriangles, offsetPolyline } from '@/engine/geometry/polyline';
import type { CityModel } from '@/modules/city/model';
import { BALLAST_WIDTH, centerline, railBundleWidth, roadWidth, trackCenterlines } from '@/modules/linear/linear';
import {
  dashIntervals, deckHeights, DECK_THICKNESS, insideAny, lampHeight, lampSpots, makeStations, markingLines, mergeIntervals, nearestStation, pierStations, subtractIntervals, type Cutter,
} from '@/modules/linear/roadGeometry';
import { effectiveDeckTops } from '@/modules/linear/elevation';
import { arcPoints, fillets, findJunctions, junctionSignature, type Junction } from '@/modules/linear/junctions';
import { distanceToPolyline } from '@/engine/geometry/polyline';
import type { Vec2 } from '@/types/project';
import type { LightSpec } from './features/kit';
import { bar, box, lamp, piers, pushAll, ribbon, sweep } from './roadBuild';
import { DISTRICT_COLORS, ENTERPRISE_COLOR } from '@/modules/areas/areas';
import type { DistrictObject, EnterpriseObject, FeatureObject, PointsObject, RoadObject, RoadSurface } from '@/types/objects';

const SURFACE: Record<RoadSurface, number> = { asphalt: 0x3b3f44, concrete: 0x6a6d70, cobble: 0x57534e, gravel: 0x77736b, dirt: 0x5d5143 };
const COLORS = { sidewalk: 0x5b6067, median: 0x4a5a46, ballast: 0x6c6a66, rail: 0xb9bec3, bridge: 0x9aa0a6, curb: 0xa9acaf, concrete: 0x9a9c9a, concreteDark: 0x7c7e7d, shoulder: 0x6b6a62, curbWhite: 0xe4e4de, curbGrey: 0x8b8e91, guard: 0xb9bec1, guardPost: 0x80868a, jersey: 0xb6b5ae, mound: 0x56703f, white: 0xe9e9e2, steel: 0x6d747a, lampPole: 0x6b7378 };
/** Порядок отрисовки плоских слоёв: тротуары → покрытие → разделитель → разметка. Они не пишут глубину, поэтому не мерцают друг на друге. */
const ORDER = { sidewalk: 10, surface: 11, median: 12, marks: 14, deck: 20, marksDeck: 25 };
const CURB_H = 0.14; const SIDEWALK_Z = 0.02; const SIDEWALK_RAISED_Z = CURB_H - 0.01;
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
  private junctions: Junction[] = [];
  private jByRoad = new Map<string, Junction[]>();
  /** Кэши на время одной пересборки: без них каждая дорога заново перебирала все остальные. */
  private cacheMap: Map<string, RoadObject> | null = null;
  private cacheGround: Cutter[] | null = null;
  private cacheLevels: Array<{ id: string; level: string; cutter: Cutter }> | null = null;
  private clines = new WeakMap<object, Vec2[]>();
  /** Итоговая высота пролёта эстакад: верхняя поднимается над нижней там, где они пересекаются. */
  private tops = new Map<string, number>();
  private junctionMeshes: THREE.Mesh[] = [];
  private furniture: Array<{ kind: 'crosswalk' | 'light'; id: string; x: number; y: number; ax: number; ay: number; l: number; w: number }> = [];
  private furnIds = new Set<string>();
  private unsubscribe: () => void;
  onChange: () => void = () => {};

  constructor(private model: CityModel) {
    this.rebuildAll();
    this.unsubscribe = model.subscribe((e) => {
      if (e.type === 'reset' || e.type === 'filter') this.rebuildAll();
      else {
        this.dropCaches();
        const ids = new Set<string>(e.ids);
        if (!e.preview) {
          // перекрёстки, пешеходные переходы и светофоры влияют на соседние дороги: пересчитываем их и пересобираем затронутые
          const before = new Map(this.model.visibleKind('road').map((r) => [r.id, this.roadSig(r.id)]));
          const furnTouched = e.ids.some((id) => this.furnIds.has(id) || this.isFurniture(id));
          this.dropCaches();
          this.setJunctions(findJunctions(this.roadList()));
          this.collectFurniture();
          for (const id of this.refreshTops()) ids.add(id);
          for (const r of this.model.visibleKind('road')) if (before.get(r.id) !== this.roadSig(r.id)) ids.add(r.id);
          for (const id of [...ids]) for (const n of this.partnerIds(id)) ids.add(n);
          if (furnTouched) for (const id of e.ids) this.nearRoads(id, ids);
          this.buildJunctions();
        }
        for (const id of ids) this.rebuild(id);
      }
      this.onChange();
    });
  }

  private isFurniture(id: string): boolean { const o = this.model.get(id); return !!o && o.kind === 'feature' && (o.type === 'crosswalk' || o.type === 'trafficLight'); }
  private roadList(): RoadObject[] { return this.model.visibleKind('road').filter((r): r is RoadObject => r.kind === 'road'); }
  private partnerIds(id: string): string[] {
    const out: string[] = [];
    for (const j of this.junctions) if (j.arms.some((a) => a.roadId === id)) for (const a of j.arms) if (a.roadId !== id) out.push(a.roadId);
    return out;
  }
  /** Дороги в пределах 45 м от объекта (переход или светофор). */
  private nearRoads(id: string, into: Set<string>): void {
    const o = this.model.get(id);
    const f = this.furniture.find((x) => x.id === id);
    const p = o && o.kind === 'feature' ? o.points[0] : f ? { x: f.x, y: f.y } : null;
    if (!p) { for (const r of this.roadList()) into.add(r.id); return; }
    for (const r of this.roadList()) if (distanceToPolyline(p, centerline(r), r.closed) < roadWidth(r) / 2 + 45) into.add(r.id);
  }

  setRailDetail(on: boolean): void {
    if (on === this.railDetail) return;
    this.railDetail = on;
    for (const it of this.items.values()) it.rails.visible = on;
  }

  private material(color: number, layer: number, flat = false): THREE.MeshLambertMaterial {
    const key = `${color}:${layer}:${flat ? 'f' : 's'}`;
    let m = this.materials.get(key);
    if (!m) {
      // слои различаются смещением полигонов; плоские слои ещё и не пишут глубину: порядок задаётся renderOrder,
      // поэтому покрытия пересекающихся дорог лежат друг на друге без мерцания
      m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer, depthWrite: !flat });
      // зимой дороги почти как летом, только чуть светлее: у них свой вариант сезонного шейдера
      m.customProgramCacheKey = () => (nightReady() ? 'road-s' : 'road-0');
      m.onBeforeCompile = (sh) => { if (nightReady()) nightPatch(sh, false, true); };
      this.materials.set(key, m);
    }
    return m;
  }

  private mesh(tris: number[], z: number, color: number, layer: number, order = 0): THREE.Mesh | null {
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
    const m = new THREE.Mesh(g, this.material(color, layer, order > 0));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  }

  /** Сетка из готовых координат x, y, z (тройки на вершину); нормали плоские. */
  private solid(pos: number[], color: number, layer = 2, order = 0, flat = false): THREE.Mesh | null {
    if (pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (flat) {
      // плоские слои смотрят вверх: нормали заполняются сразу, без расчёта по треугольникам
      const nrm = new Float32Array(pos.length);
      for (let i = 2; i < nrm.length; i += 3) nrm[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    } else g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.material(color, layer, flat));
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  }

  lightsVersion = 0;
  private lights = new Map<string, LightSpec[]>();
  /** Источники ночного света от фонарей вдоль дорог (общий предел — чтобы не перегружать свечение). */
  allLights(): LightSpec[] {
    const out: LightSpec[] = [];
    for (const l of this.lights.values()) for (const s of l) { if (out.length >= 1800) return out; out.push(s); }
    return out;
  }

  private dispose(id: string): void {
    const it = this.items.get(id);
    if (!it) return;
    it.root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) o.geometry.dispose(); });
    this.group.remove(it.root);
    this.items.delete(id);
    if (this.lights.delete(id)) this.lightsVersion++;
  }

  private rebuildAll(): void {
    for (const id of [...this.items.keys()]) this.dispose(id);
    this.dropCaches();
    this.setJunctions(findJunctions(this.roadList()));
    this.collectFurniture();
    this.refreshTops();
    this.buildJunctions();
    this.detailQueue = []; this.detailed.clear();
    // дороги: быстрая основа сразу, подробности (разметка, бордюры, фонари, мосты) — по кадрам
    for (const kind of ['road', 'railway', 'district', 'enterprise'] as const) for (const o of this.model.visibleKind(kind)) this.rebuild(o.id, kind === 'road' ? 'base' : 'all');
  }

  /** Подробности дорог при загрузке достраиваются по кадрам; очередь идентификаторов. */
  private detailQueue: string[] = [];
  private detailed = new Set<string>();

  /** Достраивает подробности дорог не дольше budgetMs за кадр; true — что-то изменилось. */
  step(budgetMs = 6): boolean {
    if (this.detailQueue.length === 0) return false;
    const t0 = performance.now();
    let changed = false;
    while (this.detailQueue.length > 0 && performance.now() - t0 < budgetMs) {
      const id = this.detailQueue.shift()!;
      const it = this.items.get(id); const o = this.model.get(id);
      if (!it || !o || o.kind !== 'road' || this.detailed.has(id)) continue;
      this.detailed.add(id);
      const add = (parent: THREE.Group, m: THREE.Mesh | null): void => { if (m) parent.add(m); };
      this.build(o, it.root, it.rails, add, 'detail');
      changed = true;
    }
    if (changed) this.onChange();
    return changed;
  }

  private rebuild(id: string, mode: 'all' | 'base' = 'all'): void {
    this.dispose(id);
    this.detailed.delete(id);
    const o = this.model.get(id);
    if (!o || o.kind === 'building' || o.kind === 'feature' || !this.model.isVisible(o)) return;
    const root = new THREE.Group();
    const rails = new THREE.Group();
    rails.visible = this.railDetail;
    root.add(rails);
    const add = (parent: THREE.Group, m: THREE.Mesh | null): void => { if (m) parent.add(m); };
    this.build(o, root, rails, add, mode);
    this.group.add(root);
    this.items.set(id, { root, rails });
    if (mode === 'base') this.detailQueue.push(id);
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

  /** Дорога: покрытие, тротуары и обочины, бордюры, отбойник, разметка по правилам России, фонари; мост и эстакада — объёмные, на опорах; тоннель — порталы. */
  private buildRoad(o: RoadObject, root: THREE.Group, mode: 'all' | 'base' | 'detail' = 'all'): void {
    const pts = this.cl(o);
    const w = roadWidth(o);
    const half = w / 2;
    if (o.level === 'tunnel') { if (mode !== 'detail') this.buildTunnel(o, pts, half, root); return; }
    const bridge = o.level === 'bridge';
    if (mode === 'base') {
      // быстрая основа: покрытие, тротуар и разделитель — при загрузке города она рисуется сразу, подробности достраиваются по кадрам
      if (bridge) return;
      if (o.sidewalk > 0) { const m = this.mesh(bandTriangles(pts, w + 2 * o.sidewalk, o.closed), SIDEWALK_Z, COLORS.sidewalk, 1, ORDER.sidewalk); if (m) { m.userData.base = true; root.add(m); } }
      const a = this.mesh(bandTriangles(pts, w, o.closed), 0.04, SURFACE[o.surface], 2, ORDER.surface); if (a) root.add(a);
      if (o.median > 0 && o.lanes >= 2) { const m2 = this.mesh(bandTriangles(pts, o.median, o.closed), 0.08, COLORS.median, 3, ORDER.median); if (m2) { m2.userData.base = true; root.add(m2); } }
      return;
    }
    const mineJ = this.jByRoad.get(o.id) ?? [];
    const finePts: Vec2[] = mineJ.map((j) => j.x);
    for (const f of this.furniture) if (f.kind === 'crosswalk') finePts.push({ x: f.x, y: f.y });
    // вдали от перекрёстков вершин мало (кривые уже разбиты), рядом с ними — мелкий шаг для точной обрезки разметки и бордюров
    const striped = !bridge && o.curb && o.curbStyle === 'striped';
    const st = makeStations(pts, o.closed, bridge ? 3 : striped ? 1.5 : 8, bridge ? undefined : { pts: finePts, radius: 12, step: 1 });
    if (st.length < 2) return;
    const z = bridge ? deckHeights(st, o.closed, { top: this.tops.get(o.id) ?? o.deckHeight, rampStart: o.rampStart, rampEnd: o.rampEnd }) : st.map(() => 0);
    const total = st[st.length - 1].s;
    const add = (m: THREE.Mesh | null): void => { if (m) root.add(m); };
    const mine = mineJ;
    const roadsById = this.roadsById();
    // дороги, с которыми эта сходится на перекрёстках: на их проезжей части разметка, бордюры и тротуары прерываются
    const partners: Cutter[] = [];
    const partnerIds = new Set<string>();
    // сколько прямого участка до начала скругления: от этого зависит, где обрываются тротуар и бордюр на примыкании
    const reachBy = new Map<string, number>();
    for (const j of mine) for (const f of fillets(j)) {
      const other = f.arm1.roadId === o.id ? f.arm2.roadId : f.arm2.roadId === o.id ? f.arm1.roadId : null;
      if (other) reachBy.set(other, Math.max(reachBy.get(other) ?? 0, f.t));
    }
    for (const j of mine) for (const a of j.arms) if (a.roadId !== o.id && !partnerIds.has(a.roadId)) {
      partnerIds.add(a.roadId);
      const r = roadsById.get(a.roadId);
      if (r) partners.push({ line: this.cl(r), closed: r.closed, half: roadWidth(r) / 2, reach: reachBy.get(a.roadId) ?? 0.1 });
    }
    const partnersCurb = partners.map((c) => ({ ...c, reach: (c.reach ?? 0) + 0.3 }));
    const partnersMark: Cutter[] = partners.map((c) => ({ ...c, reach: 0 }));
    const near = this.furniture.filter((f) => !bridge && distanceToPolyline({ x: f.x, y: f.y }, pts, o.closed) < half + 2);
    const crossCuts: Cutter[] = near.filter((f) => f.kind === 'crosswalk').map((f) => ({ line: [{ x: f.x - f.ax * f.w / 2, y: f.y - f.ay * f.w / 2 }, { x: f.x + f.ax * f.w / 2, y: f.y + f.ay * f.w / 2 }], closed: false, half: f.l / 2 + 0.9 }));

    if (!bridge) {
      const raised = o.curb && o.sidewalk > 0.5;
      const sw = o.shoulder; // обочина лежит между проезжей частью и тротуаром
      const cutSide = { cutters: partners, shrink: 0 };
      if (sw > 0) for (const s of [1, -1]) add(this.solid(ribbon(st, z, s > 0 ? half : -half - sw, s > 0 ? half + sw : -half, 0.025, 0, Infinity, cutSide), COLORS.shoulder, 1, ORDER.sidewalk, true));
      if (o.sidewalk > 0) for (const s of [1, -1]) add(this.solid(ribbon(st, z, s > 0 ? half + sw : -half - sw - o.sidewalk, s > 0 ? half + sw + o.sidewalk : -half - sw, raised ? SIDEWALK_RAISED_Z : SIDEWALK_Z, 0, Infinity, cutSide), COLORS.sidewalk, 1, ORDER.sidewalk, true));
      if (mode === 'all') {
        add(this.mesh(bandTriangles(pts, w, o.closed), 0.04, SURFACE[o.surface], 2, ORDER.surface));
      } else for (const c of root.children) if (c.userData.base) c.visible = false; // подробный тротуар с обрезкой на перекрёстках заменяет простую основу
      if (o.median > 0 && o.lanes >= 2) add(this.solid(ribbon(st, z, -o.median / 2, o.median / 2, 0.08, 0, Infinity, { cutters: partnersMark, shrink: -1 }), COLORS.median, 3, ORDER.median, true));
      if (o.curb) {
        const pr = (d: number): Array<[number, number]> => [[d - 0.11, 0], [d + 0.11, 0], [d + 0.11, CURB_H], [d - 0.11, CURB_H]];
        // на перекрёстке бордюр обрывается там, где начинается дуга скругления
        const stc = st; const zc = z;
        const cut = { cutters: [...partnersCurb, ...crossCuts], shrink: 0 };
        const curbs = (d: number, parity?: 0 | 1): number[] => sweep(stc, zc, pr(d), 0, cut, parity === undefined ? undefined : { len: 1.5, parity });
        const edges = [half + 0.11 + sw * 0, -half - 0.11];
        // у обочины бордюр не ставится (обочина без бордюра)
        const sides = sw > 0 ? [] : edges;
        if (o.curbStyle === 'striped') {
          add(this.solid(sides.flatMap((d) => curbs(d, 0)), COLORS.curbWhite, 3, 13));
          add(this.solid(sides.flatMap((d) => curbs(d, 1)), COLORS.curbGrey, 3, 13));
        } else add(this.solid(sides.flatMap((d) => curbs(d)), COLORS.curb, 3, 13));
        if (o.median > 0.6 && o.lanes >= 2) add(this.solid([...sweep(stc, zc, pr(o.median / 2 + 0.11), 0, cut), ...sweep(stc, zc, pr(-o.median / 2 - 0.11), 0, cut)], COLORS.curb, 3, 13));
      }
      const jersey = (d: number): Array<[number, number]> => [[d - 0.3, 0], [d + 0.3, 0], [d + 0.22, 0.28], [d + 0.09, 0.82], [d - 0.09, 0.82], [d - 0.22, 0.28]];
      if (o.guardrail !== 'none') {
        const d0 = half + sw + 0.5;
        const sidesG = o.guardrail === 'both' ? [1, -1] : [-1];
        const cut = { cutters: [...partnersMark, ...crossCuts], shrink: -3 };
        if (o.guardType === 'concrete') {
          // бетонный барьер типа «джерси»: сплошной, светло-серый
          add(this.solid(sidesG.flatMap((s) => sweep(st, z, jersey(s * d0), 0, cut)), COLORS.jersey, 2, 13));
        } else {
          // металлический отбойник: оцинкованная волнистая балка на стойках через 4 м, за обочиной
          const beam: number[] = []; const posts: number[] = [];
          for (const s of sidesG) {
            beam.push(...sweep(st, z, [[s * d0 - 0.05, 0.52], [s * d0 + 0.05, 0.52], [s * d0 + 0.05, 0.84], [s * d0 - 0.05, 0.84]], 0, cut));
            beam.push(...sweep(st, z, [[s * d0 - 0.09, 0.6], [s * d0 + 0.09, 0.6], [s * d0 + 0.09, 0.68], [s * d0 - 0.09, 0.68]], 0, cut));
            let nextPost = 0;
            for (let i = 0; i < st.length; i++) {
              const p = st[i];
              if (p.s < nextPost) continue;
              nextPost = p.s + 4;
              const px = p.x + p.nx * s * d0; const py = p.y + p.ny * s * d0;
              if (insideAny({ x: px, y: py }, [...partnersMark, ...crossCuts], -3)) continue;
              posts.push(...box(px, py, 0, 0.12, 0.12, 0.95, Math.atan2(p.ny, p.nx)));
            }
          }
          add(this.solid(beam, COLORS.guard, 2, 13));
          add(this.solid(posts, COLORS.guardPost, 2, 13));
        }
      }
      if (o.medianGuard && o.median > 0.6 && o.lanes >= 2) add(this.solid(sweep(st, z, jersey(0), 0, { cutters: partnersMark, shrink: -3 }), COLORS.jersey, 2, 13));
    } else {
      // пролётное строение: плита с коробчатым подбоем, асфальт, ограждения, опоры
      const e = half + 0.55;
      const girder: Array<[number, number]> = [[-e, -0.02], [e, -0.02], [e, -0.5], [half * 0.62, -DECK_THICKNESS], [-half * 0.62, -DECK_THICKNESS], [-e, -0.5]];
      add(this.solid(sweep(st, z, girder), COLORS.concrete, 1));
      add(this.solid(ribbon(st, z, -half, half, 0.02), SURFACE[o.surface], 3));
      const wall = (d: number): Array<[number, number]> => [[d - 0.25, 0], [d + 0.25, 0], [d + 0.25, 0.45], [d - 0.25, 0.45]];
      add(this.solid([...sweep(st, z, wall(half + 0.25), 0.02), ...sweep(st, z, wall(-half - 0.25), 0.02)], COLORS.concreteDark, 2));
      const rails: number[] = []; const posts: number[] = [];
      for (const side of [1, -1]) {
        const d = side * (half + 0.25);
        for (let i = 0; i < st.length; i++) {
          const p = st[i];
          const px = p.x + p.nx * d; const py = p.y + p.ny * d;
          posts.push(...box(px, py, z[i] + 0.47, 0.09, 0.09, 0.95, Math.atan2(p.ny, p.nx)));
          if (i + 1 < st.length) {
            const q = st[i + 1]; const qx = q.x + q.nx * d; const qy = q.y + q.ny * d;
            for (const h of [1.4, 0.95]) rails.push(...bar([px, py, z[i] + 0.02 + h], [qx, qy, z[i + 1] + 0.02 + h], 0.07));
          }
        }
      }
      add(this.solid(posts, COLORS.steel, 2));
      add(this.solid(rails, 0xb8bec2, 2));
      // опоры не ставятся там, где под полотном проходит дорога
      const myTop = this.tops.get(o.id) ?? o.deckHeight;
      const under: Cutter[] = [...this.groundBands(), ...this.lowerDeckBands(o, myTop)];
      const idx = pierStations(st, z).filter((i) => !insideAny({ x: st[i].x, y: st[i].y }, under, -1.5));
      const pr = piers(st, z, idx, half + 0.55, DECK_THICKNESS);
      add(this.solid(pr.column, COLORS.concrete, 1));
      add(this.solid(pr.cap, COLORS.concreteDark, 1));
    }

    // ---- разметка: плоские белые полосы поверх покрытия; в зоне подхода к перекрёстку и пешеходному переходу прерывистые становятся сплошными
    // зоны подхода по сторонам: сплошными становятся только линии на стороне, с которой примыкает другая дорога (слияние — не весь профиль)
    const zonesL: Array<[number, number]> = []; const zonesR: Array<[number, number]> = [];
    const stopLines: number[] = [];
    if (!bridge) {
      for (const j of mine) {
        const other = j.arms.filter((a) => a.roadId !== o.id);
        if (other.length === 0) continue;
        const oh = Math.max(...other.map((a) => a.half));
        const sX = st[nearestStation(st, j.x.x, j.x.y)].s;
        const pst = st[nearestStation(st, j.x.x, j.x.y)];
        const pl = Math.hypot(pst.nx, pst.ny) || 1;
        let left = false; let right = false;
        for (const a of other) { const dt = (a.d.x * pst.nx + a.d.y * pst.ny) / pl; if (dt >= -0.05) left = true; if (dt <= 0.05) right = true; }
        // слияние под острым углом (съезд, примыкание вдоль дороги): линии не меняются, стоп-линий нет
        const myArm = j.arms.find((a) => a.roadId === o.id);
        const merge = o.closed || (!!myArm && other.some((a) => Math.abs(a.d.x * myArm.d.x + a.d.y * myArm.d.y) > 0.82));
        if (merge) continue;
        const zs: Array<[number, number]> = [[sX - oh - 28, sX - oh - 0.5], [sX + oh + 0.5, sX + oh + 28]];
        if (left) zonesL.push(...zs);
        if (right) zonesR.push(...zs);
        const maxRank = Math.max(...other.map((a) => a.rank));
        const lit = this.furniture.some((f) => f.kind === 'light' && Math.hypot(f.x - j.x.x, f.y - j.x.y) < 40);
        for (const a of j.arms) {
          if (a.roadId !== o.id || j.arms.length < 3 || o.category === 'yard' || a.incoming === false || o.closed) continue;
          // стоп-линия — на второстепенной дороге или перед светофором; на кольце и на главной дороге её нет
          if (!(a.rank < maxRank || lit)) continue;
          if (other.some((x) => this.roadsById().get(x.roadId)?.closed)) continue; // въезд на круговое движение: без стоп-линии
          const dist = oh + 1.7;
          const nx = -a.d.y; const ny = a.d.x; // правая сторона едущего к перекрёстку
          const l0 = a.incoming === true ? -a.half + 0.15 : a.median > 0 ? a.median / 2 + 0.15 : 0.12;
          const l1 = a.half - 0.15;
          const px = j.x.x + a.d.x * dist; const py = j.x.y + a.d.y * dist;
          const c = (l: number, s: number): number[] => [px + nx * l + a.d.x * s, py + ny * l + a.d.y * s, 0.075];
          stopLines.push(...c(l0, -0.2), ...c(l1, -0.2), ...c(l1, 0.2), ...c(l0, -0.2), ...c(l1, 0.2), ...c(l0, 0.2));
        }
      }
      for (const f of near) if (f.kind === 'crosswalk') {
        const sX = st[nearestStation(st, f.x, f.y)].s;
        const zs: Array<[number, number]> = [[sX - f.w / 2 - 22, sX - f.w / 2 - 1.5], [sX + f.w / 2 + 1.5, sX + f.w / 2 + 22]];
        zonesL.push(...zs); zonesR.push(...zs);
      }
    }
    const clip = (z: Array<[number, number]>): Array<[number, number]> => mergeIntervals(z.map(([a, b]) => [Math.max(0, a), Math.min(total, b)] as [number, number]).filter(([a, b]) => b > a));
    const mergedL = clip(zonesL); const mergedR = clip(zonesR); const mergedC = clip([...zonesL, ...zonesR]);
    const marks: number[] = [...stopLines];
    const cut0 = { cutters: partnersMark, shrink: 0.1 };
    const dz = bridge ? 0.06 : 0.07;
    for (const ln of markingLines(o)) {
      const base = dashIntervals(total, ln.dash, 0);
      const merged = ln.offset > 0.3 ? mergedL : ln.offset < -0.3 ? mergedR : mergedC;
      const iv = ln.dash && ln.kind === '1.5' ? mergeIntervals([...subtractIntervals(base, merged), ...merged]) : base;
      for (const [a, b] of iv) pushAll(marks, ribbon(st, z, ln.offset - ln.width / 2, ln.offset + ln.width / 2, dz, a, b, cut0));
    }
    add(this.solid(marks, COLORS.white, 4, bridge ? ORDER.marksDeck : ORDER.marks, true));

    // ---- фонари: не ставятся на перекрёстках и там, где рядом проходит дорога другого уровня (эстакада над дорогой и наоборот)
    const blockers = bridge ? [] : this.otherLevelBands(o);
    const spots = lampSpots(o, st, partnersMark, blockers);
    if (spots.length > 0) {
      const H = lampHeight(o);
      const poles: number[] = []; const heads: number[] = []; const lights: LightSpec[] = [];
      for (const s of spots) {
        const base = bridge ? z[s.i] + 0.47 : o.curb && o.sidewalk > 0.5 ? SIDEWALK_RAISED_Z : SIDEWALK_Z;
        const l = lamp(s, base, H);
        poles.push(...l.pole); heads.push(...l.head);
        for (const p of l.lights) lights.push({ x: p.x, y: p.y, z: p.z, color: 0xffd9a0, r: 6, k: 0.4 });
      }
      add(this.solid(poles, COLORS.lampPole, 2));
      add(this.solid(heads, 0xf4efd8, 2));
      this.lights.set(o.id, lights);
      this.lightsVersion++;
    }
  }

  /** Тоннель: у каждого конца — земляной откос с бетонным порталом и тёмным проёмом; между порталами дорога под землёй. */
  private buildTunnel(o: RoadObject, pts: Vec2[], half: number, root: THREE.Group): void {
    const st = makeStations(pts, false, 3);
    if (st.length < 2) return;
    const total = st[st.length - 1].s;
    const Lm = Math.min(42, total / 2);
    const e = half + 5; const Hm = 5.2;
    const dome: Array<[number, number]> = [[-e, -0.4], [-e, 0], [-e * 0.82, Hm * 0.5], [-e * 0.5, Hm * 0.88], [0, Hm], [e * 0.5, Hm * 0.88], [e * 0.82, Hm * 0.5], [e, 0], [e, -0.4]];
    const taper = (s: number): number => { const t = Math.min(1, Math.max(0, (s - (Lm - 14)) / 14)); return -(Hm + 0.6) * t * t * (3 - 2 * t); };
    const add = (m: THREE.Mesh | null): void => { if (m) root.add(m); };
    for (const end of [0, 1] as const) {
      const sub = st.filter((p) => (end === 0 ? p.s <= Lm : p.s >= total - Lm));
      if (sub.length < 2) continue;
      const zs = sub.map((p) => taper(end === 0 ? p.s : total - p.s));
      add(this.solid(sweep(sub, zs, dome), COLORS.mound, 2));
      const p = end === 0 ? sub[0] : sub[sub.length - 1];
      const prev = end === 0 ? sub[1] : sub[sub.length - 2];
      let tx = end === 0 ? p.x - prev.x : p.x - prev.x; let ty = end === 0 ? p.y - prev.y : p.y - prev.y;
      const tl = Math.hypot(tx, ty) || 1; tx = (end === 0 ? -tx : tx) / tl; ty = (end === 0 ? -ty : ty) / tl; // наружу из тоннеля
      const nx = -ty; const ny = tx; const ang = Math.atan2(ty, tx);
      const at = (l: number, d: number, zz: number): number[] => [p.x + nx * l + tx * d, p.y + ny * l + ty * d, zz];
      // портал: торцевая стена с проёмом, боковые стены, перемычка
      const wall: number[] = [];
      for (const s of [-1, 1]) wall.push(...box(p.x + nx * s * (half + 1.3) + tx * 0.5, p.y + ny * s * (half + 1.3) + ty * 0.5, 0, 2.4, 1.4, 4.9, ang + Math.PI / 2));
      wall.push(...box(p.x + tx * 0.5, p.y + ny * 0 + ty * 0.5, 4.2, (half + 2.5) * 2, 1.4, 1.1, ang + Math.PI / 2));
      add(this.solid(wall, COLORS.concrete, 2));
      const dark: number[] = [];
      const q = (l: number, zz: number): number[] => at(l, 0.45, zz);
      dark.push(...q(-half, 0.02), ...q(half, 0.02), ...q(half, 4.2), ...q(-half, 0.02), ...q(half, 4.2), ...q(-half, 4.2));
      add(this.solid(dark, 0x0b0c0d, 3, 0));
      // торец откоса позади портала закрыт бетоном
      const cap: number[] = [];
      for (let i = 1; i < dome.length; i++) cap.push(...at(0, 0.3, 0), ...at(dome[i - 1][0], 0.3, dome[i - 1][1]), ...at(dome[i][0], 0.3, dome[i][1]));
      add(this.solid(cap, COLORS.concreteDark, 2));
      // подъезд: асфальт у проёма
      const road: number[] = [];
      road.push(...at(-half, 0, 0.04), ...at(half, 0, 0.04), ...at(half, 6, 0.04), ...at(-half, 0, 0.04), ...at(half, 6, 0.04), ...at(-half, 6, 0.04));
      add(this.solid(road, SURFACE[o.surface], 2, ORDER.surface, true));
    }
  }

  /** Скругления перекрёстков: асфальтовые вставки в углах, тротуар и бордюр по дуге. */
  private buildJunctions(): void {
    for (const m of this.junctionMeshes) { m.geometry.dispose(); this.group.remove(m); }
    this.junctionMeshes = [];
    const asphalt = new Map<number, number[]>();
    const walk: number[] = []; const walkRaised: number[] = []; const curbW: number[] = []; const curbG: number[] = []; const curbP: number[] = [];
    const tri = (out: number[], a: Vec2, b: Vec2, c: Vec2, zz: number): void => { out.push(a.x, a.y, zz, b.x, b.y, zz, c.x, c.y, zz); };
    for (const j of this.junctions) for (const f of fillets(j)) {
      const surf = SURFACE[(f.arm1.rank >= f.arm2.rank ? f.arm1 : f.arm2).surface];
      const arc = arcPoints(f, 8, 0);
      const poly = [f.c, f.t1, ...arc.slice(1, -1), f.t2];
      const list = asphalt.get(surf) ?? []; asphalt.set(surf, list);
      for (let i = 1; i + 1 < poly.length; i++) tri(list, poly[0], poly[i], poly[i + 1], 0.045);
      const curb = f.arm1.curb || f.arm2.curb;
      const style = f.arm1.curbStyle === 'striped' || f.arm2.curbStyle === 'striped';
      if (f.arm1.sidewalk > 0.2 || f.arm2.sidewalk > 0.2) {
        // угол тротуара целиком: от дуги скругления до внешних линий обоих тротуаров (никаких щелей и острых углов)
        const d1 = f.arm1.d; const d2 = f.arm2.d;
        const sinP = Math.abs(d1.x * d2.y - d1.y * d2.x) || 1;
        const dot = d1.x * d2.x + d1.y * d2.y;
        const nrm = (v: Vec2): Vec2 => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };
        const n1 = nrm({ x: d2.x - dot * d1.x, y: d2.y - dot * d1.y }); const n2 = nrm({ x: d1.x - dot * d2.x, y: d1.y - dot * d2.y });
        const s1 = f.arm1.sidewalk; const s2 = f.arm2.sidewalk;
        const t1o = { x: f.t1.x + n1.x * s1, y: f.t1.y + n1.y * s1 }; const t2o = { x: f.t2.x + n2.x * s2, y: f.t2.y + n2.y * s2 };
        const co = { x: j.x.x + d1.x * ((f.arm2.half + s2) / sinP) + d2.x * ((f.arm1.half + s1) / sinP), y: j.x.y + d1.y * ((f.arm2.half + s2) / sinP) + d2.y * ((f.arm1.half + s1) / sinP) };
        const ringPts = [t1o, ...arc, t2o];
        const target = curb && Math.max(s1, s2) > 0.5 ? walkRaised : walk;
        for (let i = 0; i + 1 < ringPts.length; i++) tri(target, co, ringPts[i], ringPts[i + 1], curb && Math.max(s1, s2) > 0.5 ? SIDEWALK_RAISED_Z : SIDEWALK_Z);
      }
      if (curb) {
        const out = arcPoints(f, 8, 0.0); const inn = arcPoints(f, 8, 0.22);
        for (let i = 0; i + 1 < out.length; i++) {
          const target = style ? (i % 2 === 0 ? curbW : curbG) : curbP;
          const a = out[i]; const b = out[i + 1]; const c = inn[i + 1]; const d = inn[i];
          // верх и две боковые грани
          tri(target, a, b, c, CURB_H); tri(target, a, c, d, CURB_H);
          target.push(a.x, a.y, 0, b.x, b.y, 0, b.x, b.y, CURB_H, a.x, a.y, 0, b.x, b.y, CURB_H, a.x, a.y, CURB_H);
          target.push(d.x, d.y, 0, c.x, c.y, 0, c.x, c.y, CURB_H, d.x, d.y, 0, c.x, c.y, CURB_H, d.x, d.y, CURB_H);
        }
      }
    }
    const add = (m: THREE.Mesh | null): void => { if (m) { this.group.add(m); this.junctionMeshes.push(m); } };
    for (const [color, pos] of asphalt) add(this.solid(pos, color, 2, ORDER.surface, true));
    add(this.solid(walk, COLORS.sidewalk, 1, ORDER.sidewalk, true));
    add(this.solid(walkRaised, COLORS.sidewalk, 1, ORDER.sidewalk, true));
    add(this.solid(curbP, COLORS.curb, 3, 13));
    add(this.solid(curbW, COLORS.curbWhite, 3, 13));
    add(this.solid(curbG, COLORS.curbGrey, 3, 13));
  }

  /** Ось дороги с запоминанием: сглаженные кривые считаются один раз на объект. */
  private cl(r: RoadObject): Vec2[] {
    let l = this.clines.get(r);
    if (!l) { l = centerline(r); this.clines.set(r, l); }
    return l;
  }

  private dropCaches(): void { this.cacheMap = null; this.cacheGround = null; this.cacheLevels = null; }

  private setJunctions(js: Junction[]): void {
    this.junctions = js;
    this.jByRoad = new Map();
    for (const j of js) for (const id of new Set(j.arms.map((a) => a.roadId))) { const l = this.jByRoad.get(id); if (l) l.push(j); else this.jByRoad.set(id, [j]); }
  }

  private roadsById(): Map<string, RoadObject> {
    if (!this.cacheMap) {
      const m = new Map<string, RoadObject>();
      for (const r of this.model.visibleKind('road')) if (r.kind === 'road') m.set(r.id, r);
      this.cacheMap = m;
    }
    return this.cacheMap;
  }

  /** Проезжая часть всех наземных дорог: под эстакадой опоры в неё не ставятся. */
  private groundBands(): Cutter[] {
    if (!this.cacheGround) {
      const out: Cutter[] = [];
      for (const r of this.roadsById().values()) if (r.level === 'ground') out.push({ line: this.cl(r), closed: r.closed, half: roadWidth(r) / 2 });
      this.cacheGround = out;
    }
    return this.cacheGround;
  }

  private levelBands(): Array<{ id: string; level: string; cutter: Cutter }> {
    if (!this.cacheLevels) {
      this.cacheLevels = [];
      for (const r of this.roadsById().values()) if (r.level !== 'tunnel') this.cacheLevels.push({ id: r.id, level: r.level, cutter: { line: this.cl(r), closed: r.closed, half: roadWidth(r) / 2 } });
    }
    return this.cacheLevels;
  }

  /** Полотна эстакад, лежащих ниже этой: опоры верхней стоят мимо нижней. */
  private lowerDeckBands(o: RoadObject, myTop: number): Cutter[] {
    const out: Cutter[] = [];
    for (const b of this.levelBands()) if (b.id !== o.id && b.level === 'bridge' && (this.tops.get(b.id) ?? 6) < myTop - 2) out.push({ ...b.cutter, half: b.cutter.half + 1.2 });
    return out;
  }

  /** Пересчитывает высоты эстакад; возвращает дороги, у которых высота изменилась. */
  private refreshTops(): string[] {
    const next = effectiveDeckTops(this.roadList());
    const changed: string[] = [];
    for (const [id, h] of next) if (this.tops.get(id) !== h) changed.push(id);
    for (const id of this.tops.keys()) if (!next.has(id)) changed.push(id);
    this.tops = next;
    return changed;
  }

  /** Полосы дорог другого уровня (с запасом на ширину пролёта и опор): рядом с ними фонарь не ставится. */
  private otherLevelBands(o: RoadObject): Cutter[] {
    const out: Cutter[] = [];
    for (const b of this.levelBands()) if (b.id !== o.id && b.level !== o.level) out.push({ ...b.cutter, half: b.cutter.half + 2.2 });
    return out;
  }

  /** Пешеходные переходы и светофоры: от них зависят стоп-линии, сплошная разметка и разрывы бордюра. */
  private collectFurniture(): void {
    this.furniture = [];
    for (const f of this.model.visibleKind('feature')) {
      if (f.kind !== 'feature') continue;
      if (f.type === 'crosswalk') {
        const a = (f.rotation * Math.PI) / 180;
        this.furniture.push({ kind: 'crosswalk', id: f.id, x: f.points[0].x, y: f.points[0].y, ax: -Math.sin(a), ay: Math.cos(a), l: f.length, w: f.width });
      } else if (f.type === 'trafficLight') this.furniture.push({ kind: 'light', id: f.id, x: f.points[0].x, y: f.points[0].y, ax: 0, ay: 0, l: 0, w: 0 });
    }
    this.furnIds = new Set(this.furniture.map((x) => x.id));
  }

  private roadSig(id: string): string { return junctionSignature(id, this.jByRoad.get(id) ?? []); }

  private build(o: Exclude<PointsObject, FeatureObject>, root: THREE.Group, rails: THREE.Group, add: (p: THREE.Group, m: THREE.Mesh | null) => void, mode: 'all' | 'base' | 'detail' = 'all'): void {
    if (o.kind === 'district' || o.kind === 'enterprise') { this.buildArea(o, root); return; }
    if (o.kind === 'road') { this.buildRoad(o, root, mode); return; }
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
    for (const m of this.junctionMeshes) m.geometry.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    for (const m of this.areaMaterial.values()) m.dispose();
    for (const m of this.lineMaterial.values()) m.dispose();
  }
}
