import { useMemo } from 'react';
import { fmtArea } from '@/components/AreaForms';
import { fmtNum, NumberField, ReadOnly } from '@/components/fields';
import { useT } from '@/i18n/ru';
import { focusOn } from '@/modules/city/actions';
import { cityModel } from '@/modules/city/model';
import { computeCityStats, DEFAULT_POPULATION } from '@/modules/city/stats';
import { useCityStore } from '@/stores/cityStore';
import { useProjectStore } from '@/stores/projectStore';

const km = (m: number): string => `${fmtNum(m / 1000)} км`;

/** Статистика города из реальных объектов, параметры расчёта населения, хронология и списки районов и предприятий. */
export function CityStatsPanel() {
  const t = useT();
  const revision = useCityStore((s) => s.committedRevision);
  const passport = useProjectStore((s) => s.project?.passport);
  const update = useProjectStore((s) => s.updatePassport);
  const settings = passport ? { livingShare: passport.livingShare, areaPerPerson: passport.areaPerPerson } : DEFAULT_POPULATION;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => computeCityStats(cityModel.list(), settings), [revision, settings.livingShare, settings.areaPerPerson]);
  if (!passport) return null;
  const areas = cityModel.list().filter((o) => o.kind === 'district' || o.kind === 'enterprise');

  return (
    <section className="space-y-3">
      <h3 className="text-[11px] uppercase tracking-wide text-ink-400">{t.stats.title}</h3>
      <p className="text-[12px] text-ink-400">{t.stats.note}</p>
      <div className="grid grid-cols-2 gap-3 rounded border border-ink-700 bg-ink-800 p-2">
        <ReadOnly label={t.stats.buildings} value={String(stats.buildings)} />
        <ReadOnly label={t.stats.residential} value={String(stats.residentialBuildings)} />
        <ReadOnly label={t.stats.residents} value={String(stats.residents)} />
        <ReadOnly label={t.stats.passportPopulation} value={passport.initialPopulation === null ? t.stats.none : String(passport.initialPopulation)} />
        <ReadOnly label={t.stats.footprint} value={fmtArea(stats.footprintArea)} />
        <ReadOnly label={t.stats.floorArea} value={fmtArea(stats.floorArea)} />
        <ReadOnly label={t.stats.districts} value={String(stats.districts)} />
        <ReadOnly label={t.stats.districtsArea} value={stats.districts > 0 ? fmtArea(stats.districtsArea) : t.stats.none} />
        <ReadOnly label={t.stats.enterprises} value={String(stats.enterprises)} />
        <ReadOnly label={t.stats.employees} value={String(stats.employees)} />
        <ReadOnly label={t.stats.roadLength} value={km(stats.roadLength)} />
        <ReadOnly label={t.stats.railLength} value={km(stats.railAxisLength)} />
        <ReadOnly label={t.stats.railTracks} value={km(stats.railTrackLength)} />
      </div>

      <div className="space-y-2 rounded border border-ink-700 p-2">
        <h4 className="text-[11px] uppercase tracking-wide text-ink-400">{t.stats.settings}</h4>
        <div className="grid grid-cols-2 gap-3">
          <NumberField label={t.stats.livingShare} value={passport.livingShare} onCommit={(v) => v !== null && update({ livingShare: Math.min(1, Math.max(0.1, v)) })} />
          <NumberField label={t.stats.areaPerPerson} value={passport.areaPerPerson} onCommit={(v) => v !== null && update({ areaPerPerson: Math.min(200, Math.max(1, v)) })} />
        </div>
      </div>

      {areas.length > 0 && (
        <div>
          <h4 className="mb-1 text-[11px] uppercase tracking-wide text-ink-400">{t.stats.lists}</h4>
          <ul className="max-h-40 space-y-0.5 overflow-y-auto">
            {areas.map((o) => (
              <li key={o.id}>
                <button className="w-full truncate rounded px-2 py-1 text-left hover:bg-ink-800" onClick={() => focusOn([o.id])}>
                  {o.kind === 'district' ? '▭ ' : '▣ '}{o.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h4 className="mb-1 text-[11px] uppercase tracking-wide text-ink-400">{t.stats.chronology}</h4>
        {passport.foundedYear !== null && <p className="text-[12px] text-ink-300">{passport.foundedYear}: {t.city.foundedYear.toLowerCase()}</p>}
        {stats.chronology.length === 0 && <p className="text-[12px] text-ink-400">{t.stats.chronologyEmpty}</p>}
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {stats.chronology.map((e) => {
            const built = (Object.keys(e.built) as Array<keyof typeof e.built>).filter((k) => e.built[k] > 0).map((k) => `${e.built[k]} ${t.stats.kinds[k]}`);
            return (
              <li key={e.year} className="text-[12px] text-ink-200">
                <span className="text-ink-100">{e.year}</span>
                {built.length > 0 && <> · {t.stats.built}: {built.join(', ')}</>}
                {e.reconstructed > 0 && <> · {t.stats.reconstructed}: {e.reconstructed}</>}
                {e.demolished > 0 && <> · {t.stats.demolished}: {e.demolished}</>}
                <> · {t.stats.population}: {e.residentsTotal}</>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
