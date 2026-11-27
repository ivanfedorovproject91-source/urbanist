/** Уведомления о сохранении в локальное хранилище: по ним облако планирует синхронизацию. */
const listeners = new Set<() => void>();

export function onLocalCommit(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function emitLocalCommit(): void {
  for (const fn of listeners) fn();
}
