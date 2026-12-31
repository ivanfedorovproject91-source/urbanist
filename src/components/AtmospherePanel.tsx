import { LifeSection } from './LifeSection';
import { useEffect, useRef, useState } from 'react';
import type { Renderer3D } from '@/engine/rendering3d/Renderer3D';
import type { Season, Weather } from '@/engine/rendering3d/Atmosphere';

const PRESETS: Array<[string, number]> = [['Рассвет', 5.7], ['День', 12.5], ['Закат', 18.4], ['Сумерки', 20], ['Ночь', 23.5]];
const weatherList = (winter: boolean): Array<[Weather, string]> => [['clear', 'Ясно'], ['cloudy', 'Облачно'], ['fog', 'Туман'], ['rain', winter ? 'Снег' : 'Дождь']];
const WEATHER: Array<[Weather, string]> = [['clear', 'Ясно'], ['cloudy', 'Облачно'], ['fog', 'Туман'], ['rain', 'Дождь']];
const SEASONS: Array<[Season, string]> = [['summer', 'Лето'], ['autumn', 'Осень'], ['winter', 'Зима'], ['spring', 'Весна']];
/** День ли сейчас по часам сцены (рассвет с 5:30, закат до 19:30): по этому выбирается значок кнопки. */
export const isDayHour = (h: number): boolean => h >= 5.5 && h < 19.5;
const clock = (h: number): string => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

/** Свет и погода в 3D: включение, время суток, ход времени, туман и дождь. */
export function AtmospherePanel({ renderer }: { renderer: Renderer3D }) {
  const [open, setOpen] = useState(false);
  const [, force] = useState(0);
  const a = renderer.atmo;
  const [toast, setToast] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // тап по полю игры закрывает панель
    if (!open) return;
    const onDown = (e: PointerEvent): void => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    const evts = ['pointerdown', 'mousedown', 'touchstart', 'click'] as const;
    const onAny = (e: Event): void => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent): void => { if (e.code === 'Escape') setOpen(false); };
    for (const n of evts) window.addEventListener(n, n === 'pointerdown' ? (onDown as EventListener) : onAny, true);
    window.addEventListener('blur', () => setOpen(false)); window.addEventListener('keydown', onKey);
    return () => {
      for (const n of evts) window.removeEventListener(n, n === 'pointerdown' ? (onDown as EventListener) : onAny, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const tRef = useRef(0);
  useEffect(() => {
    // горячие клавиши работают и в режиме Minecraft: T — время, Y — погода, G — вкл/выкл, [ ] — час назад/вперёд
    const order: Weather[] = ['clear', 'cloudy', 'fog', 'rain'];
    const say = (m: string): void => { setToast(m); window.clearTimeout(tRef.current); tRef.current = window.setTimeout(() => setToast(''), 1800); };
    const onKey = (e: KeyboardEvent): void => {
      const tg = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA'))) return;
      const s = a.get();
      if (e.code === 'KeyG') { a.set({ on: !s.on }); say(s.on ? 'Атмосфера выключена' : 'Атмосфера включена'); }
      else if (!s.on) return;
      else if (e.code === 'KeyT') { const i = PRESETS.findIndex(([, h]) => h > s.hour + 0.01); const [n, h] = PRESETS[i < 0 ? 0 : i]; a.set({ hour: h, auto: false }); say(`${n} · ${clock(h)}`); }
      else if (e.code === 'KeyU') { const q = SEASONS[(SEASONS.findIndex(([k]) => k === s.season) + 1) % 4]; a.set({ season: q[0] }); say(q[1]); }
      else if (e.code === 'KeyY') { const w = order[(order.indexOf(s.weather) + 1) % order.length]; a.set({ weather: w }); say(WEATHER.find(([k]) => k === w)?.[1] ?? ''); }
      else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { const h = (s.hour + (e.code === 'BracketRight' ? 1 : 23)) % 24; a.set({ hour: h, auto: false }); say(clock(h)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [a]);
  useEffect(() => a.subscribe(() => force((n) => n + 1)), [a]);
  const s = a.get();
  const btn = (active: boolean): string =>
    `rounded-md border px-2 py-1 text-[12px] ${active ? 'border-sky-400 bg-sky-500/25 text-white' : 'border-white/15 bg-white/5 text-white/80'}`;
  return (
    <div ref={rootRef} className="absolute bottom-[98px] left-3 z-20 text-white" onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <div className="mb-2 max-h-[55vh] w-[260px] overflow-y-auto rounded-xl border border-white/15 bg-black/75 p-3 text-[13px] backdrop-blur">
          <label className="flex items-center justify-between">
            <span>Атмосфера</span>
            <input type="checkbox" checked={s.on} onChange={(e) => a.set({ on: e.target.checked })} />
          </label>
          <div className={s.on ? '' : 'pointer-events-none opacity-40'}>
            <div className="mt-2 flex justify-between"><span>Время</span><b>{clock(s.hour)}</b></div>
            <input type="range" min={0} max={24} step={0.05} value={s.hour} className="w-full" onChange={(e) => a.set({ hour: Number(e.target.value) % 24, auto: false })} />
            <div className="mt-1 flex flex-wrap gap-1">
              {PRESETS.map(([n, h]) => <button key={n} className={btn(false)} onClick={() => a.set({ hour: h, auto: false })}>{n}</button>)}
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.carLights} onChange={(e) => a.set({ carLights: e.target.checked })} />Фары машин</label>
              <label className="mt-2 flex items-center justify-between"><span>Лёгкий режим (быстрее)</span>
              <input type="checkbox" checked={s.lite} onChange={(e) => a.set({ lite: e.target.checked })} /></label>
            <label className="mt-1 flex items-center justify-between"><span>Погода меняется сама</span>
              <input type="checkbox" checked={s.autoWeather} onChange={(e) => a.set({ autoWeather: e.target.checked })} /></label>
            <label className="mt-1 flex items-center justify-between"><span>Ход времени</span>
              <input type="checkbox" checked={s.auto} onChange={(e) => a.set({ auto: e.target.checked })} /></label>
            <div className="mt-1 flex gap-1">
              {([['Медленно', 0.02], ['Средне', 0.05], ['Быстро', 0.12]] as Array<[string, number]>).map(([n, v]) => <button key={n} className={btn(s.speed === v)} onClick={() => a.set({ speed: v })}>{n}</button>)}
            </div>
            <div className="mt-2 flex gap-1">
              {SEASONS.map(([q, n]) => <button key={q} className={btn(s.season === q)} onClick={() => a.set({ season: q })}>{n}</button>)}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {weatherList(s.season === 'winter').map(([w, n]) => <button key={w} className={btn(s.weather === w)} onClick={() => a.set({ weather: w })}>{n}</button>)}
            </div>
          </div>
          <LifeSection />
        </div>
      )}
      {toast && <div className="mb-2 rounded-lg bg-black/75 px-3 py-1.5 text-[13px]">{toast}</div>}
      {open && <div className="mb-1 text-[11px] text-white/60">Клавиши: T время · Y погода · U сезон · G вкл/выкл · [ ] час</div>}
      <button
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-black/20 text-[18px] leading-none text-white/80 backdrop-blur-sm"
        title="Свет, погода и жизнь города" aria-label="Свет, погода и жизнь города" onClick={() => setOpen(!open)}
      >
        <span className={s.on ? '' : 'opacity-60'}>{s.on && !isDayHour(s.hour) ? '🌙' : '☀'}</span>
      </button>
    </div>
  );
}
