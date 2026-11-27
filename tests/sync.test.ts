import { describe, expect, it } from 'vitest';
import { runSync, stableStringify, type LocalStore } from '@/modules/cloud/sync';
import { MemoryLocal, MemoryRemote } from './helpers/syncMemory';

const P = 'proj-1';
function seeded(): MemoryLocal {
  const a = new MemoryLocal();
  a.save('projects', P, 1, { name: 'Город' });
  for (let i = 1; i <= 5; i++) a.save('objects', `o${i}`, 1, { name: `Объект ${i}` }, P);
  return a;
}

describe('синхронизация', () => {
  it('отправляет проект и объекты, очередь очищается', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    const rep = await runSync(a, remote);
    expect(rep.pushed).toBe(6);
    expect(rep.rejected).toBe(0);
    expect(a.outbox.size).toBe(0);
    expect(remote.rows.size).toBe(6);
  });

  it('второе устройство получает всё; повторная синхронизация ничего не меняет', async () => {
    const remote = new MemoryRemote();
    await runSync(seeded(), remote);
    const b = new MemoryLocal();
    const rep = await runSync(b, remote);
    expect(rep.pulled).toBe(6);
    expect(rep.changedProjects).toEqual([P]);
    expect(b.data.size).toBe(6);
    expect(b.outbox.size).toBe(0); // полученное не отправляется обратно
    const again = await runSync(b, remote);
    expect(again.pulled).toBe(0);
    expect(again.pushed).toBe(0);
    expect(b.cursors.has('projects')).toBe(true);
    expect(b.cursors.has(`objects:${P}`)).toBe(true);
  });

  it('правка на одном устройстве доходит до другого', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    a.save('objects', 'o3', 2, { name: 'Переименован' }, P);
    expect((await runSync(a, remote)).pushed).toBe(1);
    const rep = await runSync(b, remote);
    expect(rep.pulled).toBe(1);
    expect((b.data.get('objects:o3')!.payload as { name: string }).name).toBe('Переименован');
    expect(b.data.get('objects:o3')!.rev).toBe(2);
  });

  it('конфликт при равных ревизиях: побеждает отправивший первым, у обоих устройств итог одинаков', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    a.save('objects', 'o1', 2, { name: 'правка A' }, P);
    b.save('objects', 'o1', 2, { name: 'правка B' }, P);
    await runSync(a, remote);
    const rep = await runSync(b, remote);
    expect(rep.rejected).toBe(1);
    expect(rep.conflicts).toBe(1); // локальная версия заменена серверной при равных ревизиях — это учитывается как конфликт
    expect((b.data.get('objects:o1')!.payload as { name: string }).name).toBe('правка A');
    expect(b.outbox.size).toBe(0);
    const aSide = (a.data.get('objects:o1')!.payload as { name: string }).name;
    expect(aSide).toBe('правка A');
  });

  it('большая ревизия выигрывает независимо от порядка отправки', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    a.save('objects', 'o2', 2, { name: 'A' }, P);
    b.save('objects', 'o2', 3, { name: 'B (больше правок)' }, P);
    await runSync(a, remote);
    const rep = await runSync(b, remote);
    expect(rep.pushed).toBe(1);
    await runSync(a, remote);
    expect((a.data.get('objects:o2')!.payload as { name: string }).name).toBe('B (больше правок)');
  });

  it('удалённый объект распространяется как «надгробие»', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    a.save('objects', 'o4', 2, { name: 'Объект 4' }, P, '2026-02-02T00:00:00.000Z');
    await runSync(a, remote);
    await runSync(b, remote);
    expect(b.data.get('objects:o4')!.deletedAt).toBe('2026-02-02T00:00:00.000Z');
  });

  it('удаление проекта: сервер помечает, другое устройство удаляет у себя проект и объекты', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    a.queueDeleteProject(P);
    await runSync(a, remote);
    expect(a.outbox.size).toBe(0);
    const rep = await runSync(b, remote);
    expect(rep.deletedProjects).toBe(1);
    expect(b.data.size).toBe(0);
    // устройство, удалявшее проект, не «воскрешает» его при получении
    const rep2 = await runSync(a, remote);
    expect(rep2.pulled).toBe(0);
    expect(a.data.size).toBe(0);
  });

  it('постраничное получение и пакетная отправка', async () => {
    const remote = new MemoryRemote();
    const a = new MemoryLocal();
    a.save('projects', P, 1, { name: 'Город' });
    for (let i = 1; i <= 25; i++) a.save('objects', `o${String(i).padStart(2, '0')}`, 1, { i }, P);
    await runSync(a, remote, { batchSize: 10 });
    expect(remote.pushCalls).toBe(1 + 3); // проекты + три пакета объектов
    const b = new MemoryLocal();
    const rep = await runSync(b, remote, { pullLimit: 4 });
    expect(rep.pulled).toBe(26);
    expect(b.data.size).toBe(26);
  });

  it('при сбое сети очередь сохраняется и отправка продолжается позже', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    remote.failNext = true;
    await expect(runSync(a, remote)).rejects.toThrow('network');
    expect(a.outbox.size).toBe(6);
    const rep = await runSync(a, remote);
    expect(rep.pushed).toBe(6);
    expect(a.outbox.size).toBe(0);
  });

  it('несохранённая локальная правка новее серверной версии не затирается при получении', async () => {
    const remote = new MemoryRemote();
    const a = seeded();
    await runSync(a, remote);
    const b = new MemoryLocal();
    await runSync(b, remote);
    // у B правка появилась уже после отправки очереди, до получения
    b.save('objects', 'o5', 2, { name: 'новая правка' }, P);
    const local: LocalStore = b;
    const pendingAfterPush = await local.listOutbox();
    expect(pendingAfterPush).toHaveLength(1);
    // имитируем: сервер отдаёт старую версию (rev 1) — она не должна заменить локальную rev 2
    remote.rows.set('objects:o5', { ...remote.rows.get('objects:o5')!, serverUpdatedAt: '2026-06-01T00:00:00.000Z' });
    const rep = await runSync(b, remote);
    expect(rep.pushed).toBe(1);
    expect(b.data.get('objects:o5')!.rev).toBe(2);
  });

  it('шаблоны синхронизируются по времени изменения', async () => {
    const remote = new MemoryRemote();
    const a = new MemoryLocal();
    a.save('templates', 'user:t1', 1000, { name: 'Мой дом' });
    await runSync(a, remote);
    const b = new MemoryLocal();
    const rep = await runSync(b, remote);
    expect(rep.pulled).toBe(1);
    expect((b.data.get('templates:user:t1')!.payload as { name: string }).name).toBe('Мой дом');
    a.save('templates', 'user:t1', 2000, { name: 'Переименован' });
    await runSync(a, remote);
    await runSync(b, remote);
    expect((b.data.get('templates:user:t1')!.payload as { name: string }).name).toBe('Переименован');
  });

  it('порядок ключей в jsonb не считается изменением', () => {
    expect(stableStringify({ b: 1, a: { d: [1, { y: 1, x: 2 }], c: null } })).toBe(stableStringify({ a: { c: null, d: [1, { x: 2, y: 1 }] }, b: 1 }));
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }));
  });
});
