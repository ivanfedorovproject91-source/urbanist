import { fmtNum, NumberField, ReadOnly, SelectField, TextAreaField, TextField } from '@/components/fields';
import { LifecycleSection } from '@/components/LifecycleSection';
import { polygonArea } from '@/engine/geometry/polygon';
import { useT } from '@/i18n/ru';
import { DISTRICT_TYPES, sanitizeDistrictPatch, sanitizeEnterprisePatch, SIGNIFICANCES } from '@/modules/areas/areas';
import { cityModel } from '@/modules/city/model';
import { computeDistrictStats, computeEnterpriseStats, DEFAULT_POPULATION } from '@/modules/city/stats';
import { useCityStore } from '@/stores/cityStore';
import { useProjectStore } from '@/stores/projectStore';
import type { DistrictObject, EnterpriseObject } from '@/types/objects';

/** Площадь: до гектара — в м², дальше в гектарах. */
export const fmtArea = (m2: number): string => (m2 >= 10000 ? `${fmtNum(m2 / 10000)} га` : `${fmtNum(m2)} м²`);

const opts = <T extends string>(list: readonly T[], labels: Record<T, string>): Array<{ value: T; label: string }> => list.map((v) => ({ value: v, label: labels[v] }));

export function DistrictForm({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const passport = useProjectStore((s) => s.project?.passport);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'district') return null;
  const set = (patch: Partial<DistrictObject>, label: string) => cityModel.update([[id, sanitizeDistrictPatch(patch)]], label);
  const st = computeDistrictStats(cityModel, o, passport ?? DEFAULT_POPULATION);
  return (
    <div className="space-y-3">
      <TextField label={t.district.name} value={o.name} onCommit={(v) => set({ name: v || o.name }, 'Название')} />
      <SelectField label={t.district.type} value={o.districtType} options={opts(DISTRICT_TYPES, t.district.types)} onChange={(v) => set({ districtType: v }, 'Тип района')} />
      <NumberField label={t.district.residents} value={o.residentsOverride} nullable onCommit={(v) => set({ residentsOverride: v }, 'Население района')} />
      <div className="space-y-2 rounded border border-ink-700 bg-ink-800 p-2">
        <h4 className="text-[11px] uppercase tracking-wide text-ink-400">{t.district.stats}</h4>
        <div className="grid grid-cols-2 gap-3">
          <ReadOnly label={t.district.area} value={fmtArea(polygonArea(o.points))} />
          <ReadOnly label={t.district.buildings} value={String(st.buildings)} />
          <ReadOnly label={t.district.residential} value={String(st.residentialBuildings)} />
          <ReadOnly label={t.district.enterprises} value={String(st.enterprises)} />
          <ReadOnly label={t.district.floorArea} value={`${fmtNum(st.floorArea)} м²`} />
          <ReadOnly label={t.district.residentsCalc} value={String(st.residentsCalculated)} />
          <ReadOnly label={t.district.residentsFinal} value={String(st.residents)} />
        </div>
      </div>
      <TextAreaField label={t.district.description} value={o.description} onCommit={(v) => set({ description: v }, 'Описание')} />
      <LifecycleSection id={id} />
      <p className="text-[12px] text-ink-400">{t.district.hint}</p>
    </div>
  );
}

export function EnterpriseForm({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'enterprise') return null;
  const set = (patch: Partial<EnterpriseObject>, label: string) => cityModel.update([[id, sanitizeEnterprisePatch(patch)]], label);
  const st = computeEnterpriseStats(cityModel, o);
  return (
    <div className="space-y-3">
      <TextField label={t.enterprise.name} value={o.name} onCommit={(v) => set({ name: v || o.name }, 'Название')} />
      <TextField label={t.enterprise.production} value={o.production} onCommit={(v) => set({ production: v }, 'Тип производства')} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={t.enterprise.employees} value={o.employees} nullable onCommit={(v) => set({ employees: v }, 'Сотрудники')} />
        <SelectField label={t.enterprise.significance} value={o.significance} options={opts(SIGNIFICANCES, t.enterprise.significances)} onChange={(v) => set({ significance: v }, 'Значимость')} />
      </div>
      <TextField label={t.enterprise.products} value={o.products} onCommit={(v) => set({ products: v }, 'Продукция')} />
      <TextField label={t.enterprise.capacity} value={o.capacity} onCommit={(v) => set({ capacity: v }, 'Мощность')} />
      <div className="space-y-2 rounded border border-ink-700 bg-ink-800 p-2">
        <h4 className="text-[11px] uppercase tracking-wide text-ink-400">{t.enterprise.stats}</h4>
        <div className="grid grid-cols-2 gap-3">
          <ReadOnly label={t.enterprise.area} value={fmtArea(st.area)} />
          <ReadOnly label={t.enterprise.buildings} value={String(st.buildings)} />
          <ReadOnly label={t.enterprise.floorArea} value={`${fmtNum(st.floorArea)} м²`} />
          <ReadOnly label={t.enterprise.railLinked} value={st.railLinked ? `${t.enterprise.yes} (${st.railLines})` : t.enterprise.no} />
        </div>
      </div>
      <TextField label={t.enterprise.railNote} value={o.railNote} onCommit={(v) => set({ railNote: v }, 'Железнодорожные связи')} />
      <TextAreaField label={t.enterprise.description} value={o.description} onCommit={(v) => set({ description: v }, 'Описание')} />
      <LifecycleSection id={id} />
      <p className="text-[12px] text-ink-400">{t.enterprise.hint}</p>
    </div>
  );
}
