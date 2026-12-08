import { inputClass } from '@/components/Field';
import { CheckField, NumberField, ReadOnly, SelectField, TextField, fmtNum } from '@/components/fields';
import { LifecycleSection } from '@/components/LifecycleSection';
import { specOf, type NumKey } from '@/modules/features/catalog';
import { WALL_SIDES, type WallSide } from '@/modules/buildings/facade';
import { featureArea, featureLength, limitsOf, sanitizeFeaturePatch, shapeOf } from '@/modules/features/feature';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import type { FeatureObject } from '@/types/objects';

const SIDE_LABELS: Record<WallSide, string> = { front: 'Передняя сторона', back: 'Задняя стена', left: 'Левый торец', right: 'Правый торец' };

const ORDER: NumKey[] = ['height', 'length', 'width', 'spacing', 'tiers', 'beach', 'density'];
/** Параметры, которые удобно подбирать ползунком. */
const SLIDERS = new Set<NumKey>(['height', 'width', 'density', 'beach', 'spacing', 'length', 'tiers']);

/** Свойства объекта окружения: набор полей задаётся каталогом. */
export function FeatureForm({ id }: { id: string }) {
  useCityStore((s) => s.revision);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'feature') return null;
  const spec = specOf(o.type);
  const shape = shapeOf(o);
  const set = (patch: Partial<FeatureObject>, label: string) => cityModel.update([[id, sanitizeFeaturePatch(o, patch)]], label);
  const blank = new Set(o.blank.split(',').filter(Boolean));

  return (
    <div className="space-y-3">
      <TextField label={spec.signLabel ? 'Название в списке объектов' : 'Название'} value={o.name} onCommit={(v) => set({ name: v }, 'Название')} />
      {spec.signLabel && (
        <div>
          <TextField label={spec.signLabel} value={o.sign} onCommit={(v) => set({ sign: v }, 'Надпись')} />
          <p className="mt-1 text-[12px] text-ink-400">Надпись видна на самом объекте и сохраняется вместе с городом.</p>
        </div>
      )}
      {spec.variants?.some((v) => v.id.endsWith('-live')) && (
        <SelectField
          label="Состояние дома"
          value={o.variant.endsWith('-live') ? 'live' : 'old'}
          options={[{ value: 'old', label: 'Заброшенный' }, { value: 'live', label: 'Жилой, ухоженный' }]}
          onChange={(v) => set({ variant: o.variant.replace('-live', '') + (v === 'live' ? '-live' : '') }, 'Состояние дома')}
        />
      )}
      {spec.variants && (
        <SelectField
          label={spec.variantLabel ?? 'Вид'}
          value={o.variant}
          options={spec.variants.filter((v) => v.id.endsWith('-live') === o.variant.endsWith('-live')).map((v) => ({ value: v.id, label: v.name }))}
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
              <Slider label={field.label} value={o[k] * scale} min={min * scale} max={max * scale} step={k === 'tiers' || max * scale > 40 ? 1 : 0.1}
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
      {spec.roofs && (
        <SelectField
          label="Крыша" value={o.roof}
          options={[{ value: '', label: 'Как задумано в этом виде' }, ...spec.roofs.map((r) => ({ value: r.id, label: r.name }))]}
          onChange={(v) => set({ roof: v }, 'Крыша')}
        />
      )}
      {spec.hasColor && <ColorRow label={spec.colorLabel ?? 'Цвет'} value={o.color} onChange={(v) => set({ color: v }, 'Цвет')} />}
      {spec.accentLabel && <ColorRow label={spec.accentLabel} value={o.accent} onChange={(v) => set({ accent: v }, 'Цвет отделки')} />}
      {spec.walls && (
        <fieldset className="space-y-1 rounded border border-ink-700 p-2">
          <legend className="px-1 text-[12px] text-ink-300">Глухие стены (без окон)</legend>
          {WALL_SIDES.map((s) => (
            <CheckField key={s} label={SIDE_LABELS[s]} checked={blank.has(s)}
              onChange={(on) => set({ blank: WALL_SIDES.filter((x) => (x === s ? on : blank.has(x))).join(',') }, 'Глухая стена')} />
          ))}
        </fieldset>
      )}
      {shape === 'line' && <ReadOnly label="Длина" value={`${fmtNum(Math.round(featureLength(o)))} м`} />}
      {shape === 'area' && <ReadOnly label="Площадь" value={`${fmtNum(Math.round(featureArea(o) / 100) / 100)} га`} />}
      {spec.note && <p className="text-[12px] text-ink-400">{spec.note}</p>}
      {shape !== 'point' && <p className="text-[12px] text-ink-400">Белые квадраты — точки: перетащите, чтобы изменить форму. Кружок на середине добавляет точку, двойное касание точки удаляет её.</p>}
      <LifecycleSection id={id} />
    </div>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1"><TextField label={label} type="color" value={value || '#8a8f93'} onCommit={onChange} /></div>
      {value
        ? <button className="rounded border border-ink-600 px-2 py-1.5 text-[12px] hover:bg-ink-700" onClick={() => onChange('')}>По умолчанию</button>
        : <span className="pb-2 text-[12px] text-ink-500">по умолчанию</span>}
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
