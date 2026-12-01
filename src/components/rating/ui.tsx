/** Общие мелочи интерфейса рейтинга. */
import { useState } from 'react';
import { inputClass } from '@/components/Field';
import { rankOf } from '@/modules/rating/score';
import { useRatingStore } from '@/stores/ratingStore';

export const btn = 'rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700 disabled:cursor-not-allowed disabled:text-ink-500';
export const primaryBtn = 'rounded bg-accent-dim px-3 py-1.5 text-ink-100 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50';

export const num = (v: number): string => v.toLocaleString('ru-RU');

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : 'Что-то пошло не так');

/** Выполнение действия с индикатором и сообщением об ошибке. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | void>): Promise<void> => {
    setBusy(true); setError(null); setInfo(null);
    try { const message = await fn(); if (message) setInfo(message); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return { busy, error, info, run };
}

export function Messages({ error, info }: { error: string | null; info: string | null }) {
  return (
    <>
      {error && <p role="alert" className="text-[12px] text-red-400">{error}</p>}
      {info && <p role="status" className="select-text text-[12px] text-emerald-300">{info}</p>}
    </>
  );
}

export function PlayerNameInput() {
  const name = useRatingStore((s) => s.playerName);
  const setName = useRatingStore((s) => s.setPlayerName);
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] uppercase tracking-wide text-ink-400">Ваше имя в рейтинге</span>
      <input className={inputClass} value={name} maxLength={40} placeholder="Например, Иван" onChange={(e) => setName(e.target.value)} />
    </label>
  );
}

export function RankBadge({ score }: { score: number }) {
  const { rank, next, progress } = rankOf(score);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-ink-100"><span aria-hidden>{rank.icon}</span> {rank.name}</span>
        <span className="text-lg font-semibold tabular-nums text-ink-100">{num(score)} <span className="text-[12px] font-normal text-ink-400">баллов</span></span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-ink-700">
        <div className="h-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="mt-1 text-[12px] text-ink-400">
        {next ? `До звания «${next.name}» ${next.icon} — ещё ${num(next.min - score)}` : 'Высшее звание достигнуто'}
      </div>
    </div>
  );
}
