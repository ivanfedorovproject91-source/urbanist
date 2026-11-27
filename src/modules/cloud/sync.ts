/**
 * Движок синхронизации «локальное хранилище ↔ облако». Не зависит от Dexie и Supabase: работает через два
 * интерфейса (LocalStore, RemoteStore), поэтому проверяется тестами с запоминающими заглушками.
 *
 * Протокол:
 *  1. Каждая локальная запись, изменённая при сохранении, ставится в очередь (outbox).
 *  2. Отправка: проекты → объекты → шаблоны, пакетами. Сервер принимает запись только если её ревизия строго больше
 *     серверной; отклонённые записи не повторяются, их судьбу решает следующий шаг.
 *  3. Получение: изменения сервера после курсора (updated_at, id) с небольшим перекрытием по времени. Правило
 *     конфликтов для каждой записи: побеждает бо́льшая ревизия; при равных ревизиях и разном содержимом побеждает сервер.
 *     Это «последняя запись побеждает» на уровне объекта, а не слияние полей.
 *  4. Удаления: объекты — «надгробия» (deletedAt) как обычные записи; проект — отдельная операция удаления.
 */

export type SyncTable = 'projects' | 'objects' | 'templates';

export interface OutboxEntry {
  table: SyncTable;
  id: string;
  projectId: string | null;
  op: 'put' | 'delete';
}

export const outboxKey = (e: Pick<OutboxEntry, 'table' | 'id'>): string => `${e.table}:${e.id}`;

/** Запись в нейтральном виде. Для шаблонов rev — время изменения в миллисекундах. */
export interface SyncRecord {
  id: string;
  rev: number;
  updatedAt: string;
  deletedAt: string | null;
  projectId: string | null;
  payload: unknown;
}

export interface Cursor { t: string; id: string }

export interface LocalStore {
  listOutbox(): Promise<OutboxEntry[]>;
  removeOutbox(entries: OutboxEntry[]): Promise<void>;
  /** Текущая локальная запись (в том числе «надгробие») или undefined. */
  read(table: SyncTable, id: string): Promise<SyncRecord | undefined>;
  /** Записать запись, полученную с сервера (в очередь отправки не попадает). */
  applyRemote(table: SyncTable, rec: SyncRecord): Promise<void>;
  /** Удалить проект и его объекты локально (удаление пришло с сервера). */
  deleteProjectLocal(id: string): Promise<void>;
  localProjectIds(): Promise<string[]>;
  getCursor(scope: string): Promise<Cursor | null>;
  setCursor(scope: string, c: Cursor): Promise<void>;
}

export interface PushResult { id: string; applied: boolean }
export type PulledRecord = SyncRecord & { serverUpdatedAt: string };

export interface RemoteStore {
  push(table: SyncTable, records: SyncRecord[]): Promise<PushResult[]>;
  deleteProject(id: string): Promise<void>;
  /** Не более limit записей с (serverUpdatedAt, id) строго после курсора, по возрастанию. */
  pull(table: SyncTable, scope: { projectId?: string }, after: Cursor | null, limit: number): Promise<PulledRecord[]>;
}

export interface SyncOptions {
  batchSize?: number;
  pullLimit?: number;
  /** Перекрытие окна получения, мс: страхует от транзакций, зафиксированных «задним числом». */
  overlapMs?: number;
}

export interface SyncReport {
  pushed: number;
  /** Отправленные записи, которые сервер не принял (на сервере ревизия не меньше). */
  rejected: number;
  pulled: number;
  /** Записи, где локальная версия была заменена серверной вопреки несохранённой локальной правке. */
  conflicts: number;
  deletedProjects: number;
  /** Проекты, в которых получены изменения (для обновления открытого проекта). */
  changedProjects: string[];
}

/** Сериализация с отсортированными ключами: jsonb на сервере меняет порядок ключей. */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

const sameRecord = (a: SyncRecord, b: SyncRecord): boolean =>
  a.rev === b.rev && a.deletedAt === b.deletedAt && stableStringify(a.payload) === stableStringify(b.payload);

const shiftIso = (iso: string, ms: number): string => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + ms).toISOString() : iso;
};

export async function runSync(local: LocalStore, remote: RemoteStore, opts: SyncOptions = {}): Promise<SyncReport> {
  const batchSize = opts.batchSize ?? 200;
  const pullLimit = opts.pullLimit ?? 1000;
  const overlapMs = opts.overlapMs ?? 5000;
  const report: SyncReport = { pushed: 0, rejected: 0, pulled: 0, conflicts: 0, deletedProjects: 0, changedProjects: [] };
  const changed = new Set<string>();

  // ---- 1. отправка ----
  const outbox = await local.listOutbox();
  for (const e of outbox.filter((x) => x.op === 'delete' && x.table === 'projects')) {
    await remote.deleteProject(e.id);
    await local.removeOutbox([e]);
  }
  for (const table of ['projects', 'objects', 'templates'] as const) {
    const entries = outbox.filter((x) => x.table === table && x.op === 'put');
    for (let i = 0; i < entries.length; i += batchSize) {
      const chunk = entries.slice(i, i + batchSize);
      const records: SyncRecord[] = [];
      const consumed: OutboxEntry[] = [];
      for (const e of chunk) {
        const r = await local.read(table, e.id);
        consumed.push(e);
        if (r) records.push(r);
      }
      if (records.length > 0) {
        const results = await remote.push(table, records);
        for (const res of results) { if (res.applied) report.pushed++; else report.rejected++; }
      }
      await local.removeOutbox(consumed);
    }
  }

  // ---- 2. получение ----
  const pending = new Map((await local.listOutbox()).map((e) => [outboxKey(e), e]));

  const accept = async (table: SyncTable, rec: PulledRecord, projectScope: string | null): Promise<void> => {
    const mine = await local.read(table, rec.id);
    if (mine && sameRecord(mine, rec)) return;
    const entry = pending.get(outboxKey({ table, id: rec.id }));
    if (mine && rec.rev < mine.rev) return; // локальная версия новее — уйдёт при следующей отправке
    if (mine && entry) {
      report.conflicts++;
      await local.removeOutbox([entry]);
      pending.delete(outboxKey(entry));
    } else if (mine && rec.rev === mine.rev) {
      report.conflicts++; // равные ревизии, разное содержимое: побеждает сервер
    }
    await local.applyRemote(table, rec);
    report.pulled++;
    changed.add(projectScope ?? rec.projectId ?? rec.id);
  };

  const pullAll = async (table: SyncTable, scopeKey: string, scope: { projectId?: string }, handle: (r: PulledRecord) => Promise<void>): Promise<void> => {
    let cursor = await local.getCursor(scopeKey);
    for (;;) {
      const page = await remote.pull(table, scope, cursor, pullLimit);
      for (const r of page) await handle(r);
      if (page.length > 0) {
        const last = page[page.length - 1];
        cursor = { t: shiftIso(last.serverUpdatedAt, -overlapMs), id: '' };
        await local.setCursor(scopeKey, cursor);
      }
      if (page.length < pullLimit) break;
      // следующая страница строго после последней записи: курсор перекрытия только для сохранения
      cursor = { t: last(page).serverUpdatedAt, id: last(page).id };
    }
  };

  await pullAll('projects', 'projects', {}, async (r) => {
    if (r.deletedAt) {
      if (await local.read('projects', r.id)) {
        await local.deleteProjectLocal(r.id);
        report.deletedProjects++;
        changed.add(r.id);
      }
      return;
    }
    await accept('projects', r, r.id);
  });

  for (const projectId of await local.localProjectIds()) {
    await pullAll('objects', `objects:${projectId}`, { projectId }, (r) => accept('objects', r, projectId));
  }
  await pullAll('templates', 'templates', {}, (r) => accept('templates', r, null));

  report.changedProjects = [...changed];
  return report;
}

const last = <T>(a: T[]): T => a[a.length - 1];
