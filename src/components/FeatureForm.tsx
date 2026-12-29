import { useEffect, useState } from 'react';
import { adStatuses, submitAdImage, type AdStatus } from '@/modules/rating/admin';
import { inputClass } from '@/components/Field';
import { fitOf, fitPatch, PIC_KEYS, type Fit } from '@/modules/features/pics';
import { FX_MODES, FX_TYPES, fxDefaultColor } from '@/modules/features/fx';
import { CheckField, NumberField, ReadOnly, SelectField, TextField, fmtNum } from '@/components/fields';
import { LifecycleSection } from '@/components/LifecycleSection';
import { specOf, type NumKey } from '@/modules/features/catalog';
import { WALL_SIDES, type WallSide } from '@/modules/buildings/facade';
import { LAMP_MODES } from '@/modules/models';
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
      {o.type === 'shawarmaTent' && (
        <div className="space-y-3 rounded border border-ink-700 p-2">
          <div className="text-[12px] text-ink-400">Вывеска и меню</div>
          <TextField label="Подпись под названием" value={o.caption} onCommit={(v) => set({ caption: v }, 'Подпись палатки')} />
          <TextField label="Надпись над левым окном" value={o.welcome} onCommit={(v) => set({ welcome: v }, 'Надпись палатки')} />
          <TextField label="Надпись над окном выдачи" value={o.bye} onCommit={(v) => set({ bye: v }, 'Надпись палатки')} />
          <label className="block text-[12px] text-ink-400">Меню: по строке на блюдо, цена после тире («Шаурма — 220»)
            <textarea className="mt-1 w-full rounded bg-ink-800 px-2 py-1.5 text-[13px]" rows={7} maxLength={900} defaultValue={o.menu} key={o.id + o.menu.length} onBlur={(e) => set({ menu: e.target.value }, 'Меню палатки')} />
          </label>
          <div className="text-[12px] text-ink-400">Картинки на стенах палатки (каждая проверяется модератором)</div>
          <AdUpload o={o} set={set} house slot={0} title="Левый торец" />
          <AdUpload o={o} set={set} house slot={1} title="Правый торец" />
          <AdUpload o={o} set={set} house slot={2} title="Задняя стенка" />
          <AdUpload o={o} set={set} house slot={3} title="Нижние панели на фасаде" />
        </div>
      )}
      {spec.address && (
        <div className="rounded border border-ink-700 p-2">
          <div className="mb-1 text-[12px] text-ink-400">Адресная табличка (синяя, как на российских домах)</div>
          <TextField label="Название улицы" value={o.street} onCommit={(v) => set({ street: v }, 'Улица на табличке')} />
          <TextField label="Номер дома" value={o.houseNo} onCommit={(v) => set({ houseNo: v }, 'Номер дома')} />
          <SelectField label="Где табличка" value={o.plate || 'front'} options={[{ value: 'front', label: 'С фасада (передняя сторона)' }, { value: 'back', label: 'С задней стороны' }, { value: 'left', label: 'С левого торца' }, { value: 'right', label: 'С правого торца' }, { value: 'none', label: 'Без таблички' }]} onChange={(v) => set({ plate: v }, 'Адресная табличка')} />
        </div>
      )}
      {spec.banner && (
        <div className="rounded border border-ink-700 p-2">
          <div className="mb-1 text-[12px] text-ink-400">Баннер на стене (как на домах в 2000-х)</div>
          <div className="grid grid-cols-2 gap-1">
            {([['front', 'Передняя сторона'], ['back', 'Задняя сторона'], ['left', 'Левый торец'], ['right', 'Правый торец']] as const).map(([side, label]) => {
              const on = new Set(o.banner.split(',').filter(Boolean));
              return <CheckField key={side} label={label} checked={on.has(side)} onChange={(v) => { if (v) on.add(side); else on.delete(side); set({ banner: [...on].join(',') }, 'Баннер на доме'); }} />;
            })}
          </div>
          {o.banner && <AdUpload o={o} set={set} house />}
        </div>
      )}
      {spec.signLabel && (!spec.signVariants || spec.signVariants.includes(o.variant)) && (
        <div>
          <TextField label={spec.signLabel} value={o.sign} onCommit={(v) => set({ sign: v }, 'Надпись')} />
          <p className="mt-1 text-[12px] text-ink-400">Надпись видна на самом объекте и сохраняется вместе с городом.</p>
          {spec.ledSign ? (
            <label className="mt-2 flex items-center gap-2 text-[12px] text-ink-400">Цвет светодиодов
              <input type="color" value={o.signLightColor || '#ff3b2f'} onChange={(e) => set({ signLightColor: e.target.value }, 'Цвет светодиодов')} />
              <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ signLightColor: '' }, 'Цвет светодиодов')}>Красный</button>
            </label>
          ) : o.type === 'modelCar' ? null : (<>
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
          </>)}
        </div>
      )}
      {FX_TYPES.has(o.type) && (
        <div className="space-y-2 rounded border border-ink-700 p-2">
          <CheckField label="Праздничная подсветка (ночью)" checked={o.tiers >= 2 && o.tiers <= 6} onChange={(v) => set({ tiers: v ? 2 : 1 }, 'Подсветка')} />
          {o.tiers >= 2 && o.tiers <= 6 && (
            <>
              <SelectField label="Режим" value={String(o.tiers)} options={FX_MODES.map((m) => ({ value: String(m.id), label: m.name }))} onChange={(v) => set({ tiers: Number(v), accent: '' }, 'Режим подсветки')} />
              {(o.tiers === 2 || o.tiers === 3 || o.tiers === 5) && (
                <label className="flex items-center gap-2 text-[12px] text-ink-400">Цвет огней
                  <input type="color" value={o.accent || fxDefaultColor(o.tiers)} onChange={(e) => set({ accent: e.target.value }, 'Цвет подсветки')} />
                  <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ accent: '' }, 'Цвет подсветки')}>Стандартный</button>
                </label>
              )}
              <p className="text-[12px] text-ink-400">Скорость и яркость — в настройках выше. Подсветка не меняет саму конструкцию.</p>
            </>
          )}
        </div>
      )}
      {o.type === 'trafficLight' && (
        <SelectField
          label="Режим работы"
          value={String(o.tiers === 2 || o.tiers === 3 ? o.tiers : 1)}
          options={[{ value: '1', label: 'Обычный цикл (зелёный, жёлтый, красный)' }, { value: '2', label: 'Мигающий жёлтый (ночной режим)' }, { value: '3', label: 'Выключен' }]}
          onChange={(v) => set({ tiers: Number(v) }, 'Режим светофора')}
        />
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
      {o.type === 'modelCar' && (
        <label className="block">
          Фары
          <select className="mt-1 block w-full rounded bg-ink-800 p-1.5 text-ink-100" value={o.signLight} onChange={(e) => set({ signLight: e.target.value as typeof o.signLight }, 'Фары')}>
            {LAMP_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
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
/** Готовые форматы баннера на стене дома: горизонтальный, квадрат, вертикальные (как фото с телефона), во всю стену, по пропорциям картинки. */
function BannerFormats({ o, set, aspect }: { o: FeatureObject; set: (p: Partial<FeatureObject>, label: string) => void; aspect: number }) {
  const first = o.banner.split(',').filter(Boolean)[0] ?? 'front';
  const wall = first === 'left' || first === 'right' ? o.width : o.length;
  const maxW = Math.max(1, wall - 0.6); const maxH = Math.max(1, o.height - 1.2);
  const fit = (w: number, h: number, density = 0.5): void => {
    const k = Math.min(1, maxW / w, maxH / h);
    set({ spacing: Math.round(w * k * 10) / 10, beach: Math.round(h * k * 10) / 10, density }, 'Формат баннера');
  };
  const base = Math.min(12, Math.max(3, o.height * 0.3));
  const items: Array<[string, () => void]> = [
    ['Горизонтальный 16:9', () => fit((base * 16) / 9, base)],
    ['Квадрат 1:1', () => fit(base, base)],
    ['Вертикальный 4:5', () => fit(base * 1.28, base * 1.6)],
    ['История 9:16', () => fit(base * 1.24, base * 2.2)],
    ['Во всю стену', () => { set({ spacing: Math.round(maxW * 10) / 10, beach: Math.round(maxH * 10) / 10, density: 0.5 }, 'Баннер во всю стену'); }],
  ];
  if (aspect > 0) items.splice(4, 0, ['Как у картинки', () => fit(Math.max(1, o.spacing), Math.max(1, o.spacing) / aspect)]);
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {items.map(([label, run]) => <button key={label} type="button" className="rounded bg-ink-800 px-2 py-1 text-[12px]" onClick={run}>{label}</button>)}
    </div>
  );
}

function AdUpload({ o, set, house, slot = 0, title }: { o: FeatureObject; set: (p: Partial<FeatureObject>, label: string) => void; house?: boolean; slot?: number; title?: string }) {
  const key = PIC_KEYS[slot];
  const image = o[key];
  const fit = fitOf(o, slot);
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState<AdStatus | null>(null);
  const [note, setNote] = useState('');
  // пропорции загруженной картинки: по ним баннер подгоняется под фото
  const [aspect, setAspect] = useState(0);
  useEffect(() => { if (!image) { setAspect(0); return; } const im = new Image(); im.onload = () => setAspect(im.width / Math.max(1, im.height)); im.src = image; }, [image]);
  useEffect(() => { if (image) void adStatuses([image]).then((m) => setStatus(Object.values(m)[0] ?? null)).catch(() => undefined); else setStatus(null); }, [image]);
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
            set({ [key]: url, ...fitPatch(o, slot, [1, 0, 0]) } as Partial<FeatureObject>, 'Картинка'); setMsg('');
            // картинка уходит модератору; другие игроки увидят её только после одобрения
            void submitAdImage(url, o.projectId, o.id, key).then((r) => setStatus({ hash: r.hash, status: r.status, reason: '' })).catch(() => setNote('Картинка сохранена в вашем городе. Она появится у других игроков после проверки модератором, когда вы опубликуете город в рейтинге.'));
            return;
          }
        }
      }
      setMsg('Картинка слишком сложная, выберите попроще');
    };
    img.onerror = () => setMsg('Не удалось открыть картинку. Попробуйте JPG или PNG');
    img.src = URL.createObjectURL(file);
  };
  const slider = (label: string, idx: 0 | 1 | 2, min: number, max: number, step: number) => (
    <label className="mt-1 block text-[12px] text-ink-400">{label}: {fit[idx].toFixed(2)}
      <input type="range" className="w-full" min={min} max={max} step={step} value={fit[idx]} onChange={(e) => { const f: Fit = [...fit]; f[idx] = Number(e.target.value); set(fitPatch(o, slot, f), 'Картинка'); }} />
    </label>
  );
  return (
    <div>
      <div className="text-[12px] text-ink-400">{title ?? (house ? 'Ваша картинка на баннере' : 'Ваша картинка на обратной стороне щита')}</div>
      <p className="mt-1 text-[12px] text-ink-400">{house ? 'Одна картинка на всех выбранных сторонах; ширина, высота и положение баннера — в настройках выше. ' : 'С лицевой стороны всегда показывается проект URBANIST. '}Вашу картинку увидят все, кто откроет город в рейтинге после проверки модератором, поэтому загружайте только то, что можно показывать всем.</p>
      {house && o.type !== 'shawarmaTent' && <BannerFormats o={o} set={set} aspect={aspect} />}
      <input type="file" accept="image/*" className="mt-2 block w-full text-[12px]" onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; }} />
      {image && (
        <>
          {slider('Размер', 0, 0.2, 4, 0.01)}
          {slider('Сдвиг влево–вправо', 1, -1.2, 1.2, 0.01)}
          {slider('Сдвиг вниз–вверх', 2, -1.2, 1.2, 0.01)}
          <div className="mt-2 flex flex-wrap gap-2 text-[12px]">
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set(fitPatch(o, slot, [1, 0, 0]), 'Картинка')}>Вписать целиком</button>
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set(fitPatch(o, slot, [1.3, 0, 0]), 'Картинка')}>Заполнить</button>
            <button type="button" className="rounded bg-ink-800 px-2 py-1" onClick={() => set({ [key]: '' } as Partial<FeatureObject>, 'Картинка')}>Убрать</button>
          </div>
        </>
      )}
      {msg && <div className="mt-1 text-[12px] text-red-400">{msg}</div>}
      {image && (
        <div className={`mt-2 rounded border p-2 text-[12px] ${status?.status === 'approved' ? 'border-emerald-500/50 text-emerald-300' : status?.status === 'rejected' ? 'border-red-500/50 text-red-300' : 'border-yellow-500/50 text-yellow-300'}`}>
          {status?.status === 'approved' ? '✅ Картинка одобрена: её видят все игроки.' : status?.status === 'rejected' ? `⛔ Картинка отклонена модератором${status.reason ? `: ${status.reason}` : ''}. Загрузите другую.` : '⏳ Ваше изображение перешло в раздел модерации. После одобрения его увидят все игроки; до этого оно видно только вам.'}
        </div>
      )}
      {note && <div className="mt-1 text-[12px] text-ink-300">{note}</div>}
    </div>
  );
}
