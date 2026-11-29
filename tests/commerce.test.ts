import { describe, expect, it } from 'vitest';
import { createBuilding, parseBuilding, sanitizePatch } from '@/modules/buildings/building';
import { cellKey, WALL_SIDES, wallBays } from '@/modules/buildings/facade';
import { getTemplate } from '@/modules/library/templates';
import { alignToLine } from '@/modules/features/align';
import { FEATURE_PRESETS, getFeaturePreset, specOf } from '@/modules/features/catalog';
import { createFeature, limitsOf, parseFeature, sanitizeFeaturePatch } from '@/modules/features/feature';
import { buildGeometry, geometryKey } from '@/engine/rendering3d/facade/buildGeometry';
import { buildFeature } from '@/engine/rendering3d/features/build';
import { createRoad } from '@/modules/linear/linear';
import { ROAD_PRESETS } from '@/modules/library/linearPresets';
import type { BuildingObject, FeatureObject } from '@/types/objects';

const make = (id: string, at = { x: 0, y: 0 }): FeatureObject =>
  createFeature({ projectId: 'p', preset: getFeaturePreset(id)!, points: [at], id: 'f', now: '2026-01-01T00:00:00.000Z' });
const house = (id: string, patch: Partial<BuildingObject> = {}): BuildingObject =>
  ({ ...createBuilding({ projectId: 'p', template: getTemplate(id)!, center: { x: 0, y: 0 }, id: 'b', now: '2026-01-01T00:00:00.000Z' }), ...patch });
const windows = (b: BuildingObject): number => (buildGeometry(b, 1).buckets.get('atlas')?.pos.length ?? 0) / 18;

const NEW = ['mall', 'shop', 'fastfood', 'service', 'gasStation', 'icePalace', 'yardField', 'stadium', 'railStation', 'garage', 'garageRow', 'garageCoop', 'busStop', 'trash'];

describe('торговля, спорт и городские объекты', () => {
  it('все новые типы есть в библиотеке', () => {
    for (const type of NEW) expect(FEATURE_PRESETS.some((p) => p.type === type), type).toBe(true);
  });

  it('каждый вариант строится на крайних размерах, с каждой крышей и с глухими стенами', () => {
    for (const preset of FEATURE_PRESETS.filter((p) => NEW.includes(p.type))) {
      const s = specOf(preset.type);
      const base = make(preset.id);
      for (const end of [0, 1] as const) {
        const size = sanitizeFeaturePatch(base, {
          length: limitsOf(preset.type, 'length')[end], width: limitsOf(preset.type, 'width')[end], height: limitsOf(preset.type, 'height')[end],
          ...(s.fields.tiers ? { tiers: limitsOf(preset.type, 'tiers')[end] } : {}), ...(s.walls && end ? { blank: 'front,left' } : {}),
        });
        for (const roof of ['', ...(s.roofs?.map((r) => r.id) ?? [])]) {
          const scene = buildFeature({ ...base, ...size, roof });
          const label = `${preset.id} ${end} ${roof}`;
          expect(scene.mesh.vertexCount, label).toBeGreaterThan(0);
          expect(scene.mesh.vertexCount, label).toBeLessThan(1_500_000);
          for (const b of scene.mesh.buckets.values()) expect([...b.pos, ...b.uv].every(Number.isFinite), label).toBe(true);
          for (const sg of scene.signs) expect([...sg.pos, sg.w, sg.h, sg.angle].every(Number.isFinite) && sg.w > 0 && sg.h > 0, label).toBe(true);
        }
      }
    }
  });

  it('название сохраняется на объекте и переживает перезагрузку', () => {
    for (const id of ['ft:icePalace', 'ft:stadium:city', 'ft:stadium:small', 'ft:railStation', 'ft:mall:modern', 'ft:garageCoop']) {
      const o = make(id);
      const renamed = { ...o, ...sanitizeFeaturePatch(o, { sign: '  СЕВЕРНАЯ   ЗВЕЗДА  ' }) };
      expect(renamed.sign).toBe('СЕВЕРНАЯ ЗВЕЗДА');
      expect(parseFeature(JSON.parse(JSON.stringify(renamed)), 'p')!.sign).toBe('СЕВЕРНАЯ ЗВЕЗДА');
      expect(buildFeature(renamed).signs.some((s) => s.text === 'СЕВЕРНАЯ ЗВЕЗДА'), id).toBe(true);
    }
  });

  it('пустое название остаётся пустым, а смена вида не стирает своё', () => {
    const o = make('ft:shop:grocery');
    const own = { ...o, ...sanitizeFeaturePatch(o, { sign: 'У ДЯДИ ВАНИ' }) };
    expect({ ...own, ...sanitizeFeaturePatch(own, { variant: 'super' }) }.sign).toBe('У ДЯДИ ВАНИ');
    expect({ ...o, ...sanitizeFeaturePatch(o, { variant: 'pharmacy' }) }.sign).toBe('АПТЕКА');
    const empty = { ...o, ...sanitizeFeaturePatch(o, { sign: '' }) };
    expect(parseFeature(JSON.parse(JSON.stringify(empty)), 'p')!.sign).toBe('');
  });

  it('старые сохранения без новых полей открываются', () => {
    const raw = JSON.parse(JSON.stringify(make('ft:busStop:arch'))) as Record<string, unknown>;
    for (const k of ['sign', 'accent', 'roof', 'blank']) delete raw[k];
    const back = parseFeature(raw, 'p')!;
    expect(back).toMatchObject({ accent: '', roof: '', blank: '' });
    expect(typeof back.sign).toBe('string');
  });

  it('неверные значения оформления отбрасываются', () => {
    const o = make('ft:mall:modern');
    const patch = sanitizeFeaturePatch(o, { accent: 'red', roof: 'dome', blank: 'front,чердак', sign: 'х'.repeat(200), tiers: 99 });
    expect(patch.accent).toBeUndefined();
    expect(patch.roof).toBe('');
    expect(patch.blank).toBe('front');
    expect(patch.sign!.length).toBeLessThanOrEqual(48);
    expect(patch.tiers).toBe(12);
  });

  it('заправка рядом с дорогой разворачивается к ней и встаёт у края', () => {
    const road = createRoad({ projectId: 'p', preset: ROAD_PRESETS[0], points: [{ x: -100, y: 0 }, { x: 100, y: 0 }] });
    const above = alignToLine(make('ft:gasStation', { x: 5, y: 20 }), [road])!;
    expect(above.rotation % 360).toBeCloseTo(0, 5);
    expect(above.points[0].x).toBeCloseTo(5, 5);
    expect(above.points[0].y).toBeGreaterThan(14);
    const below = alignToLine(make('ft:gasStation', { x: 5, y: -20 }), [road])!;
    expect(Math.abs(below.rotation)).toBeCloseTo(180, 5);
    expect(below.points[0].y).toBeCloseTo(-above.points[0].y, 5);
    expect(alignToLine(make('ft:gasStation', { x: 5, y: 200 }), [road])).toBeNull();
    expect(alignToLine(make('ft:mall:modern', { x: 5, y: 20 }), [road])).toBeNull();
    // станция привязывается только к путям, не к дороге
    expect(alignToLine(make('ft:railStation', { x: 5, y: 10 }), [road])).toBeNull();
  });
});

describe('окна и глухие стены', () => {
  it('у кирпичной девятиэтажки торцы сразу глухие, и окна можно вернуть', () => {
    const nine = house('brick-nine');
    expect(nine.blankWalls).toEqual(['left', 'right']);
    expect(windows({ ...nine, blankWalls: [] })).toBeGreaterThan(windows(nine));
  });

  it('сплошная стена и отдельные окна убирают остекление на любом доме', () => {
    for (const id of ['khrushchevka-5', 'panel-9', 'brick-five', 'brick-nine', 'brick-tower-17']) {
      const full = house(id, { blankWalls: [] });
      const one = windows(full) - windows({ ...full, blankCells: [cellKey('front', 1, 2)] });
      expect(one, id).toBeGreaterThan(0);
      expect(windows({ ...full, blankWalls: ['back'] }), id).toBeLessThan(windows(full));
      const bays = wallBays(full, 'front');
      const column = Array.from({ length: full.floors }, (_, f) => cellKey('front', bays - 1, f));
      expect(windows({ ...full, blankCells: column }), id).toBeLessThan(windows(full));
      const bare = windows({ ...full, blankWalls: [...WALL_SIDES] });
      expect(bare, id).toBeLessThan(windows(full) * 0.1);
      expect(geometryKey({ ...full, blankCells: column }, 1)).not.toBe(geometryKey(full, 1));
    }
  });

  it('выбор сохраняется, мусорные значения отбрасываются', () => {
    const b = house('panel-9');
    const patch = sanitizePatch({ blankWalls: ['back', 'roof' as never], blankCells: ['front:1:2', 'front:1:2', 'x:y'] });
    expect(patch.blankWalls).toEqual(['back']);
    expect(patch.blankCells).toEqual(['front:1:2']);
    const back = parseBuilding(JSON.parse(JSON.stringify({ ...b, ...patch })), 'p')!;
    expect(back.blankWalls).toEqual(['back']);
    expect(back.blankCells).toEqual(['front:1:2']);
  });
});
