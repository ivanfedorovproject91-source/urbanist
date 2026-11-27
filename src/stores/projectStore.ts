import { create } from 'zustand';
import type { CityPassport, CityProject, ProjectView } from '@/types/project';
import { projectRepository } from '@/modules/save/projectRepository';
import { migrateProject, ProjectFormatError } from '@/modules/save/schema';
import { cityModel } from '@/modules/city/model';
import { emitLocalCommit } from '@/modules/save/events';
import { parseObjects } from '@/modules/city/objects';
import type { CityObject } from '@/types/objects';

export type SaveStatus = 'saved' | 'saving' | 'pending' | 'error';
export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

interface ProjectState {
  project: CityProject | null;
  loadState: LoadState;
  loadError: string | null;
  /** Предупреждение при открытии (например, пропущены повреждённые объекты). */
  loadWarning: string | null;
  status: SaveStatus;
  saveError: string | null;
  open: (id: string) => Promise<void>;
  close: () => Promise<void>;
  saveNow: () => Promise<void>;
  /** Перечитать проект и объекты из локального хранилища (после получения изменений из облака). */
  refreshFromStorage: () => Promise<void>;
  /** Поставить записи объектов в очередь сохранения. */
  queueObjects: (records: CityObject[]) => void;
  renameProject: (name: string) => void;
  updatePassport: (patch: Partial<CityPassport>) => void;
  /** Изменение вида камеры: сохраняется тихо, без смены статуса на «несохранено». */
  setView: (view: ProjectView) => void;
}

const DELAY_EDIT_MS = 700;
const DELAY_VIEW_MS = 1500;

export const useProjectStore = create<ProjectState>()((set, get) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let loud = false; // были содержательные правки (не только камера)
  let session = 0;
  let chain: Promise<void> = Promise.resolve();
  const pending = new Map<string, CityObject>();

  const doFlush = async (): Promise<void> => {
    if (timer) { clearTimeout(timer); timer = undefined; }
    const current = get().project;
    if (!current || !dirty) return;
    const wasLoud = loud;
    dirty = false;
    loud = false;
    const stamped: CityProject = { ...current, updatedAt: new Date().toISOString(), rev: current.rev + 1 };
    const batch = [...pending.values()];
    pending.clear();
    set({ project: stamped, ...(wasLoud ? { status: 'saving' as const } : {}) });
    try {
      await projectRepository.commit(stamped, batch);
      emitLocalCommit();
      set({ saveError: null, status: dirty ? get().status : 'saved' });
    } catch (e) {
      dirty = true;
      loud = true;
      // Не теряем записи: возвращаем в очередь всё, что не было заменено более новым состоянием.
      for (const r of batch) if (!pending.has(r.id)) pending.set(r.id, r);
      set({ status: 'error', saveError: e instanceof Error ? e.message : 'Неизвестная ошибка' });
    }
  };
  const flush = (): Promise<void> => {
    chain = chain.then(doFlush);
    return chain;
  };

  const markDirty = (isEdit: boolean): void => {
    dirty = true;
    if (isEdit) { loud = true; set({ status: 'pending' }); }
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), loud ? DELAY_EDIT_MS : DELAY_VIEW_MS);
  };

  // Защита от потери данных при закрытии вкладки (запись в IndexedDB — «по возможности»).
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flush();
    });
    window.addEventListener('pagehide', () => void flush());
    window.addEventListener('beforeunload', (e) => {
      if (dirty && loud) {
        void flush();
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  cityModel.setPersist((records) => get().queueObjects(records));

  return {
    project: null,
    loadState: 'idle',
    loadError: null,
    loadWarning: null,
    status: 'saved',
    saveError: null,

    open: async (id) => {
      const my = ++session;
      await flush();
      set({ project: null, loadState: 'loading', loadError: null, loadWarning: null, status: 'saved', saveError: null });
      try {
        const raw = await projectRepository.get(id);
        if (raw === undefined) throw new ProjectFormatError('Проект не найден в локальном хранилище');
        const project = migrateProject(raw);
        const parsed = parseObjects(await projectRepository.listObjects(id), id);
        if (my !== session) return;
        cityModel.load(parsed.objects);
        set({
          project,
          loadState: 'ready',
          loadWarning: parsed.skipped > 0 ? `Пропущено повреждённых объектов: ${parsed.skipped}` : null,
        });
      } catch (e) {
        if (my !== session) return;
        set({ loadState: 'error', loadError: e instanceof Error ? e.message : 'Неизвестная ошибка' });
      }
    },

    close: async () => {
      const my = session;
      await flush();
      if (my === session) {
        cityModel.clear();
        set({ project: null, loadState: 'idle', loadWarning: null, status: 'saved' });
      }
    },

    saveNow: async () => {
      if (get().project) { dirty = true; loud = true; }
      await flush();
    },

    refreshFromStorage: async () => {
      const current = get().project;
      if (!current) return;
      await flush();
      try {
        const raw = await projectRepository.get(current.id);
        if (raw === undefined) {
          cityModel.clear();
          set({ project: null, loadState: 'error', loadError: 'Проект удалён на другом устройстве' });
          return;
        }
        const project = migrateProject(raw);
        const parsed = parseObjects(await projectRepository.listObjects(current.id), current.id);
        cityModel.load(parsed.objects);
        // положение камеры остаётся локальным; остальное берётся из полученного проекта
        set({ project: { ...project, view: get().project?.view ?? project.view } });
      } catch (e) {
        set({ loadWarning: e instanceof Error ? `Не удалось применить изменения из облака: ${e.message}` : 'Не удалось применить изменения из облака' });
      }
    },

    queueObjects: (records) => {
      if (!get().project) return;
      for (const r of records) pending.set(r.id, r);
      markDirty(true);
    },

    renameProject: (name) => {
      const p = get().project;
      if (!p) return;
      set({ project: { ...p, name } });
      markDirty(true);
    },

    updatePassport: (patch) => {
      const p = get().project;
      if (!p) return;
      set({ project: { ...p, passport: { ...p.passport, ...patch } } });
      markDirty(true);
    },

    setView: (view) => {
      const p = get().project;
      if (!p) return;
      set({ project: { ...p, view } });
      markDirty(false);
    },
  };
});
