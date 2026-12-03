import { Capacitor } from '@capacitor/core';

/** Среда, в которой запущено веб-приложение. Android и Windows определяются только по своей оболочке, не по Telegram. */
export type AppEnvironment = 'android' | 'windows' | 'telegram' | 'vk' | 'browser';

/** Запуск внутри нативной оболочки Android (Capacitor). */
export function isAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/** Запуск внутри приложения для Windows (оболочка Electron, папка desktop/). Её предоставляет preload-скрипт. */
export function isWindowsApp(): boolean {
  try {
    return typeof window !== 'undefined' && window.urbanistDesktop?.isDesktop === true;
  } catch {
    return false;
  }
}

/**
 * Единое определение среды для интерфейсных решений. Порядок важен: оболочки Android и Windows первичны, поскольку
 * внутри них Telegram и VK недоступны; Telegram и VK определяются существующими адаптерами (getPlatform().kind).
 */
export function detectEnvironment(kind: 'browser' | 'telegram' | 'vk' | 'mock' | 'android' | 'windows'): AppEnvironment {
  if (isAndroidApp()) return 'android';
  if (isWindowsApp()) return 'windows';
  if (kind === 'telegram' || kind === 'mock') return 'telegram';
  if (kind === 'vk') return 'vk';
  return 'browser';
}
