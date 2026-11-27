import { useMemo } from 'react';
import { fmt, useT } from '@/i18n/ru';
import { cityModel } from '@/modules/city/model';
import { countAtYear, yearRange } from '@/modules/city/stats';
import { useCityStore } from '@/stores/cityStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';

const btn = 'rounded border border-ink-600 px-2 py-0.5 hover:bg-ink-700';

/** Временная шкала: историческое отображение показывает объекты, существовавшие в выбранном году. */
export function TimelineBar() {
  const t = useT();
  const committed = useCityStore((s) => s.committedRevision);
  const year = useEditorStore((s) => s.timelineYear);
  const setYear = useEditorStore((s) => s.setTimelineYear);
  const founded = useProjectStore((s) => s.project?.passport.foundedYear ?? null);
  const thisYear = new Date().getFullYear();
  // Обход всех объектов — только когда шкала включена и только после зафиксированных правок (не при перетаскивании).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => {
    if (year === null) return null;
    const objects = cityModel.list();
    return { range: yearRange(objects, founded, thisYear), objects };
  }, [year === null, committed, founded, thisYear]);
  const range = data?.range ?? yearRange([], founded, thisYear);
  const clamp = (y: number): number => Math.min(range.max, Math.max(range.min, y));

  return (
    <div className="absolute bottom-12 left-3 right-3 z-10 rounded border border-ink-700 bg-ink-900/90 p-2 text-[12px] text-ink-200 sm:bottom-3 sm:left-auto sm:w-[26rem]">
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={year !== null} onChange={(e) => setYear(e.target.checked ? yearRange(cityModel.list(), founded, thisYear).max : null)} />
        {t.timeline.enable}
      </label>
      {year !== null && (
        <div className="mt-2 space-y-1.5">
          <input
            type="range" className="w-full" min={range.min} max={range.max} step={1} value={clamp(year)}
            aria-label={t.timeline.year} onChange={(e) => setYear(Number(e.target.value))}
          />
          <div className="flex items-center gap-1">
            <button className={btn} onClick={() => setYear(clamp(year - 10))}>−10</button>
            <button className={btn} onClick={() => setYear(clamp(year - 1))}>−1</button>
            <span className="mx-1 min-w-[3.5rem] text-center text-ink-100">{t.timeline.year}: {year}</span>
            <button className={btn} onClick={() => setYear(clamp(year + 1))}>+1</button>
            <button className={btn} onClick={() => setYear(clamp(year + 10))}>+10</button>
            <button className={`${btn} ml-auto`} onClick={() => setYear(null)}>{t.timeline.now}</button>
          </div>
          <p>{fmt(t.timeline.exists, { n: countAtYear(data?.objects ?? [], year), total: data?.objects.length ?? 0 })}</p>
        </div>
      )}
    </div>
  );
}
