/**
 * Кубики открытого проекта: загрузка и сохранение в отдельной таблице локальной базы. Объекты конструктора
 * и их формат не затрагиваются.
 */
import { db } from '@/database/db';
import { parseVoxelData, VoxelWorld } from './world';

export const voxelWorld = new VoxelWorld();

const SAVE_DELAY_MS = 600;

export type VoxelStatus = 'idle' | 'loading' | 'ready' | 'error';

let status: VoxelStatus = 'idle';
let projectId: string | null = null;
let dirty = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<void> = Promise.resolve();
let ticket = 0;
let saveFailed = false;
const listeners = new Set<() => void>();

const setStatus = (s: VoxelStatus): void => { status = s; for (const l of listeners) l(); };

export const voxelSession = {
  get status(): VoxelStatus { return status; },
  get saveFailed(): boolean { return saveFailed; },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },

  async open(id: string): Promise<void> {
    const my = ++ticket;
    await voxelSession.flush();
    if (my !== ticket) return;
    projectId = null;
    voxelWorld.load(null);
    setStatus('loading');
    try {
      const row = await db.voxels.get(id);
      if (my !== ticket) return;
      const data = row ? parseVoxelData(row.data) : null;
      // повреждённую или более новую запись нельзя затирать пустым миром
      if (row && !data) { setStatus('error'); return; }
      voxelWorld.load(data);
      projectId = id;
      dirty = false;
      saveFailed = false;
      setStatus('ready');
    } catch {
      if (my === ticket) setStatus('error');
    }
  },

  async close(): Promise<void> {
    const my = ++ticket;
    await voxelSession.flush();
    if (my !== ticket) return;
    projectId = null;
    voxelWorld.load(null);
    setStatus('idle');
  },

  /** Записывает несохранённые изменения. Данные снимаются сразу, до ожидания записи. */
  flush(): Promise<void> {
    if (timer) { clearTimeout(timer); timer = undefined; }
    if (!dirty || !projectId) return chain;
    dirty = false;
    const id = projectId;
    const data = voxelWorld.serialize();
    chain = chain.then(async () => {
      try {
        // проект могли удалить — тогда запись не нужна
        await db.transaction('rw', db.projects, db.voxels, async () => {
          if (!(await db.projects.get(id))) return;
          await db.voxels.put({ projectId: id, data, updatedAt: new Date().toISOString() });
        });
        if (saveFailed) { saveFailed = false; setStatus(status); }
      } catch {
        if (projectId === id) dirty = true;
        saveFailed = true;
        setStatus(status);
      }
    });
    return chain;
  },
};

// во время загрузки projectId пуст, поэтому чтение из базы не считается изменением
voxelWorld.subscribe(() => {
  if (!projectId) return;
  dirty = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void voxelSession.flush(), SAVE_DELAY_MS);
});

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void voxelSession.flush(); });
  window.addEventListener('pagehide', () => void voxelSession.flush());
}
