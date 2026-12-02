/**
 * Адаптер Android-оболочки (Capacitor). Остальной код общается с ним через PlatformBridge, как с Telegram и VK.
 * Здесь собраны: системная кнопка «Назад», цвета системных панелей, экран запуска, возврат из фона, сеть.
 */
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { PlatformBridge } from '@/modules/telegram/bridge';
import { cleanupExports, shareLinkAndroid } from './files';

export const ANDROID_COLORS = { bar: '#16181b', background: '#101214' } as const;

/** Окружение для тестов: подменяет плагины Capacitor. */
export interface AndroidHost {
  onBackButton(cb: () => void): void;
  exitApp(): void;
  confirm(message: string): boolean;
  /** Может ли история браузера вернуться назад (переход внутри приложения). */
  canGoBack(): boolean;
  goBack(): void;
  hideSplash(): void;
  setupBars(): void;
  onResume(cb: () => void): void;
  onNetwork(cb: (online: boolean) => void): void;
}

export const capacitorHost: AndroidHost = {
  onBackButton: (cb) => { void App.addListener('backButton', cb); },
  exitApp: () => { void App.exitApp(); },
  confirm: (m) => window.confirm(m),
  canGoBack: () => window.history.length > 1 && window.location.pathname.replace(/\/+$/, '') !== '',
  goBack: () => window.history.back(),
  hideSplash: () => { void SplashScreen.hide({ fadeOutDuration: 150 }); },
  setupBars: () => {
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: ANDROID_COLORS.bar }).catch(() => {});
  },
  onResume: (cb) => { void App.addListener('appStateChange', (s) => { if (s.isActive) cb(); }); },
  onNetwork: (cb) => {
    void Network.addListener('networkStatusChange', (s) => cb(s.connected));
  },
};

export const EXIT_CONFIRM_TEXT = 'Есть несохранённые изменения. Выйти из приложения?';

export function createAndroidBridge(host: AndroidHost = capacitorHost): PlatformBridge {
  const stack: Array<() => void> = [];
  let unsaved = false;
  let atRoot = (): boolean => !host.canGoBack();

  return {
    kind: 'android',
    isTelegram: false,
    hasSystemBack: true,

    init() {
      host.setupBars();
      // Системная кнопка «Назад» и жест: сначала диалоги и слои (стек), затем история внутри приложения, затем выход.
      host.onBackButton(() => {
        const top = stack[stack.length - 1];
        if (top) { top(); return; }
        if (!atRoot()) { host.goBack(); return; }
        if (unsaved && !host.confirm(EXIT_CONFIRM_TEXT)) return;
        host.exitApp();
      });
      // Возврат из фона: сообщаем интерфейсу и облаку, что окно снова активно (повторная синхронизация по событию online).
      host.onResume(() => { window.dispatchEvent(new Event('focus')); });
      // Сеть: WebView не всегда присылает online/offline при смене сети, дублируем события из плагина.
      host.onNetwork((online) => { window.dispatchEvent(new Event(online ? 'online' : 'offline')); });
      void cleanupExports();
    },

    pushBackHandler(handler) {
      stack.push(handler);
      return () => {
        const k = stack.lastIndexOf(handler);
        if (k >= 0) stack.splice(k, 1);
      };
    },

    setClosingConfirmation(on) { unsaved = on; },
    getInitData: () => '',
    getStartParam: () => null,
    shareLink: shareLinkAndroid,
    /** Скрыть экран запуска: вызывается после первой отрисовки интерфейса. */
    onReady: () => host.hideSplash(),
  };
}
