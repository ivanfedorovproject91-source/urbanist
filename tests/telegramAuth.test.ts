import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { InitDataError, timingSafeEqual, validateInitData } from '../supabase/functions/_shared/telegram';

const TOKEN = '123456:TEST-bot-token';
const NOW = 1_800_000_000;

/** Независимая реализация подписи (node:crypto) — проверяет, что Web Crypto-версия совпадает с алгоритмом Telegram. */
function sign(fields: Record<string, string>, token = TOKEN): string {
  const dcs = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(dcs).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

const user = JSON.stringify({ id: 4242, first_name: 'Анна', username: 'anna_test', language_code: 'ru' });
const base = { auth_date: String(NOW - 60), query_id: 'AAH-test', user, start_param: 'p1' };

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return 'ok'; } catch (e) { return e instanceof InitDataError ? e.code : 'other'; }
}

describe('проверка Telegram initData', () => {
  it('принимает корректно подписанные данные и разбирает пользователя', async () => {
    const v = await validateInitData(sign(base), TOKEN, { now: NOW });
    expect(v.user.id).toBe(4242);
    expect(v.user.username).toBe('anna_test');
    expect(v.authDate).toBe(NOW - 60);
    expect(v.startParam).toBe('p1');
  });

  it('отклоняет данные, подписанные другим токеном', async () => {
    expect(await code(validateInitData(sign(base, '999:other'), TOKEN, { now: NOW }))).toBe('bad_signature');
  });

  it('отклоняет подмену любого поля (в том числе идентификатора пользователя)', async () => {
    const signed = sign(base);
    const forged = signed.replace(encodeURIComponent(user), encodeURIComponent(user.replace('4242', '1')));
    expect(forged).not.toBe(signed);
    expect(await code(validateInitData(forged, TOKEN, { now: NOW }))).toBe('bad_signature');
    const params = new URLSearchParams(signed);
    params.set('auth_date', String(NOW));
    expect(await code(validateInitData(params.toString(), TOKEN, { now: NOW }))).toBe('bad_signature');
  });

  it('отклоняет данные без hash и мусор', async () => {
    const params = new URLSearchParams(sign(base));
    params.delete('hash');
    expect(await code(validateInitData(params.toString(), TOKEN, { now: NOW }))).toBe('missing_hash');
    expect(await code(validateInitData('', TOKEN, { now: NOW }))).toBe('malformed');
    expect(await code(validateInitData('x'.repeat(9000), TOKEN, { now: NOW }))).toBe('malformed');
    expect(await code(validateInitData(sign(base), '', { now: NOW }))).toBe('malformed');
  });

  it('отклоняет устаревшие данные и auth_date из будущего', async () => {
    const old = sign({ ...base, auth_date: String(NOW - 7200) });
    expect(await code(validateInitData(old, TOKEN, { now: NOW, maxAgeSeconds: 3600 }))).toBe('expired');
    expect(await code(validateInitData(old, TOKEN, { now: NOW, maxAgeSeconds: 86400 }))).toBe('ok');
    expect(await code(validateInitData(sign({ ...base, auth_date: String(NOW + 10_000) }), TOKEN, { now: NOW }))).toBe('malformed');
  });

  it('требует корректного пользователя', async () => {
    expect(await code(validateInitData(sign({ auth_date: String(NOW), query_id: 'q' }), TOKEN, { now: NOW }))).toBe('no_user');
    expect(await code(validateInitData(sign({ auth_date: String(NOW), user: JSON.stringify({ id: -5 }) }), TOKEN, { now: NOW }))).toBe('no_user');
    expect(await code(validateInitData(sign({ auth_date: String(NOW), user: 'не json' }), TOKEN, { now: NOW }))).toBe('no_user');
  });

  it('поле signature учитывается в подписи (как требует алгоритм HMAC)', async () => {
    const withSig = sign({ ...base, signature: 'abc_DEF-123' });
    expect((await validateInitData(withSig, TOKEN, { now: NOW })).fields.signature).toBe('abc_DEF-123');
  });

  it('сравнение за постоянное время', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });
});
