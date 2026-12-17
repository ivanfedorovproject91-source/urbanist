/**
 * Проверка личности игрока на сервере. Криптография передаётся снаружи: в Google Apps Script — Utilities,
 * в тестах — node:crypto.
 */
import { base64Url } from '@/modules/rating/base64';
import type { AuthPayload, Platform } from '@/modules/rating/protocol';

export interface Crypto {
  hmacSha256(key: number[], message: number[]): number[];
  sha256(message: number[]): number[];
  utf8(text: string): number[];
}

export interface AuthConfig {
  telegramBotToken?: string;
  vkSecureKey?: string;
  vkAppId?: string;
  /** Кто может открывать админ-панель: идентификаторы вида tg:123456. */
  adminIds?: string[];
}

export class ApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface Identity { id: string; platform: Platform }

export const MAX_SIGNATURE_AGE_S = 3 * 24 * 3600;

const hex = (bytes: number[]): string => bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0')).join('');

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** URLSearchParams в Apps Script нет — строка запуска разбирается вручную. */
export function parseQuery(query: string): Array<[string, string]> {
  const dec = (s: string): string => decodeURIComponent(s.replace(/\+/g, ' '));
  return query.replace(/^\?/, '').split('&').filter(Boolean).map((pair) => {
    const i = pair.indexOf('=');
    return i < 0 ? [dec(pair), ''] : [dec(pair.slice(0, i)), dec(pair.slice(i + 1))];
  });
}

const fail = (message = 'Не удалось подтвердить вход. Закройте приложение и откройте снова.'): never => {
  throw new ApiError('auth', message);
};

function checkAge(seconds: number, nowS: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds - nowS > 600 || nowS - seconds > MAX_SIGNATURE_AGE_S) fail();
}

export function verifyAuth(auth: unknown, cfg: AuthConfig, crypto: Crypto, nowMs: number): Identity {
  const a = auth as Partial<AuthPayload> | null | undefined;
  if (!a || typeof a.data !== 'string' || a.data.length === 0 || a.data.length > 8192) return fail('Нет данных для входа');
  const nowS = Math.floor(nowMs / 1000);

  if (a.type === 'guest') {
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(a.data)) return fail();
    return { id: `web:${hex(crypto.sha256(crypto.utf8(a.data))).slice(0, 40)}`, platform: 'web' };
  }

  let pairs: Array<[string, string]>;
  try { pairs = parseQuery(a.data); } catch { return fail(); }
  const map = new Map(pairs);

  if (a.type === 'telegram') {
    if (!cfg.telegramBotToken) throw new ApiError('not_configured', 'На сервере рейтинга не задан TELEGRAM_BOT_TOKEN');
    const check = pairs.filter(([k]) => k !== 'hash').sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
    const secret = crypto.hmacSha256(crypto.utf8('WebAppData'), crypto.utf8(cfg.telegramBotToken));
    const expected = hex(crypto.hmacSha256(secret, crypto.utf8(check)));
    if (!sameText(expected, (map.get('hash') ?? '').toLowerCase())) return fail();
    checkAge(Number(map.get('auth_date')), nowS);
    let id: unknown;
    try { id = (JSON.parse(map.get('user') ?? '') as { id?: unknown }).id; } catch { return fail(); }
    if (!Number.isSafeInteger(id) || (id as number) <= 0) return fail();
    return { id: `tg:${id as number}`, platform: 'telegram' };
  }

  if (a.type === 'vk') {
    if (!cfg.vkSecureKey || !cfg.vkAppId) throw new ApiError('not_configured', 'На сервере рейтинга не заданы VK_SECURE_KEY и VK_APP_ID');
    const check = pairs.filter(([k]) => k.startsWith('vk_')).sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    const expected = base64Url(crypto.hmacSha256(crypto.utf8(cfg.vkSecureKey), crypto.utf8(check)));
    if (!sameText(expected, map.get('sign') ?? '')) return fail();
    if (map.get('vk_app_id') !== String(cfg.vkAppId)) return fail();
    checkAge(Number(map.get('vk_ts')), nowS);
    const user = map.get('vk_user_id') ?? '';
    if (!/^[1-9]\d{0,15}$/.test(user)) return fail();
    return { id: `vk:${user}`, platform: 'vk' };
  }

  return fail('Неизвестный способ входа');
}
