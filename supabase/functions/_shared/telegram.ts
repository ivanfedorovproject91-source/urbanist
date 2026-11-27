/**
 * Серверная проверка Telegram initData (HMAC-SHA256, Web Crypto — работает в Deno и Node 20+).
 * Алгоритм Telegram: secret = HMAC_SHA256(key = "WebAppData", msg = bot_token);
 * hash = hex(HMAC_SHA256(key = secret, msg = data_check_string)), где data_check_string — все полученные
 * поля, кроме hash, отсортированные по ключу и записанные как key=value через перевод строки.
 * Данные из клиентского JavaScript (initDataUnsafe) без этой проверки доверять нельзя.
 */

export interface TelegramUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface ValidInitData {
  user: TelegramUser;
  /** Время подписи, секунды Unix. */
  authDate: number;
  startParam: string | null;
  fields: Record<string, string>;
}

export type InitDataErrorCode = 'malformed' | 'missing_hash' | 'bad_signature' | 'expired' | 'no_user';

export class InitDataError extends Error {
  readonly code: InitDataErrorCode;
  constructor(code: InitDataErrorCode, message: string) {
    super(message);
    this.name = 'InitDataError';
    this.code = code;
  }
}

const enc = new TextEncoder();

async function hmacSha256(key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, message as BufferSource));
}

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Сравнение строк за время, не зависящее от места первого расхождения. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface ValidateOptions {
  /** Максимальный возраст подписи, секунды (по умолчанию сутки). */
  maxAgeSeconds?: number;
  /** Текущее время, секунды Unix (для тестов). */
  now?: number;
}

export async function validateInitData(initData: string, botToken: string, opts: ValidateOptions = {}): Promise<ValidInitData> {
  if (typeof initData !== 'string' || initData.length === 0 || initData.length > 8192) throw new InitDataError('malformed', 'initData отсутствует или слишком длинная');
  if (!botToken) throw new InitDataError('malformed', 'не задан токен бота');
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) throw new InitDataError('missing_hash', 'в initData нет hash');

  const entries = [...params.entries()].filter(([k]) => k !== 'hash').sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmacSha256(enc.encode('WebAppData'), enc.encode(botToken));
  const expected = toHex(await hmacSha256(secret, enc.encode(dataCheckString)));
  if (!timingSafeEqual(expected, hash.toLowerCase())) throw new InitDataError('bad_signature', 'подпись initData неверна');

  const authDate = Number(params.get('auth_date'));
  if (!Number.isInteger(authDate) || authDate <= 0) throw new InitDataError('malformed', 'некорректный auth_date');
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  if (authDate - now > 300) throw new InitDataError('malformed', 'auth_date в будущем');
  if (now - authDate > (opts.maxAgeSeconds ?? 86400)) throw new InitDataError('expired', 'initData устарела');

  let user: TelegramUser;
  try {
    user = JSON.parse(params.get('user') ?? '') as TelegramUser;
  } catch {
    throw new InitDataError('no_user', 'в initData нет пользователя');
  }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) throw new InitDataError('no_user', 'некорректный идентификатор пользователя');

  const fields: Record<string, string> = {};
  for (const [k, v] of entries) fields[k] = v;
  return { user, authDate, startParam: params.get('start_param'), fields };
}
