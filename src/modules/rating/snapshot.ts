/** Снимок города для рейтинга и правки соавтора. Любые данные с сервера считаются недоверенными. */
import { parseObjects } from '@/modules/city/objects';
import { migrateProject } from '@/modules/save/schema';
import type { CityObject } from '@/types/objects';
import type { CityProject } from '@/types/project';

export const SNAPSHOT_FORMAT = 'urbanist-city';
export const MAX_SNAPSHOT_CHARS = 40_000_000;
export const MAX_SNAPSHOT_OBJECTS = 80_000;
export const MIN_PUBLISH_OBJECTS = 5;

export interface CitySnapshot {
  format: typeof SNAPSHOT_FORMAT;
  project: CityProject;
  objects: CityObject[];
}

/**
 * В снимок не попадают идентификатор локального проекта, владелец облака и история правок самого проекта.
 * publicId — идентификатор, под которым город виден другим.
 */
export function buildSnapshot(project: CityProject, objects: CityObject[], publicId = 'city'): CitySnapshot {
  return {
    format: SNAPSHOT_FORMAT,
    project: { ...project, id: publicId, ownerId: null, rev: 0 },
    objects: objects.filter((o) => o.deletedAt === null).map((o) => ({ ...o, projectId: publicId }) as CityObject),
  };
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseSnapshot(raw: unknown): CitySnapshot {
  if (!isRec(raw) || raw.format !== SNAPSHOT_FORMAT || !Array.isArray(raw.objects)) throw new SnapshotError('Это не снимок города URBANIST');
  if (raw.objects.length > MAX_SNAPSHOT_OBJECTS) throw new SnapshotError(`В городе слишком много объектов: не больше ${MAX_SNAPSHOT_OBJECTS}`);
  const project = migrateProject(raw.project);
  const parsed = parseObjects(raw.objects, project.id);
  const ids = new Set<string>();
  const objects = parsed.objects.filter((o) => (ids.has(o.id) ? false : (ids.add(o.id), true)));
  return { format: SNAPSHOT_FORMAT, project, objects };
}

// ---------- правки соавтора ----------

export interface CityChanges {
  /** Новые и изменённые объекты (идентификаторы — как у автора). */
  upserts: CityObject[];
  deletes: string[];
  /** Отпечатки исходных состояний изменённых и удалённых объектов: по ним видно, менял ли их сам автор. */
  baseHashes: Record<string, string>;
}

const SERVICE_KEYS = new Set(['id', 'projectId', 'rev', 'createdAt', 'updatedAt', 'deletedAt']);

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (isRec(v)) return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

const fnv = (s: string, seed: number): string => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
};

export const textHash = (s: string): string => fnv(s, 2166136261) + fnv(s, 0x9747b28c);

/** Отпечаток содержимого объекта без служебных полей. */
export function contentHash(o: CityObject): string {
  const content = Object.fromEntries(Object.entries(o).filter(([k]) => !SERVICE_KEYS.has(k)));
  return textHash(canonical(content));
}

/** Исходное состояние объекта в копии соавтора: идентификатор у автора и отпечаток. */
export type CollabBase = Record<string, { origin: string; hash: string }>;

/** Что соавтор изменил в своей копии относительно полученного снимка. */
export function diffAgainstBase(base: CollabBase, current: CityObject[]): CityChanges {
  const changes: CityChanges = { upserts: [], deletes: [], baseHashes: {} };
  const alive = new Set<string>();
  for (const o of current) {
    if (o.deletedAt !== null) continue;
    alive.add(o.id);
    const b = base[o.id];
    if (!b) changes.upserts.push(o);
    else if (contentHash(o) !== b.hash) {
      changes.upserts.push({ ...o, id: b.origin });
      changes.baseHashes[b.origin] = b.hash;
    }
  }
  for (const [localId, b] of Object.entries(base)) {
    if (!alive.has(localId)) {
      changes.deletes.push(b.origin);
      changes.baseHashes[b.origin] = b.hash;
    }
  }
  return changes;
}

export const countChanges = (c: CityChanges): { added: number; changed: number; removed: number } => {
  const changed = c.upserts.filter((o) => c.baseHashes[o.id] !== undefined).length;
  return { added: c.upserts.length - changed, changed, removed: c.deletes.length };
};

export function parseChanges(raw: unknown, projectId: string): CityChanges {
  if (!isRec(raw) || !Array.isArray(raw.upserts) || !Array.isArray(raw.deletes) || !isRec(raw.baseHashes)) throw new SnapshotError('Повреждённый список правок');
  if (raw.upserts.length + raw.deletes.length > MAX_SNAPSHOT_OBJECTS) throw new SnapshotError('Слишком много правок');
  const upserts = parseObjects(raw.upserts.map((o) => (isRec(o) ? { ...o, projectId, deletedAt: null } : o)), projectId).objects;
  const deletes = raw.deletes.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 100);
  const baseHashes: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw.baseHashes)) if (typeof v === 'string' && v.length <= 32) baseHashes[k] = v;
  return { upserts, deletes, baseHashes };
}

export interface MergeResult {
  /** Записи для сохранения (изменённые объекты и «надгробия»). */
  records: CityObject[];
  applied: number;
  /** Пропущено: автор сам менял эти объекты после того, как соавтор получил копию. */
  conflicts: number;
}

/**
 * Накладывает правки соавтора на объекты автора. current — все записи проекта, включая «надгробия».
 * Объект, изменённый автором, никогда не перезаписывается.
 */
export function mergeChanges(current: CityObject[], changes: CityChanges, projectId: string, now: string): MergeResult {
  const byId = new Map(current.map((o) => [o.id, o]));
  const out: MergeResult = { records: [], applied: 0, conflicts: 0 };
  const done = new Set<string>();
  const untouched = (id: string): CityObject | null => {
    const mine = byId.get(id);
    return mine && mine.deletedAt === null && contentHash(mine) === changes.baseHashes[id] ? mine : null;
  };
  for (const next of changes.upserts) {
    if (done.has(next.id)) continue;
    done.add(next.id);
    if (changes.baseHashes[next.id] !== undefined) {
      const mine = untouched(next.id);
      if (!mine) { out.conflicts++; continue; }
      out.records.push({ ...next, projectId, createdAt: mine.createdAt, updatedAt: now, rev: mine.rev + 1, deletedAt: null } as CityObject);
    } else {
      if (byId.has(next.id)) { out.conflicts++; continue; }
      out.records.push({ ...next, projectId, updatedAt: now, rev: 0, deletedAt: null } as CityObject);
    }
    out.applied++;
  }
  for (const id of changes.deletes) {
    if (done.has(id)) continue;
    done.add(id);
    const mine = untouched(id);
    if (!mine) { if (byId.get(id)?.deletedAt == null && byId.has(id)) out.conflicts++; continue; }
    out.records.push({ ...mine, rev: mine.rev + 1, updatedAt: now, deletedAt: now });
    out.applied++;
  }
  return out;
}
