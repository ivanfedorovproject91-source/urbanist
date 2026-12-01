/** Управление прогулкой: удерживаемые кнопки и клавиши W A S D / стрелки, Q E — поворот; облёт города. */
import { useEffect, useRef, useState } from 'react';
import { orbitBy } from '@/engine/camera/orbit';
import { useEditorStore } from '@/stores/editorStore';

type Move = 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight';

const KEYS: Record<string, Move> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', KeyQ: 'turnLeft', KeyE: 'turnRight',
};

/** Скорость: экранные пиксели в секунду, поэтому вблизи идём медленно, а над городом летим быстро. */
const SPEED_PX = 220;
const TURN_DEG = 55;
const TOUR_DEG = 7;
const WALK_TILT = 78;
const WALK_ZOOM = 6;

export function WalkControls() {
  const active = useRef(new Set<Move>());
  const [tour, setTour] = useState(false);
  const tourRef = useRef(false);
  tourRef.current = tour;

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const moves = active.current;
      if (moves.size > 0 || tourRef.current) {
        const s = useEditorStore.getState();
        const axis = (plus: Move, minus: Move) => (moves.has(plus) ? 1 : 0) - (moves.has(minus) ? 1 : 0);
        const turn = axis('turnRight', 'turnLeft') * TURN_DEG * dt + (tourRef.current ? TOUR_DEG * dt : 0);
        if (turn !== 0) {
          const a = orbitBy(s.azimuth, s.tilt, turn, 0);
          s.setAngles(a.azimuth, a.tilt);
        }
        const forward = axis('forward', 'back');
        const side = axis('right', 'left');
        if (forward !== 0 || side !== 0) {
          // в 2D «вперёд» — всегда на север
          const az = s.mode === '3d' ? (s.azimuth * Math.PI) / 180 : 0;
          const meters = (SPEED_PX / s.camera.zoom) * dt;
          s.setCamera({
            zoom: s.camera.zoom,
            center: {
              x: s.camera.center.x + (Math.sin(az) * forward + Math.cos(az) * side) * meters,
              y: s.camera.center.y + (Math.cos(az) * forward - Math.sin(az) * side) * meters,
            },
          });
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);

    const key = (down: boolean) => (e: KeyboardEvent) => {
      const m = KEYS[e.code];
      if (!m || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      e.preventDefault();
      if (down) { active.current.add(m); setTour(false); } else active.current.delete(m);
    };
    const onDown = key(true);
    const onUp = key(false);
    const stopAll = () => active.current.clear();
    // касание карты останавливает облёт, чтобы он не мешал осматриваться
    const stopTour = (e: PointerEvent) => { if ((e.target as HTMLElement | null)?.closest?.('[data-map-host]')) setTour(false); };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', stopAll);
    window.addEventListener('pointerdown', stopTour);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', stopAll);
      window.removeEventListener('pointerdown', stopTour);
    };
  }, []);

  const hold = (m: Move, label: string, icon: string) => {
    const stop = () => { active.current.delete(m); };
    return (
      <button
        aria-label={label} title={label}
        className="h-11 w-11 touch-none rounded border border-ink-600 bg-ink-900/85 text-lg text-ink-100 active:bg-accent-dim"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); active.current.add(m); setTour(false); }}
        onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span aria-hidden>{icon}</span>
      </button>
    );
  };

  const walk = () => {
    setTour(false);
    useEditorStore.getState().setMode('3d');
    const s = useEditorStore.getState();
    s.setAngles(s.azimuth, WALK_TILT);
    s.setCamera({ center: s.camera.center, zoom: Math.max(s.camera.zoom, WALK_ZOOM) });
  };

  const pill = 'rounded border border-ink-600 bg-ink-900/85 px-3 py-1.5 text-ink-100';

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
      <div className="pointer-events-auto grid grid-cols-3 gap-1">
        {hold('turnLeft', 'Повернуться влево', '↺')}
        {hold('forward', 'Вперёд', '▲')}
        {hold('turnRight', 'Повернуться вправо', '↻')}
        {hold('left', 'Влево', '◀')}
        {hold('back', 'Назад', '▼')}
        {hold('right', 'Вправо', '▶')}
      </div>
      <div className="pointer-events-auto flex flex-col gap-1">
        <button className={pill} onClick={walk}>🚶 Спуститься на улицы</button>
        <button
          className={`${pill} ${tour ? '!bg-accent-dim' : ''}`} aria-pressed={tour}
          onClick={() => { if (!tour) useEditorStore.getState().setMode('3d'); setTour(!tour); }}
        >
          🚁 Облёт
        </button>
      </div>
    </div>
  );
}
