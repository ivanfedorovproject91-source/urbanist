import { PhotoMode } from './PhotoMode';
import { useEffect, useRef, useState } from 'react';
import { AtmospherePanel } from '@/components/AtmospherePanel';
import { PlayOverlay } from '@/components/play/PlayOverlay';
import { usePlayStore } from '@/stores/playStore';
import { Camera3DController } from '@/engine/camera/Camera3DController';
import { Renderer3D, type Render3DState } from '@/engine/rendering3d/Renderer3D';
import { Editor3DController } from '@/engine/editor/Editor3DController';
import type { Gizmo } from '@/engine/editor/gizmo3d';
import { Gizmo3DOverlay } from '@/components/Gizmo3DOverlay';
import { placeTemplate } from '@/modules/city/actions';
import { tapClosesPanels } from '@/modules/city/mapTap';
import { cityModel } from '@/modules/city/model';
import { useEditorStore } from '@/stores/editorStore';

const state3d = (): Render3DState => {
  const s = useEditorStore.getState();
  return { camera: s.camera, azimuth: s.azimuth, tilt: s.tilt, showGrid: s.showGrid && !s.readOnly, greenGround: s.greenGround, selection: s.selection };
};

export function Map3DView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [gizmo, setGizmo] = useState<Gizmo | null>(null);
  const [renderer3d, setRenderer3d] = useState<Renderer3D | null>(null);
  const playing = usePlayStore((s) => s.active);

  useEffect(() => {
    const host = hostRef.current!;
    const store = useEditorStore;
    const renderer = new Renderer3D(cityModel);
    if (!renderer.init(host)) { setFailed(true); usePlayStore.getState().exit(); return; }
    setRenderer3d(renderer);
    renderer.setState(state3d());

    const viewport = () => ({ width: host.clientWidth, height: host.clientHeight });
    const editor = new Editor3DController(cityModel, {
      getCamera: () => store.getState().camera,
      getViewport: viewport,
      getTool: () => store.getState().tool,
      getTemplateId: () => store.getState().templateId,
      getPlaceRotation: () => store.getState().placeRotation,
      getSelection: () => store.getState().selection,
      setSelection: (ids) => store.getState().setSelection(ids),
      getSnapStep: () => store.getState().snapStep,
    }, {
      project: (x, y, z) => renderer.project(x, y, z),
      ground: (p) => renderer.groundPoint(p),
      pick: (p, tolerance) => renderer.pick(p, tolerance),
      distance: () => renderer.viewDistance(),
    });
    const updateGizmo = () => setGizmo(store.getState().readOnly ? null : editor.gizmo());
    renderer.onResize = updateGizmo;
    updateGizmo();

    const unsubscribe = store.subscribe((s, prev) => {
      const view = s.camera !== prev.camera || s.azimuth !== prev.azimuth || s.tilt !== prev.tilt || s.showGrid !== prev.showGrid || s.greenGround !== prev.greenGround || s.selection !== prev.selection;
      if (view) renderer.setState(state3d());
      if (view || s.tool !== prev.tool) updateGizmo();
    });
    const unsubscribeModel = cityModel.subscribe(updateGizmo);

    const controller = new Camera3DController(host, {
      getCamera: () => store.getState().camera,
      getAngles: () => ({ azimuth: store.getState().azimuth, tilt: store.getState().tilt }),
      setCamera: (c) => store.getState().setCamera(c),
      setAngles: (a) => store.getState().setAngles(a.azimuth, a.tilt),
      getViewport: viewport,
      onCursor: (p) => store.getState().setCursor(p ? (store.getState().tool === 'place' ? renderer.surfacePoint(p) ?? renderer.groundPoint(p) : renderer.groundPoint(p)) : null),
      beginPointer: (p, e) => (store.getState().readOnly ? null : editor.beginPointer(p, e)),
      onTap: (p, e) => {
        const st = store.getState();
        const hit = renderer.pick(p, e.pointerType === 'touch' ? 10 : 4);
        if (st.readOnly) { st.setSelection(hit ? [hit.id] : []); return; }
        if (tapClosesPanels(!!hit)) return;
        if (st.tool === 'draw') return; // рисование линий — в режиме 2D
        if (st.tool === 'place') {
          const g = renderer.surfacePoint(p) ?? renderer.groundPoint(p);
          if (g && st.templateId) placeTemplate(st.templateId, g);
          return;
        }
        if (!hit) { if (!e.shiftKey) st.setSelection([]); return; }
        if (e.shiftKey) st.setSelection(st.selection.includes(hit.id) ? st.selection.filter((id) => id !== hit.id) : [...st.selection, hit.id]);
        else st.setSelection([hit.id]);
      },
    });
    controller.attach();

    return () => {
      setRenderer3d(null);
      unsubscribe();
      unsubscribeModel();
      controller.detach();
      renderer.destroy();
    };
  }, []);

  return (
    <>
      <div ref={hostRef} data-map-host className="absolute inset-0 cursor-grab touch-none overflow-hidden" />
      {!failed && !playing && <Gizmo3DOverlay gizmo={gizmo} />}
      {!failed && renderer3d && <AtmospherePanel renderer={renderer3d} />}
      {!failed && !playing && renderer3d && <PhotoMode renderer={renderer3d} />}
      {playing && renderer3d && <PlayOverlay renderer={renderer3d} />}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink-900 p-6 text-center text-ink-300">
          3D недоступен: браузер не предоставил WebGL. Вернитесь в режим 2D.
        </div>
      )}
    </>
  );
}
