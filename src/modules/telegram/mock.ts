import { create } from 'zustand';
import type { PlatformBridge } from './bridge';

interface MockState { backStack: Array<() => void>; closingConfirm: boolean }

export const useMockTelegramStore = create<MockState>()(() => ({ backStack: [], closingConfirm: false }));

/**
 * Имитация Telegram для разработки в обычном браузере: http://localhost:5173/?tg=mock
 * Работает только в dev-сборке. Показывает полосу с кнопкой «Назад» и подтверждением закрытия.
 */
export function createMockBridge(): PlatformBridge {
  return {
    kind: 'mock',
    isTelegram: true,
    init() {},
    pushBackHandler(handler) {
      useMockTelegramStore.setState((st) => ({ backStack: [...st.backStack, handler] }));
      return () => useMockTelegramStore.setState((st) => ({ backStack: st.backStack.filter((h) => h !== handler) }));
    },
    setClosingConfirmation(on) {
      useMockTelegramStore.setState({ closingConfirm: on });
    },
    getInitData: () => '',
    getStartParam: () => null,
  };
}
