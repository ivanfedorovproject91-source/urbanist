import { create } from 'zustand';
import type { Camera } from '@/engine/camera/camera';
import type { RectGeom } from '@/engine/geometry/rect';
import { clampTilt, DEFAULT_TILT, normalizeAzimuth } from '@/engine/camera/orbit';
import { getFeaturePreset, specOf } from '@/modules/features/catalog';
import type { CityObject } from '@/types/objects';
import type { Vec2, ViewMode } from '@/types/project';

export type Tool = 'select' | 'place' | 'draw';

export const LAYER_KEYS = ['buildings', 'roads', 'railways', 'districts', 'enterprises', 'nature', 'yards', 'structures', 'commerce', 'labels'] as const;
export type LayerKey = (typeof LAYER_KEYS)[number];
export type LayerState = Record<LayerKey, boolean>;

/** Слой, к которому относится объект данного вида. */
export function layerOfObject(o: CityObject): Exclude<LayerKey, 'labels'> {
  switch (o.kind) {
    case 'feature': return specOf(o.type).layer;
    case 'building': return 'buildings';
    case 'road': return 'roads';
    case 'railway': return 'railways';
    case 'district': return 'districts';
    case 'enterprise': return 'enterprises';
  }
}

/** Допустимые шаги привязки, м (0 — без привязки). */
export const SNAP_STEPS = [0, 0.1, 0.5, 1, 5, 10] as const;

/** У объектов окружения свой режим по умолчанию: реки и леса рисуются плавными, заборы и ЛЭП — прямыми. */
function curveDefault(s: { drawCurved: boolean }, presetId: string): { drawCurved: boolean } {
  const f = getFeaturePreset(presetId);
  return { drawCurved: f ? f.params.curved : s.drawCurved };
}

const isCompact = (): boolean => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

interface EditorState {
  camera: Camera;
  /** Позиция курсора в мировых координатах (метры) или null. */
  cursor: Vec2 | null;
  /** Прогулка по чужому городу: смотреть можно, менять объекты нельзя. */
  readOnly: boolean;
  showGrid: boolean;
  greenGround: boolean;
  tool: Tool;
  /** 2D — вид сверху (основной режим строительства); 3D — наклонный вид той же модели. */
  mode: ViewMode;
  azimuth: number;
  tilt: number;
  /** Видимость слоёв: скрытые объекты не рисуются и не выбираются. */
  layers: LayerState;
  /** Год «исторического отображения»; null — показаны все объекты. */
  timelineYear: number | null;
  /** Шаблон здания или заготовка (стрелка, кольцо), размещаемые инструментом «Размещение». */
  templateId: string | null;
  /** Поворот размещаемого объекта, градусы. */
  placeRotation: number;
  /** Профиль дороги или пути, который рисуется инструментом «Рисование». */
  drawPresetId: string | null;
  /** Точки рисуемой линии (ещё не созданный объект). */
  draft: Vec2[];
  draftCursor: Vec2 | null;
  /** Рисовать плавную кривую через точки. */
  drawCurved: boolean;
  /** Шаг привязки к сетке, м. */
  snapStep: number;
  selection: string[];
  /** Контур размещаемого здания под курсором. */
  ghost: RectGeom | null;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Открыт диалог «Облако и файлы». */
  cloudOpen: boolean;
  setCloudOpen: (v: boolean) => void;
  setCamera: (c: Camera) => void;
  recenter: () => void;
  setCursor: (p: Vec2 | null) => void;
  setShowGrid: (v: boolean) => void;
  setGreenGround: (v: boolean) => void;
  setLayer: (key: LayerKey, on: boolean) => void;
  setTimelineYear: (year: number | null) => void;
  setMode: (m: ViewMode) => void;
  setAngles: (azimuth: number, tilt: number) => void;
  setTool: (t: Tool) => void;
  startPlacing: (templateId: string) => void;
  startDrawing: (presetId: string) => void;
  setDraft: (pts: Vec2[]) => void;
  setDraftCursor: (p: Vec2 | null) => void;
  setDrawCurved: (v: boolean) => void;
  rotatePlacement: (deltaDeg: number) => void;
  setSnapStep: (s: number) => void;
  setSelection: (ids: string[]) => void;
  setGhost: (g: RectGeom | null) => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  setPanels: (left: boolean, right: boolean) => void;
  /** Узкий экран: убрать панели, лежащие поверх карты. true — было что закрывать. */
  dismissOverlayPanels: () => boolean;
}

export const useEditorStore = create<EditorState>()((set, get) => ({
  camera: { center: { x: 0, y: 0 }, zoom: 1 },
  cursor: null,
  readOnly: false,
  showGrid: true,
  greenGround: true,
  tool: 'select',
  layers: { buildings: true, roads: true, railways: true, districts: true, enterprises: true, nature: true, yards: true, structures: true, commerce: true, labels: true },
  timelineYear: null,
  mode: '2d',
  azimuth: 0,
  tilt: DEFAULT_TILT,
  templateId: null,
  placeRotation: 0,
  drawPresetId: null,
  draft: [],
  draftCursor: null,
  drawCurved: false,
  snapStep: 1,
  selection: [],
  ghost: null,
  leftOpen: true,
  rightOpen: true,
  cloudOpen: false,
  setCloudOpen: (cloudOpen) => set({ cloudOpen }),
  setCamera: (camera) => set({ camera }),
  recenter: () => set((s) => ({ camera: { center: { x: 0, y: 0 }, zoom: s.camera.zoom } })),
  setCursor: (cursor) => set({ cursor }),
  setShowGrid: (showGrid) => set({ showGrid }),
  setGreenGround: (greenGround) => set({ greenGround }),
  setLayer: (key, on) => set((s) => ({ layers: { ...s.layers, [key]: on } })),
  setTimelineYear: (timelineYear) => set({ timelineYear }),
  setMode: (mode) => set({ mode, ghost: null, draft: [], draftCursor: null }),
  setAngles: (azimuth, tilt) => set({ azimuth: normalizeAzimuth(azimuth), tilt: clampTilt(tilt) }),
  setTool: (tool) =>
    set(tool === 'select' ? { tool, templateId: null, drawPresetId: null, draft: [], draftCursor: null, ghost: null } : { tool }),
  startPlacing: (templateId) => set({ tool: 'place', templateId, drawPresetId: null, draft: [], draftCursor: null, selection: [], ghost: null }),
  startDrawing: (drawPresetId) => set((s) => ({ ...curveDefault(s, drawPresetId), tool: 'draw', drawPresetId, templateId: null, draft: [], draftCursor: null, selection: [], ghost: null })),
  setDraft: (draft) => set({ draft }),
  setDraftCursor: (draftCursor) => set({ draftCursor }),
  setDrawCurved: (drawCurved) => set({ drawCurved }),
  rotatePlacement: (d) => set((s) => ({ placeRotation: normalizeAzimuth(s.placeRotation + d) })),
  setSnapStep: (snapStep) => set({ snapStep }),
  setSelection: (selection) => set({ selection }),
  setGhost: (ghost) => set({ ghost }),
  // На узком экране панели накладываются на карту — одновременно открыта только одна.
  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen, rightOpen: !s.leftOpen && isCompact() ? false : s.rightOpen })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen, leftOpen: !s.rightOpen && isCompact() ? false : s.leftOpen })),
  setPanels: (leftOpen, rightOpen) => set({ leftOpen, rightOpen }),
  dismissOverlayPanels: () => {
    const s = get();
    if (!isCompact() || (!s.leftOpen && !s.rightOpen)) return false;
    // набранное в поле значение применяется по потере фокуса — до того, как панель исчезнет
    if (typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.();
    set({ leftOpen: false, rightOpen: false });
    return true;
  },
}));
