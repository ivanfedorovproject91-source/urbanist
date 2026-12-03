import { create } from 'zustand';
import { createDexieLocal } from '@/modules/cloud/localDexie';
import { db } from '@/database/db';
import { getCloudClient, readCloudConfig, readFunctionErrorCode, type CloudClient, type CloudSession } from '@/modules/cloud/client';
import { createSupabaseRemote, type SupabaseLike } from '@/modules/cloud/remoteSupabase';
import { runSync, type SyncReport } from '@/modules/cloud/sync';
import { exportFileName } from '@/modules/save/exchange';
import { importProjectText, loadProjectExport } from '@/modules/save/exchangeStorage';
import { onLocalCommit } from '@/modules/save/events';
import { getPlatform } from '@/modules/telegram';
import { useProjectStore } from '@/stores/projectStore';
import { AUTH_REDIRECT_URL, parseAuthLink } from '@/platform/windows/authLink';

export type AuthState = 'unknown' | 'signedOut' | 'signingIn' | 'signedIn';
export type SyncState = 'off' | 'idle' | 'syncing' | 'pending' | 'offline' | 'error';

export interface BackupInfo { id: string; createdAt: string; label: string }
export interface LinkCodeInfo { code: string; expiresAt: string }

const USER_KEY = 'urbanist-cloud-user';

/** Сообщения об ошибках привязки по кодам, которые возвращает функция link-account. */
export const LINK_ERRORS: Record<string, string> = {
  invalid_code: 'Код недействителен или истёк. Получите новый код.',
  same_account: 'Код создан в этой же учётной записи. Введите его в другом окне — на сайте или в Telegram.',
  both_have_email: 'У обеих учётных записей уже привязана почта: автоматически объединять их нельзя. Перенесите нужные города файлом экспорта.',
  not_signed_in: 'Сначала войдите.',
  merge_failed: 'Не удалось объединить данные. Ничего не потеряно: попробуйте ещё раз.',
  bind_failed: 'Не удалось привязать Telegram. Попробуйте ещё раз.',
  server_not_configured: 'Серверная часть не настроена (см. docs/SUPABASE.md).',
};

interface CloudState {
  configured: boolean;
  auth: AuthState;
  userLabel: string | null;
  sync: SyncState;
  lastSyncAt: string | null;
  lastReport: SyncReport | null;
  error: string | null;
  notice: string | null;
  backups: BackupInfo[];
  userId: string | null;
  /** false — к учётной записи не привязана настоящая почта (только Telegram). */
  hasRealEmail: boolean;
  telegramLinked: boolean;
  linkCode: LinkCodeInfo | null;
  /** Растёт, когда локальные данные изменились из-за облака или импорта (списки проектов перечитываются). */
  dataVersion: number;
  init: () => Promise<void>;
  signInTelegram: () => Promise<void>;
  signInEmail: (email: string) => Promise<void>;
  /** Завершить вход по ссылке urbanist://auth#… из письма (приложение для Windows). */
  completeEmailSignIn: (url: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  createBackup: (projectId: string) => Promise<void>;
  loadBackups: (projectId: string) => Promise<void>;
  restoreBackup: (backupId: string) => Promise<string | null>;
  bump: () => void;
  createLinkCode: () => Promise<void>;
  consumeLinkCode: (code: string) => Promise<boolean>;
  refreshLinkStatus: () => Promise<void>;
  unlinkTelegram: () => Promise<void>;
}

const AUTO_SYNC_DELAY_MS = 4000;
const AUTO_SYNC_INTERVAL_MS = 60_000;
const BACKUP_LIMIT = 20;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const errText = (e: unknown, fallback: string): string => (e instanceof Error && e.message ? e.message : fallback);

function labelOf(session: CloudSession): string {
  const m = session.user.user_metadata ?? {};
  if (typeof m.username === 'string' && m.username) return `@${m.username}`;
  if (typeof m.first_name === 'string' && m.first_name) return m.first_name;
  return session.user.email ?? session.user.id;
}

let client: CloudClient | null = null;
let started = false;
let busy = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Пользователь, на которого устройство переключается после привязки (подтверждение не нужно: данные уже объединены). */
let silentSwitchTo: string | null = null;

export const useCloudStore = create<CloudState>()((set, get) => {
  const applySession = (session: CloudSession | null): void => {
    if (session) {
      const realEmail = !session.user.user_metadata?.telegram_only;
      set({ auth: 'signedIn', userId: session.user.id, userLabel: labelOf(session), hasRealEmail: realEmail, sync: 'pending', error: null });
      void afterSignIn(session.user.id);
    } else {
      set({ auth: 'signedOut', userId: null, userLabel: null, sync: 'off', telegramLinked: false, linkCode: null });
    }
  };

  /**
   * Курсоры получения изменений относятся к конкретному пользователю: при смене учётной записи они сбрасываются.
   * Если на устройстве есть неотправленные изменения предыдущей записи, спрашиваем, куда их отправлять.
   */
  async function afterSignIn(userId: string): Promise<void> {
    try {
      const prev = localStorage.getItem(USER_KEY);
      if (prev && prev !== userId) {
        await db.syncCursors.clear();
        if (silentSwitchTo !== userId && (await db.outbox.count()) > 0) {
          const keep = window.confirm('На этом устройстве есть города, не отправленные в облако из другой учётной записи. Загрузить их в облако текущей учётной записи?\n\nОК — загрузить, Отмена — оставить только на этом устройстве.');
          if (!keep) await db.outbox.clear();
        }
      }
      silentSwitchTo = null;
      localStorage.setItem(USER_KEY, userId);
    } catch { /* хранилище недоступно — синхронизация всё равно пойдёт */ }
    void get().refreshLinkStatus();
    schedule(500);
  }

  function schedule(delay: number): void {
    if (get().auth !== 'signedIn') return;
    if (timer) clearTimeout(timer);
    if (!busy) set({ sync: navigator.onLine ? 'pending' : 'offline' });
    timer = setTimeout(() => void get().syncNow(), delay);
  }

  return {
    configured: false,
    auth: 'unknown',
    userLabel: null,
    sync: 'off',
    lastSyncAt: null,
    lastReport: null,
    error: null,
    notice: null,
    backups: [],
    userId: null,
    hasRealEmail: false,
    telegramLinked: false,
    linkCode: null,
    dataVersion: 0,

    bump: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),

    refreshLinkStatus: async () => {
      const id = get().userId;
      if (!client || !id) return;
      const { data, error } = await client.from('telegram_links').select('telegram_id').eq('user_id', id).limit(1);
      if (!error) set({ telegramLinked: Array.isArray(data) && data.length > 0 });
    },

    /** Получить одноразовый код привязки (действует 10 минут, один раз). */
    createLinkCode: async () => {
      if (!client || get().auth !== 'signedIn') return;
      set({ error: null, notice: null });
      const { data, error } = await client.functions.invoke('link-account', { body: { action: 'create' } });
      const res = data as { code?: string; expiresAt?: string } | null;
      if (error || !res?.code || !res.expiresAt) {
        const code = await readFunctionErrorCode(error);
        set({ error: (code && LINK_ERRORS[code]) || `Не удалось получить код${error ? `: ${error.message}` : ''}` });
        return;
      }
      set({ linkCode: { code: res.code, expiresAt: res.expiresAt } });
    },

    /**
     * Ввести код привязки. В Telegram личность подтверждается подписью initData, на сайте — сессией.
     * Ответ сервера — вход под основной записью (с настоящей почтой), если данные были объединены.
     */
    consumeLinkCode: async (rawCode) => {
      if (!client) return false;
      set({ error: null, notice: null });
      const initData = getPlatform().kind === 'telegram' ? getPlatform().getInitData() : '';
      const { data, error } = await client.functions.invoke('link-account', { body: { action: 'consume', code: rawCode, ...(initData ? { initData } : {}) } });
      const res = data as { token_hash?: string; primary_user_id?: string; merged?: boolean } | null;
      if (error || !res?.token_hash) {
        const code = await readFunctionErrorCode(error);
        set({ error: (code && LINK_ERRORS[code]) || `Привязка не удалась${error ? `: ${error.message}` : ''}` });
        return false;
      }
      silentSwitchTo = res.primary_user_id ?? null;
      const v = await client.auth.verifyOtp({ token_hash: res.token_hash, type: 'magiclink' });
      if (v.error) { silentSwitchTo = null; set({ error: `Вход под объединённой записью не удался: ${v.error.message}` }); return false; }
      set({ linkCode: null, notice: res.merged ? 'Учётные записи объединены: города из обеих теперь в одной записи.' : 'Привязка выполнена.' });
      get().bump();
      return true;
    },

    unlinkTelegram: async () => {
      const id = get().userId;
      if (!client || !id) return;
      const { error } = await client.from('telegram_links').delete().eq('user_id', id);
      if (error) set({ error: `Не удалось отвязать Telegram: ${error.message}` });
      else set({ telegramLinked: false, notice: 'Telegram отвязан от этой учётной записи.' });
    },

    init: async () => {
      if (started) return;
      started = true;
      const cfg = readCloudConfig();
      if (!cfg) { set({ configured: false, auth: 'signedOut', sync: 'off' }); return; }
      set({ configured: true });
      try {
        client = await getCloudClient(cfg);
      } catch (e) {
        set({ auth: 'signedOut', sync: 'error', error: errText(e, 'Не удалось загрузить клиент облака') });
        return;
      }
      const { data } = await client.auth.getSession();
      applySession(data.session);
      client.auth.onAuthStateChange((_event, session) => applySession(session));

      // Приложение для Windows: ссылка из письма приходит как urbanist://auth#… (см. desktop/main.cjs).
      window.urbanistDesktop?.onAuthCallback((url) => { void get().completeEmailSignIn(url); });

      onLocalCommit(() => schedule(AUTO_SYNC_DELAY_MS));
      window.addEventListener('online', () => schedule(500));
      window.addEventListener('offline', () => { if (get().auth === 'signedIn') set({ sync: 'offline' }); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(500); });
      setInterval(() => { if (get().auth === 'signedIn' && !busy) void get().syncNow(); }, AUTO_SYNC_INTERVAL_MS);

      const platform = getPlatform();
      if (platform.kind === 'telegram') {
        // Глубокая ссылка привязки: t.me/<бот>/<app>?startapp=link_<код>
        const sp = platform.getStartParam();
        if (sp && sp.startsWith('link_')) await get().consumeLinkCode(sp.slice(5));
        if (get().auth !== 'signedIn') await get().signInTelegram();
      }
    },

    signInTelegram: async () => {
      if (!client) return;
      const initData = getPlatform().getInitData();
      if (!initData) { set({ error: 'Откройте приложение из Telegram, чтобы войти через него' }); return; }
      set({ auth: 'signingIn', error: null, notice: null });
      const { data, error } = await client.functions.invoke('telegram-auth', { body: { initData } });
      const hash = (data as { token_hash?: string } | null)?.token_hash;
      if (error || !hash) {
        set({ auth: 'signedOut', error: `Вход через Telegram не удался${error ? `: ${error.message}` : ''}` });
        return;
      }
      const res = await client.auth.verifyOtp({ token_hash: hash, type: 'magiclink' });
      if (res.error) set({ auth: 'signedOut', error: `Вход через Telegram не удался: ${res.error.message}` });
      // при успехе состояние обновит onAuthStateChange
    },

    signInEmail: async (email) => {
      if (!client) return;
      const e = email.trim();
      if (!EMAIL_RE.test(e)) { set({ error: 'Введите корректный адрес электронной почты', notice: null }); return; }
      set({ error: null, notice: null });
      const desktop = getPlatform().kind === 'windows';
      const emailRedirectTo = desktop ? AUTH_REDIRECT_URL : `${window.location.origin}${import.meta.env.BASE_URL}`;
      const { error } = await client.auth.signInWithOtp({ email: e, options: { emailRedirectTo } });
      if (error) set({ error: `Не удалось отправить ссылку: ${error.message}` });
      else set({ notice: desktop
        ? 'Ссылка для входа отправлена на почту. Откройте её: браузер предложит открыть Urbanist, и вход завершится сам.'
        : 'Ссылка для входа отправлена на почту. Откройте её в этом же браузере.' });
    },

    completeEmailSignIn: async (url) => {
      const link = parseAuthLink(url);
      if (!client || !link) return;
      if (link.kind === 'error') { set({ auth: 'signedOut', error: `Вход по ссылке не удался: ${link.message}`, notice: null }); return; }
      set({ auth: 'signingIn', error: null, notice: null });
      const { error } = await client.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
      // При успехе onAuthStateChange сам переведёт состояние в signedIn и запустит синхронизацию.
      if (error) set({ auth: 'signedOut', error: `Вход по ссылке не удался: ${error.message}` });
    },

    signOut: async () => {
      if (!client) return;
      await client.auth.signOut();
      if (timer) clearTimeout(timer);
      set({ auth: 'signedOut', userLabel: null, sync: 'off', notice: null });
    },

    syncNow: async () => {
      if (!client || get().auth !== 'signedIn' || busy) return;
      if (!navigator.onLine) { set({ sync: 'offline' }); return; }
      busy = true;
      set({ sync: 'syncing', error: null });
      try {
        await useProjectStore.getState().saveNow(); // сначала локальные правки попадают в очередь
        const report = await runSync(createDexieLocal(), createSupabaseRemote(client as unknown as SupabaseLike));
        set({ sync: 'idle', lastSyncAt: new Date().toISOString(), lastReport: report });
        if (report.pulled > 0 || report.deletedProjects > 0) get().bump();
        const open = useProjectStore.getState().project?.id;
        if (open && (report.changedProjects.includes(open) || report.deletedProjects > 0)) await useProjectStore.getState().refreshFromStorage();
      } catch (e) {
        set({ sync: 'error', error: errText(e, 'Ошибка синхронизации') });
      } finally {
        busy = false;
      }
    },

    createBackup: async (projectId) => {
      if (!client || get().auth !== 'signedIn') return;
      set({ error: null, notice: null });
      try {
        await useProjectStore.getState().saveNow();
        const { file } = await loadProjectExport(projectId);
        const { error } = await client.from('project_backups').insert({ project_id: projectId, label: exportFileName(file.project), payload: file });
        if (error) throw new Error(error.message);
        set({ notice: 'Резервная копия сохранена в облаке' });
        await get().loadBackups(projectId);
      } catch (e) {
        set({ error: errText(e, 'Не удалось создать резервную копию') });
      }
    },

    loadBackups: async (projectId) => {
      if (!client || get().auth !== 'signedIn') return;
      const { data, error } = await client.from('project_backups').select('id,created_at,label').eq('project_id', projectId).order('created_at', { ascending: false }).limit(BACKUP_LIMIT);
      if (error) { set({ error: `Не удалось получить резервные копии: ${error.message}` }); return; }
      const rows = Array.isArray(data) ? (data as Array<{ id: string; created_at: string; label: string }>) : [];
      set({ backups: rows.map((r) => ({ id: r.id, createdAt: r.created_at, label: r.label })) });
    },

    /** Восстановление всегда создаёт новый проект из копии; существующий проект не изменяется. */
    restoreBackup: async (backupId) => {
      if (!client) return null;
      set({ error: null, notice: null });
      try {
        const { data, error } = await client.from('project_backups').select('payload').eq('id', backupId).limit(1);
        if (error) throw new Error(error.message);
        const payload = Array.isArray(data) ? (data[0] as { payload?: unknown } | undefined)?.payload : undefined;
        if (!payload) throw new Error('Копия не найдена');
        const out = await importProjectText(JSON.stringify(payload));
        get().bump();
        set({ notice: `Восстановлено как новый проект «${out.name}»` });
        return out.projectId;
      } catch (e) {
        set({ error: errText(e, 'Не удалось восстановить копию') });
        return null;
      }
    },
  };
});
