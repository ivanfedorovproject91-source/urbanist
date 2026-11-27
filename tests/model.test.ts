import { describe, expect, it } from 'vitest';
import { CityModel } from '@/modules/city/model';
import { cloneBuilding, createBuilding, footprintArea, LIMITS, sanitizePatch, totalHeight } from '@/modules/buildings/building';
import { parseObjects } from '@/modules/city/objects';
import { BUILDING_TEMPLATES, getTemplate } from '@/modules/library/templates';
import type { BuildingObject, CityObject } from '@/types/objects';

const T0 = '2026-01-01T00:00:00.000Z';
const tpl = getTemplate('khrushchevka-5')!;
let n = 0;
const make = (x: number, y: number, extra: Partial<BuildingObject> = {}): BuildingObject =>
  ({ ...createBuilding({ projectId: 'p1', template: tpl, center: { x, y }, now: `2026-01-01T00:00:0${n}.000Z`, id: `b${++n}` }), ...extra });

function setup() {
  n = 0;
  const m = new CityModel();
  const saved: CityObject[][] = [];
  let t = 0;
  m.setClock(() => `2026-02-01T00:00:${String(++t).padStart(2, '0')}.000Z`);
  m.setPersist((r) => saved.push(r));
  return { m, saved };
}

describe('здание: параметры и геометрия', () => {
  it('пятиэтажная хрущёвка: 5 × 2,8 = 14 м, 60×12 м, площадь застройки 720 м²', () => {
    const b = make(0, 0);
    expect(b.floors).toBe(5);
    expect(totalHeight(b)).toBe(14);
    expect(footprintArea(b)).toBe(720);
    expect(totalHeight({ floors: 6, floorHeight: 2.8 })).toBe(16.8);
  });

  it('изменения приводятся к допустимым значениям', () => {
    const p = sanitizePatch({ length: 0.01, width: 99999, floors: 3.6, floorHeight: 50, rotation: -90, name: '  Дом  ', facadeColor: 'red', center: { x: NaN, y: 1 } });
    expect(p.length).toBe(LIMITS.sideMin);
    expect(p.width).toBe(LIMITS.sideMax);
    expect(p.floors).toBe(4);
    expect(p.floorHeight).toBe(LIMITS.floorHeightMax);
    expect(p.rotation).toBe(270);
    expect(p.name).toBe('Дом');
    expect(p.facadeColor).toBeUndefined();
    expect(p.center).toBeUndefined();
  });

  it('все шаблоны корректны и их идентификаторы уникальны', () => {
    const ids = new Set(BUILDING_TEMPLATES.map((t) => t.id));
    expect(ids.size).toBe(BUILDING_TEMPLATES.length);
    for (const t of BUILDING_TEMPLATES) {
      const b = createBuilding({ projectId: 'p', template: t, center: { x: 0, y: 0 } });
      expect(sanitizePatch(b).length).toBe(b.length);
      expect(sanitizePatch(b).floors).toBe(b.floors);
      expect(/^#[0-9a-f]{6}$/i.test(b.facadeColor)).toBe(true);
    }
  });

  it('разбор из хранилища: надгробия пропускаются, повреждённые считаются', () => {
    const a = make(0, 0);
    const dead = { ...make(5, 5), deletedAt: T0 };
    const bad = { ...make(9, 9), length: -3 };
    const other = { ...make(1, 1), projectId: 'other' };
    const r = parseObjects([JSON.parse(JSON.stringify(a)), dead, bad, other, null, 42], 'p1');
    expect(r.objects.map((o) => o.id)).toEqual([a.id]);
    expect(r.skipped).toBe(4);
  });
});

describe('модель города', () => {
  it('создание, поиск по точке и верхний объект', () => {
    const { m } = setup();
    const a = make(0, 0);
    const b = make(0, 0); // создан позже — лежит выше
    m.add([a, b]);
    expect(m.size).toBe(2);
    expect(m.pickAt({ x: 10, y: 3 })?.id).toBe(b.id);
    expect(m.pickAt({ x: 0, y: 7 })).toBeNull();
    expect(m.pickAt({ x: 0, y: 7 }, 2)?.id).toBe(b.id);
  });

  it('правка → отмена → повтор; индекс следует за геометрией', () => {
    const { m } = setup();
    const a = make(0, 0);
    m.add([a]);
    m.update([[a.id, { center: { x: 500, y: 500 } }]], 'Перемещение');
    expect(m.pickAt({ x: 0, y: 0 })).toBeNull();
    expect(m.pickAt({ x: 500, y: 500 })?.id).toBe(a.id);
    expect(m.undoLabel).toBe('Перемещение');
    m.undo();
    expect(m.pickAt({ x: 0, y: 0 })?.id).toBe(a.id);
    expect(m.pickAt({ x: 500, y: 500 })).toBeNull();
    m.redo();
    expect(m.getBuilding(a.id)?.center).toEqual({ x: 500, y: 500 });
    expect(m.canRedo).toBe(false);
  });

  it('новая правка очищает «повтор»', () => {
    const { m } = setup();
    const a = make(0, 0);
    m.add([a]);
    m.update([[a.id, { floors: 9 }]], 'Этажность');
    m.undo();
    expect(m.canRedo).toBe(true);
    m.update([[a.id, { floors: 3 }]], 'Этажность');
    expect(m.canRedo).toBe(false);
  });

  it('удаление создаёт надгробие, отмена удаления возвращает объект; ревизии растут монотонно', () => {
    const { m, saved } = setup();
    const a = make(0, 0);
    m.add([a]);
    m.remove([a.id]);
    expect(m.has(a.id)).toBe(false);
    const tomb = saved[saved.length - 1][0];
    expect(tomb.deletedAt).not.toBeNull();
    m.undo();
    expect(m.has(a.id)).toBe(true);
    const restored = saved[saved.length - 1][0];
    expect(restored.deletedAt).toBeNull();
    const revs = saved.map((r) => r[0].rev);
    for (let i = 1; i < revs.length; i++) expect(revs[i]).toBeGreaterThan(revs[i - 1]);
  });

  it('транзакция перетаскивания: одна запись истории, без сохранения во время предпросмотра', () => {
    const { m, saved } = setup();
    const a = make(0, 0);
    m.add([a]);
    const before = saved.length;
    m.beginTransaction([a.id]);
    m.preview([[a.id, { center: { x: 10, y: 0 } }]]);
    m.preview([[a.id, { center: { x: 20, y: 0 } }]]);
    expect(saved.length).toBe(before);
    expect(m.pickAt({ x: 20, y: 0 })?.id).toBe(a.id);
    m.endTransaction('Перемещение');
    expect(saved.length).toBe(before + 1);
    m.undo();
    expect(m.getBuilding(a.id)?.center).toEqual({ x: 0, y: 0 });
    expect(m.canUndo).toBe(true); // осталось «Создание»
  });

  it('транзакция без изменений не попадает в историю; отмена возвращает исходное состояние', () => {
    const { m, saved } = setup();
    const a = make(0, 0);
    m.add([a]);
    const n0 = saved.length;
    m.beginTransaction([a.id]);
    m.endTransaction('Ничего');
    expect(saved.length).toBe(n0);
    m.beginTransaction([a.id]);
    m.preview([[a.id, { center: { x: 99, y: 99 } }]]);
    m.cancelTransaction();
    expect(m.getBuilding(a.id)?.center).toEqual({ x: 0, y: 0 });
    expect(m.pickAt({ x: 99, y: 99 })).toBeNull();
    expect(saved.length).toBe(n0);
  });

  it('загрузка: надгробия игнорируются, история пуста, ревизии продолжаются', () => {
    const { m, saved } = setup();
    const a = { ...make(0, 0), rev: 7 };
    const dead = { ...make(5, 5), deletedAt: T0 };
    m.load([a, dead]);
    expect(m.size).toBe(1);
    expect(m.canUndo).toBe(false);
    m.update([[a.id, { floors: 6 }]], 'Этажность');
    expect(saved[saved.length - 1][0].rev).toBe(8);
  });

  it('копия здания получает новый идентификатор, ревизию 0 и смещение', () => {
    const a = make(10, 20);
    const c = cloneBuilding(a, 10, -10, T0, 'copy1');
    expect(c.id).toBe('copy1');
    expect(c.center).toEqual({ x: 20, y: 10 });
    expect(c.rev).toBe(0);
    expect(c.length).toBe(a.length);
  });
});
