import {
  outboxKey, type Cursor, type LocalStore, type OutboxEntry, type PulledRecord, type PushResult, type RemoteStore, type SyncRecord, type SyncTable,
} from '@/modules/cloud/sync';

/** Сервер в памяти: те же правила, что в SQL-функциях sync_upsert_* (принимается только строго большая ревизия). */
export class MemoryRemote implements RemoteStore {
  rows = new Map<string, SyncRecord & { serverUpdatedAt: string; table: SyncTable }>();
  clock = 0;
  pushCalls = 0;
  failNext = false;
  private stamp(): string { return new Date(Date.UTC(2026, 0, 1, 0, 0, 0) + ++this.clock * 1000).toISOString(); }

  async push(table: SyncTable, records: SyncRecord[]): Promise<PushResult[]> {
    this.pushCalls++;
    if (this.failNext) { this.failNext = false; throw new Error('network'); }
    return records.map((r) => {
      const key = `${table}:${r.id}`;
      const cur = this.rows.get(key);
      if (cur && cur.rev >= r.rev) return { id: r.id, applied: false };
      this.rows.set(key, { ...JSON.parse(JSON.stringify(r)), serverUpdatedAt: this.stamp(), table });
      return { id: r.id, applied: true };
    });
  }

  async deleteProject(id: string): Promise<void> {
    for (const [k, v] of this.rows) if (v.table === 'objects' && v.projectId === id) this.rows.delete(k);
    const p = this.rows.get(`projects:${id}`);
    if (p) this.rows.set(`projects:${id}`, { ...p, deletedAt: 'deleted', rev: p.rev + 1_000_000, serverUpdatedAt: this.stamp() });
  }

  async pull(table: SyncTable, scope: { projectId?: string }, after: Cursor | null, limit: number): Promise<PulledRecord[]> {
    return [...this.rows.values()]
      .filter((r) => r.table === table && (!scope.projectId || r.projectId === scope.projectId))
      .filter((r) => !after || r.serverUpdatedAt > after.t || (r.serverUpdatedAt === after.t && r.id > after.id))
      .sort((a, b) => (a.serverUpdatedAt === b.serverUpdatedAt ? (a.id < b.id ? -1 : 1) : a.serverUpdatedAt < b.serverUpdatedAt ? -1 : 1))
      .slice(0, limit)
      .map(({ table: _t, ...r }) => JSON.parse(JSON.stringify(r)));
  }
}

export class MemoryLocal implements LocalStore {
  data = new Map<string, SyncRecord>();
  outbox = new Map<string, OutboxEntry>();
  cursors = new Map<string, Cursor>();
  async listOutbox() { return [...this.outbox.values()]; }
  async removeOutbox(entries: OutboxEntry[]) { for (const e of entries) this.outbox.delete(outboxKey(e)); }
  async read(table: SyncTable, id: string) { return this.data.get(`${table}:${id}`); }
  async applyRemote(table: SyncTable, rec: SyncRecord) { this.data.set(`${table}:${rec.id}`, JSON.parse(JSON.stringify(rec))); }
  async deleteProjectLocal(id: string) {
    for (const [k, v] of this.data) if (k === `projects:${id}` || (k.startsWith('objects:') && v.projectId === id)) this.data.delete(k);
  }
  async localProjectIds() { return [...this.data.keys()].filter((k) => k.startsWith('projects:')).map((k) => k.slice(9)); }
  async getCursor(scope: string) { return this.cursors.get(scope) ?? null; }
  async setCursor(scope: string, c: Cursor) { this.cursors.set(scope, c); }

  /** Локальная правка: запись + очередь отправки (как при сохранении). */
  save(table: SyncTable, id: string, rev: number, payload: Record<string, unknown>, projectId: string | null = null, deletedAt: string | null = null) {
    this.data.set(`${table}:${id}`, { id, rev, updatedAt: `t${rev}`, deletedAt, projectId, payload: { ...payload, id, rev, projectId, deletedAt } });
    this.outbox.set(`${table}:${id}`, { table, id, projectId, op: 'put' });
  }
  queueDeleteProject(id: string) {
    this.deleteProjectLocal(id);
    for (const k of [...this.outbox.keys()]) if (k.includes(id)) this.outbox.delete(k);
    this.outbox.set(`projects:${id}`, { table: 'projects', id, projectId: null, op: 'delete' });
  }
}

