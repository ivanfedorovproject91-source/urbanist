import { describe, expect, it, vi } from 'vitest';
import { createWindowsBridge } from '@/platform/windows/bridge';
import { parseAuthLink, AUTH_REDIRECT_URL } from '@/platform/windows/authLink';

describe('адаптер Windows', () => {
  it('сообщает платформу и не прячет кнопки «Назад»', () => {
    const b = createWindowsBridge({ setUnsavedChanges: () => {} });
    expect(b.kind).toBe('windows');
    expect(b.isTelegram).toBe(false);
    expect(b.hasSystemBack).toBe(false);
    expect(b.getInitData()).toBe('');
    expect(b.getStartParam()).toBeNull();
  });

  it('передаёт оболочке признак несохранённых изменений', () => {
    const setUnsavedChanges = vi.fn();
    const b = createWindowsBridge({ setUnsavedChanges });
    b.setClosingConfirmation(true);
    b.setClosingConfirmation(false);
    expect(setUnsavedChanges.mock.calls).toEqual([[true], [false]]);
  });

  it('не имеет собственного «Поделиться»: ссылка копируется в буфер обмена', () => {
    expect(createWindowsBridge({ setUnsavedChanges: () => {} }).shareLink).toBeUndefined();
  });
});

describe('ссылка входа из письма', () => {
  it('разбирает токены из «хвоста» ссылки', () => {
    const link = parseAuthLink(`${AUTH_REDIRECT_URL}#access_token=aaa&refresh_token=bbb&expires_in=3600&type=magiclink`);
    expect(link).toEqual({ kind: 'session', accessToken: 'aaa', refreshToken: 'bbb' });
  });

  it('понимает ошибку, которую вернул Supabase', () => {
    const link = parseAuthLink(`${AUTH_REDIRECT_URL}#error=access_denied&error_description=Email+link+is+invalid+or+has+expired`);
    expect(link).toEqual({ kind: 'error', message: 'Email link is invalid or has expired' });
  });

  it('сообщает, если в ссылке нет токенов', () => {
    expect(parseAuthLink(`${AUTH_REDIRECT_URL}#access_token=only`)?.kind).toBe('error');
    expect(parseAuthLink(AUTH_REDIRECT_URL)?.kind).toBe('error');
  });

  it('игнорирует чужие ссылки', () => {
    expect(parseAuthLink('https://example.com/#access_token=a&refresh_token=b')).toBeNull();
    expect(parseAuthLink('urbanist://other#access_token=a&refresh_token=b')).toBeNull();
    expect(parseAuthLink('не ссылка')).toBeNull();
  });
});
