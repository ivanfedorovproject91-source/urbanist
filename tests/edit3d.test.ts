import { describe, expect, it } from 'vitest';
import { Editor3DController, type View3D } from '@/engine/editor/Editor3DController';
import { buildGizmo, hitGizmo, type Project } from '@/engine/editor/gizmo3d';
import { heightControl, pixelsPerUnit } from '@/engine/editor/height';
import { createBuilding, LIMITS } from '@/modules/buildings/building';
import { facadeEntrances } from '@/modules/buildings/facade';
import { CityModel } from '@/modules/city/model';
import { FEATURE_PRESETS } from '@/modules/features/catalog';
import { createFeature } from '@/modules/features/feature';
import { BUILDING_TEMPLATES } from '@/modules/library/templates';
import type { BuildingObject, FeatureObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

/** Упрощённый наклонный вид: 5 пкс на метр, глубина сжата вдвое, высота идёт вверх по экрану. */
const K = 5;
const project: Project = (x, y, z) => ({ x: 400 + x * K, y: 400 - y * K * 0.5 - z * K });
const ground = (p: Vec2): Vec2 => ({ x: (p.x - 400) / K, y: (400 - p.y) / (K * 0.5) });
const vp = { width: 800, height: 800 };
const mouse = { pointerType: 'mouse' };

const template = BUILDING_TEMPLATES.find((t) => t.floors === 5 && t.category === 'residential')!;
const house = (): BuildingObject => createBuilding({ projectId: 'p', template, center: { x: 0, y: 0 } });
const feature = (type: string): FeatureObject => {
  const preset = FEATURE_PRESETS.find((p) => p.type === type)!;
  return createFeature({ projectId: 'p', preset, points: preset.shape === 'point' ? [{ x: 0, y: 0 }] : [{ x: -20, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }] });
};

function setup(selected = true) {
  const model = new CityModel();
  const b = house();
  model.add([b]);
  let selection = selected ? [b.id] : [];
  let underPointer: string | null = b.id;
  const view: View3D = { project, ground, pick: () => (underPointer ? model.get(underPointer) ?? null : null), distance: () => 200 };
  const editor = new Editor3DController(model, {
    getCamera: () => ({ center: { x: 0, y: 0 }, zoom: K }),
    getViewport: () => vp,
    getTool: () => 'select',
    getTemplateId: () => null,
    getPlaceRotation: () => 0,
    getSelection: () => selection,
    setSelection: (ids) => { selection = ids; },
    getSnapStep: () => 1,
  }, view);
  return { model, b, editor, get: () => model.getBuilding(b.id)!, select: (ids: string[]) => { selection = ids; }, point: (id: string | null) => { underPointer = id; } };
}

describe('высота стрелкой', () => {
  it('у здания меняет этажи, а не высоту этажа, и держится в пределах', () => {
    const b = house();
    const c = heightControl(b)!;
    expect(c.kind).toBe('floors');
    expect(c.patch(4)).toEqual({ floors: 9 });
    expect(c.patch(-100)).toEqual({ floors: LIMITS.floorsMin });
    expect(c.patch(1000)).toEqual({ floors: LIMITS.floorsMax });
  });

  it('у торгового центра добавляет этажи той же высоты', () => {
    const mall = feature('mall');
    const patch = heightControl(mall)!.patch(2) as Partial<FeatureObject>;
    expect(patch.tiers).toBe(mall.tiers + 2);
    expect(patch.height! / patch.tiers!).toBeCloseTo(mall.height / mall.tiers, 3);
  });

  it('у прочих объектов меняет высоту в пределах каталога; без высоты и у карьера стрелки нет', () => {
    const fence = feature('fence');
    const c = heightControl(fence)!;
    expect((c.patch(1000) as Partial<FeatureObject>).height).toBe(6);
    expect(c.patch(0)).toEqual({ height: fence.height });
    expect(heightControl(feature('lake'))).toBeNull();
    expect(heightControl(feature('quarry'))).toBeNull();
  });

  it('при взгляде сверху (вертикаль не видна) этажи не меняются от одного пикселя', () => {
    expect(pixelsPerUnit({ kind: 'floors', unit: 2.8 }, 0, 3)).toBeGreaterThanOrEqual(14);
  });
});

describe('ручки в 3D', () => {
  it('у здания — четыре угла, поворот под объектом и стрелка над крышей', () => {
    const g = buildGizmo(house(), project, vp);
    expect(g.corners).toHaveLength(4);
    expect(g.rotate!.y).toBeGreaterThan(Math.max(...g.corners.map((c) => c.at.y)));
    expect(g.height!.at.y).toBeLessThan(g.height!.stem.y);
    expect(hitGizmo(g, g.height!.at, true)).toEqual({ type: 'height' });
    expect(hitGizmo(g, g.rotate!, true)).toEqual({ type: 'rotate' });
    expect(hitGizmo(g, { x: 5, y: 700 }, true)).toBeNull();
  });

  it('стрелка высокого здания остаётся на экране', () => {
    const g = buildGizmo({ ...house(), floors: 100 }, project, vp);
    expect(g.height!.at.y).toBeGreaterThanOrEqual(0);
  });

  it('объект целиком за краем экрана не оставляет «висячих» ручек', () => {
    const g = buildGizmo({ ...house(), center: { x: 5000, y: 0 } }, project, vp);
    expect(g.height).toBeNull();
    expect(g.rotate).toBeNull();
  });
});

describe('редактирование в 3D', () => {
  it('стрелка вверх добавляет этажи одной записью отмены; подъезды растут с длиной', () => {
    const s = setup();
    const at = s.editor.gizmo()!.height!.at;
    const drag = s.editor.beginPointer(at, mouse)!;
    drag.move({ x: at.x, y: at.y - 60 });
    drag.move({ x: at.x, y: at.y - 100 });
    drag.end(at);
    expect(s.get().floors).toBeGreaterThan(5);
    s.model.undo();
    expect(s.get().floors).toBe(5);

    const corner = s.editor.gizmo()!.corners[1];
    const resize = s.editor.beginPointer(corner.at, mouse)!;
    resize.move({ x: corner.at.x + 150, y: corner.at.y });
    resize.end(corner.at);
    expect(s.get().length).toBeCloseTo(template.length + 30, 0);
    expect(facadeEntrances(s.get())).toBeGreaterThan(facadeEntrances(s.b));
  });

  it('выделенный объект двигается на столько, на сколько ушёл палец, даже если держать за крышу', () => {
    const s = setup();
    const onRoof = { x: 420, y: 330 };
    const drag = s.editor.beginPointer(onRoof, mouse)!;
    drag.move({ x: onRoof.x + 50, y: onRoof.y + 25 });
    drag.end(onRoof);
    expect(s.get().center).toEqual({ x: 10, y: -10 });
  });

  it('невыделенный объект и пустое место не захватываются — двигается камера', () => {
    const s = setup(false);
    expect(s.editor.beginPointer({ x: 400, y: 380 }, mouse)).toBeNull();
    s.select([s.b.id]);
    s.point(null);
    expect(s.editor.beginPointer({ x: 100, y: 700 }, mouse)).toBeNull();
  });

  it('отмена жеста (второй палец) возвращает объект как был', () => {
    const s = setup();
    const at = s.editor.gizmo()!.height!.at;
    const drag = s.editor.beginPointer(at, mouse)!;
    drag.move({ x: at.x, y: at.y - 100 });
    drag.cancel();
    expect(s.get().floors).toBe(5);
    expect(s.model.undoLabel).toBe('Создание');
  });

  it('ручка поворота поворачивает на угол обхода и не дёргает объект в начале', () => {
    const s = setup();
    const at = s.editor.gizmo()!.rotate!;
    const drag = s.editor.beginPointer(at, mouse)!;
    drag.move(at);
    expect(s.get().rotation).toBe(0);
    // из положения «юг» в положение «восток» вокруг центра — четверть оборота против часовой
    const r = -ground(at).y;
    drag.move(project(r, 0, 0)!);
    drag.end(at);
    expect(s.get().rotation).toBe(90);
  });

  it('точка выше горизонта не уносит объект', () => {
    const model = new CityModel();
    const b = house();
    model.add([b]);
    const editor = new Editor3DController(model, {
      getCamera: () => ({ center: { x: 0, y: 0 }, zoom: K }), getViewport: () => vp, getTool: () => 'select', getTemplateId: () => null,
      getPlaceRotation: () => 0, getSelection: () => [b.id], setSelection: () => {}, getSnapStep: () => 1,
    }, { project, ground: (p) => (p.y < 100 ? null : ground(p)), pick: () => model.get(b.id)!, distance: () => 200 });
    const drag = editor.beginPointer({ x: 400, y: 390 }, mouse)!;
    drag.move({ x: 400, y: 300 });
    const reached = model.getBuilding(b.id)!.center.y;
    drag.move({ x: 400, y: -500 });
    expect(model.getBuilding(b.id)!.center.y).toBe(reached);
  });
});
