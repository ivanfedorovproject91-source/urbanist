import { afterEach, describe, expect, it, vi } from 'vitest';
import { tapClosesPanels } from '@/modules/city/mapTap';
import { useEditorStore } from '@/stores/editorStore';

const screen = (compact: boolean): void => { vi.stubGlobal('window', { matchMedia: () => ({ matches: compact }) }); };
const open = (): void => useEditorStore.setState({ leftOpen: false, rightOpen: true, tool: 'select', selection: ['a'] });

describe('касание карты при открытой панели', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('на телефоне касание свободного места закрывает панель и сохраняет выделение', () => {
    screen(true); open();
    expect(tapClosesPanels(false)).toBe(true);
    expect(useEditorStore.getState()).toMatchObject({ leftOpen: false, rightOpen: false, selection: ['a'] });
    expect(tapClosesPanels(false)).toBe(false); // следующее касание уже обычное
  });

  it('касание объекта работает как обычно, а при размещении — только закрывает панель', () => {
    screen(true); open();
    expect(tapClosesPanels(true)).toBe(false);
    useEditorStore.setState({ tool: 'place' });
    expect(tapClosesPanels(true)).toBe(true);
  });

  it('на широком экране панели не закрываются', () => {
    screen(false); open();
    expect(tapClosesPanels(false)).toBe(false);
    expect(useEditorStore.getState().rightOpen).toBe(true);
  });
});
