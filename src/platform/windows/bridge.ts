/**
 * Адаптер приложения для Windows (Electron). Остальной код общается с ним через PlatformBridge, как с Telegram,
 * VK и Android. На компьютере нет системной кнопки «Назад», поэтому стек обработчиков не нужен: диалоги закрываются
 * своими кнопками и Esc. Здесь собрано то, что специфично для окна: подтверждение закрытия при несохранённых изменениях.
 */
import type { PlatformBridge } from '@/modules/telegram/bridge';

export interface WindowsHost {
  setUnsavedChanges(on: boolean): void;
}

export const electronHost: WindowsHost = {
  setUnsavedChanges: (on) => { try { window.urbanistDesktop?.setUnsavedChanges(on); } catch { /* оболочка недоступна */ } },
};

export function createWindowsBridge(host: WindowsHost = electronHost): PlatformBridge {
  return {
    kind: 'windows',
    isTelegram: false,
    // На компьютере нет жеста «Назад»: обработчики диалогов и страниц не должны скрывать обычные кнопки.
    hasSystemBack: false,

    init() {},
    pushBackHandler: () => () => {},
    setClosingConfirmation(on) { host.setUnsavedChanges(on); },
    getInitData: () => '',
    getStartParam: () => null,
    // shareLink не задан: «Поделиться» копирует ссылку в буфер обмена (src/modules/rating/share.ts).
  };
}
