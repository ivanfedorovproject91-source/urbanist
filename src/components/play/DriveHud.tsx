/** Полупрозрачные кнопки вождения, спидометр и выбор камеры. */
import { useEffect, useState } from 'react';
import type { PlayController } from '@/engine/voxel/PlayController';
import { CAMERAS, PREFS } from '@/engine/voxel/drive';

const glass = 'pointer-events-auto touch-none select-none rounded-full border border-white/20 bg-black/30 text-white backdrop-blur-sm active:bg-white/30';

export function DriveHud({ c }: { c: PlayController }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(t); }, []);
  const [wheel, setWheel] = useState(false);
  const [angle, setAngle] = useState(0);
  const turn = (e: React.PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    const a = Math.max(-120, Math.min(120, (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI));
    setAngle(a); c.pad.wheel = a / 120;
  };
  const release = (): void => { setAngle(0); c.pad.wheel = 0; };
  const [panel, setPanel] = useState(false);
  const slider = (key: keyof typeof PREFS, label: string) => (
    <label className="flex flex-col">{label}
      <input type="range" min="0.6" max="1.5" step="0.05" value={PREFS[key]} onChange={(e) => { PREFS[key] = Number(e.target.value); try { localStorage.setItem('urbanist.drive', JSON.stringify(PREFS)); } catch { /* не сохранится */ } tick((n) => n + 1); }} />
    </label>
  );
  const hold = (key: 'gas' | 'brake' | 'left' | 'right' | 'hand', label: string, size = 'h-16 w-16') => (
    <button
      className={`${glass} ${size}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); c.pad[key] = true; }}
      onPointerUp={() => { c.pad[key] = false; }} onPointerCancel={() => { c.pad[key] = false; }} onLostPointerCapture={() => { c.pad[key] = false; }}
      onContextMenu={(e) => e.preventDefault()}
    >{label}</button>
  );
  if (!c.drive) {
    const s = c.carButton;
    return s ? <button className={`${glass} absolute -translate-x-1/2 px-4 py-2`} style={{ left: s.x, top: s.y }} onClick={() => c.startDrive()}>Водить</button> : null;
  }
  return (
    <div className="pointer-events-none absolute inset-0" style={{ paddingBottom: 'var(--app-inset-bottom)' }}>
      {panel && <div className="pointer-events-auto absolute right-3 top-14 flex w-56 flex-col gap-2 rounded-xl bg-black/50 p-3 text-[12px] text-white">
        {slider('turnSpeed', 'Быстрота руля')}{slider('turnRadius', 'Крутизна поворота')}{slider('brake', 'Сила тормоза')}{slider('camera', 'Дальность камеры')}
      </div>}
      <div className="absolute right-14 top-2 flex gap-1.5">
        <button className={`${glass} h-9 px-3`} aria-label="Настройки вождения" onClick={() => setPanel(!panel)}>⚙</button>
        <button className={`${glass} h-9 px-3`} onClick={() => { c.drive!.camera = (c.drive!.camera + 1) % CAMERAS.length; }}>Камера: {CAMERAS[c.drive.camera]}</button>
        <button className={`${glass} h-9 px-3 ${c.drive.lights ? 'border-yellow-300 text-yellow-200' : ''}`} onClick={() => { c.drive!.lights = !c.drive!.lights; }}>Фары</button>
        <button className={`${glass} h-9 px-3`} onClick={() => c.stopDrive()}>Выйти</button>
      </div>
      <div className="absolute bottom-6 left-3 flex items-end gap-3">
        {wheel ? (
          <div className="pointer-events-auto relative h-36 w-36 touch-none rounded-full border-[10px] border-white/30 bg-black/20" style={{ transform: `rotate(${angle}deg)` }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) turn(e); }}
            onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
            <div className="pointer-events-none absolute left-1/2 top-0 h-1/2 w-2 -translate-x-1/2 bg-white/40" />
          </div>
        ) : <>{hold('left', '◀')}{hold('right', '▶')}</>}
        <button className={`${glass} h-9 px-3 text-[11px]`} onClick={() => { release(); setWheel(!wheel); }}>{wheel ? 'Стрелки' : 'Руль'}</button>
      </div>
      <div className="absolute bottom-6 right-3 flex items-end gap-3">{hold('hand', 'Ручник', 'h-14 w-14 text-[11px]')}{hold('brake', 'Тормоз')}{hold('gas', 'Газ', 'h-20 w-20')}</div>
      <div className="absolute bottom-28 left-1/2 -translate-x-1/2 rounded-lg bg-black/30 px-4 py-1 text-center text-white">
        <span className="text-2xl tabular-nums">{Math.round(c.drive.speed)}</span> <span className="text-[11px]">км/ч</span>
      </div>
    </div>
  );
}
