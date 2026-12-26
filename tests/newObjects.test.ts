import { describe, expect, it } from 'vitest';
import { FEATURE_PRESETS } from '@/modules/features/catalog';
import { NEW_ITEM_IDS } from '@/modules/features/newItems';
import { createFeature, parseFeature } from '@/modules/features/feature';
import { buildFeature } from '@/engine/rendering3d/features/build';
import { LinearMeshes3D } from '@/engine/rendering3d/LinearMeshes3D';

describe('новые объекты обновления 1.4', () => {
  it('все объекты раздела «Новое» существуют и строятся без ошибок', () => {
    for (const id of NEW_ITEM_IDS) {
      const preset = FEATURE_PRESETS.find((p) => p.id === id);
      expect(preset, id).toBeTruthy();
      const o = createFeature({ projectId: 'p', preset: preset!, points: [{ x: 0, y: 0 }] });
      const scene = buildFeature({ ...o, sign: o.sign || 'ТЕСТ' });
      const verts = [...scene.mesh.buckets.values()].reduce((n, b) => n + b.pos.length, 0);
      expect(verts + scene.signs.length, id).toBeGreaterThan(0);
    }
  });
  it('памятник Пушкину подписан «ПУШКИН»', () => {
    const preset = FEATURE_PRESETS.find((p) => p.id === 'ft:monument:pushkin')!;
    const o = createFeature({ projectId: 'p', preset, points: [{ x: 0, y: 0 }] });
    expect(buildFeature(o).signs.map((s) => s.text)).toContain('ПУШКИН');
  });
  it('на бюсте — имя из надписи; светодиодная строка светится', () => {
    const bust = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.id === 'ft:monument:bust')!, points: [{ x: 0, y: 0 }] });
    expect(buildFeature({ ...bust, sign: 'ИВАН' }).signs.map((s) => s.text)).toContain('ИВАН');
    const house = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.id === 'ft:refBlock9:live')!, points: [{ x: 0, y: 0 }] });
    expect(buildFeature(house).signs.some((s) => s.light === 'letters' && s.text.includes('ХОРОШО'))).toBe(true);
  });
  it('дома: адресная табличка, баннер, этажи растут с высотой, в заброшенных нет деревьев', () => {
    for (const id of ['ft:refBlock9:live', 'ft:refBlock9:ruin', 'ft:refStalin3:live', 'ft:refStalin3:ruin', 'ft:refStripe10:live', 'ft:refStripe10:ruin']) {
      const o = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((x) => x.id === id)!, points: [{ x: 0, y: 0 }] });
      const base = buildFeature({ ...o, banner: 'front,left' });
      expect(base.trees.length, id).toBe(0);
      expect(base.signs.some((s) => s.text === 'ул. Центральная'), id).toBe(true);
      const size = (s: ReturnType<typeof buildFeature>): number => [...s.mesh.buckets.values()].reduce((n, b) => n + b.pos.length, 0);
      expect(size(buildFeature({ ...o, height: o.height * 2 })), id).toBeGreaterThan(size(buildFeature(o)));
      expect(size(buildFeature({ ...o, length: o.length * 2 })), id).toBeGreaterThan(size(buildFeature(o)));
    }
  });
  it('сохранение и чтение возвращают те же объекты (надпись, режим светофора)', () => {
    const tl = createFeature({ projectId: 'p', preset: FEATURE_PRESETS.find((p) => p.id === 'ft:trafficLight:cross4')!, points: [{ x: 1, y: 2 }] });
    const back = parseFeature(JSON.parse(JSON.stringify({ ...tl, tiers: 2, spacing: 40 })), 'p')!;
    expect(back.type).toBe('trafficLight');
    expect(back.tiers).toBe(2);
    expect(back.spacing).toBe(40);
  });
  it('ворота лежат в разделе «Заборы»', () => {
    expect(FEATURE_PRESETS.filter((p) => p.type === 'gate').every((p) => p.tab === 'fences')).toBe(true);
  });
  it('класс LinearMeshes3D доступен', () => { expect(typeof LinearMeshes3D).toBe('function'); });
});
