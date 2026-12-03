import { getPlatform } from '@/modules/telegram';
import { PUBLIC_URL, TELEGRAM_BOT_LINK, VK_APP_ID } from './config';

/**
 * Ссылка на прогулку по городу для той платформы, где сейчас открыто приложение.
 * Пустая строка — ссылку построить нельзя (приложение для Windows без VITE_PUBLIC_URL и без ссылки на бота).
 */
export function cityLink(cityId: string): string {
  const kind = getPlatform().kind;
  if (kind === 'vk' && VK_APP_ID) return `https://vk.com/app${VK_APP_ID}#city=${cityId}`;
  if (kind === 'telegram' && TELEGRAM_BOT_LINK) return `${TELEGRAM_BOT_LINK}?startapp=city_${cityId}`;
  if (kind === 'windows') {
    // У приложения для Windows нет своего веб-адреса: ссылка ведёт на опубликованный сайт, а без него — в Telegram.
    if (PUBLIC_URL) return `${PUBLIC_URL}/city/${cityId}`;
    if (TELEGRAM_BOT_LINK) return `${TELEGRAM_BOT_LINK}?startapp=city_${cityId}`;
    return '';
  }
  return new URL(`${import.meta.env.BASE_URL}city/${cityId}`, window.location.origin).toString();
}

/** Возвращает сообщение для игрока. */
export async function shareCity(cityId: string): Promise<string> {
  const link = cityLink(cityId);
  if (!link) return 'Ссылку построить не удалось: не задан адрес сайта (VITE_PUBLIC_URL). См. docs/WINDOWS.md.';
  if (await getPlatform().shareLink?.(link)) return '';
  try {
    await navigator.clipboard.writeText(link);
    return 'Ссылка скопирована';
  } catch {
    return link;
  }
}
