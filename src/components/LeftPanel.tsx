import { inputClass } from '@/components/Field';
import { LibraryPanel } from '@/components/LibraryPanel';
import { useT } from '@/i18n/ru';
import { LAYER_KEYS, SNAP_STEPS, useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';

const h = 'mb-2 text-[11px] uppercase tracking-wide text-ink-400';

export function LeftPanel() {
  const t = useT();
  const showGrid = useEditorStore((s) => s.showGrid);
  const setShowGrid = useEditorStore((s) => s.setShowGrid);
  const greenGround = useEditorStore((s) => s.greenGround);
  const setGreenGround = useEditorStore((s) => s.setGreenGround);
  const recenter = useEditorStore((s) => s.recenter);
  const tool = useEditorStore((s) => s.tool);
  const setTool = useEditorStore((s) => s.setTool);
  const snapStep = useEditorStore((s) => s.snapStep);
  const setSnapStep = useEditorStore((s) => s.setSnapStep);
  const layers = useEditorStore((s) => s.layers);
  const setLayer = useEditorStore((s) => s.setLayer);
  const saveNow = useProjectStore((s) => s.saveNow);
  const setCloudOpen = useEditorStore((s) => s.setCloudOpen);

  return (
    <aside className="h-full w-60 max-w-[85vw] shrink-0 space-y-5 overflow-y-auto border-r border-ink-700 bg-ink-900 p-3">
      <section>
        <h3 className={h}>{t.left.tools}</h3>
        <button
          title={t.left.selectHint}
          onClick={() => setTool('select')}
          className={`w-full rounded border px-2 py-1.5 text-left ${tool === 'select' ? 'border-accent-dim bg-ink-700 text-ink-100' : 'border-ink-600 hover:bg-ink-700'}`}
        >
          {t.left.select}
        </button>
        <p className="mt-1.5 text-[12px] text-ink-400">{t.left.selectHint}</p>
        <button onClick={recenter} className="mt-2 w-full rounded border border-ink-600 px-2 py-1.5 text-left hover:bg-ink-700">
          {t.workspace.recenter}
        </button>
        <button onClick={() => void saveNow()} className="mt-2 w-full rounded border border-ink-600 px-2 py-1.5 text-left hover:bg-ink-700 sm:hidden">
          {t.workspace.save}
        </button>
        <button onClick={() => setCloudOpen(true)} className="mt-2 w-full rounded border border-ink-600 px-2 py-1.5 text-left hover:bg-ink-700 sm:hidden">
          {t.cloud.title}
        </button>
        <label className="mt-3 block">
          <span className="mb-1 block text-[11px] uppercase tracking-wide text-ink-400">{t.left.snap}</span>
          <select className={inputClass} value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))}>
            {SNAP_STEPS.map((s) => (
              <option key={s} value={s}>{s === 0 ? t.left.snapOff : `${String(s).replace('.', ',')} м`}</option>
            ))}
          </select>
        </label>
      </section>

      <section>
        <h3 className={h}>{t.library.title}</h3>
        <LibraryPanel />
      </section>

      <section>
        <h3 className={h}>{t.left.layers}</h3>
        <div className="space-y-1">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
            {t.layers.grid}
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={greenGround} onChange={(e) => setGreenGround(e.target.checked)} />
            {t.layers.green}
          </label>
          {LAYER_KEYS.map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={layers[k]} onChange={(e) => setLayer(k, e.target.checked)} />
              {t.layers[k]}
            </label>
          ))}
        </div>
      </section>
    </aside>
  );
}
