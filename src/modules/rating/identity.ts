/**
 * Кто играет. Telegram и ВК передают подписанные данные, которые проверяет сервер. На обычном сайте
 * учётная запись — случайный секретный ключ, хранящийся в этом браузере.
 */
import { getPlatform } from '@/modules/telegram';
import { base64Url } from './base64';
import type { AuthPayload } from './protocol';

const GUEST_KEY = 'urbanist-guest-key';
const NAME_KEY = 'urbanist-player-name';

const read = (key: string): string => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* хранилище недоступно */ } };

let memoryKey = '';

function guestKey(): string {
  const saved = read(GUEST_KEY) || memoryKey;
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  memoryKey = base64Url([...bytes]);
  write(GUEST_KEY, memoryKey);
  return memoryKey;
}

export function getAuth(): AuthPayload {
  const p = getPlatform();
  if (p.kind === 'telegram' && p.getInitData()) return { type: 'telegram', data: p.getInitData() };
  if (p.kind === 'vk') return { type: 'vk', data: p.getInitData() };
  return { type: 'guest', data: guestKey() };
}

export const savedPlayerName = (): string => read(NAME_KEY);
export const savePlayerName = (name: string): void => write(NAME_KEY, name.trim().slice(0, 40));

/** Имя из профиля Telegram или ВК — только подсказка, игрок может его изменить. */
export async function suggestedName(): Promise<string> {
  const p = getPlatform();
  if (p.kind === 'vk') return (await p.getUserName?.()) ?? '';
  if (p.kind === 'telegram') {
    try { return (JSON.parse(new URLSearchParams(p.getInitData()).get('user') ?? '{}') as { first_name?: string }).first_name ?? ''; } catch { return ''; }
  }
  return '';
}
