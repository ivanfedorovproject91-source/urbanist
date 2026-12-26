/** Обращения к серверу рейтинга (веб-приложение Google Apps Script). */
import { RATING_URL } from './config';

export class RatingError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'RatingError';
  }
}

const TIMEOUT_MS = 90_000;

const COMPRESS_FROM = 250_000;

/** gzip + base64 для больших запросов (город в рейтинг): в 5–10 раз короче, поэтому проходит большие города. */
async function pack(text: string): Promise<string | null> {
  if (text.length < COMPRESS_FROM || typeof CompressionStream === 'undefined') return null;
  try {
    const buf = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch { return null; }
}

export async function callRating<T>(action: string, body: Record<string, unknown> = {}, url: string = RATING_URL): Promise<T> {
  if (!url) throw new RatingError('not_configured', 'Общий рейтинг ещё не подключён');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let reply: { ok?: boolean; data?: unknown; error?: { code?: string; message?: string } };
  try {
    // Без собственных заголовков: Apps Script не отвечает на предварительный CORS-запрос OPTIONS.
    const full = JSON.stringify({ action, ...body });
    const z = await pack(full);
    const res = await fetch(url, { method: 'POST', body: z ? JSON.stringify({ action, z }) : full, signal: abort.signal, redirect: 'follow', credentials: 'omit' });
    reply = await res.json();
  } catch {
    throw new RatingError('network', 'Нет связи с сервером рейтинга. Проверьте интернет и повторите.');
  } finally {
    clearTimeout(timer);
  }
  if (!reply?.ok) throw new RatingError(reply?.error?.code ?? 'server', reply?.error?.message ?? 'Ошибка сервера рейтинга');
  return reply.data as T;
}
