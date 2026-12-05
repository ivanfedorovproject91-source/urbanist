import { describe, expect, it } from 'vitest';
import { FEATURE_PRESETS, getFeaturePreset, isFeatureType, specOf, type FeatureType } from '@/modules/features/catalog';
import { createFeature, limitsOf, parseFeature, sanitizeFeaturePatch } from '@/modules/features/feature';
import { buildFeature } from '@/engine/rendering3d/features/build';
import { solidOf } from '@/modules/voxel/city';
import type { FeatureObject } from '@/types/objects';

const NEW: FeatureType[] = ['houseRibbon', 'houseLoggia', 'houseDerelict', 'poolAzure', 'hotelPolesie', 'palaceEnergetik', 'ferrisWheel', 'npp'];
const NAMED: FeatureType[] = ['poolAzure', 'hotelPolesie', 'palaceEnergetik'];

const make = (id: string, at = { x: 0, y: 0 }): FeatureObject =>
  createFeature({ projectId: 'p', preset: getFeaturePreset(id)!, points: [at], id: 'f', now: '2026-01-01T00:00:00.000Z' });

describe('объекты Припяти и Чернобыльской АЭС', () => {
  it('все типы и варианты есть в библиотеке', () => {
    for (const type of NEW) {
      expect(isFeatureType(type), type).toBe(true);
      const variants = specOf(type).variants!.map((v) => v.id);
      for (const v of variants) expect(FEATURE_PRESETS.some((p) => p.type === type && p.variant === v), `${type}:${v}`).toBe(true);
    }
  });

  it('лежат в логичных разделах библиотеки', () => {
    const tab = (t: FeatureType): string => specOf(t).tab;
    expect(tab('poolAzure')).toBe('sport');
    expect(tab('hotelPolesie')).toBe('public');
    expect(tab('palaceEnergetik')).toBe('public');
    expect(tab('ferrisWheel')).toBe('public');
    expect(tab('npp')).toBe('industrial');
    for (const t of ['houseRibbon', 'houseLoggia', 'houseDerelict'] as FeatureType[]) expect(tab(t)).toBe('residential');
  });

  it('каждый вариант строится на крайних размерах, со всеми глухими стенами и без них', () => {
    for (const preset of FEATURE_PRESETS.filter((p) => NEW.includes(p.type))) {
      const s = specOf(preset.type);
      const base = make(preset.id);
      for (const end of [0, 1] as const) {
        for (const blank of ['', 'front,back,left,right']) {
          const size = sanitizeFeaturePatch(base, {
            length: limitsOf(preset.type, 'length')[end], width: limitsOf(preset.type, 'width')[end], height: limitsOf(preset.type, 'height')[end],
            ...(s.walls ? { blank } : {}),
          });
          const label = `${preset.id} ${end} ${blank}`;
          const scene = buildFeature({ ...base, ...size });
          expect(scene.mesh.vertexCount, label).toBeGreaterThan(0);
          expect(scene.mesh.vertexCount, label).toBeLessThan(1_500_000);
          for (const b of scene.mesh.buckets.values()) expect([...b.pos, ...b.uv].every(Number.isFinite), label).toBe(true);
          for (const sg of scene.signs) expect([...sg.pos, sg.w, sg.h, sg.angle].every(Number.isFinite) && sg.w > 0 && sg.h > 0, label).toBe(true);
          for (const t of scene.trees) expect([t.x, t.y, t.z, t.height, t.crown].every(Number.isFinite), label).toBe(true);
        }
      }
    }
  });

  it('постройка одинакова при каждой перестройке', () => {
    for (const type of NEW) {
      const o = make(`ft:${type}:${specOf(type).variants![0].id}`);
      const a = buildFeature(o); const b = buildFeature(o);
      expect(a.mesh.vertexCount, type).toBe(b.mesh.vertexCount);
      expect(a.trees.length, type).toBe(b.trees.length);
    }
  });

  it('заброшенное здание выглядит запущеннее ухоженного: больше деталей и самосева', () => {
    for (const type of ['houseLoggia', 'houseDerelict', 'hotelPolesie', 'palaceEnergetik', 'poolAzure'] as FeatureType[]) {
      const bad = buildFeature({ ...make(`ft:${type}:abandoned`), variant: 'abandoned' });
      const good = buildFeature({ ...make(`ft:${type}:abandoned`), variant: 'soviet' });
      expect(bad.trees.length, type).toBeGreaterThan(good.trees.length);
      expect(bad.mesh.vertexCount, type).not.toBe(good.mesh.vertexCount);
    }
  });

  it('название меняется, сохраняется и переживает перезагрузку', () => {
    for (const type of NAMED) {
      const o = make(`ft:${type}:abandoned`);
      const renamed = { ...o, ...sanitizeFeaturePatch(o, { sign: '  НОВОЕ   НАЗВАНИЕ  ' }) };
      expect(renamed.sign).toBe('НОВОЕ НАЗВАНИЕ');
      expect(parseFeature(JSON.parse(JSON.stringify(renamed)), 'p')!.sign).toBe('НОВОЕ НАЗВАНИЕ');
      expect(buildFeature(renamed).signs.some((s) => s.text === 'НОВОЕ НАЗВАНИЕ'), type).toBe(true);
    }
  });

  it('название по умолчанию соответствует оригиналу, смена состояния не стирает своё', () => {
    expect(make('ft:poolAzure:abandoned').sign).toBe('ЛАЗУРНЫЙ');
    expect(make('ft:hotelPolesie:abandoned').sign).toBe('ГОТЕЛЬ ПОЛІССЯ');
    expect(make('ft:palaceEnergetik:abandoned').sign).toBe('ЭНЕРГЕТИК');
    const o = make('ft:poolAzure:abandoned');
    const own = { ...o, ...sanitizeFeaturePatch(o, { sign: 'ВОЛНА' }) };
    expect({ ...own, ...sanitizeFeaturePatch(own, { variant: 'soviet' }) }.sign).toBe('ВОЛНА');
  });

  it('у зданий без названия надписей нет, а у ДК есть вторая надпись «Дворец культуры»', () => {
    for (const type of ['houseRibbon', 'houseLoggia', 'houseDerelict', 'ferrisWheel', 'npp'] as FeatureType[]) {
      expect(buildFeature(make(`ft:${type}:${specOf(type).variants![0].id}`)).signs.length, type).toBe(0);
    }
    const dk = buildFeature(make('ft:palaceEnergetik:abandoned'));
    expect(dk.signs.map((s) => s.text)).toContain('ДВОРЕЦ КУЛЬТУРЫ');
  });

  it('число этажей, кабинок и пилонов растёт с размерами', () => {
    const low = buildFeature({ ...make('ft:houseLoggia:soviet'), height: 14 });
    const high = buildFeature({ ...make('ft:houseLoggia:soviet'), height: 90 });
    expect(high.mesh.vertexCount).toBeGreaterThan(low.mesh.vertexCount * 2);
    const small = buildFeature({ ...make('ft:ferrisWheel:soviet'), height: 12, length: 20 });
    const big = buildFeature({ ...make('ft:ferrisWheel:soviet'), height: 60, length: 80 });
    expect(big.mesh.vertexCount).toBeGreaterThan(small.mesh.vertexCount);
  });

  it('здания твёрдые для игрока, а колесо и дворцовая терраса — нет лишних препятствий там, где их не задали', () => {
    for (const type of ['houseRibbon', 'houseLoggia', 'houseDerelict', 'poolAzure', 'hotelPolesie', 'palaceEnergetik', 'npp'] as FeatureType[]) {
      expect(solidOf(make(`ft:${type}:${specOf(type).variants![0].id}`)), type).not.toBeNull();
    }
  });

  it('старые сохранения без новых типов открываются как раньше', () => {
    const raw = JSON.parse(JSON.stringify(make('ft:icePalace'))) as Record<string, unknown>;
    expect(parseFeature(raw, 'p')!.type).toBe('icePalace');
    const unknown = { ...raw, type: 'noSuchObject' };
    expect(parseFeature(unknown, 'p')).toBeNull();
  });
});
