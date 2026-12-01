import { db } from '@/database/db';
import type { CollabBase } from './snapshot';

/** Мой город, опубликованный в рейтинге. */
export interface PublishedMeta {
  cityId: string;
  version: number;
  /** Отпечаток опубликованного содержимого: без изменений повторная отправка не нужна. */
  hash: string;
  /** Обновлять в рейтинге автоматически. */
  auto: boolean;
}

/** Копия чужого города, полученная с разрешения автора. */
export interface CollabMeta {
  cityId: string;
  cityName: string;
  ownerName: string;
  version: number;
  base: CollabBase;
  sentProposalId: string | null;
}

async function get<T>(key: string): Promise<T | null> {
  return ((await db.ratingMeta.get(key))?.value as T | undefined) ?? null;
}
const put = async (key: string, value: unknown): Promise<void> => { await db.ratingMeta.put({ key, value }); };

export const ratingMeta = {
  published: (projectId: string) => get<PublishedMeta>(`pub:${projectId}`),
  setPublished: (projectId: string, m: PublishedMeta) => put(`pub:${projectId}`, m),
  clearPublished: (projectId: string) => db.ratingMeta.delete(`pub:${projectId}`),
  collab: (projectId: string) => get<CollabMeta>(`collab:${projectId}`),
  setCollab: (projectId: string, m: CollabMeta) => put(`collab:${projectId}`, m),
  isSynthetic: async (projectId: string) => (await get<boolean>(`synthetic:${projectId}`)) === true,
  markSynthetic: (projectId: string) => put(`synthetic:${projectId}`, true),
  async forget(projectId: string): Promise<void> {
    await db.ratingMeta.bulkDelete([`pub:${projectId}`, `collab:${projectId}`, `synthetic:${projectId}`]);
  },
};
