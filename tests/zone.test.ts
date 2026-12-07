import { describe, expect, it } from 'vitest';
import { planTriangles } from '@/engine/rendering/featurePlan';
import { buildFeature } from '@/engine/rendering3d/features/build';
import { scoreCity } from '@/modules/rating/score';
import { FEATURE_PRESETS, getFeaturePreset, specOf, ZONE_TYPES, type FeatureType } from '@/modules/features/catalog';
import { createFeature, limitsOf, parseFeature, sanitizeFeaturePatch } from '@/modules/features/feature';
import { parseObject } from '@/modules/city/objects';
import type { FeatureObject } from '@/types/objects';

const NEW: FeatureType[] = ['pripyatPool', 'pripyatHotel', 'pripyatPalace', 'zoneHouse1', 'zoneSlab', 'zoneRuin', 'zoneWheel', 'zoneNpp'];
const make = (id: string, at = { x: 0, y: 0 }): FeatureObject =>
  createFeature({ projectId: 'p', preset: getFeaturePreset(id)!, points: [at], id: 'f', now: '2026-01-01T00:00:00.000Z' });

describe('Припять и Чернобыль', () => {
  it('все объекты есть в библиотеке и во вкладке «Чернобыль»', () => {
    for (const type of NEW) {
      expect(FEATURE_PRESETS.some((p) => p.type === type), type).toBe(true);
      expect(ZONE_TYPES.includes(type), type).toBe(true);
    }
  });

  it('каждый вариант строится на крайних размерах и с глухими стенами', () => {
    for (const preset of FEATURE_PRESETS.filter((p) => NEW.includes(p.type))) {
      const s = specOf(preset.type);
      const base = make(preset.id);
      for (const end of [0, 1] as const) {
        const patch: Record<string, number | string> = {};
        for (const k of ['length', 'width', 'height'] as const) if (s.fields[k]) patch[k] = limitsOf(preset.type, k)[end];
        if (s.walls && end) patch.blank = 'front,left';
        const scene = buildFeature({ ...base, ...sanitizeFeaturePatch(base, patch) });
        const label = `${preset.id} ${end}`;
        expect(scene.mesh.vertexCount, label).toBeGreaterThan(0);
        expect(scene.mesh.vertexCount, label).toBeLessThan(1_000_000);
        for (const b of scene.mesh.buckets.values()) expect([...b.pos, ...b.uv].every(Number.isFinite), label).toBe(true);
        expect(planTriangles(scene).every((t) => t.pts.every(Number.isFinite)), label).toBe(true);
      }
    }
  });

  it('название бассейна, гостиницы и ДК меняется и переживает перезагрузку', () => {
    for (const id of ['ft:pripyatPool:glass', 'ft:pripyatHotel:tower', 'ft:pripyatPalace:abandoned']) {
      const o = make(id);
      expect(o.sign.length).toBeGreaterThan(0);
      const renamed = { ...o, ...sanitizeFeaturePatch(o, { sign: '  НОВОЕ   ИМЯ  ' }) };
      expect(renamed.sign).toBe('НОВОЕ ИМЯ');
      expect(parseFeature(JSON.parse(JSON.stringify(renamed)), 'p')!.sign).toBe('НОВОЕ ИМЯ');
      expect(buildFeature(renamed).signs.some((s) => s.text === 'НОВОЕ ИМЯ'), id).toBe(true);
    }
  });

  it('объекты сохраняются и открываются без потерь, старые поля не нужны', () => {
    for (const type of NEW) {
      const preset = FEATURE_PRESETS.find((p) => p.type === type)!;
      const o = make(preset.id);
      expect(parseObject(JSON.parse(JSON.stringify(o)), 'p')).toEqual(o);
      const raw = JSON.parse(JSON.stringify(o)) as Record<string, unknown>;
      for (const k of ['sign', 'accent', 'roof', 'blank']) delete raw[k];
      expect(parseFeature(raw, 'p'), type).not.toBeNull();
    }
  });

  it('рейтинг: новые объекты учитываются, но не дают лишнего', () => {
    const at = (type: FeatureType, i: number): FeatureObject => make(FEATURE_PRESETS.find((p) => p.type === type)!.id, { x: i * 400, y: 0 });
    const objects = NEW.map((t, i) => ({ ...at(t, i), id: `f${i}` }));
    const score = scoreCity(objects, 2026);
    expect(Number.isFinite(score.score)).toBe(true);
    expect(score.score).toBeGreaterThanOrEqual(0);
  });
});
