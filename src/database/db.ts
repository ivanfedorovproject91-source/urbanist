import Dexie, { type Table } from 'dexie';
import type { CityProject } from '@/types/project';
import type { CityObject } from '@/types/objects';
import type { BuildingTemplate } from '@/modules/library/templates';
import type { Cursor, OutboxEntry } from '@/modules/cloud/sync';

export interface OutboxRow extends OutboxEntry { key: string; queuedAt: string }
export interface CursorRow { key: string; cursor: Cursor }
/** Сведения о городе в общем рейтинге: публикация, копия соавтора. Только на этом устройстве, в облако не уходят. */
export interface RatingMetaRow { key: string; value: unknown }
/** Кубики одного проекта (кубический режим). Хранятся отдельно от объектов конструктора. */
export interface VoxelRow { projectId: string; data: unknown; updatedAt: string }

/**
 * Локальная база (IndexedDB).
 * v1: проекты. v2: объекты города отдельными записями (сохраняются поштучно, с «надгробиями»).
 * v3: пользовательские шаблоны зданий.
 * v4: очередь отправки в облако (outbox) и курсоры получения изменений. При обновлении с версии 3 существующие
 *     данные сразу ставятся в очередь, поэтому при первом входе в облако отправляется всё накопленное.
 * v5: сведения об общем рейтинге.
 * v6: кубики кубического режима (пока только на этом устройстве, в облако не уходят).
 */
export class UrbanistDB extends Dexie {
  projects!: Table<CityProject, string>;
  objects!: Table<CityObject, string>;
  /** Пользовательская библиотека шаблонов: общая для всех проектов пользователя. */
  templates!: Table<BuildingTemplate, string>;
  outbox!: Table<OutboxRow, string>;
  syncCursors!: Table<CursorRow, string>;
  ratingMeta!: Table<RatingMetaRow, string>;
  voxels!: Table<VoxelRow, string>;

  constructor(name = 'urbanist') {
    super(name);
    this.version(1).stores({ projects: 'id, updatedAt' });
    this.version(2).stores({ projects: 'id, updatedAt', objects: 'id, projectId, updatedAt' });
    this.version(3).stores({ projects: 'id, updatedAt', objects: 'id, projectId, updatedAt', templates: 'id, updatedAt' });
    this.version(4)
      .stores({
        projects: 'id, updatedAt',
        objects: 'id, projectId, updatedAt',
        templates: 'id, updatedAt',
        outbox: 'key, table, projectId',
        syncCursors: 'key',
      })
      .upgrade(async (tx) => {
        const now = new Date().toISOString();
        const rows: OutboxRow[] = [];
        for (const p of await tx.table('projects').toArray()) rows.push({ key: `projects:${p.id}`, table: 'projects', id: p.id, projectId: null, op: 'put', queuedAt: now });
        for (const o of await tx.table('objects').toArray()) rows.push({ key: `objects:${o.id}`, table: 'objects', id: o.id, projectId: o.projectId, op: 'put', queuedAt: now });
        for (const t of await tx.table('templates').toArray()) rows.push({ key: `templates:${t.id}`, table: 'templates', id: t.id, projectId: null, op: 'put', queuedAt: now });
        if (rows.length > 0) await tx.table('outbox').bulkPut(rows);
      });
    this.version(5).stores({ ratingMeta: 'key' });
    this.version(6).stores({ voxels: 'projectId' });
  }
}

export const db = new UrbanistDB();

export const outboxRow = (table: OutboxEntry['table'], id: string, projectId: string | null, op: OutboxEntry['op'] = 'put'): OutboxRow => ({
  key: `${table}:${id}`, table, id, projectId, op, queuedAt: new Date().toISOString(),
});
