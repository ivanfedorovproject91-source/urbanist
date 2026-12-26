import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { callRating } from '@/modules/rating/api';
import { likeCity } from '@/modules/rating/service';
import { ratingConfigured } from '@/modules/rating/config';
import type { LeaderRow, SortKey, TopResponse } from '@/modules/rating/protocol';
import { rankOf, RANKS } from '@/modules/rating/score';
import { useRatingStore } from '@/stores/ratingStore';
import { btn, errorText, num } from './ui';

const TABS: Array<{ id: SortKey; label: string; hint: string }> = [
  { id: 'score', label: '🏆 Общий', hint: 'Баллы за застройку × качество города × лайки игроков. Побеждают продуманные города, а не просто самые большие.' },
  { id: 'likes', label: '❤ Рейтинг по лайкам', hint: 'Города, которые больше всего понравились другим игрокам.' },
  { id: 'week', label: '🚀 Прорыв недели', hint: 'Кто больше всех построил с понедельника. Шанс есть и у молодых городов.' },
  { id: 'population', label: '👥 Население', hint: 'Самые населённые города.' },
  { id: 'height', label: '🗼 Высота', hint: 'У кого самое высокое здание.' },
  { id: 'green', label: '🌳 Зелень', hint: 'Самые озеленённые и благоустроенные.' },
];

const PLATFORM = { telegram: 'Telegram', vk: 'ВК', web: 'сайт' } as const;
const MEDALS = ['🥇', '🥈', '🥉'];

function value(r: LeaderRow, sort: SortKey): string {
  if (sort === 'week') return `+${num(r.weekGain)}`;
  if (sort === 'population') return `${num(r.population)} чел.`;
  if (sort === 'height') return `${num(r.maxHeight)} м`;
  if (sort === 'green') return num(r.green);
  if (sort === 'likes') return `${num(r.likes)} ♥`;
  return num(r.score);
}

/** Сколько не хватает до места выше — повод вернуться и достроить. */
function chase(me: LeaderRow, rows: LeaderRow[], sort: SortKey): string | null {
  if (me.place === 1) return 'Ваш город на первом месте. Не дайте себя догнать!';
  const above = rows.find((r) => r.place === me.place - 1);
  if (!above || (sort !== 'score' && sort !== 'week')) return null;
  const gap = sort === 'score' ? above.score - me.score : above.weekGain - me.weekGain;
  return `До ${above.place}-го места («${above.cityName}») — ${num(gap + 1)} баллов`;
}

export function Leaderboard() {
  const navigate = useNavigate();
  const [sort, setSort] = useState<SortKey>('score');
  const [data, setData] = useState<TopResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(20);
  const [reload, setReload] = useState(0);
  const [likeBusy, setLikeBusy] = useState<string | null>(null);
  const [likeError, setLikeError] = useState<string | null>(null);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const published = useRatingStore((s) => s.published);
  const me = useRatingStore((s) => s.me);
  const mine = new Set((me?.cities ?? []).map((c) => c.cityId));
  const focus = [...mine].sort().join(',');
  useEffect(() => { setLiked(new Set(me?.liked ?? [])); }, [me]);
  const toggleLike = async (r: LeaderRow): Promise<void> => {
    setLikeBusy(r.cityId); setLikeError(null);
    const on = !liked.has(r.cityId);
    try {
      const res = await likeCity(r.cityId, on);
      setLiked((s) => { const n = new Set(s); if (res.liked) n.add(r.cityId); else n.delete(r.cityId); return n; });
      setData((d) => d && { ...d, rows: d.rows.map((x) => (x.cityId === r.cityId ? { ...x, likes: res.likes } : x)), focus: d.focus.map((x) => (x.cityId === r.cityId ? { ...x, likes: res.likes } : x)) });
    } catch (e) { setLikeError(errorText(e)); } finally { setLikeBusy(null); }
  };

  useEffect(() => {
    if (!ratingConfigured()) return;
    let alive = true;
    setError(null);
    callRating<TopResponse>('top', { sort, limit, focus: focus ? focus.split(',') : [] })
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) { setData(null); setError(errorText(e)); } });
    return () => { alive = false; };
  }, [sort, limit, focus, published, reload]);

  const row = (r: LeaderRow) => {
    const rank = rankOf(r.score).rank;
    return (
      <li key={r.cityId} className={r.premium ? 'bg-yellow-500/15 ring-1 ring-inset ring-yellow-500/40' : mine.has(r.cityId) ? 'bg-accent-dim/30' : 'bg-ink-800'}>
        <div className="flex items-stretch">
          <button className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left hover:bg-ink-700" onClick={() => navigate(`/city/${r.cityId}`)}>
            <span className="w-8 shrink-0 text-center tabular-nums text-ink-300">{MEDALS[r.place - 1] ?? r.place}</span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate ${r.premium ? 'text-yellow-300' : 'text-ink-100'}`}>{r.premium && '★ '}«{r.cityName}»{mine.has(r.cityId) ? ' · ваш' : ''}</span>
              <span className="block truncate text-[12px] text-ink-400">
                <span aria-hidden>{rank.icon}</span> {rank.name} · мэр {r.playerName} · {PLATFORM[r.platform] ?? 'сайт'}{r.quality > 0 ? ` · качество ${r.quality}%` : ''}{r.views > 0 ? ` · 👁 ${num(r.views)}` : ''}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold tabular-nums text-ink-100">{value(r, sort)}</span>
              {sort === 'score' && r.weekGain > 0 && <span className="block text-[11px] tabular-nums text-emerald-300">▲ {num(r.weekGain)} за неделю</span>}
              {sort !== 'score' && <span className="block text-[11px] tabular-nums text-ink-400">{num(r.score)} баллов</span>}
            </span>
          </button>
          <button
            className={`flex w-14 shrink-0 flex-col items-center justify-center border-l border-ink-700 text-[13px] ${liked.has(r.cityId) ? 'text-rose-400' : 'text-ink-300'} hover:bg-ink-700 disabled:opacity-50`}
            disabled={mine.has(r.cityId) || likeBusy === r.cityId} aria-pressed={liked.has(r.cityId)} aria-label={liked.has(r.cityId) ? 'Убрать лайк' : 'Поставить лайк'}
            title={mine.has(r.cityId) ? 'За свой город лайк поставить нельзя' : liked.has(r.cityId) ? 'Убрать лайк' : 'Понравился город — поставьте лайк'}
            onClick={() => { void toggleLike(r); }}
          >
            <span aria-hidden className="text-[16px] leading-none">{liked.has(r.cityId) ? '♥' : '♡'}</span>
            <span className="tabular-nums">{num(r.likes)}</span>
          </button>
        </div>
      </li>
    );
  };

  const tab = TABS.find((x) => x.id === sort)!;
  const below = data?.focus.filter((f) => !data.rows.some((r) => r.cityId === f.cityId)) ?? [];
  const best = data ? [...data.focus].sort((a, b) => a.place - b.place)[0] : undefined;
  const hint = best && data ? chase(best, [...data.rows, ...data.focus], sort) : null;

  return (
    <section aria-label="Рейтинг городов" className="mt-10">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[11px] uppercase tracking-wide text-ink-400">Рейтинг городов{data ? ` · всего ${num(data.total)}` : ''}</h2>
        {ratingConfigured() && <button className={`${btn} text-[12px]`} onClick={() => { setReload((n) => n + 1); void useRatingStore.getState().refreshMe(); }}>Обновить</button>}
      </div>
      {!ratingConfigured() ? (
        <p className="rounded border border-ink-700 bg-ink-800 p-3 text-ink-400">Общий рейтинг скоро появится. Владельцу приложения: подключение описано в docs/RATING.md.</p>
      ) : (
        <>
          <div role="tablist" className="mb-2 flex gap-1 overflow-x-auto pb-1">
            {TABS.map((x) => (
              <button key={x.id} role="tab" aria-selected={sort === x.id} onClick={() => { setData(null); setSort(x.id); }}
                className={`shrink-0 whitespace-nowrap rounded border px-2.5 py-1 ${sort === x.id ? 'border-accent bg-ink-700 text-ink-100' : 'border-ink-700 text-ink-300 hover:bg-ink-800'}`}>
                {x.label}
              </button>
            ))}
          </div>
          <p className="mb-2 text-[12px] text-ink-400">{tab.hint} Нажмите на город, чтобы прогуляться по нему.</p>
          {hint && <p className="mb-2 rounded border border-accent-dim bg-ink-800 px-3 py-2 text-ink-200">{hint}</p>}
          {error && <p className="text-red-400">{error}</p>}
          {likeError && <p className="mb-2 text-red-400">{likeError}</p>}
          {!data && !error && <p className="text-ink-400">Загружаем рейтинг…</p>}
          {data && data.rows.length === 0 && <p className="text-ink-400">{sort === 'week' ? 'На этой неделе пока никто не вырвался вперёд.' : 'Пока ни одного города. Станьте первым!'}</p>}
          {data && data.rows.length > 0 && (
            <ol className="divide-y divide-ink-700 overflow-hidden rounded border border-ink-700">{data.rows.map(row)}</ol>
          )}
          {below.length > 0 && <ol className="mt-2 divide-y divide-ink-700 overflow-hidden rounded border border-ink-700">{below.map(row)}</ol>}
          {data && data.total > data.rows.length && limit < 100 && <button className={`${btn} mt-2 w-full`} onClick={() => setLimit(100)}>Показать больше</button>}
          <details className="mt-3 text-[12px] text-ink-400">
            <summary className="cursor-pointer">Как набирать баллы и звания</summary>
            <p className="mt-1">Баллы за застройку умножаются на качество города: дороги у домов, школы и больницы на число жителей, разнообразная застройка, зелень и благоустройство. Сотни одинаковых домов приносят всё меньше. Дороги, рельсы, парки, районы и предприятия добавляют баллы, а «Гармония» — до +30 %.</p>
            <p className="mt-1">Лайки других игроков увеличивают рейтинг до +60 %. Ставить лайки могут игроки со своим городом в рейтинге (до 30 в сутки), за свой город лайк поставить нельзя.</p>
            <p className="mt-1">{RANKS.map((r) => `${r.icon} ${r.name} — от ${num(r.min)}`).join(' · ')}</p>
          </details>
        </>
      )}
    </section>
  );
}
