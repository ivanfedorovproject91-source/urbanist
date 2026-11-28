import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import { createProject } from '@/modules/city/createProject';
import { projectRepository } from '@/modules/save/projectRepository';
import { migrateProject } from '@/modules/save/schema';
import { createBuilding } from '@/modules/buildings/building';
import { parseObjects } from '@/modules/city/objects';
import { getTemplate } from '@/modules/library/templates';
import { CityModel } from '@/modules/city/model';
import { getRailPreset, getRoadPreset } from '@/modules/library/linearPresets';
import { createDistrict, createEnterprise } from '@/modules/areas/areas';
import { createRailway, createRoad } from '@/modules/linear/linear';
import { templateRepository } from '@/modules/library/templateRepository';
import { templateFromBuilding } from '@/modules/library/userTemplates';

const passport = {
  name: 'Заводск', region: '', country: 'Россия', foundedYear: null,
  kind: 'city' as const, history: '', initialPopulation: null, description: '',
};

describe('локальное хранилище', () => {
  beforeEach(async () => { await db.projects.clear(); await db.objects.clear(); await db.templates.clear(); });

  it('сохранённый проект восстанавливается без потерь', async () => {
    const p = createProject(passport);
    p.view = { center: { x: 1500.5, y: -320 }, zoom: 0.25, showGrid: false, greenGround: false, mode: '3d', azimuth: 135, tilt: 62 };
    await projectRepository.put(p);
    expect(migrateProject(await projectRepository.get(p.id))).toEqual(p);
  });

  it('список сортируется по дате изменения, удаление работает', async () => {
    const a = createProject(passport, new Date('2026-01-01'));
    const b = createProject({ ...passport, name: 'Новый' }, new Date('2026-02-01'));
    await projectRepository.put(a);
    await projectRepository.put(b);
    expect((await projectRepository.list()).map((x) => x.id)).toEqual([b.id, a.id]);
    await projectRepository.remove(a.id);
    expect((await projectRepository.list()).map((x) => x.id)).toEqual([b.id]);
  });

  it('объекты сохраняются вместе с проектом и восстанавливаются без потерь', async () => {
    const p = createProject(passport);
    const model = new CityModel();
    const pending: import('@/types/objects').CityObject[] = [];
    model.setPersist((r) => pending.push(...r));
    const b = createBuilding({ projectId: p.id, template: getTemplate('khrushchevka-5')!, center: { x: 12.5, y: -40 }, rotation: 33 });
    model.add([b]);
    model.update([[b.id, { floors: 9, length: 70 }]], 'Правка');
    await projectRepository.commit(p, pending);

    const loaded = parseObjects(await projectRepository.listObjects(p.id), p.id);
    expect(loaded.skipped).toBe(0);
    expect(loaded.objects).toHaveLength(1);
    const lb = loaded.objects[0] as import('@/types/objects').BuildingObject;
    expect(lb.floors).toBe(9);
    expect(lb.length).toBe(70);
    expect(lb.center).toEqual({ x: 12.5, y: -40 });
    expect(lb.rotation).toBe(33);
  });

  it('удалённый объект хранится как надгробие и не загружается', async () => {
    const p = createProject(passport);
    const model = new CityModel();
    const pending: import('@/types/objects').CityObject[] = [];
    model.setPersist((r) => pending.push(...r));
    const b = createBuilding({ projectId: p.id, template: getTemplate('panel-9')!, center: { x: 0, y: 0 } });
    model.add([b]);
    model.remove([b.id]);
    await projectRepository.commit(p, pending);
    const raw = await projectRepository.listObjects(p.id);
    expect(raw).toHaveLength(1);
    expect(parseObjects(raw, p.id).objects).toHaveLength(0);
  });

  it('удаление проекта удаляет и его объекты, объекты других проектов не затрагиваются', async () => {
    const a = createProject(passport);
    const b = createProject({ ...passport, name: 'Другой' });
    const tpl = getTemplate('panel-5') ?? getTemplate('khrushchevka-5')!;
    await projectRepository.commit(a, [createBuilding({ projectId: a.id, template: tpl, center: { x: 0, y: 0 } })]);
    await projectRepository.commit(b, [createBuilding({ projectId: b.id, template: tpl, center: { x: 1, y: 1 } })]);
    await projectRepository.remove(a.id);
    expect(await projectRepository.listObjects(a.id)).toHaveLength(0);
    expect(await projectRepository.listObjects(b.id)).toHaveLength(1);
  });

  it('пользовательские шаблоны сохраняются, читаются и удаляются; повреждённые записи пропускаются', async () => {
    const b = createBuilding({ projectId: 'p', template: getTemplate('panel-9')!, center: { x: 0, y: 0 } });
    const t1 = templateFromBuilding(b, 'Первый', 'user:a', '2026-01-01T00:00:00.000Z');
    const t2 = templateFromBuilding(b, 'Второй', 'user:b', '2026-02-01T00:00:00.000Z');
    await templateRepository.put(t1);
    await templateRepository.put(t2);
    await db.templates.put({ id: 'user:bad', name: 'x', length: -5, width: 3 } as never);
    const res = await templateRepository.list();
    expect(res.templates.map((t) => t.id)).toEqual(['user:b', 'user:a']);
    expect(res.skipped).toBe(1);
    await templateRepository.remove('user:a');
    expect((await templateRepository.list()).templates.map((t) => t.id)).toEqual(['user:b']);
  });

  it('дороги и пути сохраняются и восстанавливаются вместе со зданиями', async () => {
    const p = createProject(passport);
    const model = new CityModel();
    const pending: import('@/types/objects').CityObject[] = [];
    model.setPersist((r) => pending.push(...r));
    const road = createRoad({ projectId: p.id, preset: getRoadPreset('road:arterial4')!, points: [{ x: 0, y: 0 }, { x: 250.5, y: 40 }, { x: 400, y: -20 }], curved: true });
    const rail = createRailway({ projectId: p.id, preset: getRailPreset('rail:double')!, points: [{ x: -50, y: 10 }, { x: 300, y: 10 }] });
    const b = createBuilding({ projectId: p.id, template: getTemplate('school')!, center: { x: 5, y: 60 } });
    model.add([road, rail, b]);
    model.update([[road.id, { lanes: 6, widthOverride: 30 }]], 'Правка');
    await projectRepository.commit(p, pending);
    const loaded = parseObjects(await projectRepository.listObjects(p.id), p.id);
    expect(loaded.skipped).toBe(0);
    expect(loaded.objects.map((o) => o.kind).sort()).toEqual(['building', 'railway', 'road']);
    const lr = loaded.objects.find((o) => o.kind === 'road') as import('@/types/objects').RoadObject;
    expect(lr.lanes).toBe(6);
    expect(lr.widthOverride).toBe(30);
    expect(lr.curved).toBe(true);
    expect(lr.points).toEqual(road.points);
  });

  it('районы и предприятия сохраняются вместе с годами и историей', async () => {
    const p = createProject(passport);
    const model = new CityModel();
    const pending: import('@/types/objects').CityObject[] = [];
    model.setPersist((r) => pending.push(...r));
    const sq = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 0, y: 200 }];
    const d = createDistrict({ projectId: p.id, points: sq, districtType: 'factory-zone', name: 'Северный' });
    const e = createEnterprise({ projectId: p.id, points: sq.map((q) => ({ x: q.x + 10, y: q.y + 10 })), name: 'Металлург' });
    model.add([d, e]);
    model.update([[e.id, { employees: 4200, yearBuilt: 1957, yearDemolished: 2003, history: 'Пущен в 1957 году.' }]], 'Карточка');
    await projectRepository.commit(p, pending);
    const loaded = parseObjects(await projectRepository.listObjects(p.id), p.id);
    expect(loaded.skipped).toBe(0);
    const le = loaded.objects.find((o) => o.kind === 'enterprise') as import('@/types/objects').EnterpriseObject;
    expect(le.employees).toBe(4200);
    expect(le.yearBuilt).toBe(1957);
    expect(le.yearDemolished).toBe(2003);
    expect(le.history).toBe('Пущен в 1957 году.');
    const ld = loaded.objects.find((o) => o.kind === 'district') as import('@/types/objects').DistrictObject;
    expect(ld.districtType).toBe('factory-zone');
    expect(ld.points).toEqual(d.points);
  });
});
