import { getPlatform } from '@/modules/telegram';
import { TELEGRAM_BOT_LINK, VK_APP_ID } from './config';

/** Ссылка на прогулку по городу для той платформы, где сейчас открыто приложение. */
export function cityLink(cityId: string): string {
  const kind = getPlatform().kind;
  if (kind === 'vk' && VK_APP_ID) return `https://vk.com/app${VK_APP_ID}#city=${cityId}`;
  if (kind === 'telegram' && TELEGRAM_BOT_LINK) return `${TELEGRAM_BOT_LINK}?startapp=city_${cityId}`;
  return new URL(`${import.meta.env.BASE_URL}city/${cityId}`, window.location.origin).toString();
}

/** Возвращает сообщение для игрока. */
export async function shareCity(cityId: string): Promise<string> {
  const link = cityLink(cityId);
  if (await getPlatform().shareLink?.(link)) return '';
  try {
    await navigator.clipboard.writeText(link);
    return 'Ссылка скопирована';
  } catch {
    return link;
  }
}
