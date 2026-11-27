import { useMockTelegramStore } from './mock';

export function DevTelegramBar() {
  const { backStack, closingConfirm } = useMockTelegramStore();
  const handler = backStack[backStack.length - 1];
  return (
    <div className="flex h-8 shrink-0 items-center gap-3 border-b border-ink-600 bg-ink-700 px-3 text-[12px] text-ink-200">
      <span>Telegram (mock)</span>
      {handler && (
        <button className="rounded border border-ink-500 px-2 py-0.5 hover:bg-ink-600" onClick={() => handler()}>← Назад</button>
      )}
      <span className="ml-auto text-ink-400">{closingConfirm ? 'подтверждение закрытия: вкл' : 'подтверждение закрытия: выкл'}</span>
    </div>
  );
}
