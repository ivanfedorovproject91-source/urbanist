import { create } from 'zustand';
import { setUserTemplates, type BuildingTemplate } from '@/modules/library/templates';
import { templateRepository } from '@/modules/library/templateRepository';
import { templateFromBuilding } from '@/modules/library/userTemplates';
import type { BuildingObject } from '@/types/objects';

interface LibraryState {
  user: BuildingTemplate[];
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  saveFromBuilding: (b: BuildingObject, name: string) => Promise<BuildingTemplate | null>;
  removeUser: (id: string) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>()((set, get) => ({
  user: [],
  loaded: false,
  error: null,

  load: async () => {
    try {
      const { templates, skipped } = await templateRepository.list();
      setUserTemplates(templates);
      set({ user: templates, loaded: true, error: skipped > 0 ? `Пропущено повреждённых шаблонов: ${skipped}` : null });
    } catch (e) {
      set({ loaded: true, error: e instanceof Error ? e.message : 'Не удалось прочитать библиотеку' });
    }
  },

  saveFromBuilding: async (b, name) => {
    try {
      const t = templateFromBuilding(b, name);
      await templateRepository.put(t);
      const next = [t, ...get().user];
      setUserTemplates(next);
      set({ user: next, error: null });
      return t;
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Не удалось сохранить шаблон' });
      return null;
    }
  },

  removeUser: async (id) => {
    try {
      await templateRepository.remove(id);
      const next = get().user.filter((t) => t.id !== id);
      setUserTemplates(next);
      set({ user: next, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Не удалось удалить шаблон' });
    }
  },
}));
