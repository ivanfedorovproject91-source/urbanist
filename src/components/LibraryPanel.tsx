import { TabIcon } from '@/components/TabIcon';
import { useMemo, useState } from 'react';
import { inputClass } from '@/components/Field';
import { fmt, useT } from '@/i18n/ru';
import { NEW_ITEM_IDS } from '@/modules/features/newItems';
import { FEATURE_PRESETS, getFeaturePreset, specOf, type FeaturePreset } from '@/modules/features/catalog';
import { AREA_PRESETS } from '@/modules/library/areaPresets';
import { PLACE_MACROS, RAIL_PRESETS, ROAD_PRESETS } from '@/modules/library/linearPresets';
import { BUILDING_TEMPLATES, getTemplate } from '@/modules/library/templates';
import { railBundleWidth, roadWidth } from '@/modules/linear/linear';
import { useEditorStore } from '@/stores/editorStore';
import { useLibraryStore } from '@/stores/libraryStore';

const TABS = ['all', 'residential', 'public', 'industrial', 'transport', 'trade', 'sport', 'surfaces', 'roads', 'rail', 'nature', 'yard', 'fences', 'towers', 'areas', 'mine', 'new'] as const;
type Tab = (typeof TABS)[number];

/** Дорожное оборудование: показывается в разделе «Дороги». */
const ROAD_GEAR: ReadonlySet<string> = new Set(['roadSign', 'billboard', 'manhole', 'trafficLight', 'speedBump', 'crosswalk', 'townSign', 'roadBoard', 'parkingMark']);
/** Ворота и КПП — в разделе «Заборы», где бы они ни были описаны. */
const isGate = (p: FeaturePreset): boolean => p.type === 'gate' || p.type === 'barrierGate' || p.type === 'checkpoint' || (p.type === 'military' && p.variant === 'gate');

const num = (n: number): string => String(Math.round(n * 100) / 100).replace('.', ',');

interface Entry {
  id: string;
  name: string;
  meta: string;
  note?: string;
  /** 'draw' — линия по точкам; 'place' — размещение щелчком (здание или заготовка). */
  mode: 'draw' | 'place';
  user?: boolean;
}

function featureMeta(p: FeaturePreset): string {
  const s = specOf(p.type);
  const parts: string[] = [p.shape === 'point' ? 'щелчком' : p.shape === 'line' ? 'линия по точкам' : 'контур по точкам'];
  if (s.fields.height) parts.push(`${p.type === 'quarry' ? 'глубина' : 'высота'} ${num(p.params.height)} м`);
  else if (s.fields.width && p.shape === 'line') parts.push(`ширина ${num(p.params.width)} м`);
  return parts.join(' · ');
}

/** Библиотека: типовые здания, профили дорог и путей, заготовки (кольцо, стрелки), пользовательские шаблоны. */
export function LibraryPanel() {
  const t = useT();
  const tool = useEditorStore((s) => s.tool);
  const templateId = useEditorStore((s) => s.templateId);
  const drawPresetId = useEditorStore((s) => s.drawPresetId);
  const placeRotation = useEditorStore((s) => s.placeRotation);
  const startPlacing = useEditorStore((s) => s.startPlacing);
  const startDrawing = useEditorStore((s) => s.startDrawing);
  const rotatePlacement = useEditorStore((s) => s.rotatePlacement);
  const setTool = useEditorStore((s) => s.setTool);
  const user = useLibraryStore((s) => s.user);
  const error = useLibraryStore((s) => s.error);
  const removeUser = useLibraryStore((s) => s.removeUser);
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');

  const list = useMemo((): Entry[] => {
    const building = (b: (typeof BUILDING_TEMPLATES)[number]): Entry => ({
      id: b.id, name: b.name, mode: 'place', note: b.note, user: b.user,
      meta: fmt(t.left.templateMeta, { floors: b.floors, length: num(b.length), width: num(b.width) }),
    });
    const roads: Entry[] = [
      ...ROAD_PRESETS.map((r): Entry => ({
        id: r.id, name: r.name, mode: 'draw',
        meta: fmt(t.library.roadMeta, { lanes: r.lanes, width: num(roadWidth({ lanes: r.lanes, laneWidth: r.laneWidth, median: r.median, widthOverride: null })) }),
      })),
      ...PLACE_MACROS.filter((m) => m.kind === 'road').map((m): Entry => ({ id: m.id, name: m.name, mode: 'place', meta: t.library.placeMode, note: m.note })),
    ];
    const rails: Entry[] = [
      ...RAIL_PRESETS.map((r): Entry => ({
        id: r.id, name: r.name, mode: 'draw',
        meta: fmt(t.library.railMeta, { n: r.trackCount, s: num(r.trackSpacing) }) + ` · ${num(railBundleWidth(r))} м`,
      })),
      ...PLACE_MACROS.filter((m) => m.kind === 'railway').map((m): Entry => ({ id: m.id, name: m.name, mode: 'place', meta: t.library.placeMode, note: m.note })),
    ];
    const areas: Entry[] = AREA_PRESETS.map((a): Entry => ({ id: a.id, name: a.name, mode: 'draw', note: a.note, meta: a.kind === 'district' ? t.library.districtMeta : t.library.enterpriseMeta }));
    const features = (match: (p: FeaturePreset) => boolean): Entry[] => FEATURE_PRESETS.filter(match).map((p): Entry => ({
      id: p.id, name: p.name, note: p.note, mode: p.shape === 'point' ? 'place' : 'draw', meta: featureMeta(p),
    }));
    let base: Entry[];
    if (tab === 'areas') base = areas;
    else if (tab === 'new') base = features((p) => NEW_ITEM_IDS.has(p.id));
    else if (tab === 'roads') base = [...roads, ...features((p) => ROAD_GEAR.has(p.type) && p.type !== 'parkingMark'), ...features((p) => p.type === 'parkingMark')];
    else if (tab === 'rail') base = rails;
    else if (tab === 'mine') base = user.map(building);
    else if (tab === 'nature' || tab === 'yard' || tab === 'fences' || tab === 'towers' || tab === 'trade' || tab === 'sport' || tab === 'surfaces') base = features((p) => (p.tab === tab || (tab === 'fences' && isGate(p))) && !(tab !== 'fences' && isGate(p)) && !ROAD_GEAR.has(p.type));
    else if (tab === 'all') base = [...[...BUILDING_TEMPLATES, ...user].map(building), ...features(() => true)];
    else base = [
      // станция, остановки и заправка нужны вместе с транспортом
      ...(tab === 'transport' ? features((p) => (p.tab === 'transport' || p.type === 'gasStation') && !isGate(p) && !ROAD_GEAR.has(p.type)) : []),
      ...BUILDING_TEMPLATES.filter((b) => b.category === tab).map(building),
      ...(tab === 'industrial' ? features((p) => p.tab === tab) : []),
      // дворец культуры и колесо обозрения — к общественным зданиям
      ...(tab === 'public' ? features((p) => p.tab === 'public' && !isGate(p)) : []),
      // избы и дачные участки — к жилым домам
      ...(tab === 'residential' ? features((p) => p.tab === 'residential') : []),
    ];
    const needle = query.trim().toLowerCase();
    return needle ? base.filter((b) => b.name.toLowerCase().includes(needle)) : base;
  }, [tab, query, user, t]);

  const activeId = tool === 'draw' ? drawPresetId : tool === 'place' ? templateId : null;
  const activeNote = list.find((e) => e.id === activeId)?.note ?? getFeaturePreset(activeId)?.note ?? (tool === 'place' ? getTemplate(templateId)?.note : undefined);
  const rotatable = tool === 'place';

  const remove = (id: string, name: string) => {
    if (window.confirm(fmt(t.library.confirmRemove, { name }))) void removeUser(id);
  };

  return (
    <div>
      <input className={inputClass} placeholder={t.library.search} aria-label={t.library.search} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="mt-2 flex flex-wrap gap-1">
        {TABS.map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[12px] ${tab === k ? 'border-accent-dim bg-ink-700 text-ink-100' : 'border-ink-700 text-ink-300 hover:bg-ink-800'}`}
          >
            <TabIcon k={k} />{t.library.tabs[k]}{k === 'mine' && user.length > 0 ? ` (${user.length})` : ''}
          </button>
        ))}
      </div>

      <ul className="mt-2 space-y-1">
        {list.map((b) => (
          <li key={b.id} className="flex items-stretch gap-1">
            <button
              onClick={() => (b.mode === 'draw' ? startDrawing(b.id) : startPlacing(b.id))}
              title={b.note}
              className={`min-w-0 flex-1 rounded border px-2 py-1.5 text-left ${activeId === b.id ? 'border-accent-dim bg-ink-700 text-ink-100' : 'border-ink-700 hover:bg-ink-800'}`}
            >
              <div className="break-words leading-snug text-ink-100">{b.name}</div>
              <div className="text-[12px] text-ink-400">{b.meta}</div>
            </button>
            {b.user && (
              <button
                onClick={() => remove(b.id, b.name)}
                aria-label={t.library.removeUser}
                title={t.library.removeUser}
                className="rounded border border-ink-700 px-2 text-ink-400 hover:bg-ink-800 hover:text-red-300"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="mt-2 text-[12px] text-ink-400">{tab === 'mine' && !query ? t.library.emptyMine : t.library.empty}</p>}
      {error && <p className="mt-2 text-[12px] text-amber-300">{error}</p>}
      <p className="mt-2 text-[12px] text-ink-400">{t.left.templateNote}</p>
      <p className="mt-1 text-[12px] text-ink-500">{t.library.stage5}</p>

      {(tool === 'place' || tool === 'draw') && (
        <div className="mt-2 space-y-1.5">
          <p className="text-[12px] text-accent">{tool === 'draw' ? t.draw.hint : t.left.placingHint}</p>
          {activeNote && <p className="text-[12px] text-ink-300">{activeNote}</p>}
          {rotatable && (
            <div className="flex items-center gap-1">
              <button className="rounded border border-ink-600 px-2 py-1 hover:bg-ink-700" aria-label="−15°" onClick={() => rotatePlacement(-15)}>⟲</button>
              <button className="rounded border border-ink-600 px-2 py-1 hover:bg-ink-700" aria-label="+15°" onClick={() => rotatePlacement(15)}>⟳</button>
              <button className="rounded border border-ink-600 px-2 py-1 hover:bg-ink-700" onClick={() => rotatePlacement(90)}>+90°</button>
              <span className="ml-auto text-[12px] text-ink-300">{t.library.rotation}: {num(placeRotation)}° (R)</span>
            </div>
          )}
          <button onClick={() => setTool('select')} className="w-full rounded border border-ink-600 px-2 py-1.5 text-left hover:bg-ink-700">{t.left.cancelPlacing}</button>
        </div>
      )}
    </div>
  );
}
