import { inputClass } from '@/components/Field';
import { CheckField, NumberField, ReadOnly, SelectField, TextField, fmtNum } from '@/components/fields';
import { LifecycleSection } from '@/components/LifecycleSection';
import { specOf, type NumKey } from '@/modules/features/catalog';
import { featureArea, featureLength, limitsOf, sanitizeFeaturePatch, shapeOf } from '@/modules/features/feature';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import type { FeatureObject } from '@/types/objects';

const ORDER: NumKey[] = ['height', 'length', 'width', 'spacing', 'tiers', 'beach', 'density'];
/** Параметры, которые удобно подбирать ползунком. */
const SLIDERS = new Set<NumKey>(['height', 'width', 'density', 'beach', 'spacing', 'length']);

/** Свойства объекта окружения: набор полей задаётся каталогом. */
export function FeatureForm({ id }: { id: string }) {
  useCityStore((s) => s.revision);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'feature') return null;
  const spec = specOf(o.type);
  const shape = shapeOf(o);
  const set = (patch: Partial<FeatureObject>, label: string) => cityModel.update([[id, sanitizeFeaturePatch(o, patch)]], label);

  return (
    <div className="space-y-3">
      <TextField label="Название" value={o.name} onCommit={(v) => set({ name: v }, 'Название')} />
      {spec.variants && (
        <SelectField
          label={spec.variantLabel ?? 'Вид'}
          value={o.variant}
          options={spec.variants.map((v) => ({ value: v.id, label: v.name }))}
          onChange={(v) => {
            // название меняется вместе с вариантом, только если его не правили вручную
            const old = spec.variants!.find((x) => x.id === o.variant)?.name;
            const next = spec.variants!.find((x) => x.id === v)?.name;
            set({ variant: v, ...(next && old && o.name.includes(old) ? { name: o.name.replace(old, next) } : {}) }, 'Вид объекта');
          }}
        />
      )}
      {ORDER.map((k) => {
        const field = spec.fields[k];
        if (!field) return null;
        const percent = k === 'density';
        const scale = percent ? 100 : 1;
        const [min, max] = limitsOf(o.type, k);
        const commit = (v: number): void => set({ [k]: v / scale } as Partial<FeatureObject>, field.label);
        return (
          <div key={k}>
            <NumberField label={field.label} value={Math.round(o[k] * scale * 100) / 100} onCommit={(v) => { if (v !== null) commit(v); }} />
            {SLIDERS.has(k) && (
              <Slider label={field.label} value={o[k] * scale} min={min * scale} max={max * scale} step={max * scale > 40 ? 1 : 0.1}
                onPreview={(v) => {
                  if (!cityModel.inTransaction) cityModel.beginTransaction([id]);
                  const cur = cityModel.get(id);
                  if (cur?.kind === 'feature') cityModel.preview([[id, sanitizeFeaturePatch(cur, { [k]: v / scale } as Partial<FeatureObject>)]]);
                }}
                onCommit={() => cityModel.endTransaction(field.label)}
              />
            )}
          </div>
        );
      })}
      {spec.canCurve && <CheckField label="Плавные изгибы" checked={o.curved} onChange={(v) => set({ curved: v }, 'Сглаживание')} />}
      {shape === 'point' && <NumberField label="Поворот, °" value={o.rotation} onCommit={(v) => { if (v !== null) set({ rotation: v }, 'Поворот'); }} />}
      {spec.hasColor && (
        <div className="flex items-end gap-2">
          <div className="flex-1"><TextField label="Цвет" type="color" value={o.color || '#8a8f93'} onCommit={(v) => set({ color: v }, 'Цвет')} /></div>
          {o.color && <button className="rounded border border-ink-600 px-2 py-1.5 text-[12px] hover:bg-ink-700" onClick={() => set({ color: '' }, 'Цвет')}>По умолчанию</button>}
        </div>
      )}
      {shape === 'line' && <ReadOnly label="Длина" value={`${fmtNum(Math.round(featureLength(o)))} м`} />}
      {shape === 'area' && <ReadOnly label="Площадь" value={`${fmtNum(Math.round(featureArea(o) / 100) / 100)} га`} />}
      {spec.note && <p className="text-[12px] text-ink-400">{spec.note}</p>}
      {shape !== 'point' && <p className="text-[12px] text-ink-400">Белые квадраты — точки: перетащите, чтобы изменить форму. Кружок на середине добавляет точку, двойное касание точки удаляет её.</p>}
      <LifecycleSection id={id} />
    </div>
  );
}

/** Ползунок: во время перетаскивания — предпросмотр, одна запись в истории после отпускания. */
function Slider(props: { label: string; value: number; min: number; max: number; step: number; onPreview: (v: number) => void; onCommit: () => void }) {
  return (
    <input
      type="range" aria-label={`${props.label} (ползунок)`} className={`${inputClass} mt-1 h-2 border-0 p-0`}
      style={{ accentColor: '#5b9bd5' }}
      min={props.min} max={props.max} step={props.step} value={props.value}
      onChange={(e) => props.onPreview(Number(e.target.value))}
      onPointerUp={props.onCommit} onPointerCancel={props.onCommit} onKeyUp={props.onCommit} onBlur={props.onCommit}
    />
  );
}
