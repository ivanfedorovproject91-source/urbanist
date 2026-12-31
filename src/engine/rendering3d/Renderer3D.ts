import * as THREE from 'three';
import { Pedestrians3D } from './Pedestrians3D';
import { Traffic3D } from './Traffic3D';
import { FistArm } from './FistArm';
import { updateLampLight } from './lampLight';
import { street } from '@/modules/traffic/shared';
import { carLamps, turnWheels } from '@/engine/voxel/carFx';
import { Atmosphere, ANIM, CLOCK } from './Atmosphere';
import { Drifts } from './Drifts';
import { gridLines, gridSpec } from '@/engine/grid/grid';
import { cameraPose, FOV_DEG } from '@/engine/camera/orbit';
import type { Camera } from '@/engine/camera/camera';
import { rayBoxDistance, rayGround } from '@/engine/geometry/ray';
import { InstancedBuildings } from '@/engine/rendering3d/InstancedBuildings';
import { FeatureLayer3D, HOLE_STENCIL } from '@/engine/rendering3d/FeatureLayer3D';
import { DetailedBuildings } from '@/engine/rendering3d/DetailedBuildings';
import { VoxelLayer } from '@/engine/voxel/VoxelLayer';
import { voxelWorld } from '@/modules/voxel/session';
import { createGroundTexture, GROUND_COLORS, GROUND_TILE_M } from '@/engine/rendering/ground';
import { LinearMeshes3D } from '@/engine/rendering3d/LinearMeshes3D';
import { TrafficSignals3D } from '@/engine/rendering3d/TrafficSignals3D';
import { DeckIndex } from '@/modules/linear/elevation';
import { AddressPlates3D } from '@/engine/rendering3d/AddressPlates3D';
import { FX_PX, TowerFx3D } from '@/engine/rendering3d/TowerFx3D';
import { centerline } from '@/modules/linear/linear';
import { totalHeight } from '@/modules/buildings/building';
import type { CityModel } from '@/modules/city/model';
import { rectOf } from '@/modules/city/objects';
import { featureAxis, shapeOf } from '@/modules/features/feature';
import type { RectGeom } from '@/engine/geometry/rect';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

export interface Render3DState {
  camera: Camera;
  azimuth: number;
  tilt: number;
  showGrid: boolean;
  greenGround: boolean;
  selection: string[];
}

const SKY = 0x1a1e22;
const MAX_OUTLINES = 400;
const GRID_CAPACITY = 12000; // отрезков на каждую группу линий

class DynamicLines {
  readonly object: THREE.LineSegments;
  private attr: THREE.BufferAttribute;
  private geometry = new THREE.BufferGeometry();
  readonly material: THREE.LineBasicMaterial;

  constructor(color: number, opacity: number) {
    this.attr = new THREE.BufferAttribute(new Float32Array(GRID_CAPACITY * 6), 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.attr);
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    this.object = new THREE.LineSegments(this.geometry, this.material);
    this.object.frustumCulled = false;
  }

  set(xs: number[], ys: number[], cx: number, cy: number, r: number, z: number): void {
    const a = this.attr.array as Float32Array;
    let n = 0;
    for (const x of xs) { if (n >= GRID_CAPACITY) break; a.set([x, cy - r, z, x, cy + r, z], n * 6); n++; }
    for (const y of ys) { if (n >= GRID_CAPACITY) break; a.set([cx - r, y, z, cx + r, y, z], n * 6); n++; }
    this.geometry.setDrawRange(0, n * 2);
    this.attr.needsUpdate = true;
  }

  setColor(color: number): void { this.material.color.set(color); }

  dispose(): void { this.geometry.dispose(); this.material.dispose(); }
}

/**
 * 3D-вид на Three.js. Читает ту же модель города, что и 2D: этажность и размеры зданий
 * превращаются в геометрию процедурно. Система координат: X — восток, Y — север, Z — вверх (метры).
 * Отрисовка по требованию: кадр рисуется только после изменения камеры, модели или выделения.
 */
export class Renderer3D {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 1, 1000);
  private buildings: InstancedBuildings | null = null;
  private linear: LinearMeshes3D | null = null;
  private detailed: DetailedBuildings | null = null;
  private features: FeatureLayer3D | null = null;
  private signals: TrafficSignals3D | null = null;
  private plates: AddressPlates3D | null = null;
  private towerFx: TowerFx3D | null = null;
  /** Высота эстакад в точке: объекты ставятся на полотно, курсор попадает в него. */
  readonly decks = new DeckIndex(() => this.model.visibleKind('road').filter((r): r is import('@/types/objects').RoadObject => r.kind === 'road'));
  private pedestrians: Pedestrians3D | null = null;
  private traffic: Traffic3D | null = null;
  private fist: FistArm | null = null;
  private viewDir = new THREE.Vector3();
  private voxels: VoxelLayer | null = null;
  private play = false;
  private highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.85 }));
  private unsubscribeDetail: (() => void) | null = null;
  private grass: THREE.Texture | null = null;
  private green: boolean | null = null;
  private lineOutlines = new THREE.Group();
  private ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2a2f35 }));
  private minor = new DynamicLines(0x8b95a1, 0.16);
  private major = new DynamicLines(0xa9b3bf, 0.3);
  private axes = new THREE.Group();
  private outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
  private outlineMaterial = new THREE.LineBasicMaterial({ color: 0x5b9bd5, depthTest: false });
  private outlines: THREE.LineSegments[] = [];
  private state: Render3DState = { camera: { center: { x: 0, y: 0 }, zoom: 1 }, azimuth: 0, tilt: 50, showGrid: true, greenGround: false, selection: [] };
  private width = 1;
  private height = 1;
  private dirty = true;
  readonly atmo = new Atmosphere();

  setPhotoFov(fov: number): void { this.camera.fov = fov || FOV_DEG; this.camera.updateProjectionMatrix(); this.dirty = true; }

  private photo = false;
  setPhoto(on: boolean): void {
    this.photo = on; this.atmo.photo = on;
    this.detailed?.setPhoto(on);
    if (this.features) this.features.photo = on;
    if (on) { this.camera.far = 9000; this.camera.near = 0.5; this.camera.updateProjectionMatrix(); }
    this.dirty = true;
  }
  refresh(): void { this.dirty = true; }
  cameraPose(): { x: number; y: number; z: number; yaw: number; pitch: number } {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    const p = this.camera.position;
    return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(d.x, d.y), pitch: Math.asin(d.z) };
  }

  /** Кадр в двойном разрешении для фоторежима. */
  capture(): HTMLCanvasElement | null {
    const r = this.renderer;
    if (!r) return null;
    const ratio = r.getPixelRatio();
    r.setPixelRatio(Math.min(3, ratio * 2));
    r.render(this.scene, this.camera);
    const out = document.createElement('canvas');
    out.width = r.domElement.width; out.height = r.domElement.height;
    out.getContext('2d')!.drawImage(r.domElement, 0, 0);
    r.setPixelRatio(ratio);
    this.dirty = true;
    return out;
  }
  private drifts = new Drifts();
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private atmoDist = 500;
  private raf = 0;
  private destroyed = false;
  private observer: ResizeObserver | null = null;
  private host: HTMLElement | null = null;
  private distance = 1;
  /** Вызывается после изменения размеров окна: положение ручек на экране надо пересчитать. */
  onResize: () => void = () => {};

  constructor(private model: CityModel) {}

  /** false — WebGL недоступен. */
  init(host: HTMLElement): boolean {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
    } catch {
      return false;
    }
    const r = this.renderer;
    this.host = host;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setClearColor(SKY);
    host.appendChild(r.domElement);
    r.domElement.style.display = 'block';

    this.scene.background = new THREE.Color(SKY);
    const hemi = new THREE.HemisphereLight(0xe6edf5, 0x6a665e, 2.4);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4e4, 2.3);
    sun.position.set(-0.6, -0.9, 1.1);
    this.scene.add(sun);
    this.hemi = hemi; this.sun = sun;
    this.atmo.attach(this.scene, hemi, sun);
    this.atmo.onChange = () => { this.dirty = true; };

    this.ground.position.z = -0.05;
    // земля не рисуется там, где вырезан карьер (маску пишет слой объектов)
    const groundMaterial = this.ground.material as THREE.MeshBasicMaterial;
    this.ground.renderOrder = -10;
    for (const m of [groundMaterial, this.minor.material, this.major.material]) {
      m.stencilWrite = true;
      m.stencilRef = HOLE_STENCIL;
      m.stencilFunc = THREE.NotEqualStencilFunc;
    }
    this.scene.add(this.ground);
    this.minor.object.position.z = 0.02;
    this.major.object.position.z = 0.03;
    this.scene.add(this.minor.object, this.major.object);
    this.addAxis(0xb5655f, [-1e6, 0, 0.05, 1e6, 0, 0.05]);
    this.addAxis(0x6fa56f, [0, -1e6, 0.05, 0, 1e6, 0.05]);
    this.scene.add(this.axes);

    this.linear = new LinearMeshes3D(this.model);
    this.linear.onChange = () => { this.dirty = true; this.refreshOutlines(); };
    this.scene.add(this.linear.group, this.lineOutlines, this.drifts.mesh);
    this.buildings = new InstancedBuildings(this.model);
    this.buildings.onChange = () => { this.dirty = true; this.refreshOutlines(); };
    this.scene.add(this.buildings.group);
    this.detailed = new DetailedBuildings(this.model, Math.min(8, r.capabilities.getMaxAnisotropy()), (id, on) => this.buildings?.setHidden(id, on));
    this.scene.add(this.detailed.group);
    this.features = new FeatureLayer3D(this.model, Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.features.decks = this.decks;
    this.model.subscribe(() => this.decks.invalidate());
    this.features.onChange = () => { this.dirty = true; this.refreshOutlines(); };
    this.scene.add(this.features.group);
    this.signals = new TrafficSignals3D(this.model);
    this.signals.onChange = () => { this.dirty = true; };
    this.scene.add(this.signals.group);
    this.plates = new AddressPlates3D(this.model, Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.plates.onChange = () => { this.dirty = true; };
    this.scene.add(this.plates.group);
    this.towerFx = new TowerFx3D(this.model);
    this.towerFx.onChange = () => { this.dirty = true; };
    this.scene.add(this.towerFx.group);
    this.voxels = new VoxelLayer(voxelWorld, Math.min(8, r.capabilities.getMaxAnisotropy()));
    this.voxels.onChange = () => { this.dirty = true; };
    this.scene.add(this.voxels.group);
    this.pedestrians = new Pedestrians3D(this.model);
    this.scene.add(this.pedestrians.group);
    this.traffic = new Traffic3D(this.model);
    this.scene.add(this.traffic.group);
    this.fist = new FistArm();
    this.scene.add(this.fist.group);
    this.highlight.visible = false;
    this.highlight.renderOrder = 5;
    this.scene.add(this.highlight);
    // подписка после простых объёмов: сначала обновляются они, затем подробные фасады
    this.unsubscribeDetail = this.model.subscribe((e) => {
      if (e.type === 'changed') this.detailed?.sync(e.ids);
      else this.detailed?.reset();
      this.drifts.dirty = true;
      this.dirty = true;
    });
    this.grass = createGroundTexture();

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    const loop = (): void => {
      if (this.destroyed) return;
      // сбой в одном слое не должен останавливать весь цикл отрисовки
      try { if (this.detailed?.step()) this.dirty = true; } catch (e) { console.error('URBANIST: detailed', e); }
      try { if (this.features?.step()) this.dirty = true; } catch (e) { console.error('URBANIST: features', e); }
      try { if (this.linear?.step(6)) this.dirty = true; } catch (e) { console.error('URBANIST: roads', e); }
      try { this.plates?.update({ x: this.state.camera.center.x, y: this.state.camera.center.y }); } catch (e) { console.error('URBANIST: plates', e); }
      try { if (this.signals && this.signals.count > 0 && this.signals.update(performance.now() / 1000)) this.dirty = true; } catch (e) { console.error('URBANIST: signals', e); }
      try { if (this.voxels?.step()) this.dirty = true; } catch (e) { console.error('URBANIST: voxels', e); }
      try { if (this.pedestrians?.update(performance.now(), this.play ? this.camera.position : this.state.camera.center, this.play ? 0 : this.distance, this.atmo.get())) this.dirty = true; } catch (e) { console.error('URBANIST: pedestrians', e); }
      try { if (this.traffic?.update(performance.now(), this.play ? this.camera.position : this.state.camera.center, this.play ? 0 : this.distance, this.atmo.get(), this.play && this.camera.position.z < 2.6 ? this.camera.position : null)) this.dirty = true; } catch (e) { console.error('URBANIST: traffic', e); }
      { const f = this.camera.getWorldDirection(this.viewDir); const at = this.play ? this.camera.position : this.state.camera.center; street.view = { x: at.x, y: at.y, fx: f.x, fy: f.y, play: !!this.play, distance: this.distance }; const a = this.atmo.get(); updateLampLight(at, a.on && (a.hour >= 19 || a.hour < 7)); }
      if (this.fist?.update(this.camera, !!this.play)) this.dirty = true;
      if (this.play) this.dirty = true;
      if (this.atmo.tick(performance.now())) this.dirty = true;
      CLOCK.value = performance.now() / 1000;
      if (ANIM.on || ANIM.active.size > 0) { ANIM.on = false; this.dirty = true; } // экраны и картинки на щитах перерисовываются, пока в кадре
      if (this.dirty) { this.dirty = false; this.render(); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    return true;
  }

  private addAxis(color: number, pts: number[]): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 }));
    line.frustumCulled = false;
    this.axes.add(line);
  }

  private resize(): void {
    if (!this.host || !this.renderer) return;
    this.width = Math.max(1, this.host.clientWidth);
    this.height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.applyPose();
    this.dirty = true;
    this.onResize();
  }

  setState(s: Render3DState): void {
    this.state = s;
    this.applyPose();
    this.refreshOutlines();
    this.dirty = true;
  }

  private applyPose(): void {
    if (this.play) return;
    const { camera, azimuth, tilt, showGrid } = this.state;
    const pose = cameraPose(camera, azimuth, tilt, this.height);
    const d = pose.distance;
    this.distance = d;
    this.camera.up.set(pose.up.x, pose.up.y, pose.up.z);
    this.camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.camera.near = Math.max(0.3, d * 0.02);
    this.camera.far = d * 40 + 500;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(pose.target.x, pose.target.y, 0);
    this.camera.updateMatrixWorld(true);
    this.detailed?.setFocus({ x: camera.center.x, y: camera.center.y, distance: d });
    this.features?.setFocus({ x: camera.center.x, y: camera.center.y, distance: d });
    this.applyEnvironment();
    this.linear?.setRailDetail(d < 1500);

    this.layoutGround(camera.center.x, camera.center.y, this.camera.far);
    const sky = this.state.greenGround ? GROUND_COLORS.sky : SKY;
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) { fog.near = d * 3; fog.far = d * 22; fog.color.set(sky); } else this.scene.fog = new THREE.Fog(sky, d * 3, d * 22);

    this.atmoDist = d;
    this.minor.object.visible = showGrid;
    this.major.object.visible = showGrid;
    if (showGrid) {
      const { minor, major } = gridSpec(camera.zoom);
      const r = d * 3;
      const cx = camera.center.x;
      const cy = camera.center.y;
      const notMajor = (v: number): boolean => Math.round(v / minor) % 10 !== 0;
      this.minor.set(gridLines(cx - r, cx + r, minor).filter(notMajor), gridLines(cy - r, cy + r, minor).filter(notMajor), cx, cy, r, 0.02);
      this.major.set(gridLines(cx - r, cx + r, major), gridLines(cy - r, cy + r, major), cx, cy, r, 0.03);
    }
  }

  private layoutGround(cx: number, cy: number, far: number): void {
    this.ground.position.x = cx;
    this.ground.position.y = cy;
    this.ground.scale.set(far * 2, far * 2, 1);
    if (this.grass) {
      // плитка травы привязана к мировым координатам, а не к камере
      const size = far * 2;
      this.grass.repeat.set(size / GROUND_TILE_M, size / GROUND_TILE_M);
      this.grass.offset.set(((cx - far) / GROUND_TILE_M) % 1, ((cy - far) / GROUND_TILE_M) % 1);
    }
  }

  /** Режим игры: камера от первого лица, сетка и выделение скрыты. */
  enterPlay(): void {
    if (this.play) return;
    this.play = true;
    this.camera.fov = 72;
    this.camera.near = 0.2;
    this.camera.far = 3500;
    this.camera.up.set(0, 0, 1);
    this.camera.updateProjectionMatrix();
    this.minor.object.visible = false;
    this.major.object.visible = false;
    this.axes.visible = false;
    this.lineOutlines.visible = false;
    for (const l of this.outlines) l.visible = false;
    const sky = this.state.greenGround ? GROUND_COLORS.sky : SKY;
    this.scene.fog = new THREE.Fog(sky, 140, 560);
    this.dirty = true;
  }

  exitPlay(): void {
    if (!this.play) return;
    this.play = false;
    this.highlight.visible = false;
    this.camera.fov = FOV_DEG;
    this.axes.visible = true;
    this.lineOutlines.visible = true;
    this.scene.fog = null;
    this.applyPose();
    this.refreshOutlines();
    this.dirty = true;
  }

  poseCar(id: string, p: { x: number; y: number; z: number }, yaw: number, pitch: number, roll: number): void {
    const g = this.features?.groupOf(id);
    if (!g) return;
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(roll, pitch, yaw, 'ZYX');
    street.userCars.set(id, { x: p.x, y: p.y, yaw });
  }
  turnCar(id: string, spin: number, rear: number, steer: number, pitch: number, roll: number): void {
    const g = this.features?.groupOf(id);
    if (g) turnWheels(g, spin, rear, steer, pitch, roll);
  }
  carLamps(id: string, head: boolean, stop: boolean): void {
    const g = this.features?.groupOf(id);
    if (g) carLamps(g, head, stop);
  }
  resetCars(): void { street.userCars.clear(); this.features?.resetCars(); }
  treesNear(x: number, y: number, r: number): Array<{ x: number; y: number; r: number }> { return this.features?.treesNear(x, y, r) ?? []; }

  /** Положение глаз игрока: yaw — от севера по часовой стрелке, pitch — вверх. */
  setPlayCamera(p: { x: number; y: number; z: number; yaw: number; pitch: number }): void {
    if (!this.play) return;
    const cp = Math.cos(p.pitch);
    this.camera.position.set(p.x, p.y, p.z);
    this.camera.lookAt(p.x + Math.sin(p.yaw) * cp, p.y + Math.cos(p.yaw) * cp, p.z + Math.sin(p.pitch));
    this.camera.updateMatrixWorld(true);
    const focus = { x: p.x, y: p.y, distance: 600 };
    this.detailed?.setFocus(focus);
    this.features?.setFocus(focus);
    this.layoutGround(p.x, p.y, this.photo ? 9000 : 3500);
    this.dirty = true;
  }

  /** Рамка вокруг блока под прицелом: [x0, y0, z0, x1, y1, z1] в метрах или null. */
  setHighlight(b: [number, number, number, number, number, number] | null): void {
    this.highlight.visible = !!b && this.play;
    if (b) {
      const e = 0.004;
      this.highlight.position.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
      this.highlight.scale.set(b[3] - b[0] + e, b[4] - b[1] + e, b[5] - b[2] + e);
    }
    this.dirty = true;
  }

  /** Земля, небо и цвет сетки: рабочий тёмный фон или приглушённое зелёное поле. */
  private applyEnvironment(): void {
    const green = this.state.greenGround;
    if (green === this.green || !this.renderer) return;
    this.green = green;
    const sky = green ? GROUND_COLORS.sky : SKY;
    this.renderer.setClearColor(sky);
    this.scene.background = new THREE.Color(sky);
    const m = this.ground.material as THREE.MeshBasicMaterial;
    m.map = green ? this.grass : null;
    m.color.set(green ? 0xffffff : 0x2a2f35);
    m.needsUpdate = true;
    this.minor.setColor(green ? GROUND_COLORS.gridMinor : 0x8b95a1);
    this.major.setColor(green ? GROUND_COLORS.gridMajor : 0xa9b3bf);
  }

  private refreshOutlines(): void {
    const ids = this.state.selection.slice(0, MAX_OUTLINES);
    const objs: Array<RectGeom & { top: number }> = [];
    for (const id of ids) {
      const o = this.model.get(id);
      const r = o ? rectOf(o) : null;
      if (o && r) objs.push({ center: r.center, length: r.length, width: r.width, rotation: r.rotation, top: o.kind === 'building' ? totalHeight(o) : o.kind === 'feature' ? o.height : 1 });
    }
    while (this.outlines.length < objs.length) {
      const l = new THREE.LineSegments(this.outlineGeometry, this.outlineMaterial);
      l.renderOrder = 10;
      this.outlines.push(l);
      this.scene.add(l);
    }
    // контуры выбранных дорог и путей: осевая линия поверх всего
    for (const child of [...this.lineOutlines.children]) {
      this.lineOutlines.remove(child);
      if (child instanceof THREE.Line) child.geometry.dispose();
    }
    for (const id of this.state.selection.slice(0, 100)) {
      const o = this.model.get(id);
      if (!o || o.kind === 'building' || rectOf(o)) continue;
      const pts = o.kind === 'district' || o.kind === 'enterprise' ? [...o.points, o.points[0]]
        : o.kind === 'feature' ? (shapeOf(o) === 'area' ? [...featureAxis(o), featureAxis(o)[0]] : featureAxis(o))
          : centerline(o);
      if (pts.length < 2) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flatMap((p) => [p.x, p.y, 7])), 3));
      const line = new THREE.Line(g, this.outlineMaterial);
      line.renderOrder = 10;
      line.frustumCulled = false;
      this.lineOutlines.add(line);
    }
    this.outlines.forEach((l, i) => {
      const o = objs[i];
      l.visible = !!o && !this.play;
      if (!o) return;
      l.position.set(o.center.x, o.center.y, 0);
      l.rotation.set(0, 0, (o.rotation * Math.PI) / 180);
      l.scale.set(o.length, o.width, o.top);
    });
  }

  private lightsSeen = -1;
  private render(): void {
    const winter = this.atmo.winter; this.drifts.mesh.visible = winter;
    if (winter && this.drifts.dirty && performance.now() - this.drifts.last > 1200) this.drifts.rebuild(this.model.visibleKind('road').concat(this.model.visibleKind('building')), this.atmo.get().lite ? 2000 : 5000);
    const lv = (this.features?.lightsVersion ?? 0) * 100003 + (this.linear?.lightsVersion ?? 0);
    if (this.atmo.active && this.features && lv !== this.lightsSeen) {
      if (this.atmo.setLights([...this.features.allLights(), ...(this.linear?.allLights() ?? [])])) this.lightsSeen = lv; else this.dirty = true;
    }
    this.atmo.setPx((this.height * (this.renderer?.getPixelRatio() ?? 1)) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) * 0.5);
    FX_PX.value = (this.height * (this.renderer?.getPixelRatio() ?? 1)) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) * 0.5;
    this.atmo.apply(this.scene, this.camera, this.ground, this.hemi, this.sun, this.play ? 1500 : this.atmoDist, this.play, this.state.greenGround ? GROUND_COLORS.sky : SKY);
    this.renderer?.render(this.scene, this.camera);
  }

  /** Луч через точку экрана (пиксели элемента). */
  private ray(p: Vec2): { origin: { x: number; y: number; z: number }; dir: { x: number; y: number; z: number } } {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((p.x / this.width) * 2 - 1, -(p.y / this.height) * 2 + 1), this.camera);
    return { origin: { x: rc.ray.origin.x, y: rc.ray.origin.y, z: rc.ray.origin.z }, dir: { x: rc.ray.direction.x, y: rc.ray.direction.y, z: rc.ray.direction.z } };
  }

  /** Точка земли под курсором (метры) или null (выше горизонта). */
  groundPoint(p: Vec2): Vec2 | null {
    const r = this.ray(p);
    return rayGround(r.origin, r.dir);
  }

  /** Точка под курсором с учётом полотна эстакады: для постановки машин, знаков и других предметов на мост. */
  surfacePoint(p: Vec2): Vec2 | null {
    const r = this.ray(p);
    const hit = this.decks.pickAlong(r.origin, r.dir, rayGround(r.origin, r.dir));
    return hit ? { x: hit.x, y: hit.y } : null;
  }

  /** Расстояние от камеры до центра вида, м. */
  viewDistance(): number {
    return this.distance;
  }

  /** Точка мира → пиксели элемента; null — точка за камерой. */
  project(x: number, y: number, z: number): Vec2 | null {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z > -this.camera.near) return null;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  /**
   * Объект под точкой экрана. Сначала объёмные — здания и отдельные предметы (по параллелепипедам модели,
   * чтобы попадать в стену, крышу или мачту), затем то, что лежит на земле.
   */
  pick(p: Vec2, tolerancePx: number): CityObject | null {
    const r = this.ray(p);
    let best: CityObject | null = null;
    let bestD = Infinity;
    for (const o of this.model.list()) {
      const rect = rectOf(o);
      if (!rect || !this.model.isVisible(o)) continue;
      const height = o.kind === 'building' ? totalHeight(o) : o.kind === 'feature' ? o.height : 0;
      // тонкие мачты и столбы получают запас по толщине, иначе в них не попасть пальцем
      const d = rayBoxDistance(r.origin, r.dir, { center: rect.center, length: Math.max(rect.length, 1.5), width: Math.max(rect.width, 1.5), rotation: rect.rotation, height });
      if (d !== null && d < bestD) { bestD = d; best = o; }
    }
    if (best) return best;
    const g = this.groundPoint(p);
    return g ? this.model.pickAt(g, tolerancePx / this.state.camera.zoom) : null;
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    this.unsubscribeDetail?.();
    this.detailed?.destroy();
    this.features?.destroy();
    this.signals?.destroy();
    this.plates?.destroy();
    this.towerFx?.destroy();
    this.drifts.dispose();
    this.pedestrians?.destroy();
    this.traffic?.destroy();
    this.voxels?.destroy();
    this.highlight.geometry.dispose();
    (this.highlight.material as THREE.Material).dispose();
    this.buildings?.destroy();
    this.grass?.dispose();
    this.linear?.destroy();
    for (const child of this.lineOutlines.children) if (child instanceof THREE.Line) child.geometry.dispose();
    this.minor.dispose();
    this.major.dispose();
    this.outlineGeometry.dispose();
    this.outlineMaterial.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
  }
}
