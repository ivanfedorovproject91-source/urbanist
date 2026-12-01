/** Состояние общего рейтинга: мой кабинет и автоматическое обновление опубликованных городов. */
import { create } from 'zustand';
import { db } from '@/database/db';
import { callRating, RatingError } from '@/modules/rating/api';
import { ratingConfigured } from '@/modules/rating/config';
import { getAuth, savedPlayerName, savePlayerName, suggestedName } from '@/modules/rating/identity';
import type { PublishedMeta } from '@/modules/rating/meta';
import type { MeResponse } from '@/modules/rating/protocol';
import { hasUnpublishedChanges, publishCity } from '@/modules/rating/service';
import { onLocalCommit } from '@/modules/save/events';

/** Пауза после последней правки перед отправкой города в рейтинг. */
const AUTO_PUBLISH_DELAY_MS = 45_000;

interface RatingState {
  me: MeResponse | null;
  meError: string | null;
  playerName: string;
  /** Почему город не обновился в рейтинге: по идентификатору проекта. */
  issues: Record<string, { code: string; message: string }>;
  /** Растёт после каждой публикации — таблица рейтинга перечитывается. */
  published: number;
  setPlayerName: (name: string) => void;
  refreshMe: () => Promise<void>;
  /** Отправить в рейтинг всё, что изменилось (для городов с автообновлением). */
  syncPublished: () => Promise<void>;
  bump: () => void;
  clearIssue: (projectId: string) => void;
  init: () => void;
}

let started = false;
let syncing: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

export const useRatingStore = create<RatingState>()((set, get) => ({
  me: null,
  meError: null,
  playerName: savedPlayerName(),
  issues: {},
  published: 0,

  setPlayerName: (name) => { savePlayerName(name); set({ playerName: name.slice(0, 40) }); },
  bump: () => set((s) => ({ published: s.published + 1 })),
  clearIssue: (projectId) => set((s) => ({ issues: Object.fromEntries(Object.entries(s.issues).filter(([k]) => k !== projectId)) })),

  refreshMe: async () => {
    if (!ratingConfigured()) return;
    try {
      const me = await callRating<MeResponse>('me', { auth: getAuth() });
      set({ me, meError: null });
      // имя, выбранное на другом устройстве, подхватывается здесь
      if (me.name) get().setPlayerName(me.name);
    } catch (e) {
      set({ meError: e instanceof Error ? e.message : 'Не удалось связаться с рейтингом' });
    }
  },

  syncPublished: () => {
    if (!ratingConfigured()) return Promise.resolve();
    syncing ??= (async () => {
      const rows = await db.ratingMeta.where('key').startsWith('pub:').toArray();
      for (const row of rows) {
        const projectId = row.key.slice(4);
        if (!(row.value as PublishedMeta).auto) continue;
        try {
          if (!(await hasUnpublishedChanges(projectId))) continue;
          await publishCity(projectId);
          get().clearIssue(projectId);
          get().bump();
        } catch (e) {
          const code = e instanceof RatingError ? e.code : 'server';
          // удалённый локально проект и слишком частая отправка — не ошибки для игрока
          if (code === 'no_local' || code === 'too_often') continue;
          set((s) => ({ issues: { ...s.issues, [projectId]: { code, message: e instanceof Error ? e.message : 'Ошибка' } } }));
        }
      }
    })().finally(() => { syncing = null; });
    return syncing;
  },

  init: () => {
    if (started || !ratingConfigured()) return;
    started = true;
    onLocalCommit(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void get().syncPublished(), AUTO_PUBLISH_DELAY_MS);
    });
    if (!get().playerName) void suggestedName().then((n) => { if (n && !get().playerName) get().setPlayerName(n); });
    void get().syncPublished();
  },
}));

/** Сколько всего ждёт моего решения. */
export const pendingCount = (me: MeResponse | null): number => (me ? me.incoming.length + me.proposals.length : 0);
