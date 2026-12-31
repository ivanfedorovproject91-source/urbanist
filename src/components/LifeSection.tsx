import { INTENSITY, isMobile, MOBILE_MAX, PEDESTRIAN_COUNTS, useLifeStore } from '@/stores/lifeStore';

/** Раздел «Жизнь города» в настройках 3D. */
export function LifeSection() {
  const { pedestrians, count, traffic, carCount, intensity, set } = useLifeStore();
  const chip = (active: boolean): string => `flex-1 rounded-md border py-1 text-[12px] ${active ? 'border-sky-400 bg-sky-500/25 text-white' : 'border-white/15 bg-white/5 text-white/80'}`;
  const cars = PEDESTRIAN_COUNTS.filter((n) => !isMobile() || n <= 20);
  const counts = PEDESTRIAN_COUNTS.filter((n) => !isMobile() || n <= MOBILE_MAX);
  return (
    <div className="mt-3 border-t border-white/15 pt-3">
      <div className="mb-1 font-semibold">Жизнь города</div>
      <label className="flex items-center justify-between">
        <span>Пешеходы: {pedestrians ? 'ВКЛ' : 'ВЫКЛ'}</span>
        <input type="checkbox" checked={pedestrians} onChange={(e) => set({ pedestrians: e.target.checked })} />
      </label>
      <div className={`mt-1 flex gap-1 ${pedestrians ? '' : 'pointer-events-none opacity-40'}`}>
        {counts.map((n) => (
          <button key={n} aria-pressed={count === n} onClick={() => set({ count: n })}
            className={`flex-1 rounded-md border py-1 text-[12px] ${count === n ? 'border-sky-400 bg-sky-500/25 text-white' : 'border-white/15 bg-white/5 text-white/80'}`}>{n}</button>
        ))}
      </div>
      <div className="mt-1 text-[11px] text-white/60">Темп зависит от «Хода времени». Ночью прохожих меньше.</div>
      <div className="mb-1 mt-3 font-semibold">Автомобильный трафик</div>
      <label className="flex items-center justify-between">
        <span>Машины: {traffic ? 'ВКЛ' : 'ВЫКЛ'}</span>
        <input type="checkbox" checked={traffic} onChange={(e) => set({ traffic: e.target.checked })} />
      </label>
      <div className={traffic ? '' : 'pointer-events-none opacity-40'}>
        <div className="mt-1 flex gap-1">{cars.map((n) => <button key={n} aria-pressed={carCount === n} className={chip(carCount === n)} onClick={() => set({ carCount: n })}>{n}</button>)}</div>
        <div className="mt-1 flex gap-1">{INTENSITY.map(([v, name]) => <button key={v} aria-pressed={intensity === v} className={chip(intensity === v)} onClick={() => set({ intensity: v })}>{name}</button>)}</div>
      </div>
    </div>
  );
}
