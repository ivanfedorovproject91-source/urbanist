export {};
declare global {
  /** Программный интерфейс оболочки Windows (desktop/preload.cjs). Есть только внутри приложения для Windows. */
  interface UrbanistDesktopApi {
    readonly isDesktop: true;
    readonly platform: string;
    readonly version: string;
    /** Есть несохранённые изменения: при закрытии окна приложение спросит подтверждение. */
    setUnsavedChanges(on: boolean): void;
    /** Открыть ссылку в браузере по умолчанию (только http/https). */
    openExternal(url: string): void;
    /** Ссылка вида urbanist://auth#…, пришедшая из письма для входа. Возвращает функцию отписки. */
    onAuthCallback(cb: (url: string) => void): () => void;
  }
  interface Window {
    __urbanistBooted?: boolean;
    urbanistDesktop?: UrbanistDesktopApi;
  }
}
