/** Обращения к серверу рейтинга (веб-приложение Google Apps Script). */
import { RATING_URL } from './config';

export class RatingError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'RatingError';
  }
}

const TIMEOUT_MS = 90_000;

export async function callRating<T>(action: string, body: Record<string, unknown> = {}, url: string = RATING_URL): Promise<T> {
  if (!url) throw new RatingError('not_configured', 'Общий рейтинг ещё не подключён');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let reply: { ok?: boolean; data?: unknown; error?: { code?: string; message?: string } };
  try {
    // Без собственных заголовков: Apps Script не отвечает на предварительный CORS-запрос OPTIONS.
    const res = await fetch(url, { method: 'POST', body: JSON.stringify({ action, ...body }), signal: abort.signal, redirect: 'follow', credentials: 'omit' });
    reply = await res.json();
  } catch {
    throw new RatingError('network', 'Нет связи с сервером рейтинга. Проверьте интернет и повторите.');
  } finally {
    clearTimeout(timer);
  }
  if (!reply?.ok) throw new RatingError(reply?.error?.code ?? 'server', reply?.error?.message ?? 'Ошибка сервера рейтинга');
  return reply.data as T;
}
