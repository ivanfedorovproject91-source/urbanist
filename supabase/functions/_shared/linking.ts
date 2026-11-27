/**
 * Чистая логика привязки учётных записей (без доступа к базе): коды, хэши, выбор основной записи.
 * Работает в Deno и Node 20+ (Web Crypto) и проверяется тестами.
 */

/** Алфавит без похожих символов (0/O, 1/I/L): код удобно вводить с телефона. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 10;
export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ACTIVE_CODES = 5;

/** Случайный код без смещения распределения (отбраковка значений, не укладывающихся в алфавит поровну). */
export function generateCode(length = CODE_LENGTH, fill: (a: Uint8Array) => void = (a) => { crypto.getRandomValues(a as never); }): string {
  const n = CODE_ALPHABET.length;
  const limit = 256 - (256 % n);
  let out = '';
  while (out.length < length) {
    const buf = new Uint8Array(length * 2);
    fill(buf);
    for (const b of buf) {
      if (b < limit && out.length < length) out += CODE_ALPHABET[b % n];
    }
  }
  return out;
}

/** Ввод пользователя → вид, в котором код хранится: верхний регистр, без пробелов и дефисов. */
export const normalizeCode = (input: string): string => String(input ?? '').toUpperCase().replace(/[\s-]+/g, '');

export const isPlausibleCode = (code: string): boolean => code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));

export async function hashCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code) as never);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Служебный адрес, который функция входа через Telegram создаёт для пользователей без настоящей почты. */
export const isSyntheticEmail = (email: string | null | undefined, domain: string): boolean =>
  !!email && email.toLowerCase().endsWith(`@${domain.toLowerCase()}`);

export interface AccountInfo { id: string; email: string | null }

export type PrimaryDecision =
  | { ok: true; primary: AccountInfo; secondary: AccountInfo }
  | { ok: false; error: 'both_have_email' };

/**
 * Какая из двух записей остаётся основной. Основной становится запись с настоящей почтой (с ней можно войти
 * откуда угодно). Если настоящая почта у обеих — объединение не выполняется: так нельзя случайно слить
 * две разные учётные записи двух людей. Если почты нет ни у одной — остаётся запись владельца кода.
 */
export function decidePrimary(owner: AccountInfo, consumer: AccountInfo, syntheticDomain: string): PrimaryDecision {
  const ownerReal = !!owner.email && !isSyntheticEmail(owner.email, syntheticDomain);
  const consumerReal = !!consumer.email && !isSyntheticEmail(consumer.email, syntheticDomain);
  if (ownerReal && consumerReal) return { ok: false, error: 'both_have_email' };
  if (consumerReal) return { ok: true, primary: consumer, secondary: owner };
  return { ok: true, primary: owner, secondary: consumer };
}
