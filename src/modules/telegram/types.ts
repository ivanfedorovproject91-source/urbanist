/** Минимальное описание Telegram.WebApp — только то, что использует URBANIST. */
export interface TgInsets { top: number; bottom: number; left: number; right: number }

export interface TelegramWebApp {
  /** Сырая строка запуска. Доверять можно только после проверки на сервере. */
  initData: string;
  initDataUnsafe?: { start_param?: string };
  platform: string;
  openTelegramLink?: (url: string) => void;
  version: string;
  viewportHeight: number;
  viewportStableHeight?: number;
  isExpanded: boolean;
  safeAreaInset?: TgInsets;
  contentSafeAreaInset?: TgInsets;
  ready(): void;
  expand(): void;
  close(): void;
  isVersionAtLeast(version: string): boolean;
  disableVerticalSwipes?(): void;
  enableClosingConfirmation?(): void;
  disableClosingConfirmation?(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  setBottomBarColor?(color: string): void;
  onEvent(event: string, cb: () => void): void;
  offEvent(event: string, cb: () => void): void;
  BackButton: {
    show(): void;
    hide(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}
