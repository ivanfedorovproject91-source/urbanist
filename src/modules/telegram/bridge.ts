import type { TelegramWebApp, TgInsets } from './types';

export type PlatformKind = 'browser' | 'telegram' | 'vk' | 'mock' | 'android' | 'windows';

/**
 * Единственная точка контакта приложения с платформой (Telegram, ВКонтакте, обычный сайт). Остальной код
 * не обращается к window.Telegram и VK Bridge напрямую.
 */
export interface PlatformBridge {
  readonly kind: PlatformKind;
  readonly isTelegram: boolean;
  /** Есть системная кнопка/жест «Назад», которой нужны обработчики (Telegram, Android). По умолчанию — как isTelegram. */
  readonly hasSystemBack?: boolean;
  init(): void;
  /**
   * Добавить обработчик системной кнопки «Назад» (стек: срабатывает последний добавленный; кнопка видна, пока
   * в стеке есть обработчики). Возвращает функцию снятия. Так диалог поверх редактора закрывается «Назад», а не
   * уводит из проекта.
   */
  pushBackHandler(handler: () => void): () => void;
  /** Подтверждение закрытия окна, пока есть несохранённые изменения. */
  setClosingConfirmation(on: boolean): void;
  /** Сырая строка initData — только для отправки на сервер на проверку. */
  getInitData(): string;
  /** Параметр запуска (t.me/<бот>/<app>?startapp=...). Не секрет и не доказательство личности. */
  getStartParam(): string | null;
  /** Имя пользователя для подсказки в рейтинге (только ВК: в Telegram имя есть в initData). */
  getUserName?(): Promise<string>;
  /** Интерфейс отрисован (Android: убрать экран запуска). */
  onReady?(): void;
  /** Системное окно «Поделиться ссылкой»; false — не получилось. */
  shareLink?(link: string): Promise<boolean>;
}

/** Цвета окна Telegram согласованы с интерфейсом (карта остаётся в собственной графитовой палитре). */
export const TELEGRAM_COLORS = { header: '#16181b', background: '#101214' } as const;

export function isTelegramEnvironment(tg: TelegramWebApp | undefined | null): tg is TelegramWebApp {
  return !!tg && (tg.initData !== '' || tg.platform !== 'unknown');
}

/** Отступы = безопасная зона устройства + зона, занятая элементами Telegram (с Bot API 8.0). */
export function computeInsets(tg: TelegramWebApp): TgInsets {
  const a = tg.safeAreaInset;
  const b = tg.contentSafeAreaInset;
  return {
    top: (a?.top ?? 0) + (b?.top ?? 0),
    bottom: (a?.bottom ?? 0) + (b?.bottom ?? 0),
    left: (a?.left ?? 0) + (b?.left ?? 0),
    right: (a?.right ?? 0) + (b?.right ?? 0),
  };
}

export const browserBridge: PlatformBridge = {
  kind: 'browser',
  isTelegram: false,
  init() {},
  pushBackHandler: () => () => {},
  setClosingConfirmation() {},
  getInitData: () => '',
  getStartParam: () => null,
};

export function createTelegramBridge(tg: TelegramWebApp, setCssVar: (name: string, value: string) => void): PlatformBridge {
  const supports = (v: string): boolean => {
    try { return tg.isVersionAtLeast(v); } catch { return false; }
  };
  const backStack: Array<() => void> = [];
  let backBound = false;
  const onBack = (): void => backStack[backStack.length - 1]?.();
  const refreshBack = (): void => {
    if (!supports('6.1')) return;
    if (backStack.length > 0) {
      if (!backBound) { tg.BackButton.onClick(onBack); backBound = true; }
      tg.BackButton.show();
    } else {
      tg.BackButton.hide();
    }
  };

  const applyLayout = (): void => {
    const i = computeInsets(tg);
    setCssVar('--app-inset-top', `${i.top}px`);
    setCssVar('--app-inset-bottom', `${i.bottom}px`);
    setCssVar('--app-inset-left', `${i.left}px`);
    setCssVar('--app-inset-right', `${i.right}px`);
    const h = tg.viewportStableHeight ?? tg.viewportHeight;
    if (h > 0) setCssVar('--app-height', `${h}px`);
  };

  return {
    kind: 'telegram',
    isTelegram: true,
    hasSystemBack: true,

    init() {
      tg.ready();
      tg.expand();
      // Без этого сдвиг карты пальцем вниз сворачивает или закрывает окно Mini App.
      if (supports('7.7')) tg.disableVerticalSwipes?.();
      if (supports('6.9')) tg.setHeaderColor?.(TELEGRAM_COLORS.header);
      if (supports('6.1')) tg.setBackgroundColor?.(TELEGRAM_COLORS.background);
      if (supports('7.10')) tg.setBottomBarColor?.(TELEGRAM_COLORS.header);
      applyLayout();
      tg.onEvent('viewportChanged', applyLayout);
      if (supports('8.0')) {
        tg.onEvent('safeAreaChanged', applyLayout);
        tg.onEvent('contentSafeAreaChanged', applyLayout);
      }
    },

    pushBackHandler(handler) {
      backStack.push(handler);
      refreshBack();
      return () => {
        const k = backStack.lastIndexOf(handler);
        if (k >= 0) backStack.splice(k, 1);
        refreshBack();
      };
    },

    setClosingConfirmation(on) {
      if (!supports('6.2')) return;
      if (on) tg.enableClosingConfirmation?.();
      else tg.disableClosingConfirmation?.();
    },

    getInitData: () => tg.initData,
    getStartParam: () => tg.initDataUnsafe?.start_param ?? null,

    async shareLink(link) {
      if (!supports('6.1') || !tg.openTelegramLink) return false;
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}`);
      return true;
    },
  };
}
