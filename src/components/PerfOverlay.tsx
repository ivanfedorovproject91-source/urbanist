import { useEffect, useState } from 'react';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import { useEditorStore } from '@/stores/editorStore';

/** Счётчик кадров для проверки производительности: включается адресом ?perf=1. */
export function PerfOverlay() {
  const [fps, setFps] = useState(0);
  const [min, setMin] = useState(0);
  const mode = useEditorStore((s) => s.mode);
  const zoom = useEditorStore((s) => s.camera.zoom);
  useCityStore((s) => s.committedRevision);

  useEffect(() => {
    let raf = 0;
    let frames = 0;
    let slowest = 0;
    let last = performance.now();
    let windowStart = last;
    const tick = (now: number): void => {
      frames++;
      slowest = Math.max(slowest, now - last);
      last = now;
      if (now - windowStart >= 1000) {
        setFps(Math.round((frames * 1000) / (now - windowStart)));
        setMin(Math.round(1000 / Math.max(slowest, 1)));
        frames = 0; slowest = 0; windowStart = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-20 rounded border border-ink-700 bg-ink-900/85 px-2 py-1 font-mono text-[11px] text-ink-200">
      {fps} к/с (мин. {min}) · {mode.toUpperCase()} · объектов {cityModel.size} · {zoom.toFixed(2)} пкс/м
    </div>
  );
}
