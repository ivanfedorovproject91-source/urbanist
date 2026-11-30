import { useEditorStore } from '@/stores/editorStore';

/**
 * Касание карты на узком экране, пока поверх неё открыта панель «Инструменты» или «Свойства».
 * Касание свободного места только закрывает панель: выделение не снимается и ничего не создаётся.
 * Касание объекта обычным инструментом выбора работает как всегда. true — касание уже обработано.
 */
export function tapClosesPanels(onObject: boolean): boolean {
  const s = useEditorStore.getState();
  if (s.tool === 'select' && onObject) return false;
  return s.dismissOverlayPanels();
}
