import { useEffect, useState } from 'react';
import { Field, inputClass } from '@/components/Field';
import { FX_MODES, fxDefaultColor } from '@/modules/features/fx';
import { CheckField, fmtNum, NumberField, ReadOnly, SelectField, TextField } from '@/components/fields';
import { LifecycleSection } from '@/components/LifecycleSection';
import { WindowsSection } from '@/components/WindowsSection';
import { buildingResidents, DEFAULT_POPULATION } from '@/modules/city/stats';
import { useProjectStore } from '@/stores/projectStore';
import { fmt, useT } from '@/i18n/ru';
import { CATEGORIES, footprintArea, MATERIALS, sanitizePatch, totalHeight } from '@/modules/buildings/building';
import { cityModel } from '@/modules/city/model';
import { FACADE_STYLE_NAMES, FACADE_STYLES, facadeEntrances, isFacadeStyle, resolveStyle, STYLE_SPECS } from '@/modules/buildings/facade';
import { useCityStore } from '@/stores/cityStore';
import { useLibraryStore } from '@/stores/libraryStore';
import type { BuildingObject, BuildingMaterial, ObjectCategory } from '@/types/objects';

import { defaultHouseNo } from '@/modules/buildings/plates';

function commit(id: string, patch: Partial<BuildingObject>, label: string): void {
  cityModel.update([[id, sanitizePatch(patch)]], label);
}

function SaveAsTemplate({ b }: { b: BuildingObject }) {
  const t = useT();
  const [name, setName] = useState(b.name);
  const [msg, setMsg] = useState<string | null>(null);
  const save = async () => {
    const tpl = await useLibraryStore.getState().saveFromBuilding(b, name);
    setMsg(tpl ? t.library.saved : useLibraryStore.getState().error);
  };
  return (
    <div className="space-y-2 rounded border border-ink-700 p-2">
      <Field label={t.library.templateName}>
        <input className={inputClass} value={name} onChange={(e) => { setName(e.target.value); setMsg(null); }} />
      </Field>
      <button className="w-full rounded border border-ink-600 px-2.5 py-1.5 hover:bg-ink-700" onClick={() => void save()}>{t.library.saveAsTemplate}</button>
      {msg && <p className="text-[12px] text-ink-300">{msg}</p>}
    </div>
  );
}

export function BuildingForm({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const passport = useProjectStore((s) => s.project?.passport);
  const b = cityModel.getBuilding(id);
  if (!b) return null;
  const set = (patch: Partial<BuildingObject>, label: string) => commit(id, patch, label);

  return (
    <div className="space-y-3">
      <TextField label={t.b.name} value={b.name} onCommit={(v) => set({ name: v || b.name }, 'Название')} />
      <Field label={t.b.category}>
        <select className={inputClass} value={b.category} onChange={(e) => set({ category: e.target.value as ObjectCategory }, 'Категория')}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t.b.categories[c]}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={t.b.x} value={b.center.x} onCommit={(v) => v !== null && set({ center: { x: v, y: b.center.y } }, 'Положение')} />
        <NumberField label={t.b.y} value={b.center.y} onCommit={(v) => v !== null && set({ center: { x: b.center.x, y: v } }, 'Положение')} />
        <NumberField label={t.b.length} value={b.length} onCommit={(v) => v !== null && set({ length: v }, 'Размеры')} />
        <NumberField label={t.b.width} value={b.width} onCommit={(v) => v !== null && set({ width: v }, 'Размеры')} />
        <NumberField label={t.b.rotation} value={b.rotation} onCommit={(v) => v !== null && set({ rotation: v }, 'Поворот')} />
        <NumberField label={t.b.floors} value={b.floors} onCommit={(v) => v !== null && set({ floors: v }, 'Этажность')} />
        <NumberField label={t.b.floorHeight} value={b.floorHeight} onCommit={(v) => v !== null && set({ floorHeight: v }, 'Высота этажа')} />
        <NumberField label={t.b.residents} value={b.residents} nullable onCommit={(v) => set({ residents: v }, 'Жители')} />
        <NumberField label={t.b.sections} value={b.sections} onCommit={(v) => v !== null && set({ sections: v }, 'Секции')} />
        <NumberField label={t.b.entrances} value={b.entrances} onCommit={(v) => v !== null && set({ entrances: v }, 'Подъезды')} />
      </div>
      <div className="grid grid-cols-2 gap-3 rounded border border-ink-700 bg-ink-800 p-2 text-ink-100">
        <div><div className="text-[11px] uppercase tracking-wide text-ink-400">{t.b.totalHeight}</div>{fmtNum(totalHeight(b))}</div>
        <div><div className="text-[11px] uppercase tracking-wide text-ink-400">{t.b.area}</div>{fmtNum(footprintArea(b))}</div>
        <ReadOnly label={t.b.residentsCalc} value={String(buildingResidents({ ...b, residents: null }, passport ?? DEFAULT_POPULATION))} />
      </div>
      <p className="text-[12px] text-ink-400">{t.b.derivedNote}</p>
      <Field label={t.b.facadeStyle}>
        <select className={inputClass} value={b.facadeStyle ?? ''} onChange={(e) => set({ facadeStyle: isFacadeStyle(e.target.value) ? e.target.value : null }, 'Тип фасада')}>
          <option value="">{`${t.b.facadeAuto}: ${FACADE_STYLE_NAMES[resolveStyle({ ...b, facadeStyle: null })]}`}</option>
          {FACADE_STYLES.map((s) => <option key={s} value={s}>{FACADE_STYLE_NAMES[s]}</option>)}
        </select>
      </Field>
      {STYLE_SPECS[resolveStyle(b)].residential && (
        <p className="text-[12px] text-ink-400">{fmt(t.b.facadeEntrances, { n: facadeEntrances(b) })}</p>
      )}
      <Field label={t.b.material}>
        <select className={inputClass} value={b.material} onChange={(e) => set({ material: e.target.value as BuildingMaterial }, 'Материал')}>
          {MATERIALS.map((m) => <option key={m} value={m}>{t.b.materials[m]}</option>)}
        </select>
      </Field>
      <TextField type="color" label={t.b.facade} value={b.facadeColor} onCommit={(v) => set({ facadeColor: v }, 'Цвет фасада')} />
      <WindowsSection b={b} onChange={set} />
      {b.floors * b.floorHeight >= 40 && (
        <div className="space-y-2 rounded border border-ink-700 p-2">
          <CheckField label="Страбоскопы и подсветка на крыше (ночью)" checked={!!b.fx} onChange={(v) => set({ fx: v ? 2 : undefined }, 'Подсветка здания')} />
          {b.fx ? (
            <>
              <SelectField label="Режим" value={String(b.fx)} options={FX_MODES.map((m) => ({ value: String(m.id), label: m.name }))} onChange={(v) => set({ fx: Number(v), fxColor: undefined }, 'Режим подсветки')} />
              <label className="flex items-center gap-2 text-[12px] text-ink-400">Цвет огней
                <input type="color" value={b.fxColor || fxDefaultColor(b.fx)} onChange={(e) => set({ fxColor: e.target.value }, 'Цвет подсветки')} />
              </label>
              <NumberField label="Скорость (0,3–4)" value={b.fxSpeed ?? 1} onCommit={(v) => v !== null && set({ fxSpeed: v }, 'Скорость подсветки')} />
              <NumberField label="Яркость (0,1–1)" value={b.fxInt ?? 0.7} onCommit={(v) => v !== null && set({ fxInt: v }, 'Яркость подсветки')} />
            </>
          ) : <p className="text-[12px] text-ink-400">По умолчанию выключено.</p>}
        </div>
      )}
      {b.category === 'residential' && (
        <div className="rounded border border-ink-700 p-2">
          <div className="mb-1 text-[12px] text-ink-400">Адресная табличка (синяя, как на российских домах)</div>
          <TextField label="Название улицы" value={b.street ?? 'ул. Центральная'} onCommit={(v) => set({ street: v }, 'Улица на табличке')} />
          <TextField label="Номер дома" value={b.houseNo ?? String(defaultHouseNo(b.id))} onCommit={(v) => set({ houseNo: v }, 'Номер дома')} />
          <SelectField label="Где табличка" value={b.plate ?? 'front'} options={[{ value: 'front', label: 'С фасада (передняя сторона)' }, { value: 'back', label: 'С задней стороны' }, { value: 'left', label: 'С левого торца' }, { value: 'right', label: 'С правого торца' }, { value: 'none', label: 'Без таблички' }]} onChange={(v) => set({ plate: v }, 'Адресная табличка')} />
        </div>
      )}
      <LifecycleSection id={id} />
      <SaveAsTemplate b={b} />
    </div>
  );
}
