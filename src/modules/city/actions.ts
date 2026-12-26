import { dedupePoints } from '@/engine/geometry/polyline';
import { snapValue } from '@/engine/geometry/rect';
import { createBuilding } from '@/modules/buildings/building';
import { cityModel } from '@/modules/city/model';
import { boundsOfObject, cloneObject, translatePatch } from '@/modules/city/objects';
import { createDistrict, createEnterprise } from '@/modules/areas/areas';
import { getFeaturePreset, specOf } from '@/modules/features/catalog';
import { savedPlayerName } from '@/modules/rating/identity';
import { alignToLine } from '@/modules/features/align';
import { createFeature } from '@/modules/features/feature';
import { getAreaPreset } from '@/modules/library/areaPresets';
import { getMacro, getRailPreset, getRoadPreset } from '@/modules/library/linearPresets';
import { getTemplate } from '@/modules/library/templates';
import { createRailway, createRoad } from '@/modules/linear/linear';
import { useEditorStore } from '@/stores/editorStore';
import { usePlayStore } from '@/stores/playStore';
import { useProjectStore } from '@/stores/projectStore';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';
import '@/stores/cityStore';

/** Операции редактирования, общие для мыши, клавиатуры и кнопок интерфейса. */

const PASTE_OFFSET = 10; // м
let clipboard: CityObject[] = [];
let pasteCount = 0;

const selection = (): string[] => useEditorStore.getState().selection;
const projectId = (): string | null => useProjectStore.getState().project?.id ?? null;
const selectedObjects = (): CityObject[] => selection().map((id) => cityModel.get(id)).filter((o): o is CityObject => !!o);

export function undo(): void { cityModel.undo(); }
export function redo(): void { cityModel.redo(); }

export function selectAll(): void {
  useEditorStore.getState().setSelection(cityModel.visibleList().map((o) => o.id));
}

export function deleteSelection(): void {
  const ids = selection();
  if (ids.length === 0) return;
  cityModel.remove(ids, ids.length > 1 ? 'Удаление объектов' : 'Удаление');
}

/** Размещение здания (центр — в точке, с привязкой) или заготовки (стрелка, кольцо). */
export function placeTemplate(templateId: string, at: Vec2): CityObject | null {
  const pid = projectId();
  if (!pid) return null;
  const editor = useEditorStore.getState();
  const rotation = editor.placeRotation;
  const macro = getMacro(templateId);
  if (macro) {
    const objs = macro.build({ x: snapValue(at.x, editor.snapStep), y: snapValue(at.y, editor.snapStep) }, rotation, pid);
    cityModel.add(objs, `Создание: ${macro.name}`);
    editor.setSelection(objs.map((o) => o.id));
    return objs[0] ?? null;
  }
  const feature = getFeaturePreset(templateId);
  if (feature) {
    if (feature.shape !== 'point') return null;
    const spot = { x: snapValue(at.x, editor.snapStep), y: snapValue(at.y, editor.snapStep) };
    let draft = createFeature({ projectId: pid, preset: feature, points: [spot], rotation });
    // надписи, которые по умолчанию берутся у игрока: название города на знаке въезда, имя игрока на памятнике
    const sp = specOf(feature.type);
    if (sp.signDefault && (!sp.signVariants || sp.signVariants.includes(draft.variant)) && !draft.sign) {
      const city = useProjectStore.getState().project?.passport.name ?? '';
      const sign = (sp.signDefault === 'player' ? savedPlayerName() || city : city).replace(/\s+/g, ' ').trim().slice(0, 48);
      draft = { ...draft, sign };
    }
    // заправка, остановка, магазин и станция сами встают передней стороной к дороге или путям
    const aligned = alignToLine(draft, cityModel.visibleList());
    const o = aligned ? { ...draft, ...aligned } : draft;
    cityModel.add([o], `Создание: ${o.name}`);
    // деревья обычно сажают одно за другим: выделение не ставится, чтобы ручки не мешали следующему щелчку
    editor.setSelection(feature.type === 'tree' ? [] : [o.id]);
    return o;
  }
  const template = getTemplate(templateId);
  if (!template) return null;
  const b = createBuilding({ projectId: pid, template, center: { x: snapValue(at.x, editor.snapStep), y: snapValue(at.y, editor.snapStep) }, rotation });
  cityModel.add([b], `Создание: ${b.name}`);
  editor.setSelection([b.id]);
  return b;
}

// ---- рисование дорог и путей ----

export function addDraftPoint(p: Vec2): void {
  const e = useEditorStore.getState();
  const last = e.draft[e.draft.length - 1];
  if (last && Math.hypot(last.x - p.x, last.y - p.y) < 1e-6) return;
  e.setDraft([...e.draft, { x: p.x, y: p.y }]);
}

export function undoDraftPoint(): void {
  const e = useEditorStore.getState();
  e.setDraft(e.draft.slice(0, -1));
}

export function cancelDraft(): void {
  const e = useEditorStore.getState();
  e.setDraft([]);
  e.setDraftCursor(null);
}

/** Сколько точек нужно, чтобы завершить рисунок: 3 для многоугольника, 2 для линии. */
export const draftMinPoints = (presetId: string | null): number =>
  getAreaPreset(presetId) || getFeaturePreset(presetId)?.shape === 'area' ? 3 : 2;

/** Создаёт дорогу, путь или объект из набранных точек (не меньше двух); инструмент остаётся включённым. */
export function finishDraft(): CityObject | null {
  const e = useEditorStore.getState();
  const pid = projectId();
  const pts = dedupePoints(e.draft);
  const area = getAreaPreset(e.drawPresetId);
  if (!pid || pts.length < draftMinPoints(e.drawPresetId) || !e.drawPresetId) return null;
  let obj: CityObject | null = null;
  const road = getRoadPreset(e.drawPresetId);
  const rail = getRailPreset(e.drawPresetId);
  const feature = getFeaturePreset(e.drawPresetId);
  if (feature) obj = createFeature({ projectId: pid, preset: feature, points: pts, curved: e.drawCurved });
  else if (area) {
    obj = area.kind === 'district'
      ? createDistrict({ projectId: pid, points: pts, districtType: area.districtType ?? 'old-residential', name: area.name })
      : createEnterprise({ projectId: pid, points: pts, name: area.name });
  } else if (road) obj = createRoad({ projectId: pid, preset: road, points: pts, curved: e.drawCurved });
  else if (rail) obj = createRailway({ projectId: pid, preset: rail, points: pts, curved: e.drawCurved });
  if (!obj) return null;
  cityModel.add([obj], `Создание: ${obj.name}`);
  e.setDraft([]);
  e.setDraftCursor(null);
  e.setSelection([obj.id]);
  return obj;
}

/** Выбрать объекты и показать их: центр камеры на рамке объектов, масштаб — чтобы они поместились. */
export function focusOn(ids: string[]): void {
  const objs = ids.map((id) => cityModel.get(id)).filter((o): o is CityObject => !!o);
  if (objs.length === 0) return;
  const editor = useEditorStore.getState();
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const o of objs) {
    const b = boundsOfObject(o);
    minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY); maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
  }
  const host = document.querySelector('[data-map-host]');
  const w = host?.clientWidth || 800;
  const h = host?.clientHeight || 600;
  const zoom = Math.min(100, Math.max(0.005, Math.min(w / Math.max(maxX - minX, 1), h / Math.max(maxY - minY, 1)) * 0.7));
  editor.setCamera({ center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, zoom });
  editor.setSelection(objs.map((o) => o.id));
}

// ---- копирование ----

function cloneSelection(source: CityObject[], offset: number): void {
  if (source.length === 0) return;
  const copies = source.map((o) => cloneObject(o, offset, -offset));
  cityModel.add(copies, copies.length > 1 ? 'Копирование объектов' : 'Копирование');
  useEditorStore.getState().setSelection(copies.map((c) => c.id));
}

export function duplicateSelection(): void {
  cloneSelection(selectedObjects(), PASTE_OFFSET);
}

export function copySelection(): void {
  clipboard = selectedObjects();
  pasteCount = 0;
}

export function pasteClipboard(): void {
  if (clipboard.length === 0) return;
  pasteCount += 1;
  cloneSelection(clipboard, PASTE_OFFSET * pasteCount);
}

/** Сдвиг выделенных объектов на (dx, dy) метров. */
export function nudgeSelection(dx: number, dy: number): void {
  cityModel.update(selectedObjects().map((o): [string, ReturnType<typeof translatePatch>] => [o.id, translatePatch(o, dx, dy)]), 'Смещение');
}

function isEditableTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

/** Горячие клавиши редактора. Возвращает true, если событие обработано. */
export function handleShortcut(e: KeyboardEvent): boolean {
  // в кубическом режиме клавиши принадлежат игре
  if (usePlayStore.getState().active) return false;
  if (isEditableTarget(e.target)) return false;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const editor = useEditorStore.getState();

  if (mod && key === 'z') { if (e.shiftKey) redo(); else undo(); return true; }
  if (mod && key === 'y') { redo(); return true; }
  if (mod && key === 'a') { selectAll(); return true; }
  if (mod && key === 'c') { copySelection(); return true; }
  if (mod && key === 'v') { pasteClipboard(); return true; }
  if (mod && key === 'd') { duplicateSelection(); return true; }
  if (mod) return false;

  if (editor.tool === 'draw') {
    if (e.key === 'Enter') { finishDraft(); return true; }
    if (e.key === 'Backspace' && editor.draft.length > 0) { undoDraftPoint(); return true; }
  }
  if (editor.tool === 'place' && key === 'r') { editor.rotatePlacement(e.shiftKey ? -15 : 15); return true; }

  if (e.key === 'Delete' || e.key === 'Backspace') { deleteSelection(); return true; }
  if (e.key === 'Escape') {
    if (editor.draft.length > 0) cancelDraft();
    else if (editor.tool !== 'select') editor.setTool('select');
    else editor.setSelection([]);
    return true;
  }
  const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  const dir = arrows[e.key];
  if (dir && selection().length > 0) {
    const base = editor.snapStep > 0 ? editor.snapStep : 1;
    const k = (e.shiftKey ? 10 : 1) * base;
    nudgeSelection(dir[0] * k, dir[1] * k);
    return true;
  }
  return false;
}
