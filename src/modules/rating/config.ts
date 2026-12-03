/** Публичные настройки рейтинга, задаются при сборке. Секретов здесь нет. */
const env = (import.meta.env ?? {}) as Record<string, string | undefined>;

const clean = (v: string | undefined): string => (v ?? '').trim();

export const RATING_URL = clean(env.VITE_RATING_URL);
export const ratingConfigured = (): boolean => RATING_URL !== '';
export const TELEGRAM_BOT_LINK = clean(env.VITE_TELEGRAM_BOT_LINK);
export const VK_APP_ID = clean(env.VITE_VK_APP_ID);
/**
 * Адрес опубликованного сайта (например, https://example.ru/urbanist/), с косой чертой на конце или без неё.
 * Нужен приложению для Windows: у него нет своего веб-адреса, а ссылки «Поделиться» и письма для входа должны
 * вести на настоящий сайт.
 */
export const PUBLIC_URL = clean(env.VITE_PUBLIC_URL).replace(/\/+$/, '');
