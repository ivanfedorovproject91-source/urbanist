import { useEffect, useRef } from 'react';
import { getPlatform } from './index';

/**
 * Показывает системную кнопку «Назад» (Telegram), пока передан обработчик; при размонтировании снимает его.
 * Обработчики образуют стек: кнопка действует на самый верхний (диалог поверх редактора).
 */
export function useBackButton(handler: (() => void) | null): void {
  const ref = useRef(handler);
  ref.current = handler;
  const active = handler !== null;
  useEffect(() => {
    if (!active) return;
    return getPlatform().pushBackHandler(() => ref.current?.());
  }, [active]);
}
