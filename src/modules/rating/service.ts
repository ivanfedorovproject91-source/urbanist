/** Действия игрока: публикация своего города, копии для соавторства, приём чужих правок. */
import { db } from '@/database/db';
import { parseObjects } from '@/modules/city/objects';
import { emitLocalCommit } from '@/modules/save/events';
import { projectRepository } from '@/modules/save/projectRepository';
import { migrateProject } from '@/modules/save/schema';
import type { CityObject } from '@/types/objects';
import type { CityProject } from '@/types/project';
import { callRating, RatingError } from './api';
import { getAuth, savedPlayerName } from './identity';
import { ratingMeta } from './meta';
import type { CityResponse, MyCity, ProposalInfo, PublishResponse } from './protocol';
import { scoreCity, type CityScore } from './score';
import {
  buildSnapshot, contentHash, countChanges, diffAgainstBase, mergeChanges, parseChanges, parseSnapshot, textHash,
  type CityChanges, type CitySnapshot, type CollabBase,
} from './snapshot';

export async function loadLocalCity(projectId: string): Promise<{ project: CityProject; objects: CityObject[] }> {
  const raw = await projectRepository.get(projectId);
  if (raw === undefined) throw new RatingError('no_local', 'Этого проекта нет на этом устройстве');
  return { project: migrateProject(raw), objects: parseObjects(await projectRepository.listObjects(projectId), projectId).objects };
}

export async function localScore(projectId: string): Promise<CityScore> {
  return scoreCity((await loadLocalCity(projectId)).objects);
}

/** Отпечаток того, что видят другие: паспорт и объекты (положение камеры не считается). */
const publishHash = (project: CityProject, objects: CityObject[]): string =>
  textHash(`${JSON.stringify(project.passport)}|${objects.map((o) => `${o.id}:${contentHash(o)}`).sort().join(',')}`);

export async function publishCity(projectId: string, opts: { force?: boolean } = {}): Promise<PublishResponse> {
  if (await ratingMeta.isSynthetic(projectId)) throw new RatingError('synthetic', 'Тестовые города не участвуют в рейтинге');
  if (await ratingMeta.collab(projectId)) throw new RatingError('collab', 'Это копия чужого города — в рейтинг она не отправляется');
  const { project, objects } = await loadLocalCity(projectId);
  const meta = await ratingMeta.published(projectId);
  const res = await callRating<PublishResponse>('publish', {
    auth: getAuth(), playerName: savedPlayerName(), projectId, snapshot: buildSnapshot(project, objects),
    baseVersion: meta?.version ?? 0, force: opts.force === true,
  });
  await ratingMeta.setPublished(projectId, { cityId: res.cityId, version: res.version, hash: publishHash(project, objects), auto: meta?.auto ?? true });
  return res;
}

/** Есть ли в городе изменения, которых ещё нет в рейтинге. */
export async function hasUnpublishedChanges(projectId: string): Promise<boolean> {
  const meta = await ratingMeta.published(projectId);
  if (!meta) return false;
  const { project, objects } = await loadLocalCity(projectId);
  return publishHash(project, objects) !== meta.hash;
}

/** Поставить или снять лайк чужому городу. */
export async function likeCity(cityId: string, on: boolean): Promise<{ likes: number; liked: boolean }> {
  return callRating<{ likes: number; liked: boolean }>('like', { auth: getAuth(), cityId, on });
}

export async function unpublishCity(cityId: string, projectId: string | null): Promise<void> {
  await callRating('unpublish', { auth: getAuth(), cityId });
  if (projectId) await ratingMeta.clearPublished(projectId);
}

export async function fetchCity(cityId: string): Promise<{ info: CityResponse['info']; version: number; snapshot: CitySnapshot }> {
  const res = await callRating<CityResponse>('city', { cityId });
  // просмотр засчитывается тихо: сбой счётчика не мешает смотреть город
  void callRating('view', { auth: getAuth(), cityId }).catch(() => undefined);
  return { info: res.info, version: res.version, snapshot: parseSnapshot(res.snapshot) };
}

/** Занят ли идентификатор объекта другим локальным проектом: чужие записи не должны затирать мои. */
async function takenIds(ids: string[]): Promise<Set<string>> {
  const found = await db.objects.bulkGet(ids);
  return new Set(found.flatMap((o) => (o ? [o.id] : [])));
}

/** Мой город из рейтинга → проект на этом устройстве (чтобы продолжить строить здесь). */
export async function downloadMyCity(city: MyCity): Promise<string> {
  const res = await callRating<{ version: number; projectId: string; snapshot: unknown }>('myCity', { auth: getAuth(), cityId: city.cityId });
  if ((await projectRepository.get(res.projectId)) !== undefined) throw new RatingError('exists', 'Этот проект уже есть на устройстве');
  const snap = parseSnapshot(res.snapshot);
  const taken = await takenIds(snap.objects.map((o) => o.id));
  const project: CityProject = { ...snap.project, id: res.projectId, ownerId: null, rev: 1, updatedAt: new Date().toISOString() };
  const objects = snap.objects.map((o) => ({ ...o, id: taken.has(o.id) ? crypto.randomUUID() : o.id, projectId: project.id }) as CityObject);
  await projectRepository.commit(project, objects);
  await ratingMeta.setPublished(project.id, { cityId: city.cityId, version: res.version, hash: publishHash(project, objects), auto: true });
  emitLocalCommit();
  return project.id;
}

/**
 * Копия чужого города для правок. Идентификаторы объектов — новые, а соответствие оригиналам и их исходное
 * состояние запоминаются: по ним потом составляется список правок для автора.
 */
export async function createCollabCopy(cityId: string): Promise<string> {
  const { info, version, snapshot } = await fetchCity(cityId);
  const id = crypto.randomUUID();
  const base: CollabBase = {};
  const objects = snapshot.objects.map((o) => {
    const local = { ...o, id: crypto.randomUUID(), projectId: id } as CityObject;
    base[local.id] = { origin: o.id, hash: contentHash(o) };
    return local;
  });
  const project: CityProject = { ...snapshot.project, id, name: `Соавторство: ${info.cityName}`, ownerId: null, rev: 1, updatedAt: new Date().toISOString() };
  // пометка копии записывается раньше самой копии, чтобы она ни при каком сбое не считалась своим городом
  await ratingMeta.setCollab(id, { cityId, cityName: info.cityName, ownerName: info.playerName, version, base, sentProposalId: null });
  await projectRepository.commit(project, objects);
  emitLocalCommit();
  return id;
}

export async function collabChanges(projectId: string): Promise<CityChanges> {
  const meta = await ratingMeta.collab(projectId);
  if (!meta) throw new RatingError('no_local', 'Это не копия для соавторства');
  return diffAgainstBase(meta.base, (await loadLocalCity(projectId)).objects);
}

export async function sendCollabChanges(projectId: string, note: string): Promise<ReturnType<typeof countChanges>> {
  const meta = (await ratingMeta.collab(projectId))!;
  const changes = await collabChanges(projectId);
  const counts = countChanges(changes);
  if (counts.added + counts.changed + counts.removed === 0) throw new RatingError('empty', 'Вы пока ничего не изменили');
  const res = await callRating<{ proposalId: string }>('submitProposal', {
    auth: getAuth(), cityId: meta.cityId, baseVersion: meta.version, changes, note,
  });
  await ratingMeta.setCollab(projectId, { ...meta, sentProposalId: res.proposalId });
  return counts;
}

async function fetchChanges(proposalId: string, projectId: string): Promise<CityChanges> {
  const res = await callRating<{ changes: unknown }>('proposal', { auth: getAuth(), proposalId });
  return parseChanges(res.changes, projectId);
}

/** Как будет выглядеть мой опубликованный город с правками соавтора. Ничего не сохраняет. */
export async function previewProposal(cityId: string, proposalId: string): Promise<{ snapshot: CitySnapshot; highlight: string[]; conflicts: number }> {
  const mine = await callRating<{ snapshot: unknown }>('myCity', { auth: getAuth(), cityId });
  const snapshot = parseSnapshot(mine.snapshot);
  const merged = mergeChanges(snapshot.objects, await fetchChanges(proposalId, snapshot.project.id), snapshot.project.id, new Date().toISOString());
  const byId = new Map(snapshot.objects.map((o) => [o.id, o]));
  for (const r of merged.records) if (r.deletedAt === null) byId.set(r.id, r); else byId.delete(r.id);
  return {
    snapshot: { ...snapshot, objects: [...byId.values()] },
    highlight: merged.records.filter((r) => r.deletedAt === null).map((r) => r.id),
    conflicts: merged.conflicts,
  };
}

/**
 * Новые объекты получают собственные идентификаторы: присланные соавтором не должны совпасть с чьими-то
 * существующими. Идентификатор вычисляется из номера правок, поэтому повторный приём (например, после
 * обрыва связи) не добавляет те же здания второй раз.
 */
export const ownIds = (changes: CityChanges, proposalId: string): CityObject[] =>
  changes.upserts.map((o) => (changes.baseHashes[o.id] === undefined ? ({ ...o, id: `${proposalId}-${textHash(o.id)}` } as CityObject) : o));

/** Копия проекта «как было» — перед тем как принять чужие правки. */
async function backupProject(project: CityProject, objects: CityObject[]): Promise<void> {
  const id = crypto.randomUUID();
  const stamp = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  await projectRepository.commit(
    { ...project, id, name: `Копия до правок ${stamp}: ${project.name || project.passport.name}`.slice(0, 120), ownerId: null },
    objects.map((o) => ({ ...o, id: crypto.randomUUID(), projectId: id }) as CityObject),
  );
}

export async function acceptProposal(p: ProposalInfo, myCity: MyCity): Promise<{ applied: number; conflicts: number; publishError: string | null }> {
  const projectId = myCity.projectId;
  const local = await loadLocalCity(projectId).catch(() => null);
  const meta = await ratingMeta.published(projectId);
  if (!local || !meta || meta.cityId !== p.cityId) {
    throw new RatingError('no_local', 'Принять правки можно на устройстве, где есть этот город. Либо сначала загрузите его в разделе «Мои города в рейтинге».');
  }
  if (meta.version < myCity.version) {
    throw new RatingError('stale', 'В рейтинге более новая версия города, чем на этом устройстве. Примите правки на том устройстве, где вы строили последним.');
  }
  const changes = await fetchChanges(p.proposalId, projectId);
  const upserts = ownIds(changes, p.proposalId);
  const merged = mergeChanges(local.objects, { ...changes, upserts }, projectId, new Date().toISOString());
  if (merged.records.length > 0) {
    await backupProject(local.project, local.objects);
    await projectRepository.commit({ ...local.project, rev: local.project.rev + 1, updatedAt: new Date().toISOString() }, merged.records);
    emitLocalCommit();
  }
  await callRating('resolveProposal', { auth: getAuth(), proposalId: p.proposalId, decision: 'accept' });
  let publishError: string | null = null;
  try { await publishCity(projectId); } catch (e) { publishError = e instanceof Error ? e.message : 'Не удалось обновить город в рейтинге'; }
  return { applied: merged.applied, conflicts: merged.conflicts, publishError };
}
