import { describe, expect, it, vi } from 'vitest';
import { createAndroidBridge, EXIT_CONFIRM_TEXT, type AndroidHost } from '@/platform/android/bridge';
import { detectEnvironment } from '@/platform/detect';

function makeHost(over: Partial<AndroidHost> = {}) {
  let back: () => void = () => {};
  const host: AndroidHost = {
    onBackButton: (cb) => { back = cb; },
    exitApp: vi.fn(),
    confirm: vi.fn(() => true),
    canGoBack: () => false,
    goBack: vi.fn(),
    hideSplash: vi.fn(),
    setupBars: vi.fn(),
    onResume: vi.fn(),
    onNetwork: vi.fn(),
    ...over,
  };
  return { host, pressBack: () => back() };
}

describe('мост Android', () => {
  it('не считается Telegram и использует системную «Назад»', () => {
    const b = createAndroidBridge(makeHost().host);
    expect(b.kind).toBe('android');
    expect(b.isTelegram).toBe(false);
    expect(b.hasSystemBack).toBe(true);
    expect(b.getInitData()).toBe('');
  });

  it('«Назад» действует на верхний обработчик, затем выходит', () => {
    const { host, pressBack } = makeHost();
    const b = createAndroidBridge(host);
    b.init();
    const calls: string[] = [];
    const offA = b.pushBackHandler(() => calls.push('workspace'));
    const offB = b.pushBackHandler(() => calls.push('dialog'));
    pressBack(); // диалог
    offB();
    pressBack(); // рабочее пространство
    offA();
    expect(calls).toEqual(['dialog', 'workspace']);
    expect(host.exitApp).not.toHaveBeenCalled();
    pressBack();
    expect(host.exitApp).toHaveBeenCalledTimes(1);
  });

  it('переход по истории, если обработчиков нет, но страница не корневая', () => {
    const { host, pressBack } = makeHost({ canGoBack: () => true });
    createAndroidBridge(host).init();
    pressBack();
    expect(host.goBack).toHaveBeenCalled();
    expect(host.exitApp).not.toHaveBeenCalled();
  });

  it('при несохранённых изменениях спрашивает подтверждение выхода', () => {
    const confirm = vi.fn(() => false);
    const { host, pressBack } = makeHost({ confirm });
    const b = createAndroidBridge(host);
    b.init();
    b.setClosingConfirmation(true);
    pressBack();
    expect(confirm).toHaveBeenCalledWith(EXIT_CONFIRM_TEXT);
    expect(host.exitApp).not.toHaveBeenCalled();
    b.setClosingConfirmation(false);
    pressBack();
    expect(host.exitApp).toHaveBeenCalled();
  });

  it('экран запуска скрывается только по сигналу готовности интерфейса', () => {
    const { host } = makeHost();
    const b = createAndroidBridge(host);
    b.init();
    expect(host.hideSplash).not.toHaveBeenCalled();
    b.onReady?.();
    expect(host.hideSplash).toHaveBeenCalledTimes(1);
  });
});

describe('определение среды', () => {
  it('Telegram и VK не принимаются за Android', () => {
    expect(detectEnvironment('telegram')).toBe('telegram');
    expect(detectEnvironment('vk')).toBe('vk');
    expect(detectEnvironment('browser')).toBe('browser');
  });
});
