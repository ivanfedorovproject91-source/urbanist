import { boundsOfObject } from '@/modules/city/objects';
import type { Cursor, PulledRecord, PushResult, RemoteStore, SyncRecord, SyncTable } from '@/modules/cloud/sync';
import type { CityObject } from '@/types/objects';

/**
 * Адаптер движка синхронизации к Supabase (PostgREST + функции sync_upsert_* из миграции).
 * Не проверен на реальном проекте Supabase: см. docs/SUPABASE.md, раздел «Проверка».
 */

/** Минимальный структурный тип клиента Supabase (достаточно для этого адаптера). */
export interface SupabaseLike {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
  from(table: string): {
    select(cols: string): FilterBuilder;
  };
}
interface FilterBuilder extends PromiseLike<{ data: unknown; error: { message: string } | null }> {
  eq(col: string, v: unknown): FilterBuilder;
  or(filter: string): FilterBuilder;
  order(col: string, opts?: { ascending: boolean }): FilterBuilder;
  limit(n: number): FilterBuilder;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(what: string, err: { message: string }): never {
  throw new Error(`${what}: ${err.message}`);
}

function toPushResults(data: unknown): PushResult[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isRec).map((r) => ({ id: String(r.out_id), applied: r.out_applied === true }));
}

export function createSupabaseRemote(client: SupabaseLike): RemoteStore {
  return {
    async push(table: SyncTable, records: SyncRecord[]): Promise<PushResult[]> {
      if (table === 'projects') {
        const rows = records.map((r) => ({ id: r.id, name: String((r.payload as { name?: string }).name ?? ''), doc: r.payload, rev: r.rev, deleted_at: null }));
        const { data, error } = await client.rpc('sync_upsert_projects', { p_rows: rows });
        if (error) fail('Отправка проектов', error);
        return toPushResults(data);
      }
      if (table === 'objects') {
        const rows = records.map((r) => {
          const o = r.payload as CityObject;
          const b = boundsOfObject(o);
          // Колонка kind — служебная: клиент читает объект целиком из data. Объекты окружения записываются с kind
          // 'building', чтобы базы, созданные по первой миграции (там kind ограничен списком), принимали их без изменений.
          const kind = o.kind === 'feature' ? 'building' : o.kind;
          return { id: r.id, project_id: r.projectId, kind, rev: r.rev, deleted_at: r.deletedAt, data: o, min_x: b.minX, min_y: b.minY, max_x: b.maxX, max_y: b.maxY };
        });
        const { data, error } = await client.rpc('sync_upsert_objects', { p_rows: rows });
        if (error) fail('Отправка объектов', error);
        return toPushResults(data);
      }
      const rows = records.map((r) => ({ id: r.id, data: r.payload, client_updated_at: r.updatedAt || new Date(r.rev).toISOString(), deleted_at: r.deletedAt }));
      const { data, error } = await client.rpc('sync_upsert_templates', { p_rows: rows });
      if (error) fail('Отправка шаблонов', error);
      return toPushResults(data);
    },

    async deleteProject(id: string): Promise<void> {
      const { error } = await client.rpc('sync_delete_project', { p_id: id });
      if (error) fail('Удаление проекта в облаке', error);
    },

    async pull(table: SyncTable, scope: { projectId?: string }, after: Cursor | null, limit: number): Promise<PulledRecord[]> {
      const cols = table === 'projects' ? 'id,rev,deleted_at,updated_at,doc' : table === 'objects' ? 'id,project_id,rev,deleted_at,updated_at,data' : 'id,data,deleted_at,updated_at,client_updated_at';
      const name = table === 'projects' ? 'projects' : table === 'objects' ? 'objects' : 'user_templates';
      let q = client.from(name).select(cols);
      if (table === 'objects' && scope.projectId) q = q.eq('project_id', scope.projectId);
      // ключевая пагинация по (updated_at, id): устойчива к записям с одинаковым временем
      if (after) q = after.id ? q.or(`updated_at.gt.${after.t},and(updated_at.eq.${after.t},id.gt.${after.id})`) : q.or(`updated_at.gt.${after.t}`);
      const { data, error } = await q.order('updated_at', { ascending: true }).order('id', { ascending: true }).limit(limit);
      if (error) fail('Получение изменений', error);
      const rows = Array.isArray(data) ? data.filter(isRec) : [];
      return rows.map((row): PulledRecord => {
        const serverUpdatedAt = String(row.updated_at);
        const deletedAt = typeof row.deleted_at === 'string' ? row.deleted_at : null;
        if (table === 'projects') {
          const doc = row.doc as { updatedAt?: string };
          return { id: String(row.id), rev: Number(row.rev), updatedAt: doc?.updatedAt ?? serverUpdatedAt, deletedAt, projectId: null, payload: row.doc, serverUpdatedAt };
        }
        if (table === 'objects') {
          const o = row.data as { updatedAt?: string };
          return { id: String(row.id), rev: Number(row.rev), updatedAt: o?.updatedAt ?? serverUpdatedAt, deletedAt, projectId: String(row.project_id), payload: row.data, serverUpdatedAt };
        }
        const t = row.data as { updatedAt?: string; createdAt?: string };
        const ms = Date.parse(t?.updatedAt ?? t?.createdAt ?? '');
        return { id: String(row.id), rev: Number.isFinite(ms) ? ms : 0, updatedAt: t?.updatedAt ?? '', deletedAt, projectId: null, payload: row.data, serverUpdatedAt };
      });
    },
  };
}
