import { useEffect, useState } from 'react';
import { fetchNews, type NewsResponse } from '@/modules/rating/admin';

const CACHE = 'urbanist.news';
const STAMP = 'urbanist.news.at';
const FRESH_MS = 10 * 60 * 1000; // не чаще раза в 10 минут: сервер рейтинга не нагружается при каждом открытии

/** «Новости проекта»: раскрывающийся блок; название и записи задаёт админ-панель. */
export function NewsBlock() {
  const [news, setNews] = useState<NewsResponse | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(CACHE) ?? 'null') as NewsResponse | null; } catch { return null; }
  });
  useEffect(() => {
    let alive = true;
    const at = Number(sessionStorage.getItem(STAMP) ?? 0);
    if (news && Date.now() - at < FRESH_MS) return undefined;
    fetchNews().then((d) => { if (!alive) return; setNews(d); try { sessionStorage.setItem(CACHE, JSON.stringify(d)); sessionStorage.setItem(STAMP, String(Date.now())); } catch { /* кэш необязателен */ } }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!news) return null;
  return (
    <details className="mt-6 rounded border border-ink-700 p-3">
      <summary className="cursor-pointer text-ink-300">📰 {news.title}{news.items.length > 0 && <span className="ml-2 text-[12px] text-ink-400">({news.items.length})</span>}</summary>
      {news.items.length === 0 && <p className="mt-2 text-[12px] text-ink-400">Пока новостей нет.</p>}
      <ul className="mt-3 space-y-4">
        {news.items.map((n) => (
          <li key={n.id} className="border-t border-ink-700 pt-3 first:border-0 first:pt-0">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="font-medium text-ink-100">{n.pinned && '📌 '}{n.title}</h3>
              <time className="shrink-0 text-[11px] text-ink-400">{new Date(n.createdAt).toLocaleDateString('ru-RU')}</time>
            </div>
            {n.image && <img src={n.image} alt="" className="mt-2 max-h-72 w-full rounded object-cover" loading="lazy" />}
            {n.body && <p className="mt-2 whitespace-pre-wrap text-[13px] text-ink-300">{n.body}</p>}
          </li>
        ))}
      </ul>
    </details>
  );
}
