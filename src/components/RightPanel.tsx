import { BuildingForm } from '@/components/BuildingForm';
import { FeatureForm } from '@/components/FeatureForm';
import { DistrictForm, EnterpriseForm } from '@/components/AreaForms';
import { CityStatsPanel } from '@/components/CityStatsPanel';
import { CityRatingCard } from '@/components/rating/CityRatingCard';
import { useNavigate } from 'react-router-dom';
import { RailwayForm, RoadForm } from '@/components/LinearForms';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import { Field, inputClass } from '@/components/Field';
import { fmt, useT } from '@/i18n/ru';
import { deleteSelection, duplicateSelection } from '@/modules/city/actions';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';
import type { CityKind } from '@/types/project';

const KINDS: CityKind[] = ['city', 'urbanSettlement', 'town', 'village'];
const h = 'mb-2 text-[11px] uppercase tracking-wide text-ink-400';
const actionBtn = 'flex-1 rounded border border-ink-600 px-2.5 py-1.5 hover:bg-ink-700';

export function RightPanel() {
  const t = useT();
  const passport = useProjectStore((s) => s.project?.passport);
  const warning = useProjectStore((s) => s.loadWarning);
  const update = useProjectStore((s) => s.updatePassport);
  const projectName = useProjectStore((s) => s.project?.name ?? '');
  const rename = useProjectStore((s) => s.renameProject);
  const selection = useEditorStore((s) => s.selection);
  const projectId = useProjectStore((s) => s.project?.id);
  const navigate = useNavigate();
  useCityStore((s) => s.revision);
  const single = selection.length === 1 ? cityModel.get(selection[0]) : undefined;
  if (!passport) return null;

  const numberOrNull = (v: string): number | null => {
    if (v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <aside className="h-full w-72 max-w-[85vw] shrink-0 space-y-5 overflow-y-auto border-l border-ink-700 bg-ink-900 p-3">
      {warning && <p className="rounded border border-amber-700 bg-amber-950 p-2 text-[12px] text-amber-300">{warning}</p>}

      <section>
        <h3 className={h}>{single ? (single.kind === 'building' ? t.b.title : single.kind === 'road' ? t.road.title : single.kind === 'railway' ? t.rail.title : single.kind === 'district' ? t.district.title : single.kind === 'enterprise' ? t.enterprise.title : single.name) : t.right.selection}</h3>
        {selection.length === 0 && <p className="text-[12px] text-ink-400">{t.right.nothingSelected}</p>}
        {single?.kind === 'building' && <BuildingForm key={single.id} id={single.id} />}
        {single?.kind === 'road' && <RoadForm key={single.id} id={single.id} />}
        {single?.kind === 'railway' && <RailwayForm key={single.id} id={single.id} />}
        {single?.kind === 'district' && <DistrictForm key={single.id} id={single.id} />}
        {single?.kind === 'enterprise' && <EnterpriseForm key={single.id} id={single.id} />}
        {single?.kind === 'feature' && <FeatureForm key={single.id} id={single.id} />}
        {selection.length > 1 && <p className="text-ink-200">{fmt(t.right.selectedMany, { n: selection.length })}</p>}
        {selection.length > 0 && (
          <div className="mt-3 flex gap-2">
            <button className={actionBtn} onClick={duplicateSelection}>{t.right.duplicate}</button>
            <button className={`${actionBtn} text-red-300`} onClick={deleteSelection}>{t.right.remove}</button>
          </div>
        )}
      </section>

      {selection.length === 0 && projectId && (
        <section>
          <h3 className={h}>Рейтинг</h3>
          <CityRatingCard key={projectId} projectId={projectId} live onOpenProject={(id) => navigate(`/project/${id}`)} />
        </section>
      )}

      {selection.length === 0 && (
        <section className="space-y-3">
          <h3 className="text-[11px] uppercase tracking-wide text-ink-400">{t.right.cityCard}</h3>
          <Field label={t.workspace.projectNameLabel}>
            <input className={inputClass} value={projectName} onChange={(e) => rename(e.target.value)} />
          </Field>
          <Field label={t.city.name}>
            <input className={inputClass} value={passport.name} onChange={(e) => update({ name: e.target.value })} />
          </Field>
          <Field label={t.city.region}>
            <input className={inputClass} value={passport.region} onChange={(e) => update({ region: e.target.value })} />
          </Field>
          <Field label={t.city.country}>
            <input className={inputClass} value={passport.country} onChange={(e) => update({ country: e.target.value })} />
          </Field>
          <Field label={t.city.foundedYear}>
            <input className={inputClass} inputMode="numeric" value={passport.foundedYear ?? ''} onChange={(e) => update({ foundedYear: numberOrNull(e.target.value) })} />
          </Field>
          <Field label={t.city.kind}>
            <select className={inputClass} value={passport.kind} onChange={(e) => update({ kind: e.target.value as CityKind })}>
              {KINDS.map((k) => <option key={k} value={k}>{t.city.kinds[k]}</option>)}
            </select>
          </Field>
          <Field label={t.city.population}>
            <input className={inputClass} inputMode="numeric" value={passport.initialPopulation ?? ''} onChange={(e) => update({ initialPopulation: numberOrNull(e.target.value) })} />
          </Field>
          <Field label={t.city.history}>
            <textarea className={inputClass} rows={3} value={passport.history} onChange={(e) => update({ history: e.target.value })} />
          </Field>
          <Field label={t.city.description}>
            <textarea className={inputClass} rows={3} value={passport.description} onChange={(e) => update({ description: e.target.value })} />
          </Field>
        </section>
      )}

      {selection.length === 0 && <CityStatsPanel />}
    </aside>
  );
}
