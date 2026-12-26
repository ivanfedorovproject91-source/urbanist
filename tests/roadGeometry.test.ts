import { describe, expect, it } from 'vitest';
import { deckHeights, lampSpots, makeStations, markingLines, pierStations } from '@/modules/linear/roadGeometry';
import { createRoad } from '@/modules/linear/linear';
import { ROAD_PRESETS } from '@/modules/library/linearPresets';
import { ribbon, sweep } from '@/engine/rendering3d/roadBuild';

const line = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
describe('геометрия дорог', () => {
  it('станции идут с равным шагом', () => {
    const st = makeStations(line, false, 5);
    expect(st.length).toBe(41);
    expect(st[40].s).toBeCloseTo(200);
  });
  it('эстакада поднимается плавно и стоит на опорах', () => {
    const st = makeStations([{ x: 0, y: 0 }, { x: 400, y: 0 }], false, 3);
    const z = deckHeights(st);
    expect(z[0]).toBe(0);
    expect(Math.max(...z)).toBeCloseTo(6, 1);
    expect(pierStations(st, z).length).toBeGreaterThan(5);
  });
  it('разметка: две полосы — прерывистая 1.5 по оси, 4 полосы — 1.3', () => {
    const two = ROAD_PRESETS.find((p) => p.id === 'road:arterial4')!;
    const r = createRoad({ projectId: 'p', points: line, preset: ROAD_PRESETS.find((p) => p.id === 'road:street2')! });
    expect(markingLines(r).some((l) => l.kind === '1.5' && l.offset === 0)).toBe(true);
    const r4 = createRoad({ projectId: 'p', points: line, preset: { ...two, median: 0 } });
    expect(markingLines(r4).some((l) => l.kind === '1.3')).toBe(true);
  });
  it('фонари ставятся только при включённом освещении', () => {
    const preset = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
    const r = createRoad({ projectId: 'p', points: line, preset });
    const st = makeStations(line, false, 5);
    expect(lampSpots(r, st, []).length).toBeGreaterThan(6);
    expect(lampSpots({ ...r, lamps: 'none' }, st, []).length).toBe(0);
  });
  it('полосы и профили дают треугольники', () => {
    const st = makeStations(line, false, 5);
    const z = st.map(() => 0);
    expect(ribbon(st, z, -1, 1, 0).length % 9).toBe(0);
    expect(sweep(st, z, [[0, 0], [1, 0], [1, 1], [0, 1]]).length).toBeGreaterThan(0);
  });
  it('старые дороги без бордюра и фонарей читаются без изменений', async () => {
    const { parseRoad } = await import('@/modules/linear/linear');
    const r = parseRoad({ kind: 'road', id: 'a', projectId: 'p', points: line, lighting: true }, 'p')!;
    expect(r.curb).toBe(false);
    expect(r.lamps).toBe('none');
  });
});

import { arcPoints, findJunctions, fillets } from '@/modules/linear/junctions';
describe('перекрёстки', () => {
  const st = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
  it('крест и Т-образное примыкание находятся, углы скругляются', () => {
    const a = createRoad({ projectId: 'p', points: [{ x: -80, y: 0 }, { x: 80, y: 0 }], preset: st });
    const b = createRoad({ projectId: 'p', points: [{ x: 0, y: -80 }, { x: 0, y: 80 }], preset: st });
    const cross = findJunctions([a, b]);
    expect(cross.length).toBe(1);
    expect(cross[0].arms.length).toBe(4);
    expect(fillets(cross[0]).length).toBe(4);
    const c = createRoad({ projectId: 'p', points: [{ x: 40, y: 0.5 }, { x: 40, y: 90 }], preset: st });
    const tee = findJunctions([a, c]);
    expect(tee.length).toBe(1);
    expect(fillets(tee[0]).length).toBe(2);
    const arc = arcPoints(fillets(tee[0])[0], 6);
    expect(arc.length).toBe(7);
  });
  it('параллельные дороги не считаются перекрёстком', () => {
    const a = createRoad({ projectId: 'p', points: [{ x: -80, y: 0 }, { x: 80, y: 0 }], preset: st });
    const b = createRoad({ projectId: 'p', points: [{ x: -80, y: 30 }, { x: 80, y: 30 }], preset: st });
    expect(findJunctions([a, b]).length).toBe(0);
  });
});

import { effectiveDeckTops } from '@/modules/linear/elevation';
describe('эстакада над эстакадой', () => {
  const st = ROAD_PRESETS.find((p) => p.id === 'road:street2')!;
  const mk = (pts: Array<{ x: number; y: number }>, id: string, at: string) => ({ ...createRoad({ projectId: 'p', points: pts, preset: { ...st, level: 'bridge' } }), id, createdAt: at });
  it('пересекающая эстакада поднимается над нижней', () => {
    const a = mk([{ x: -300, y: 0 }, { x: 300, y: 0 }], 'a', '2026-01-01');
    const b = mk([{ x: 0, y: -300 }, { x: 0, y: 300 }], 'b', '2026-01-02');
    const t = effectiveDeckTops([a, b]);
    expect(t.get('a')).toBe(6);
    expect(t.get('b')!).toBeGreaterThanOrEqual(13.5);
  });
  it('примыкание у конца и параллельные не поднимают', () => {
    const a = mk([{ x: -300, y: 0 }, { x: 300, y: 0 }], 'a', '2026-01-01');
    const c = mk([{ x: 0, y: 0 }, { x: 0, y: 200 }], 'c', '2026-01-02');
    const d = mk([{ x: -300, y: -30 }, { x: 300, y: -30 }], 'd', '2026-01-03');
    const t = effectiveDeckTops([a, c, d]);
    expect(t.get('c')).toBe(6); expect(t.get('d')).toBe(6);
  });
});
