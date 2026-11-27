import { NumberField, TextAreaField } from '@/components/fields';
import { fmt, useT } from '@/i18n/ru';
import { sanitizeLifecycle, statusAtYear } from '@/modules/city/lifecycle';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import { useEditorStore } from '@/stores/editorStore';
import type { Lifecycle } from '@/types/objects';

/** Годы постройки, реконструкции, закрытия, сноса и история изменений — общие для всех видов объектов. */
export function LifecycleSection({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const year = useEditorStore((s) => s.timelineYear);
  const o = cityModel.get(id);
  if (!o) return null;
  const set = (patch: Partial<Lifecycle>, label: string) => cityModel.update([[id, sanitizeLifecycle(patch)]], label);
  const founded = o.kind === 'district' || o.kind === 'enterprise';
  return (
    <div className="space-y-3 rounded border border-ink-700 p-2">
      <h4 className="text-[11px] uppercase tracking-wide text-ink-400">{t.lifecycle.title}</h4>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={founded ? t.lifecycle.founded : t.lifecycle.built} value={o.yearBuilt} nullable onCommit={(v) => set({ yearBuilt: v }, 'Год постройки')} />
        <NumberField label={t.lifecycle.reconstructed} value={o.yearReconstructed} nullable onCommit={(v) => set({ yearReconstructed: v }, 'Год реконструкции')} />
        <NumberField label={t.lifecycle.closed} value={o.yearClosed} nullable onCommit={(v) => set({ yearClosed: v }, 'Год закрытия')} />
        <NumberField label={t.lifecycle.demolished} value={o.yearDemolished} nullable onCommit={(v) => set({ yearDemolished: v }, 'Год сноса')} />
      </div>
      {year !== null && (
        <p className="text-[12px] text-ink-300">{fmt(t.lifecycle.statusAt, { year })} {t.lifecycle.status[statusAtYear(o, year)]}</p>
      )}
      <TextAreaField label={t.lifecycle.history} value={o.history} rows={3} onCommit={(v) => set({ history: v }, 'История')} />
    </div>
  );
}
