import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET, CODE_LENGTH, decidePrimary, generateCode, hashCode, isPlausibleCode, isSyntheticEmail, normalizeCode,
} from '../supabase/functions/_shared/linking';

const D = 'telegram.invalid';
const tg = { id: 'u-tg', email: 'tg_42@telegram.invalid' };
const mail = { id: 'u-mail', email: 'anna@example.com' };
const mail2 = { id: 'u-mail2', email: 'boris@example.com' };

describe('привязка учётных записей: коды', () => {
  it('код нужной длины и только из безопасного алфавита; коды различаются', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) {
      expect(c).toHaveLength(CODE_LENGTH);
      expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true);
      expect(isPlausibleCode(c)).toBe(true);
    }
    expect(CODE_ALPHABET.includes('O') || CODE_ALPHABET.includes('0') || CODE_ALPHABET.includes('I') || CODE_ALPHABET.includes('1')).toBe(false);
  });

  it('генерация не имеет смещения: значения за пределами кратного алфавиту диапазона отбраковываются', () => {
    const n = CODE_ALPHABET.length;
    const limit = 256 - (256 % n);
    let calls = 0;
    // сначала отдаются только «плохие» байты (≥ limit), затем нули: результат — только из нулей
    const code = generateCode(6, (a) => { a.fill(calls++ === 0 ? 255 : 0); });
    expect(code).toBe(CODE_ALPHABET[0].repeat(6));
    expect(limit % n).toBe(0);
  });

  it('ввод пользователя нормализуется; чужие символы и неверная длина отклоняются', () => {
    expect(normalizeCode(' abcd-efgh jk ')).toBe('ABCDEFGHJK');
    expect(isPlausibleCode('ABCDEFGHJK')).toBe(true);
    expect(isPlausibleCode('ABCDEFGHJ')).toBe(false);
    expect(isPlausibleCode('ABCDEFGHJ0')).toBe(false);
    expect(isPlausibleCode('')).toBe(false);
  });

  it('хэш кода стабилен и не равен самому коду', async () => {
    const h = await hashCode('ABCDEFGHJK');
    expect(h).toHaveLength(64);
    expect(h).toBe(await hashCode('ABCDEFGHJK'));
    expect(h).not.toBe(await hashCode('ABCDEFGHJL'));
    expect(h).not.toContain('ABCDEFGHJK');
  });
});

describe('привязка учётных записей: выбор основной', () => {
  it('служебный адрес распознаётся без учёта регистра', () => {
    expect(isSyntheticEmail('TG_1@Telegram.Invalid', D)).toBe(true);
    expect(isSyntheticEmail('anna@example.com', D)).toBe(false);
    expect(isSyntheticEmail(null, D)).toBe(false);
  });

  it('основной становится запись с настоящей почтой — независимо от того, кто создал код', () => {
    // код создан в Telegram, введён на сайте под почтой
    let d = decidePrimary(tg, mail, D);
    expect(d.ok && d.primary.id).toBe('u-mail');
    expect(d.ok && d.secondary.id).toBe('u-tg');
    // код создан на сайте, введён в Telegram
    d = decidePrimary(mail, tg, D);
    expect(d.ok && d.primary.id).toBe('u-mail');
    expect(d.ok && d.secondary.id).toBe('u-tg');
  });

  it('две записи с настоящей почтой не объединяются', () => {
    expect(decidePrimary(mail, mail2, D)).toEqual({ ok: false, error: 'both_have_email' });
  });

  it('если почты нет ни у одной, остаётся запись владельца кода', () => {
    const other = { id: 'u-tg2', email: 'tg_77@telegram.invalid' };
    const d = decidePrimary(tg, other, D);
    expect(d.ok && d.primary.id).toBe('u-tg');
  });
});
