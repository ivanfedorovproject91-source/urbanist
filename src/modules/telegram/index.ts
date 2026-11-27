import { browserBridge, createTelegramBridge, isTelegramEnvironment, type PlatformBridge } from './bridge';
import { createMockBridge } from './mock';

let current: PlatformBridge = browserBridge;

export function isMockRequested(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('tg') === 'mock';
}

/** Определяет платформу и инициализирует её. Вызывается один раз до отрисовки приложения. */
export function initPlatform(): PlatformBridge {
  if (isMockRequested()) {
    current = createMockBridge();
  } else {
    const tg = window.Telegram?.WebApp;
    current = isTelegramEnvironment(tg)
      ? createTelegramBridge(tg, (n, v) => document.documentElement.style.setProperty(n, v))
      : browserBridge;
  }
  current.init();
  return current;
}

export const getPlatform = (): PlatformBridge => current;
export type { PlatformBridge, PlatformKind } from './bridge';
