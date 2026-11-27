import { useT } from '@/i18n/ru';
import { MAX_TILT, MIN_TILT, DEFAULT_TILT } from '@/engine/camera/orbit';
import { useEditorStore } from '@/stores/editorStore';

const btn = 'rounded border border-ink-600 bg-ink-900/90 px-2.5 py-1 hover:bg-ink-700';

/** Панель наклонной камеры: наклон, поворот, компас. */
export function View3DControls() {
  const t = useT();
  const azimuth = useEditorStore((s) => s.azimuth);
  const tilt = useEditorStore((s) => s.tilt);
  const setAngles = useEditorStore((s) => s.setAngles);
  return (
    <div className="absolute right-3 top-3 z-10 flex w-44 flex-col gap-2 rounded border border-ink-700 bg-ink-900/90 p-2 text-[12px] text-ink-200">
      <label className="block">
        <span className="mb-1 flex justify-between"><span>{t.view3d.tilt}</span><span>{Math.round(tilt)}°</span></span>
        <input
          type="range" min={MIN_TILT} max={MAX_TILT} step={1} value={tilt}
          onChange={(e) => setAngles(azimuth, Number(e.target.value))}
          className="w-full"
        />
      </label>
      <div className="flex items-center gap-2">
        <button className={btn} aria-label={t.view3d.rotateLeft} title={t.view3d.rotateLeft} onClick={() => setAngles(azimuth - 15, tilt)}>⟲</button>
        <button className={btn} aria-label={t.view3d.rotateRight} title={t.view3d.rotateRight} onClick={() => setAngles(azimuth + 15, tilt)}>⟳</button>
        <button
          className={`${btn} ml-auto flex items-center gap-1`}
          title={t.view3d.resetNorth}
          aria-label={t.view3d.resetNorth}
          onClick={() => setAngles(0, tilt)}
        >
          <span style={{ display: 'inline-block', transform: `rotate(${-azimuth}deg)` }} aria-hidden>▲</span>
          <span>С</span>
        </button>
      </div>
      <div className="flex gap-2">
        <button className={`${btn} flex-1`} onClick={() => setAngles(0, MIN_TILT)}>{t.view3d.topDown}</button>
        <button className={`${btn} flex-1`} onClick={() => setAngles(azimuth, DEFAULT_TILT)}>{t.view3d.oblique}</button>
      </div>
      <p className="text-ink-400">{t.view3d.hint}</p>
    </div>
  );
}
