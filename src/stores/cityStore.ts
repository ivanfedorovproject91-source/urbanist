import { create } from 'zustand';
import { cityModel } from '@/modules/city/model';
import { existsAtYear } from '@/modules/city/lifecycle';
import { layerOfKind, useEditorStore } from '@/stores/editorStore';

interface CityState {
  /** Растёт при каждом изменении модели: по нему React-компоненты перечитывают объекты. */
  revision: number;
  /** Растёт только при зафиксированных изменениях (не при предпросмотре перетаскивания): для тяжёлых расчётов. */
  committedRevision: number;
  count: number;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
}

export const useCityStore = create<CityState>()(() => ({
  revision: 0, committedRevision: 0, count: 0, canUndo: false, canRedo: false, undoLabel: null, redoLabel: null,
}));

cityModel.subscribe((e) => {
  useCityStore.setState((s) => ({
    revision: s.revision + 1,
    committedRevision: e.type === 'changed' && e.preview ? s.committedRevision : s.committedRevision + 1,
    count: cityModel.size,
    canUndo: cityModel.canUndo,
    canRedo: cityModel.canRedo,
    undoLabel: cityModel.undoLabel,
    redoLabel: cityModel.redoLabel,
  }));
  // Выделение не должно ссылаться на удалённые или скрытые объекты.
  const sel = useEditorStore.getState().selection;
  const alive = sel.filter((id) => { const o = cityModel.get(id); return !!o && cityModel.isVisible(o); });
  if (alive.length !== sel.length) useEditorStore.getState().setSelection(alive);
});

/** Видимость объектов: слой включён и (в историческом режиме) объект существует в выбранном году. */
function applyFilter(): void {
  const { layers, timelineYear } = useEditorStore.getState();
  cityModel.setFilter((o) => layers[layerOfKind(o.kind)] && (timelineYear === null || existsAtYear(o, timelineYear)));
}

useEditorStore.subscribe((s, prev) => {
  if (s.layers !== prev.layers || s.timelineYear !== prev.timelineYear) applyFilter();
});
applyFilter();
