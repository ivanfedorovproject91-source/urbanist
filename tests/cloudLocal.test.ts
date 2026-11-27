import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, UrbanistDB } from '@/database/db';
import { createBuilding } from '@/modules/buildings/building';
import { createProject } from '@/modules/city/createProject';
import { createDexieLocal } from '@/modules/cloud/localDexie';
import { runSync } from '@/modules/cloud/sync';
import { templateRepository } from '@/modules/library/templateRepository';
import { getTemplate } from '@/modules/library/templates';
import { templateFromBuilding } from '@/modules/library/userTemplates';
import { parseObjects } from '@/modules/city/objects';
import { exportFileName } from '@/modules/save/exchange';
import { importProjectText, loadProjectExport } from '@/modules/save/exchangeStorage';
import { projectRepository } from '@/modules/save/projectRepository';
import { MemoryRemote } from './helpers/syncMemory';

const passport = { name: 'Облачный', region: '', country: 'Россия', foundedYear: null, kind: 'city' as const, history: '', initialPopulation: null, description: '' };

async function clearAll() {
  await db.projects.clear(); await db.objects.clear(); await db.templates.clear(); await db.outbox.clear(); await db.syncCursors.clear();
}

describe('локальное хранилище: очередь отправки в облако', () => {
  beforeEach(clearAll);

  it('сохранение проекта и объектов ставит записи в очередь в той же транзакции', async () => {
    const p = createProject(passport);
    const b = createBuilding({ projectId: p.id, template: getTemplate('school')!, center: { x: 1, y: 2 } });
    await projectRepository.commit(p, [b]);
    const keys = (await db.outbox.toArray()).map((r) => r.key).sort();
    expect(keys).toEqual([`objects:${b.id}`, `projects:${p.id}`].sort());
    expect((await db.outbox.toArray()).every((r) => r.op === 'put')).toBe(true);
  });

  it('удаление проекта убирает накопленные отправки и ставит удаление в облаке', async () => {
    const p = createProject(passport);
    await projectRepository.commit(p, [createBuilding({ projectId: p.id, template: getTemplate('school')!, center: { x: 0, y: 0 } })]);
    await projectRepository.remove(p.id);
    const rows = await db.outbox.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ table: 'projects', id: p.id, op: 'delete' });
    expect(await db.objects.count()).toBe(0);
  });

  it('шаблон удаляется мягко: скрыт в списке, остаётся в базе и в очереди', async () => {
    const b = createBuilding({ projectId: 'p', template: getTemplate('panel-9')!, center: { x: 0, y: 0 } });
    const t = templateFromBuilding(b, 'Шаблон', 'user:x1');
    await templateRepository.put(t);
    await templateRepository.remove('user:x1');
    expect((await templateRepository.list()).templates).toHaveLength(0);
    const raw = await db.templates.get('user:x1');
    expect(raw?.deletedAt).toBeTruthy();
    expect((await db.outbox.get('templates:user:x1'))?.op).toBe('put');
  });

  it('обновление базы с версии 3 ставит имеющиеся данные в очередь', async () => {
    const name = 'upgrade-test';
    const old = new Dexie(name);
    old.version(3).stores({ projects: 'id, updatedAt', objects: 'id, projectId, updatedAt', templates: 'id, updatedAt' });
    await old.table('projects').put({ id: 'p1', updatedAt: 'x' });
    await old.table('objects').put({ id: 'o1', projectId: 'p1', updatedAt: 'x' });
    old.close();
    const upgraded = new UrbanistDB(name);
    await upgraded.open();
    expect((await upgraded.outbox.toArray()).map((r) => r.key).sort()).toEqual(['objects:o1', 'projects:p1']);
    upgraded.close();
  });
});

describe('адаптер синхронизации к Dexie', () => {
  beforeEach(clearAll);

  it('полный круг: отправка в облако, потеря локальных данных, восстановление из облака', async () => {
    const p = createProject(passport);
    const objs = [
      createBuilding({ projectId: p.id, template: getTemplate('school')!, center: { x: 10.5, y: -4 }, rotation: 20 }),
      createBuilding({ projectId: p.id, template: getTemplate('panel-9')!, center: { x: 99, y: 5 } }),
    ];
    await projectRepository.commit(p, objs);
    const remote = new MemoryRemote();
    const local = createDexieLocal();

    const first = await runSync(local, remote);
    expect(first.pushed).toBe(3);
    expect(await db.outbox.count()).toBe(0);

    await db.projects.clear(); await db.objects.clear(); await db.syncCursors.clear();
    const second = await runSync(local, remote);
    expect(second.pulled).toBe(3);
    expect(second.changedProjects).toEqual([p.id]);
    expect(await db.outbox.count()).toBe(0); // полученное не отправляется обратно
    const restored = parseObjects(await projectRepository.listObjects(p.id), p.id).objects;
    expect(restored.map((o) => o.id).sort()).toEqual(objs.map((o) => o.id).sort());
    expect((await projectRepository.get(p.id)) as unknown).toMatchObject({ id: p.id, name: p.name });
  });

  it('повреждённые данные из облака не записываются', async () => {
    const local = createDexieLocal();
    await local.applyRemote('objects', { id: 'bad', rev: 5, updatedAt: '', deletedAt: null, projectId: 'p', payload: { kind: 'building', id: 'bad', projectId: 'p', length: -1 } });
    await local.applyRemote('projects', { id: 'bad', rev: 5, updatedAt: '', deletedAt: null, projectId: null, payload: { nonsense: true } });
    expect(await db.objects.count()).toBe(0);
    expect(await db.projects.count()).toBe(0);
  });
});

describe('экспорт и импорт через хранилище', () => {
  beforeEach(clearAll);

  it('импорт создаёт новый проект; повторный импорт не затирает существующие данные', async () => {
    const p = createProject(passport);
    const b = createBuilding({ projectId: p.id, template: getTemplate('hospital')!, center: { x: 5, y: 5 } });
    await projectRepository.commit(p, [b]);
    const { text } = await loadProjectExport(p.id);
    const one = await importProjectText(text);
    const two = await importProjectText(text);
    expect(new Set([p.id, one.projectId, two.projectId]).size).toBe(3);
    expect(await db.projects.count()).toBe(3);
    expect(await db.objects.count()).toBe(3);
    expect(new Set((await db.objects.toArray()).map((o) => o.id)).size).toBe(3);
    expect(exportFileName(p)).toContain('.urbanist.json');
  });
});
