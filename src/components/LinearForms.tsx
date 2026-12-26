import { LifecycleSection } from '@/components/LifecycleSection';
import { CheckField, fmtNum, NumberField, ReadOnly, SelectField, TextField } from '@/components/fields';
import { useT } from '@/i18n/ru';
import { cityModel } from '@/modules/city/model';
import {
  defaultLamps, ELECTRIFICATIONS, GAUGES, LINEAR_LEVELS, linearLength, linearMinRadius, RAIL_PURPOSES, RAIL_TYPES, railBundleWidth, ROAD_CATEGORIES, ROAD_LAMPS, ROAD_SURFACES,
  roadWidth, sanitizeRailPatch, sanitizeRoadPatch, SLEEPER_TYPES,
} from '@/modules/linear/linear';
import { useCityStore } from '@/stores/cityStore';
import type { RailwayObject, RoadObject } from '@/types/objects';

const opts = <T extends string>(list: readonly T[], labels: Record<T, string>): Array<{ value: T; label: string }> => list.map((v) => ({ value: v, label: labels[v] }));

/** Ориентир: на магистральных путях обычно не меньше 300 м (не нормативное требование, только подсказка). */
const RAIL_RADIUS_HINT = 300;

/** Ползунок радиуса скругления: наглядно, с подписью в метрах; у примыканий можно вернуть «общее». */
function RadiusSlider(props: { label: string; value: number; custom?: boolean; onChange: (v: number) => void; onReset?: () => void }) {
  return (
    <label className="block text-[12px] text-ink-300">
      <span className="flex items-center justify-between">
        <span>{props.label}{props.onReset && !props.custom ? ' (как общее)' : ''}</span>
        <span className="flex items-center gap-2 tabular-nums text-ink-100">{props.value === 0 ? 'угловато' : `${props.value.toFixed(1)} м`}
          {props.onReset && props.custom && <button type="button" className="rounded bg-ink-800 px-1.5 py-0.5 text-[11px] text-ink-300" onClick={props.onReset}>общее</button>}
        </span>
      </span>
      <input type="range" min={0} max={12} step={0.5} value={props.value} className="mt-1 w-full" onChange={(e) => props.onChange(Number(e.target.value))} />
    </label>
  );
}

export function RoadForm({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'road') return null;
  const set = (patch: Partial<RoadObject>, label: string) => cityModel.update([[id, sanitizeRoadPatch(patch, o.closed)]], label);
  const auto = roadWidth({ ...o, widthOverride: null });
  return (
    <div className="space-y-3">
      <TextField label={t.road.name} value={o.name} onCommit={(v) => set({ name: v || o.name }, 'Название')} />
      <SelectField label={t.road.category} value={o.category} options={opts(ROAD_CATEGORIES, t.road.categories)} onChange={(v) => set({ category: v }, 'Категория')} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={t.road.lanes} value={o.lanes} onCommit={(v) => v !== null && set({ lanes: v }, 'Полосы')} />
        <NumberField label={t.road.laneWidth} value={o.laneWidth} onCommit={(v) => v !== null && set({ laneWidth: v }, 'Ширина полосы')} />
        <NumberField label={t.road.median} value={o.median} onCommit={(v) => v !== null && set({ median: v }, 'Разделительная полоса')} />
        <NumberField label={t.road.sidewalk} value={o.sidewalk} onCommit={(v) => v !== null && set({ sidewalk: v }, 'Тротуар')} />
        <NumberField label={t.road.widthOverride} value={o.widthOverride} nullable onCommit={(v) => set({ widthOverride: v }, 'Ширина дороги')} />
      </div>
      <div className="grid grid-cols-2 gap-3 rounded border border-ink-700 bg-ink-800 p-2">
        <ReadOnly label={t.road.width} value={`${fmtNum(roadWidth(o))} м`} />
        <ReadOnly label={t.road.length} value={`${fmtNum(linearLength(o))} м`} />
      </div>
      <p className="text-[12px] text-ink-400">{o.widthOverride === null ? `${t.road.autoWidth} ${fmtNum(auto)} м` : t.road.manualWidth}</p>
      <SelectField label={t.road.surface} value={o.surface} options={opts(ROAD_SURFACES, t.road.surfaces)} onChange={(v) => set({ surface: v }, 'Покрытие')} />
      <SelectField label={t.road.level} value={o.level} options={opts(LINEAR_LEVELS, t.road.levels)} onChange={(v) => set({ level: v }, 'Уровень')} />
      <div className="space-y-1.5">
        <CheckField label={t.road.oneWay} checked={o.oneWay} onChange={(v) => set({ oneWay: v }, 'Направление движения')} />
        <CheckField label={t.road.curb} checked={o.curb && o.level !== 'bridge'} disabled={o.level === 'bridge'} onChange={(v) => set({ curb: v }, 'Бордюр')} />
        <CheckField label={t.road.lighting} checked={o.lamps !== 'none'} onChange={(v) => set({ lighting: v, lamps: v ? defaultLamps(o.lanes, o.median) : 'none' }, 'Освещение')} />
        <CheckField label={t.road.curved} checked={o.curved} onChange={(v) => set({ curved: v }, 'Кривая')} />
      </div>
      {o.curb && o.level === 'ground' && (
        <SelectField label="Окраска бордюра" value={o.curbStyle} options={[{ value: 'plain', label: 'Обычный серый' }, { value: 'striped', label: 'Бело-серый, чередование' }]} onChange={(v) => set({ curbStyle: v }, 'Окраска бордюра')} />
      )}
      <CheckField label="Сплошная краевая линия вдоль обочины (1.2.1)" checked={o.edgeLine} onChange={(v) => set({ edgeLine: v }, 'Краевая линия')} />
      {o.level === 'ground' && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Обочина, м" value={o.shoulder} onCommit={(v) => v !== null && set({ shoulder: v }, 'Обочина')} />
          <SelectField label="Вид отбойника" value={o.guardType} options={[{ value: 'metal', label: 'Металлический (оцинкованный)' }, { value: 'concrete', label: 'Бетонный («джерси»)' }]} onChange={(v) => set({ guardType: v }, 'Вид отбойника')} />
          <CheckField label="Бетонный барьер на разделительной полосе" checked={o.medianGuard} onChange={(v) => set({ medianGuard: v }, 'Барьер на разделительной полосе')} />
          <SelectField label="Отбойник у обочины" value={o.guardrail} options={[{ value: 'none', label: 'Нет' }, { value: 'one', label: 'С одной стороны' }, { value: 'both', label: 'С обеих сторон' }]} onChange={(v) => set({ guardrail: v }, 'Отбойник')} />
        </div>
      )}
      {o.level === 'ground' && (
        <div className="space-y-2 rounded border border-ink-700 p-2">
          <div className="text-[12px] text-ink-400">Скругление углов на перекрёстках</div>
          <RadiusSlider label="Общее" value={o.cornerRadius} onChange={(v) => set({ cornerRadius: v }, 'Скругление углов')} />
          <RadiusSlider label="Примыкание в начале дороги" value={o.cornerStart ?? o.cornerRadius} custom={o.cornerStart !== null} onChange={(v) => set({ cornerStart: v }, 'Скругление в начале')} onReset={() => set({ cornerStart: null }, 'Скругление в начале')} />
          <RadiusSlider label="Примыкание в конце дороги" value={o.cornerEnd ?? o.cornerRadius} custom={o.cornerEnd !== null} onChange={(v) => set({ cornerEnd: v }, 'Скругление в конце')} onReset={() => set({ cornerEnd: null }, 'Скругление в конце')} />
          <p className="text-[12px] text-ink-400">0 — угловатый стык, 12 — широкое скругление. Радиус примыкания определяет тот конец дороги, который упирается в другую; для сквозных пересечений берётся общее значение.</p>
        </div>
      )}
      {o.level === 'bridge' && (
        <div className="space-y-2 rounded border border-ink-700 p-2">
          <NumberField label="Высота полотна, м (для развязок на разных уровнях)" value={o.deckHeight} onCommit={(v) => v !== null && set({ deckHeight: v }, 'Высота эстакады')} />
          <CheckField label="Съезд в начале (опускается до земли)" checked={o.rampStart} onChange={(v) => set({ rampStart: v }, 'Съезд в начале')} />
          <CheckField label="Съезд в конце (опускается до земли)" checked={o.rampEnd} onChange={(v) => set({ rampEnd: v }, 'Съезд в конце')} />
          <p className="text-[12px] text-ink-400">Для развязки: у ветки, которая присоединяется к другой эстакаде, отключите съезд на этом конце и задайте ту же высоту. Съезд к обычной дороге оставьте включённым.</p>
        </div>
      )}
      {o.lamps !== 'none' && (
        <SelectField label={t.road.lampsLabel} value={o.lamps} options={ROAD_LAMPS.filter((x) => x !== 'none').map((x) => ({ value: x, label: t.road.lampModes[x as 'one' | 'both' | 'median'] }))} onChange={(v) => set({ lamps: v }, 'Расстановка фонарей')} />
      )}
      <p className="text-[12px] text-ink-400">{t.road.roadHint3d}</p>
      <LifecycleSection id={id} />
      <p className="text-[12px] text-ink-400">{t.linearHint}</p>
    </div>
  );
}

export function RailwayForm({ id }: { id: string }) {
  const t = useT();
  useCityStore((s) => s.revision);
  const o = cityModel.get(id);
  if (!o || o.kind !== 'railway') return null;
  const set = (patch: Partial<RailwayObject>, label: string) => cityModel.update([[id, sanitizeRailPatch(patch)]], label);
  const radius = linearMinRadius(o);
  const gauges = GAUGES.map((g) => ({ value: String(g), label: `${g} мм` }));
  return (
    <div className="space-y-3">
      <TextField label={t.rail.name} value={o.name} onCommit={(v) => set({ name: v || o.name }, 'Название')} />
      <SelectField label={t.rail.purpose} value={o.purpose} options={opts(RAIL_PURPOSES, t.rail.purposes)} onChange={(v) => set({ purpose: v }, 'Назначение')} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label={t.rail.tracks} value={o.trackCount} onCommit={(v) => v !== null && set({ trackCount: v }, 'Количество путей')} />
        <NumberField label={t.rail.spacing} value={o.trackSpacing} onCommit={(v) => v !== null && set({ trackSpacing: v }, 'Междупутье')} />
      </div>
      <div className="grid grid-cols-2 gap-3 rounded border border-ink-700 bg-ink-800 p-2">
        <ReadOnly label={t.rail.bundleWidth} value={`${fmtNum(railBundleWidth(o))} м`} />
        <ReadOnly label={t.road.length} value={`${fmtNum(linearLength(o))} м`} />
        <ReadOnly label={t.rail.minRadius} value={radius === null ? t.rail.straight : `${fmtNum(radius)} м`} warn={radius !== null && o.purpose === 'main' && radius < RAIL_RADIUS_HINT} />
      </div>
      {radius !== null && o.purpose === 'main' && radius < RAIL_RADIUS_HINT && <p className="text-[12px] text-amber-300">{t.rail.radiusHint}</p>}
      <SelectField label={t.rail.gauge} value={String(o.gauge)} options={gauges} onChange={(v) => set({ gauge: Number(v) }, 'Колея')} />
      <SelectField label={t.rail.railType} value={o.railType} options={RAIL_TYPES.map((v) => ({ value: v, label: v }))} onChange={(v) => set({ railType: v }, 'Рельсы')} />
      <SelectField label={t.rail.sleepers} value={o.sleepers} options={opts(SLEEPER_TYPES, t.rail.sleeperTypes)} onChange={(v) => set({ sleepers: v }, 'Шпалы')} />
      <SelectField label={t.rail.electrification} value={o.electrification} options={opts(ELECTRIFICATIONS, t.rail.electrifications)} onChange={(v) => set({ electrification: v }, 'Электрификация')} />
      <CheckField label={t.road.curved} checked={o.curved} onChange={(v) => set({ curved: v }, 'Кривая')} />
      <LifecycleSection id={id} />
      <p className="text-[12px] text-ink-400">{t.linearHint}</p>
    </div>
  );
}
