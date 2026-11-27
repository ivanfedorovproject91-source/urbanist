import { Map2DView } from '@/components/Map2DView';
import { Map3DView } from '@/components/Map3DView';
import { useEditorStore } from '@/stores/editorStore';

/** 2D и 3D читают одну модель города; при переключении сохраняются центр и масштаб. */
export function MapView() {
  const mode = useEditorStore((s) => s.mode);
  return mode === '3d' ? <Map3DView key="3d" /> : <Map2DView key="2d" />;
}
