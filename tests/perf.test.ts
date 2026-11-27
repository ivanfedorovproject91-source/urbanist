import { describe, expect, it } from 'vitest';
import { createProject } from '@/modules/city/createProject';
import { CityModel } from '@/modules/city/model';
import { parseObjects } from '@/modules/city/objects';
import { generateSyntheticCity, summarize } from '@/modules/city/synthetic';
import { computeCityStats, DEFAULT_POPULATION } from '@/modules/city/stats';
import { runSync } from '@/modules/cloud/sync';
import { buildExport, parseImport, prepareImport, serializeExport } from '@/modules/save/exchange';
import { MemoryLocal, MemoryRemote } from './helpers/syncMemory';

/**
 * Замеры на синтетическом городе. Пределы заведомо щедрые (машины CI медленнее): тест ловит провалы порядка
 * «в десять раз хуже», а не мелкие колебания. Фактические значения печатаются строками «perf: …».
 * Отрисовка (PixiJS, Three.js) здесь не измеряется — только модель, поиск, статистика, файлы и синхронизация.
 */
const N = 50_000;
const log = (name: string, ms: number, extra = ''): void => { console.log(`perf: ${name}: ${Math.round(ms)} мс ${extra}`.trim()); };
const time = <T,>(name: string, fn: () => T, extra?: (r: T) => string): { r: T; ms: number } => {
  const t0 = performance.now();
  const r = fn();
  const ms = performance.now() - t0;
  log(name, ms, extra ? extra(r) : '');
  return { r, ms };
};

describe(`синтетический город: ${N} зданий`, () => {
  const project = createProject({ name: 'Тест', region: '', country: '', foundedYear: 1950, kind: 'city', history: '', initialPopulation: null, description: '' });
  const gen = time('генерация', () => generateSyntheticCity(project.id, N), (r) => `(${JSON.stringify(summarize(r.objects, r.sideBlocks))})`);
  const objects = gen.r.objects;

  it('город содержит все виды объектов в ожидаемом количестве', () => {
    const s = summarize(objects, gen.r.sideBlocks);
    expect(s.buildings).toBe(N);
    expect(s.roads).toBeGreaterThan(500);
    expect(s.railways).toBe(4);
    expect(s.districts).toBeGreaterThan(30);
    expect(new Set(objects.map((o) => o.id)).size).toBe(objects.length); // идентификаторы уникальны
    expect(objects.every((o) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(o.id))).toBe(true);
  });

  it('генерация детерминирована', () => {
    const again = generateSyntheticCity(project.id, 600, 7).objects.map((o) => o.id);
    expect(generateSyntheticCity(project.id, 600, 7).objects.map((o) => o.id)).toEqual(again);
    expect(generateSyntheticCity(project.id, 600, 8).objects.map((o) => o.id)).not.toEqual(again);
  });

  const model = new CityModel();
  it('загрузка в модель с пространственным индексом', () => {
    const { ms } = time('загрузка в модель', () => model.load(objects));
    expect(model.size).toBe(objects.length);
    expect(ms).toBeLessThan(8000);
  });

  it('выбор объекта под курсором и выборка области — быстро', () => {
    const W = gen.r.sideBlocks * 180;
    let hits = 0;
    const { ms } = time('2000 × pickAt', () => {
      for (let i = 0; i < 2000; i++) if (model.pickAt({ x: (i * 7919) % W, y: (i * 104729) % (W * 0.78) }, 1)) hits++;
    }, () => `(попаданий ${hits})`);
    expect(ms / 2000).toBeLessThan(5);
    const q = time('200 × выборка области 600×400 м', () => {
      let n = 0;
      for (let i = 0; i < 200; i++) n += model.query({ minX: (i * 613) % W, minY: (i * 389) % W, maxX: ((i * 613) % W) + 600, maxY: ((i * 389) % W) + 400 }).length;
      return n;
    }, (n) => `(объектов суммарно ${n})`);
    expect(q.ms / 200).toBeLessThan(25);
  });

  it('перебор по видам не обходит весь город', () => {
    const { r, ms } = time('listKind(district) × 1000', () => { let n = 0; for (let i = 0; i < 1000; i++) n += model.listKind('district').length; return n; });
    expect(r).toBe(1000 * model.listKind('district').length);
    expect(ms).toBeLessThan(2000);
  });

  it('смещение объекта и отмена не зависят от размера города', () => {
    const b = model.listKind('building')[1234];
    const { ms } = time('правка + отмена + повтор', () => {
      model.update([[b.id, { center: { x: 5, y: 5 } }]], 'Смещение');
      model.undo();
      model.redo();
    });
    expect(ms).toBeLessThan(200);
  });

  it('статистика города', () => {
    const { r, ms } = time('computeCityStats', () => computeCityStats(model.list(), DEFAULT_POPULATION), (s) => `(жителей ${s.residents})`);
    expect(r.buildings).toBe(N);
    expect(ms).toBeLessThan(5000);
  });

  it('экспорт, импорт и разбор файла', () => {
    const e = time('сериализация', () => serializeExport(buildExport(project, objects, [])), (t) => `(${(t.length / 1e6).toFixed(1)} МБ)`);
    const text = e.r;
    expect(e.ms).toBeLessThan(15000);
    const p = time('разбор и проверка файла', () => parseImport(text));
    expect(p.r.objects.length).toBe(objects.length);
    expect(p.ms).toBeLessThan(20000);
    const prep = time('подготовка импорта (новые идентификаторы)', () => prepareImport(p.r));
    expect(prep.r.objects.length).toBe(objects.length);
    expect(parseObjects(JSON.parse(text).objects, project.id).skipped).toBe(0);
  });

  it('синхронизация: полная отправка и полное получение', async () => {
    const local = new MemoryLocal();
    const remote = new MemoryRemote();
    local.save('projects', project.id, 1, { name: 'Тест' });
    for (const o of objects) local.save('objects', o.id, 1, { kind: o.kind }, project.id);
    const t0 = performance.now();
    const first = await runSync(local, remote);
    log('синхронизация: отправка', performance.now() - t0, `(${first.pushed} записей)`);
    expect(first.pushed).toBe(objects.length + 1);
    const other = new MemoryLocal();
    const t1 = performance.now();
    const second = await runSync(other, remote);
    log('синхронизация: получение', performance.now() - t1, `(${second.pulled} записей)`);
    expect(second.pulled).toBe(objects.length + 1);
    const t2 = performance.now();
    const idle = await runSync(other, remote);
    log('синхронизация: повторный проход без изменений', performance.now() - t2);
    expect(idle.pulled).toBe(0);
    expect(performance.now() - t0).toBeLessThan(120000);
  });
});
