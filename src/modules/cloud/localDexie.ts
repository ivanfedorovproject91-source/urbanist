import { db } from '@/database/db';
import { parseObject } from '@/modules/city/objects';
import { parseTemplate } from '@/modules/library/userTemplates';
import { migrateProject } from '@/modules/save/schema';
import type { Cursor, LocalStore, OutboxEntry, SyncRecord, SyncTable } from '@/modules/cloud/sync';
import type { CityObject } from '@/types/objects';
import type { CityProject } from '@/types/project';

const templateRev = (t: { updatedAt?: string; createdAt?: string }): number => {
  const ms = Date.parse(t.updatedAt ?? t.createdAt ?? '');
  return Number.isFinite(ms) ? ms : 0;
};

/** Адаптер движка синхронизации к локальной базе (Dexie). */
export function createDexieLocal(): LocalStore {
  return {
    async listOutbox(): Promise<OutboxEntry[]> {
      const rows = await db.outbox.toArray();
      return rows.map(({ table, id, projectId, op }) => ({ table, id, projectId, op }));
    },

    async removeOutbox(entries: OutboxEntry[]): Promise<void> {
      await db.outbox.bulkDelete(entries.map((e) => `${e.table}:${e.id}`));
    },

    async read(table: SyncTable, id: string): Promise<SyncRecord | undefined> {
      if (table === 'projects') {
        const p = await db.projects.get(id);
        return p ? { id, rev: p.rev, updatedAt: p.updatedAt, deletedAt: null, projectId: null, payload: p } : undefined;
      }
      if (table === 'objects') {
        const o = await db.objects.get(id);
        return o ? { id, rev: o.rev, updatedAt: o.updatedAt, deletedAt: o.deletedAt, projectId: o.projectId, payload: o } : undefined;
      }
      const t = await db.templates.get(id);
      return t ? { id, rev: templateRev(t), updatedAt: t.updatedAt ?? t.createdAt ?? '', deletedAt: t.deletedAt ?? null, projectId: null, payload: t } : undefined;
    },

    /** Данные из облака не доверенные: перед записью проходят ту же проверку и миграцию, что и данные из файла. */
    async applyRemote(table: SyncTable, rec: SyncRecord): Promise<void> {
      if (table === 'projects') {
        let project: CityProject;
        try { project = migrateProject(rec.payload); } catch { return; }
        await db.projects.put({ ...project, rev: rec.rev });
      } else if (table === 'objects') {
        if (!rec.projectId) return;
        const o = parseObject(rec.payload, rec.projectId);
        if (o) await db.objects.put({ ...o, rev: rec.rev } as CityObject);
      } else {
        const t = parseTemplate(rec.payload);
        if (t) await db.templates.put(t);
      }
    },

    async deleteProjectLocal(id: string): Promise<void> {
      await db.transaction('rw', db.projects, db.objects, db.outbox, db.voxels, async () => {
        await db.voxels.delete(id);
        await db.objects.where('projectId').equals(id).delete();
        await db.projects.delete(id);
        await db.outbox.where('projectId').equals(id).delete();
        await db.outbox.delete(`projects:${id}`);
      });
    },

    async localProjectIds(): Promise<string[]> {
      return (await db.projects.toCollection().primaryKeys()) as string[];
    },

    async getCursor(scope: string): Promise<Cursor | null> {
      return (await db.syncCursors.get(scope))?.cursor ?? null;
    },

    async setCursor(scope: string, cursor: Cursor): Promise<void> {
      await db.syncCursors.put({ key: scope, cursor });
    },
  };
}
