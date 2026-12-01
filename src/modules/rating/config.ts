/** Публичные настройки рейтинга, задаются при сборке. Секретов здесь нет. */
const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

const clean = (v: string | undefined): string => (v ?? '').trim();

export const RATING_URL = clean(env.VITE_RATING_URL);
export const ratingConfigured = (): boolean => RATING_URL !== '';
export const TELEGRAM_BOT_LINK = clean(env.VITE_TELEGRAM_BOT_LINK);
export const VK_APP_ID = clean(env.VITE_VK_APP_ID);
