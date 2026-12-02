/** Состояние кубического режима: включён ли он, панель быстрого доступа, открытый инвентарь. */
import { create } from 'zustand';
import { blockById, DEFAULT_HOTBAR } from '@/modules/voxel/blocks';

const KEY = 'urbanist.play.hotbar';
export const HOTBAR_SIZE = 9;

function loadHotbar(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(raw) && raw.length === HOTBAR_SIZE && raw.every((id) => typeof id === 'string' && blockById(id))) return raw;
  } catch { /* хранилище недоступно — берём набор по умолчанию */ }
  return [...DEFAULT_HOTBAR];
}

const saveHotbar = (h: string[]): void => { try { localStorage.setItem(KEY, JSON.stringify(h)); } catch { /* не критично */ } };

interface PlayState {
  active: boolean;
  inventoryOpen: boolean;
  hotbar: string[];
  slot: number;
  /** Панели конструктора, которые были открыты до входа в режим. */
  panels: { left: boolean; right: boolean } | null;
  enter: (panels: { left: boolean; right: boolean }) => void;
  exit: () => void;
  setSlot: (n: number) => void;
  setInventory: (open: boolean) => void;
  /** Блок из инвентаря кладётся в выбранную ячейку (если он уже есть на панели — выбирается она). */
  pick: (blockId: string) => void;
}

export const usePlayStore = create<PlayState>()((set, get) => ({
  active: false,
  inventoryOpen: false,
  hotbar: loadHotbar(),
  slot: 0,
  panels: null,
  enter: (panels) => set({ active: true, inventoryOpen: false, panels }),
  exit: () => set({ active: false, inventoryOpen: false }),
  setSlot: (n) => set({ slot: ((n % HOTBAR_SIZE) + HOTBAR_SIZE) % HOTBAR_SIZE }),
  setInventory: (inventoryOpen) => set({ inventoryOpen }),
  pick: (blockId) => {
    const { hotbar, slot } = get();
    const existing = hotbar.indexOf(blockId);
    if (existing >= 0) { set({ slot: existing }); return; }
    const next = [...hotbar];
    next[slot] = blockId;
    saveHotbar(next);
    set({ hotbar: next });
  },
}));
