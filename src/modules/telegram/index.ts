import { browserBridge, createTelegramBridge, isTelegramEnvironment, type PlatformBridge } from './bridge';
import { createMockBridge } from './mock';
import vkBridge from '@vkontakte/vk-bridge';
import { createAndroidBridge } from '@/platform/android/bridge';
import { createWindowsBridge } from '@/platform/windows/bridge';
import { isAndroidApp, isWindowsApp } from '@/platform/detect';
import { createVkBridge, readVkLaunch, type VkSdk } from '@/modules/vk/bridge';

let current: PlatformBridge = browserBridge;

export function isMockRequested(): boolean {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('tg') === 'mock';
}

/** Определяет платформу и инициализирует её. Вызывается один раз до отрисовки приложения. */
export function initPlatform(): PlatformBridge {
  if (isMockRequested()) {
    current = createMockBridge();
  } else if (isAndroidApp()) {
    current = createAndroidBridge();
  } else if (isWindowsApp()) {
    current = createWindowsBridge();
  } else {
    const setCssVar = (n: string, v: string): void => { document.documentElement.style.setProperty(n, v); };
    const tg = window.Telegram?.WebApp;
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* хранилище запрещено настройками браузера */ }
    const vkLaunch = readVkLaunch(window.location.search, storage);
    if (isTelegramEnvironment(tg)) current = createTelegramBridge(tg, setCssVar);
    else if (vkLaunch) current = createVkBridge({ sdk: vkBridge as unknown as VkSdk, launchParams: vkLaunch, hash: window.location.hash, setCssVar });
    else current = browserBridge;
  }
  current.init();
  return current;
}

export const getPlatform = (): PlatformBridge => current;
export type { PlatformBridge, PlatformKind } from './bridge';

/** Нужны ли обработчикам диалогов и страниц системная кнопка «Назад» (Telegram, Android). */
export const usesSystemBack = (): boolean => { const p = getPlatform(); return p.hasSystemBack ?? p.isTelegram; };
