import { useState } from 'react';
import { useT } from '@/i18n/ru';
import { MAX_TILT, MIN_TILT, DEFAULT_TILT } from '@/engine/camera/orbit';
import { useEditorStore } from '@/stores/editorStore';

// compact-control: на сенсорных экранах эти кнопки ниже обычных 44 px (см. styles/index.css)
const btn = 'compact-control rounded border border-white/15 bg-ink-900/40 px-2 py-0.5 hover:bg-ink-700/70';

/** Компактная полупрозрачная панель наклонной камеры: наклон, поворот, компас. Сворачивается в одну кнопку. */
export function View3DControls() {
  const t = useT();
  const azimuth = useEditorStore((s) => s.azimuth);
  const tilt = useEditorStore((s) => s.tilt);
  const setAngles = useEditorStore((s) => s.setAngles);
  const [collapsed, setCollapsed] = useState(false);
  const shell = 'absolute right-2 top-2 z-10 rounded-lg border border-white/10 bg-ink-900/50 text-[11px] text-ink-100 backdrop-blur-sm';

  if (collapsed) {
    return (
      <button
        className={`${shell} compact-control flex h-9 w-9 items-center justify-center`}
        aria-label={t.view3d.expand} title={t.view3d.expand} aria-expanded={false}
        onClick={() => setCollapsed(false)}
      >
        <span style={{ display: 'inline-block', transform: `rotate(${-azimuth}deg)` }} aria-hidden>▲</span>
      </button>
    );
  }

  return (
    <div className={`${shell} flex w-36 flex-col gap-1 p-1.5`}>
      <div className="flex items-center gap-1">
        <span className="flex-1">{t.view3d.tilt} {Math.round(tilt)}°</span>
        <button className={`${btn} w-8`} aria-label={t.view3d.collapse} title={t.view3d.collapse} aria-expanded onClick={() => setCollapsed(true)}>✕</button>
      </div>
      <input
        type="range" min={MIN_TILT} max={MAX_TILT} step={1} value={tilt} aria-label={t.view3d.tilt}
        onChange={(e) => setAngles(azimuth, Number(e.target.value))}
        className="compact-control h-6 w-full"
      />
      <div className="flex gap-1">
        <button className={`${btn} flex-1`} aria-label={t.view3d.rotateLeft} title={t.view3d.rotateLeft} onClick={() => setAngles(azimuth - 15, tilt)}>⟲</button>
        <button className={`${btn} flex-1`} aria-label={t.view3d.rotateRight} title={t.view3d.rotateRight} onClick={() => setAngles(azimuth + 15, tilt)}>⟳</button>
        <button
          className={`${btn} flex flex-1 items-center justify-center gap-0.5`}
          title={t.view3d.resetNorth} aria-label={t.view3d.resetNorth}
          onClick={() => setAngles(0, tilt)}
        >
          <span style={{ display: 'inline-block', transform: `rotate(${-azimuth}deg)` }} aria-hidden>▲</span>
          <span>С</span>
        </button>
      </div>
      <div className="flex gap-1">
        <button className={`${btn} flex-1`} onClick={() => setAngles(0, MIN_TILT)}>{t.view3d.topDown}</button>
        <button className={`${btn} flex-1`} onClick={() => setAngles(azimuth, DEFAULT_TILT)}>{t.view3d.oblique}</button>
      </div>
    </div>
  );
}
