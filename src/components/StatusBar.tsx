import { useT } from '@/i18n/ru';
import { cityModel } from '@/modules/city/model';
import { describeObject } from '@/modules/city/objects';
import { useCityStore } from '@/stores/cityStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';
import { formatCoord, formatZoom } from '@/utils/format';

export function StatusBar() {
  const t = useT();
  const zoom = useEditorStore((s) => s.camera.zoom);
  const cursor = useEditorStore((s) => s.cursor);
  const status = useProjectStore((s) => s.status);
  const selection = useEditorStore((s) => s.selection);
  const tool = useEditorStore((s) => s.tool);
  const snapStep = useEditorStore((s) => s.snapStep);
  const count = useCityStore((s) => s.count);
  useCityStore((s) => s.revision);
  const one = selection.length === 1 ? cityModel.get(selection[0]) : undefined;
  const selectionText = one ? describeObject(one) : selection.length > 1 ? `${selection.length}` : t.statusBar.none;
  return (
    <footer
      style={{ paddingBottom: 'var(--app-inset-bottom, 0px)' }}
      className="flex min-h-[28px] shrink-0 items-center gap-4 border-t border-ink-700 bg-ink-900 px-3 text-[12px] text-ink-300"
    >
      <span>{t.statusBar.scale}: {formatZoom(zoom)} {t.statusBar.pxPerMeter}</span>
      <span className="tabular-nums">
        {t.statusBar.cursor}: {cursor ? `X ${formatCoord(cursor.x)} м · Y ${formatCoord(cursor.y)} м` : '—'}
      </span>
      <span className="hidden truncate sm:inline">{t.statusBar.selection}: {selectionText}</span>
      <span className="hidden md:inline">{t.statusBar.tool}: {tool === 'place' ? t.statusBar.placing : tool === 'draw' ? t.statusBar.drawing : t.left.select}</span>
      <span className="hidden md:inline">{t.statusBar.snap}: {snapStep === 0 ? t.left.snapOff : `${String(snapStep).replace('.', ',')} м`}</span>
      <span className="hidden lg:inline">{t.statusBar.objects}: {count}</span>
      <span className="ml-auto">{t.status[status]}</span>
    </footer>
  );
}
