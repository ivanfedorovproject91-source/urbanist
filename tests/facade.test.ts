import { describe, expect, it } from 'vitest';
import { createBuilding, parseBuilding } from '@/modules/buildings/building';
import { cellNoise, FACADE_STYLES, facadeEntrances, resolveStyle } from '@/modules/buildings/facade';
import { BUILDING_TEMPLATES, getTemplate } from '@/modules/library/templates';
import { parseTemplate, templateFromBuilding } from '@/modules/library/userTemplates';
import { buildGeometry, geometryKey } from '@/engine/rendering3d/facade/buildGeometry';
import type { MeshBuilder } from '@/engine/rendering3d/facade/MeshBuilder';
import type { BuildingObject } from '@/types/objects';

const make = (id: string, patch: Partial<BuildingObject> = {}): BuildingObject =>
  ({ ...createBuilding({ projectId: 'p', template: getTemplate(id)!, center: { x: 0, y: 0 }, id: 'b', now: '2026-01-01T00:00:00.000Z' }), ...patch });

/** Верх стен по фактуре стены и число треугольников атласа (окна, двери). */
const wallTop = (m: MeshBuilder, key: 'brick' | 'panel'): number => Math.max(...m.buckets.get(key)!.pos.filter((_, i) => i % 3 === 2));
const atlasTris = (m: MeshBuilder): number => (m.buckets.get('atlas')?.pos.length ?? 0) / 9;

describe('типы фасадов', () => {
  it('каждый встроенный шаблон строится без ошибок и без NaN', () => {
    for (const t of BUILDING_TEMPLATES) {
      const m = buildGeometry(make(t.id), 1);
      expect(m.vertexCount, t.id).toBeGreaterThan(0);
      for (const b of m.buckets.values()) expect([...b.pos, ...b.uv, ...b.nor].every(Number.isFinite), t.id).toBe(true);
    }
  });

  it('любой тип выдерживает крайние размеры', () => {
    for (const facadeStyle of FACADE_STYLES) {
      for (const size of [{ length: 0.5, width: 0.5, floors: 1, floorHeight: 0.5 }, { length: 2000, width: 2000, floors: 200, floorHeight: 10 }, { length: 10, width: 90, floors: 3, floorHeight: 3 }]) {
        const m = buildGeometry(make('custom-rect', { ...size, facadeStyle }), 0);
        expect(m.vertexCount, facadeStyle).toBeLessThan(1_500_000);
        for (const b of m.buckets.values()) expect(b.pos.every(Number.isFinite), facadeStyle).toBe(true);
      }
    }
  });

  it('хрущёвки и панельки различаются', () => {
    expect(resolveStyle(make('khrushchevka-4'))).toBe('khrushchev-brick');
    expect(resolveStyle(make('khrushchevka-5'))).toBe('khrushchev-panel');
    expect(resolveStyle(make('panel-9'))).toBe('panel-high');
    expect(resolveStyle(make('brezhnevka'))).toBe('brezhnev');
  });

  it('надстройка с 5 до 10 этажей добавляет этажи и окна, а не растягивает их', () => {
    const low = buildGeometry(make('khrushchevka-5'), 2);
    const high = buildGeometry(make('khrushchevka-5', { floors: 10 }), 2);
    expect(wallTop(high, 'panel') - wallTop(low, 'panel')).toBeCloseTo(5 * 2.8, 5);
    expect(atlasTris(high)).toBeGreaterThan(atlasTris(low) * 1.8);
    // отделка нижних этажей не меняется: «случай» зависит только от ячейки
    expect(cellNoise(2, 1, 3)).toBe(cellNoise(2, 1, 3));
  });

  it('удлинение добавляет окна и подъезды', () => {
    const a = make('khrushchevka-4');
    const b = make('khrushchevka-4', { length: 120 });
    expect(facadeEntrances(a)).toBe(4);
    expect(facadeEntrances(b)).toBe(8);
    expect(atlasTris(buildGeometry(b, 0))).toBeGreaterThan(atlasTris(buildGeometry(a, 0)) * 1.7);
  });

  it('заданное вручную число подъездов соблюдается', () => {
    expect(facadeEntrances(make('khrushchevka-4', { length: 120, entrances: 3 }))).toBe(3);
  });

  it('материал меняет фактуру стен, цвет и этажность — ключ формы', () => {
    expect(buildGeometry(make('khrushchevka-4'), 0).buckets.has('brick')).toBe(true);
    expect(buildGeometry(make('khrushchevka-4', { material: 'panel' }), 0).buckets.has('panel')).toBe(true);
    const k = geometryKey(make('panel-9'), 0);
    expect(geometryKey(make('panel-9', { floors: 10 }), 0)).not.toBe(k);
    expect(geometryKey(make('panel-9', { facadeColor: '#000000' }), 0)).not.toBe(k);
    expect(geometryKey(make('panel-9', { center: { x: 50, y: 5 }, rotation: 40 }), 0)).toBe(k);
  });

  it('выбранный тип фасада сохраняется в записи и пользовательском шаблоне', () => {
    const b = make('panel-9', { facadeStyle: 'stalin' });
    expect(parseBuilding(JSON.parse(JSON.stringify(b)), 'p')!.facadeStyle).toBe('stalin');
    expect(parseBuilding({ ...b, facadeStyle: 'нет такого' }, 'p')!.facadeStyle).toBeUndefined();
    const t = templateFromBuilding(make('khrushchevka-4'), 'Мой дом', 'user:1');
    const saved = parseTemplate(JSON.parse(JSON.stringify(t)))!;
    expect(resolveStyle(createBuilding({ projectId: 'p', template: saved, center: { x: 0, y: 0 } }))).toBe('khrushchev-brick');
  });
});
