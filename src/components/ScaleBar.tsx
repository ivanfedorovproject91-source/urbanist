import { niceLength } from '@/engine/grid/grid';
import { useEditorStore } from '@/stores/editorStore';
import { formatDistance } from '@/utils/format';

export function ScaleBar() {
  const zoom = useEditorStore((s) => s.camera.zoom);
  const { meters, px } = niceLength(zoom);
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 select-none text-[11px] text-ink-200">
      <div className="mb-0.5">{formatDistance(meters)}</div>
      <div style={{ width: px }} className="h-1.5 border-x border-b border-ink-200" />
    </div>
  );
}
