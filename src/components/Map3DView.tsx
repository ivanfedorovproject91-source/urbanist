import { useEffect, useRef, useState } from 'react';
import { Camera3DController } from '@/engine/camera/Camera3DController';
import { Renderer3D, type Render3DState } from '@/engine/rendering3d/Renderer3D';
import { placeTemplate } from '@/modules/city/actions';
import { cityModel } from '@/modules/city/model';
import { useEditorStore } from '@/stores/editorStore';

const state3d = (): Render3DState => {
  const s = useEditorStore.getState();
  return { camera: s.camera, azimuth: s.azimuth, tilt: s.tilt, showGrid: s.showGrid, greenGround: s.greenGround, selection: s.selection };
};

export function Map3DView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current!;
    const store = useEditorStore;
    const renderer = new Renderer3D(cityModel);
    if (!renderer.init(host)) { setFailed(true); return; }
    renderer.setState(state3d());

    const unsubscribe = store.subscribe((s, prev) => {
      if (s.camera !== prev.camera || s.azimuth !== prev.azimuth || s.tilt !== prev.tilt || s.showGrid !== prev.showGrid || s.greenGround !== prev.greenGround || s.selection !== prev.selection) {
        renderer.setState(state3d());
      }
    });

    const controller = new Camera3DController(host, {
      getCamera: () => store.getState().camera,
      getAngles: () => ({ azimuth: store.getState().azimuth, tilt: store.getState().tilt }),
      setCamera: (c) => store.getState().setCamera(c),
      setAngles: (a) => store.getState().setAngles(a.azimuth, a.tilt),
      getViewport: () => ({ width: host.clientWidth, height: host.clientHeight }),
      onCursor: (p) => store.getState().setCursor(p ? renderer.groundPoint(p) : null),
      onTap: (p, e) => {
        const st = store.getState();
        if (st.tool === 'draw') return; // рисование линий — в режиме 2D
        if (st.tool === 'place') {
          const g = renderer.groundPoint(p);
          if (g && st.templateId) placeTemplate(st.templateId, g);
          return;
        }
        const g = renderer.groundPoint(p);
        const hit = renderer.pickBuilding(p) ?? (g ? cityModel.pickAt(g, 1.5) : null);
        if (!hit) { if (!e.shiftKey) st.setSelection([]); return; }
        if (e.shiftKey) st.setSelection(st.selection.includes(hit.id) ? st.selection.filter((id) => id !== hit.id) : [...st.selection, hit.id]);
        else st.setSelection([hit.id]);
      },
    });
    controller.attach();

    return () => {
      unsubscribe();
      controller.detach();
      renderer.destroy();
    };
  }, []);

  return (
    <>
      <div ref={hostRef} data-map-host className="absolute inset-0 cursor-grab touch-none overflow-hidden" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-ink-900 p-6 text-center text-ink-300">
          3D недоступен: браузер не предоставил WebGL. Вернитесь в режим 2D.
        </div>
      )}
    </>
  );
}
