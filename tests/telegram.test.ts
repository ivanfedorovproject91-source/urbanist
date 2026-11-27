import { describe, expect, it } from 'vitest';
import { computeInsets, createTelegramBridge, isTelegramEnvironment } from '@/modules/telegram/bridge';
import type { TelegramWebApp } from '@/modules/telegram/types';

const cmp = (a: string, b: string): number => {
  const [a1, a2 = 0] = a.split('.').map(Number);
  const [b1, b2 = 0] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2;
};

function fakeTg(version: string) {
  const calls: string[] = [];
  const handlers = new Map<string, Array<() => void>>();
  let backCb: (() => void) | null = null;
  const tg = {
    initData: 'query_id=1&hash=abc',
    initDataUnsafe: { start_param: 'p1' },
    platform: 'ios',
    version,
    viewportHeight: 700,
    viewportStableHeight: 680,
    isExpanded: false,
    safeAreaInset: { top: 10, bottom: 20, left: 0, right: 0 },
    contentSafeAreaInset: { top: 50, bottom: 0, left: 0, right: 0 },
    ready: () => calls.push('ready'),
    expand: () => calls.push('expand'),
    close: () => calls.push('close'),
    isVersionAtLeast: (v: string) => cmp(version, v) >= 0,
    disableVerticalSwipes: () => calls.push('noSwipes'),
    enableClosingConfirmation: () => calls.push('confirm:on'),
    disableClosingConfirmation: () => calls.push('confirm:off'),
    setHeaderColor: (c: string) => calls.push(`header:${c}`),
    setBackgroundColor: (c: string) => calls.push(`bg:${c}`),
    setBottomBarColor: (c: string) => calls.push(`bottom:${c}`),
    onEvent: (e: string, cb: () => void) => { handlers.set(e, [...(handlers.get(e) ?? []), cb]); },
    offEvent: () => {},
    BackButton: {
      show: () => calls.push('back:show'),
      hide: () => calls.push('back:hide'),
      onClick: (cb: () => void) => { backCb = cb; calls.push('back:bind'); },
      offClick: () => {},
    },
  } as unknown as TelegramWebApp;
  return { tg, calls, handlers, fireBack: () => backCb?.() };
}

describe('Telegram: определение среды и отступы', () => {
  it('обычный браузер не определяется как Telegram', () => {
    expect(isTelegramEnvironment(undefined)).toBe(false);
    expect(isTelegramEnvironment({ initData: '', platform: 'unknown' } as TelegramWebApp)).toBe(false);
    expect(isTelegramEnvironment({ initData: 'x', platform: 'unknown' } as TelegramWebApp)).toBe(true);
    expect(isTelegramEnvironment({ initData: '', platform: 'ios' } as TelegramWebApp)).toBe(true);
  });

  it('отступы суммируют безопасную зону устройства и зону Telegram', () => {
    expect(computeInsets(fakeTg('8.0').tg)).toEqual({ top: 60, bottom: 20, left: 0, right: 0 });
    expect(computeInsets({} as TelegramWebApp)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

describe('Telegram: мост платформы', () => {
  it('init в новом клиенте: готовность, раскрытие, запрет свайпов, цвета, CSS-переменные, события', () => {
    const { tg, calls, handlers } = fakeTg('8.0');
    const vars: Record<string, string> = {};
    createTelegramBridge(tg, (n, v) => { vars[n] = v; }).init();
    expect(calls).toContain('ready');
    expect(calls).toContain('expand');
    expect(calls).toContain('noSwipes');
    expect(calls).toContain('header:#16181b');
    expect(calls).toContain('bg:#101214');
    expect(vars['--app-inset-top']).toBe('60px');
    expect(vars['--app-height']).toBe('680px');
    expect(handlers.has('viewportChanged')).toBe(true);
    expect(handlers.has('safeAreaChanged')).toBe(true);
  });

  it('init в старом клиенте не вызывает неподдерживаемые методы', () => {
    const { tg, calls, handlers } = fakeTg('6.0');
    createTelegramBridge(tg, () => {}).init();
    expect(calls).toEqual(['ready', 'expand']);
    expect(handlers.has('safeAreaChanged')).toBe(false);
  });

  it('кнопка «Назад»: стек обработчиков, одна привязка, срабатывает верхний, скрывается при пустом стеке', () => {
    const { tg, calls, fireBack } = fakeTg('8.0');
    const bridge = createTelegramBridge(tg, () => {});
    const log: string[] = [];
    const removeEditor = bridge.pushBackHandler(() => log.push('редактор'));
    const removeDialog = bridge.pushBackHandler(() => log.push('диалог'));
    expect(calls.filter((c) => c === 'back:bind').length).toBe(1);
    fireBack();
    expect(log).toEqual(['диалог']); // верхний — диалог
    removeDialog();
    expect(calls[calls.length - 1]).toBe('back:show'); // редактор ещё нуждается в кнопке
    fireBack();
    expect(log).toEqual(['диалог', 'редактор']);
    removeEditor();
    expect(calls[calls.length - 1]).toBe('back:hide');
    removeEditor(); // повторное снятие безопасно
    expect(calls.filter((c) => c === 'back:bind').length).toBe(1);
  });

  it('подтверждение закрытия и данные запуска', () => {
    const { tg, calls } = fakeTg('8.0');
    const bridge = createTelegramBridge(tg, () => {});
    bridge.setClosingConfirmation(true);
    bridge.setClosingConfirmation(false);
    expect(calls).toEqual(['confirm:on', 'confirm:off']);
    expect(bridge.getInitData()).toBe('query_id=1&hash=abc');
    expect(bridge.getStartParam()).toBe('p1');
  });
});
