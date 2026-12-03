/**
 * Клиент Supabase. Ключ anon публичный по замыслу Supabase: доступ к данным ограничивает Row Level Security.
 * Секретные ключи (service_role, токен бота) во frontend не используются и не должны там появляться.
 * Библиотека подгружается лениво — только когда облако настроено.
 */

export interface CloudSession {
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> };
}

type Err = { message: string } | null;

export interface CloudClient {
  auth: {
    getSession(): Promise<{ data: { session: CloudSession | null } }>;
    onAuthStateChange(cb: (event: string, session: CloudSession | null) => void): unknown;
    signInWithOtp(args: { email: string; options?: { emailRedirectTo?: string } }): Promise<{ error: Err }>;
    verifyOtp(args: { token_hash: string; type: 'magiclink' }): Promise<{ error: Err }>;
    /** Вход по токенам из ссылки в письме (приложение для Windows). */
    setSession(args: { access_token: string; refresh_token: string }): Promise<{ error: Err }>;
    signOut(): Promise<{ error: Err }>;
  };
  functions: { invoke(name: string, opts: { body: unknown }): Promise<{ data: unknown; error: (Err & { context?: unknown }) | null }> };
  from(table: string): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: Err }>;
    delete(): { eq(col: string, v: unknown): PromiseLike<{ error: Err }> };
    select(cols: string): {
      eq(col: string, v: unknown): { order(col: string, o: { ascending: boolean }): { limit(n: number): PromiseLike<{ data: unknown; error: Err }> }; limit(n: number): PromiseLike<{ data: unknown; error: Err }> };
    };
  };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: Err }>;
}

export interface CloudConfig { url: string; anonKey: string }

export function readCloudConfig(): CloudConfig | null {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (!url || !anonKey || !/^https?:\/\//.test(url)) return null;
  return { url, anonKey };
}

let cached: Promise<CloudClient> | null = null;

export function getCloudClient(cfg: CloudConfig): Promise<CloudClient> {
  if (!cached) {
    cached = import('@supabase/supabase-js').then(
      ({ createClient }) =>
        createClient(cfg.url, cfg.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'urbanist-auth' },
        }) as unknown as CloudClient,
    );
  }
  return cached;
}

/** Ссылка на бота или Mini App для глубокой ссылки привязки (например, https://t.me/MyBot/app). Необязательна. */
export function readBotLink(): string | null {
  const v = (import.meta.env.VITE_TELEGRAM_BOT_LINK as string | undefined)?.trim();
  return v && /^https:\/\/t\.me\//.test(v) ? v.replace(/\/+$/, '') : null;
}

/** Глубокая ссылка: открывает Mini App и передаёт код привязки в параметре запуска (допустимы A–Z, 0–9, «_» и «-»). */
export function linkDeepLink(botLink: string, code: string): string {
  return `${botLink}${botLink.includes('?') ? '&' : '?'}startapp=link_${code}`;
}

/** Текст ошибки из ответа Edge Function (тело вида {"error":"код"}). */
export async function readFunctionErrorCode(error: { context?: unknown } | null): Promise<string | null> {
  const ctx = error?.context as { json?: () => Promise<unknown> } | undefined;
  if (!ctx || typeof ctx.json !== 'function') return null;
  try {
    const body = (await ctx.json()) as { error?: unknown };
    return typeof body?.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}
