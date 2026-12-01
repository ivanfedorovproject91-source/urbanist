/**
 * Адаптер ВКонтакте (VK Mini Apps). Как и в Telegram, остальной код общается только с PlatformBridge,
 * а обращения к VK Bridge собраны здесь.
 */
import type { PlatformBridge } from '@/modules/telegram/bridge';

/** Часть VK Bridge, нужная приложению (в тестах — имитация). */
export interface VkSdk {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  subscribe(listener: (event: { detail: { type: string; data?: unknown } }) => void): void;
}

const STORAGE_KEY = 'urbanist-vk-launch';

/** Строка запуска ВК: подписанные параметры vk_* и sign. */
export function isVkLaunch(search: string): boolean {
  const q = new URLSearchParams(search);
  return !!q.get('sign') && !!q.get('vk_app_id') && !!q.get('vk_user_id');
}

/**
 * Параметры запуска приходят в адресе только при открытии. После переходов внутри приложения и перезагрузки
 * окна их в адресе уже нет, поэтому они запоминаются до закрытия вкладки.
 */
export function readVkLaunch(search: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null): string | null {
  try {
    if (isVkLaunch(search)) {
      storage?.setItem(STORAGE_KEY, search);
      return search;
    }
    const saved = storage?.getItem(STORAGE_KEY) ?? null;
    return saved && isVkLaunch(saved) ? saved : null;
  } catch {
    return isVkLaunch(search) ? search : null;
  }
}

/** Ссылка вида https://vk.com/app<ID>#city=<id> → параметр запуска city_<id> (как startapp в Telegram). */
export function vkStartParam(hash: string): string | null {
  const m = /^#?city=([A-Za-z0-9-]{1,64})$/.exec(hash);
  return m ? `city_${m[1]}` : null;
}

interface Insets { top?: number; bottom?: number; left?: number; right?: number }

export interface VkBridgeOptions {
  sdk: VkSdk;
  launchParams: string;
  hash: string;
  setCssVar: (name: string, value: string) => void;
}

export function createVkBridge({ sdk, launchParams, hash, setCssVar }: VkBridgeOptions): PlatformBridge {
  // метод может не поддерживаться на конкретной платформе ВК — это не ошибка приложения
  const quiet = (method: string, params?: Record<string, unknown>): void => {
    void sdk.send(method, params).catch(() => {});
  };
  const applyInsets = (i: Insets): void => {
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const v = i[side];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) setCssVar(`--app-inset-${side}`, `${v}px`);
    }
  };

  return {
    kind: 'vk',
    isTelegram: false,

    init() {
      sdk.subscribe(({ detail }) => {
        const data = (detail.data ?? {}) as { insets?: Insets };
        if ((detail.type === 'VKWebAppUpdateConfig' || detail.type === 'VKWebAppUpdateInsets') && data.insets) applyInsets(data.insets);
      });
      // без VKWebAppInit приложение ВК так и останется на экране загрузки
      quiet('VKWebAppInit');
      quiet('VKWebAppSetViewSettings', { status_bar_style: 'light', action_bar_color: '#16181b', navigation_bar_color: '#16181b' });
      // иначе сдвиг карты от левого края закрывает приложение жестом «назад»
      quiet('VKWebAppSetSwipeSettings', { history: false });
    },

    // системной кнопки «Назад», как в Telegram, нет: используются кнопки самого приложения
    pushBackHandler: () => () => {},
    setClosingConfirmation() {},
    getInitData: () => launchParams,
    getStartParam: () => vkStartParam(hash),

    async getUserName() {
      try {
        const u = (await sdk.send('VKWebAppGetUserInfo')) as { first_name?: string; last_name?: string };
        return [u.first_name, u.last_name ? `${u.last_name.slice(0, 1)}.` : ''].filter(Boolean).join(' ');
      } catch {
        return '';
      }
    },

    async shareLink(link) {
      try {
        await sdk.send('VKWebAppShare', { link });
        return true;
      } catch {
        return false;
      }
    },
  };
}
