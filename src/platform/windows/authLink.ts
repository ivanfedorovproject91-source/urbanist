/**
 * Ссылка для входа из письма. Supabase перенаправляет браузер на адрес, указанный в emailRedirectTo
 * (для приложения Windows это urbanist://auth), и добавляет в «хвост» токены сессии. Windows открывает ссылку
 * в приложении (см. desktop/main.cjs), оттуда она попадает сюда.
 */
export const AUTH_REDIRECT_URL = 'urbanist://auth';

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string };

/** null — это не ссылка входа (чужая схема или другой раздел). Токены не попадают ни в журнал, ни в сообщения об ошибках. */
export function parseAuthLink(raw: string): AuthLink | null {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'urbanist:' || url.hostname !== 'auth') return null;

  const params = new URLSearchParams(url.hash.replace(/^#/, ''));
  for (const [k, v] of url.searchParams) if (!params.has(k)) params.set(k, v);

  const error = params.get('error_description') ?? params.get('error');
  if (error) return { kind: 'error', message: error.replace(/\+/g, ' ').slice(0, 200) };

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (!accessToken || !refreshToken) return { kind: 'error', message: 'В ссылке нет данных для входа. Запросите новую ссылку.' };
  return { kind: 'session', accessToken, refreshToken };
}
