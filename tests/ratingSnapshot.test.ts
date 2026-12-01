import { ownIds } from '@/modules/rating/service';
import { describe, expect, it } from 'vitest';
import { buildSnapshot, contentHash, countChanges, diffAgainstBase, mergeChanges, parseSnapshot, type CollabBase } from '@/modules/rating/snapshot';
import { house, project, row } from './helpers/cityFixtures';

/** Копия соавтора: новые локальные идентификаторы и запомненное исходное состояние. */
function copyOf(objects: ReturnType<typeof row>) {
  const base: CollabBase = {};
  const mine = objects.map((o) => {
    const local = { ...o, id: `local-${o.id}`, projectId: 'copy' };
    base[local.id] = { origin: o.id, hash: contentHash(o) };
    return local;
  });
  return { base, mine };
}

describe('снимок города', () => {
  it('не раскрывает локальный проект и владельца, разбирается обратно', () => {
    const snap = buildSnapshot({ ...project('Север', 'secret-id'), ownerId: 'owner' }, row(3, 'secret-id'), 'public');
    expect(JSON.stringify(snap)).not.toContain('secret-id');
    expect(JSON.stringify(snap)).not.toContain('owner"');
    expect(parseSnapshot(JSON.parse(JSON.stringify(snap))).objects).toHaveLength(3);
  });

  it('отбрасывает мусор и повторы', () => {
    const snap = buildSnapshot(project('Север'), [house('a', 0), house('a', 200)]);
    expect(parseSnapshot({ ...snap, objects: [...snap.objects, { kind: 'nope' }] }).objects).toHaveLength(1);
    expect(() => parseSnapshot({ format: 'другое' })).toThrow();
  });
});

describe('правки соавтора', () => {
  const author = row(4);

  it('копия без изменений не даёт правок', () => {
    const { base, mine } = copyOf(author);
    const d = diffAgainstBase(base, mine.map((o) => ({ ...o, rev: 7, updatedAt: '2027-01-01' })));
    expect(countChanges(d)).toEqual({ added: 0, changed: 0, removed: 0 });
  });

  it('изменение, добавление и удаление переносятся автору', () => {
    const { base, mine } = copyOf(author);
    const edited = [{ ...mine[0], floors: 12 }, mine[1], mine[2], house('new', 999, 999, 'copy')];
    const d = diffAgainstBase(base, edited);
    expect(countChanges(d)).toEqual({ added: 1, changed: 1, removed: 1 });
    const m = mergeChanges(author, d, 'p1', 'now');
    expect(m).toMatchObject({ applied: 3, conflicts: 0 });
    expect(m.records.find((r) => r.id === 'b0')).toMatchObject({ floors: 12, projectId: 'p1', rev: 1 });
    expect(m.records.find((r) => r.id === 'b3')?.deletedAt).toBe('now');
    expect(m.records.find((r) => r.id === 'new')?.projectId).toBe('p1');
  });

  it('то, что автор изменил сам, не перезаписывается и не удаляется', () => {
    const { base, mine } = copyOf(author);
    const d = diffAgainstBase(base, [{ ...mine[0], floors: 12 }, mine[1], mine[2]]);
    const authorNow = author.map((o) => (o.id === 'b0' || o.id === 'b3' ? { ...o, floors: 3 } : o));
    expect(mergeChanges(authorNow, d, 'p1', 'now')).toMatchObject({ applied: 0, conflicts: 2, records: [] });
  });

  it('повторный приём тех же правок не добавляет здания второй раз', () => {
    const { base, mine } = copyOf(author);
    const d = diffAgainstBase(base, [...mine, house('new', 999, 999, 'copy')]);
    const accept = (current: typeof author) => mergeChanges(current, { ...d, upserts: ownIds(d, 'proposal-1') }, 'p1', 'now');
    const first = accept(author);
    expect(first.applied).toBe(1);
    expect(first.records[0].id).not.toBe('new');
    expect(accept([...author, ...(first.records as typeof author)])).toMatchObject({ applied: 0, records: [] });
  });
});
