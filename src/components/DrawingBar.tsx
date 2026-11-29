import { fmt, useT } from '@/i18n/ru';
import { cancelDraft, draftMinPoints, finishDraft, undoDraftPoint } from '@/modules/city/actions';
import { getFeaturePreset, specOf } from '@/modules/features/catalog';
import { useEditorStore } from '@/stores/editorStore';

const btn = 'rounded border border-ink-600 bg-ink-900/90 px-3 py-1 hover:bg-ink-700 disabled:cursor-not-allowed disabled:text-ink-500';

/** Панель рисования дороги или пути: завершить, убрать точку, отмена, плавная кривая. */
export function DrawingBar() {
  const t = useT();
  const tool = useEditorStore((s) => s.tool);
  const mode = useEditorStore((s) => s.mode);
  const draft = useEditorStore((s) => s.draft);
  const drawPresetId = useEditorStore((s) => s.drawPresetId);
  const feature = getFeaturePreset(drawPresetId);
  const minPoints = draftMinPoints(drawPresetId);
  const canCurve = feature ? !!specOf(feature.type).canCurve : minPoints === 2;
  const curved = useEditorStore((s) => s.drawCurved);
  const setCurved = useEditorStore((s) => s.setDrawCurved);
  if (tool !== 'draw') return null;
  if (mode === '3d') {
    return <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded border border-ink-700 bg-ink-900/90 px-3 py-1.5 text-[12px] text-ink-200">{t.draw.only2d}</div>;
  }
  return (
    <div className="absolute left-1/2 top-3 z-10 flex max-w-[95%] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded border border-ink-700 bg-ink-900/90 p-2 text-[12px] text-ink-200">
      <span>{fmt(t.draw.points, { n: draft.length })}</span>
      {canCurve && (
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={curved} onChange={(e) => setCurved(e.target.checked)} />
          {t.draw.curved}
        </label>
      )}
      <button className={btn} disabled={draft.length < minPoints} onClick={() => finishDraft()}>{t.draw.finish}</button>
      <button className={btn} disabled={draft.length === 0} onClick={undoDraftPoint}>{t.draw.undoPoint}</button>
      <button className={btn} onClick={cancelDraft} disabled={draft.length === 0}>{t.draw.cancel}</button>
    </div>
  );
}
