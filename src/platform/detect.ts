import { Capacitor } from '@capacitor/core';

/** Среда, в которой запущено веб-приложение. Android определяется только по оболочке Capacitor, не по Telegram. */
export type AppEnvironment = 'android' | 'telegram' | 'vk' | 'browser';

/** Запуск внутри нативной оболочки Android (Capacitor). */
export function isAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Единое определение среды для интерфейсных решений. Порядок важен: оболочка Android первична, поскольку внутри неё
 * Telegram и VK недоступны; Telegram и VK определяются существующими адаптерами (getPlatform().kind).
 */
export function detectEnvironment(kind: 'browser' | 'telegram' | 'vk' | 'mock' | 'android'): AppEnvironment {
  if (isAndroidApp()) return 'android';
  if (kind === 'telegram' || kind === 'mock') return 'telegram';
  if (kind === 'vk') return 'vk';
  return 'browser';
}
