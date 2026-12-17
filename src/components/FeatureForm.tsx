import { useEffect, useState } from 'react';
import { adStatuses, submitAdImage, type AdStatus } from '@/modules/rating/admin';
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
      {o.type === 'billboard' && <AdUpload o={o} set={set} />}
      {spec.signLabel && (
        <div>
          <TextField label={spec.signLabel} value={o.sign} onCommit={(v) => set({ sign: v }, 'Надпись')} />
          <p className="mt-1 text-[12px] text-ink-400">Надпись видна на самом объекте и сохраняется вместе с городом.</p>
          <label className="mt-2 block text-[12px] text-ink-400">Подсветка вывески ночью
            <select className="mt-1 block w-full rounded bg-ink-800 p-1.5 text-ink-100" value={o.signLight} onChange={(e) => set({ signLight: e.target.value }, 'Подсветка')}>
              <option value="">Без подсветки</option>
              <option value="backlight">Световой короб</option>
              <option value="neon">Неон</option>
              <option value="letters">Светящиеся буквы</option>
            </select>
          </label>
          {o.signLight && (
            <div className="mt-2 flex items-center gap-2 text-[12px] text-ink-400">
              <label className="flex items-center gap-2">Цвет подсветки
                <input type="color" value={o.signLightColor || '#ff4fd8'} onChange={(e) => set({ signLightColor: e.target.value }, 'Цвет подсветки')} />
              </label>
              <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ signLightColor: '' }, 'Цвет подсветки')}>Авто</button>
            </div>
          )}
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

/** Картинка для щита: загружается как есть (ужимается до ~100 КБ), масштаб и положение настраиваются ползунками. */
function AdUpload({ o, set }: { o: FeatureObject; set: (p: Partial<FeatureObject>, label: string) => void }) {
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState<AdStatus | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => { if (o.adImage) void adStatuses([o.adImage]).then((m) => setStatus(Object.values(m)[0] ?? null)).catch(() => undefined); else setStatus(null); }, [o.adImage]);
  const load = (file: File): void => {
    const img = new Image();
    img.onload = () => {
      const side = Math.max(img.width, img.height);
      for (let k = Math.min(1, 1280 / side); k > 0.2; k *= 0.8) {
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); if (!g) break;
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.8, 0.68, 0.56, 0.44]) {
          const url = c.toDataURL('image/jpeg', q);
          if (url.length <= 95_000) {
            set({ adImage: url, adZoom: 1, adX: 0, adY: 0 }, 'Картинка щита'); setMsg('');
            // картинка уходит модератору; другие игроки увидят её только после одобрения
            void submitAdImage(url, o.projectId, o.id).then((r) => setStatus({ hash: r.hash, status: r.status, reason: '' })).catch(() => setNote('Картинка сохранена в вашем городе. Она появится у других игроков после проверки модератором, когда вы опубликуете город в рейтинге.'));
            return;
          }
        }
      }
      setMsg('Картинка слишком сложная, выберите попроще');
    };
    img.onerror = () => setMsg('Не удалось открыть картинку. Попробуйте JPG или PNG');
    img.src = URL.createObjectURL(file);
  };
  const slider = (label: string, key: 'adZoom' | 'adX' | 'adY', min: number, max: number, step: number) => (
    <label className="mt-1 block text-[12px] text-ink-400">{label}: {o[key].toFixed(2)}
      <input type="range" className="w-full" min={min} max={max} step={step} value={o[key]} onChange={(e) => set({ [key]: Number(e.target.value) } as Partial<FeatureObject>, 'Картинка щита')} />
    </label>
  );
  return (
    <div>
      <div className="text-[12px] text-ink-400">Ваша картинка на обратной стороне щита</div>
      <p className="mt-1 text-[12px] text-ink-400">С лицевой стороны всегда показывается проект URBANIST. Вашу картинку увидят все, кто откроет город в рейтинге, поэтому загружайте только то, что можно показывать всем.</p>
      <input type="file" accept="image/*" className="mt-2 block w-full text-[12px]" onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; }} />
      {o.adImage && (
        <>
          {slider('Размер', 'adZoom', 0.2, 4, 0.01)}
          {slider('Сдвиг влево–вправо', 'adX', -1.2, 1.2, 0.01)}
          {slider('Сдвиг вниз–вверх', 'adY', -1.2, 1.2, 0.01)}
          <div className="mt-2 flex flex-wrap gap-2 text-[12px]">
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ adZoom: 1, adX: 0, adY: 0 }, 'Картинка щита')}>Вписать целиком</button>
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ adZoom: 2, adX: 0, adY: 0 }, 'Картинка щита')}>Заполнить</button>
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ adImage: '' }, 'Картинка щита')}>Убрать</button>
          </div>
        </>
      )}
      {msg && <div className="mt-1 text-[12px] text-red-400">{msg}</div>}
      {o.adImage && (
        <div className={`mt-2 rounded border p-2 text-[12px] ${status?.status === 'approved' ? 'border-emerald-500/50 text-emerald-300' : status?.status === 'rejected' ? 'border-red-500/50 text-red-300' : 'border-yellow-500/50 text-yellow-300'}`}>
          {status?.status === 'approved' ? '✅ Картинка одобрена: её видят все игроки.' : status?.status === 'rejected' ? `⛔ Картинка отклонена модератором${status.reason ? `: ${status.reason}` : ''}. Загрузите другую.` : '⏳ Ваше изображение перешло в раздел модерации. После одобрения его увидят все игроки; до этого оно видно только вам.'}
        </div>
      )}
      {note && <div className="mt-1 text-[12px] text-ink-300">{note}</div>}
    </div>
  );
}
