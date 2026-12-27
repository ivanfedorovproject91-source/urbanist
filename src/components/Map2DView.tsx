import { useEffect, useRef } from 'react';
import { CameraController } from '@/engine/camera/CameraController';
import { screenToWorld } from '@/engine/camera/camera';
import { EditorController } from '@/engine/editor/EditorController';
import { MapRenderer, type RenderState } from '@/engine/rendering/MapRenderer';
import { draftMinPoints } from '@/modules/city/actions';
import { getFeaturePreset } from '@/modules/features/catalog';
import { presetWidth } from '@/modules/library/linearPresets';
import { cityModel } from '@/modules/city/model';
import { tapClosesPanels } from '@/modules/city/mapTap';
import { useEditorStore } from '@/stores/editorStore';

/** Ширина предпросмотра рисуемой линии, м. */
function draftWidthOf(id: string | null): number {
  const f = getFeaturePreset(id);
  if (!f) return presetWidth(id);
  return f.params.width + (f.type === 'river' ? f.params.beach * 2 : 0);
}

const renderState = (): RenderState => {
  const s = useEditorStore.getState();
  return {
    camera: s.camera, showGrid: s.showGrid && !s.readOnly, greenGround: s.greenGround, selection: s.selection, ghost: s.ghost,
    draft: s.draft, draftCursor: s.draftCursor,
    draftCurved: s.drawCurved && getFeaturePreset(s.drawPresetId)?.type !== 'powerLine', draftWidth: draftWidthOf(s.drawPresetId),
    draftClosed: draftMinPoints(s.drawPresetId) === 3, labels: s.layers.labels,
  };
};

export function Map2DView() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current!;
    const store = useEditorStore;
    const viewport = () => ({ width: host.clientWidth, height: host.clientHeight });

    const renderer = new MapRenderer(cityModel);
    void renderer.init(host).then(() => renderer.setState(renderState()));
    const unsubscribe = store.subscribe((s, prev) => {
      if (s.camera !== prev.camera || s.showGrid !== prev.showGrid || s.greenGround !== prev.greenGround || s.selection !== prev.selection || s.ghost !== prev.ghost ||
        s.draft !== prev.draft || s.draftCursor !== prev.draftCursor || s.drawCurved !== prev.drawCurved || s.drawPresetId !== prev.drawPresetId || s.layers !== prev.layers) {
        renderer.setState(renderState());
      }
    });

    const editor = new EditorController(cityModel, {
      getCamera: () => store.getState().camera,
      getViewport: viewport,
      getTool: () => store.getState().tool,
      getTemplateId: () => store.getState().templateId,
      getPlaceRotation: () => store.getState().placeRotation,
      getSelection: () => store.getState().selection,
      setSelection: (ids) => store.getState().setSelection(ids),
      getSnapStep: () => store.getState().snapStep,
      setGhost: (g) => store.getState().setGhost(g),
      setDraftCursor: (p) => store.getState().setDraftCursor(p),
    });

    const controller = new CameraController(host, {
      getCamera: () => store.getState().camera,
      setCamera: (c) => store.getState().setCamera(c),
      getViewport: viewport,
      onCursor: (p) => {
        store.getState().setCursor(p ? screenToWorld(store.getState().camera, viewport(), p) : null);
        if (!store.getState().readOnly) editor.onHover(p);
      },
      beginPointer: (p, e) => (store.getState().readOnly ? null : editor.beginPointer(p, e)),
      onTap: (p, e) => {
        const cam = store.getState().camera;
        const hit = cityModel.pickAt(screenToWorld(cam, viewport(), p), (e.pointerType === 'touch' ? 8 : 3) / cam.zoom);
        // при прогулке касание только показывает сведения об объекте
        if (store.getState().readOnly) { store.getState().setSelection(hit ? [hit.id] : []); return; }
        if (!tapClosesPanels(!!hit)) editor.onTap(p, e);
      },
    });
    controller.attach();

    return () => {
      unsubscribe();
      controller.detach();
      renderer.destroy();
    };
  }, []);

  return <div ref={hostRef} data-map-host className="absolute inset-0 cursor-grab touch-none overflow-hidden" />;
}
