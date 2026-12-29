import { useCallback, useEffect, useState } from 'react';
import { adminCall, checkAdmin, compressImage, type NewsItem } from '@/modules/rating/admin';

type Tab = 'overview' | 'cities' | 'players' | 'ads' | 'news' | 'cars' | 'log';
const TABS: Array<[Tab, string]> = [['overview', 'Обзор'], ['cities', 'Рейтинг'], ['players', 'Игроки'], ['ads', 'Щиты'], ['news', 'Новости'], ['cars', 'Машины'], ['log', 'Журнал']];
import { CAR_DEFAULTS, CAR_FIELDS, type CarTuning } from '@/modules/voxel/carTuning';

const btn = 'rounded border border-ink-600 px-2.5 py-1 text-[12px] hover:bg-ink-700 disabled:text-ink-500';

/** Кнопка входа: появляется только у владельца, когда игра открыта через Telegram. */
export function AdminEntry() {
  const [admin, setAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { void checkAdmin().then(setAdmin); }, []);
  if (!admin) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className="mt-6 rounded border border-yellow-500/60 bg-yellow-500/10 px-4 py-2 text-yellow-300 hover:bg-yellow-500/20">🛡 Админ-панель</button>
      {open && <AdminPanel onClose={() => setOpen(false)} />}
    </>
  );
}

function useData<T>(op: string, extra: Record<string, unknown> = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); adminCall<T>(op, extra).then(setData).catch((e: Error) => setError(e.message)); }, [op]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  return { data, error, reload: load };
}

function AdminPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-black/75 p-2 sm:p-6" onClick={onClose}>
      <div className="mx-auto max-w-3xl rounded-lg border border-ink-600 bg-ink-900 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-yellow-300">🛡 Админ-панель URBANIST</h2>
          <button className={btn} onClick={onClose}>Закрыть</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TABS.map(([k, name]) => <button key={k} onClick={() => setTab(k)} className={`${btn} ${tab === k ? 'border-yellow-500 text-yellow-300' : ''}`}>{name}</button>)}
        </div>
        <div className="mt-4">
          {tab === 'overview' && <Overview />}
          {tab === 'cities' && <Cities />}
          {tab === 'players' && <Players />}
          {tab === 'ads' && <Ads />}
          {tab === 'news' && <News />}
          {tab === 'cars' && <Cars />}
          {tab === 'log' && <Log />}
        </div>
      </div>
    </div>
  );
}

const Err = ({ e }: { e: string }) => (e ? <p className="text-[13px] text-red-400">{e}</p> : null);
const Load = () => <p className="text-[13px] text-ink-400">Загрузка…</p>;
const day = (s: string): string => (s ? new Date(s).toLocaleDateString('ru-RU') : '');

interface Overview { players: number; banned: number; premium: number; cities: number; visible: number; hidden: number; suspicious: number; pendingAds: number; platforms: Record<string, number>; avgScore: number; newPlayers: Array<{ day: string; n: number }>; newCities: Array<{ day: string; n: number }>; updatedCities: Array<{ day: string; n: number }>; top: Array<{ cityName: string; playerName: string; score: number }> }

function Spark({ rows, label }: { rows: Array<{ day: string; n: number }>; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div>
      <div className="text-[12px] text-ink-400">{label}</div>
      <div className="mt-1 flex h-12 items-end gap-0.5">{rows.map((r) => <div key={r.day} title={`${r.day}: ${r.n}`} className="flex-1 rounded-t bg-accent-dim" style={{ height: `${Math.max(4, (r.n / max) * 100)}%` }} />)}</div>
    </div>
  );
}

function Overview() {
  const { data: d, error } = useData<Overview>('overview');
  if (error) return <Err e={error} />;
  if (!d) return <Load />;
  const cell = (n: number | string, label: string, warn = false) => <div className={`rounded border p-2 ${warn ? 'border-yellow-500/60' : 'border-ink-700'}`}><div className="text-xl font-semibold tabular-nums text-ink-100">{n}</div><div className="text-[11px] text-ink-400">{label}</div></div>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cell(d.players, 'игроков')}{cell(d.cities, 'городов в рейтинге')}{cell(d.hidden, 'скрыто')}{cell(d.suspicious, 'подозрительных', d.suspicious > 0)}
        {cell(d.pendingAds, 'щитов на модерации', d.pendingAds > 0)}{cell(d.premium, 'премиум')}{cell(d.banned, 'в бане')}{cell(d.avgScore, 'средний балл')}
      </div>
      <div className="text-[12px] text-ink-300">По платформам: {Object.entries(d.platforms).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</div>
      <div className="grid gap-3 sm:grid-cols-3"><Spark rows={d.newPlayers} label="Новые игроки, 14 дней" /><Spark rows={d.newCities} label="Новые города" /><Spark rows={d.updatedCities} label="Публикации и обновления" /></div>
      <div><div className="text-[12px] text-ink-400">Лидеры</div>{d.top.map((t, i) => <div key={i} className="text-[13px] text-ink-200">{i + 1}. «{t.cityName}» — {t.playerName}, {t.score}</div>)}</div>
    </div>
  );
}

interface CityRow { cityId: string; cityName: string; playerName: string; ownerId: string; platform: string; score: number; buildings: number; maxHeight: number; population: number; hidden: boolean; suspicious: boolean; premium: boolean; updatedAt: string }

function Cities() {
  const { data, error, reload } = useData<{ cities: CityRow[] }>('cities');
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<'all' | 'suspicious' | 'hidden'>('all');
  const [busy, setBusy] = useState(false);
  const act = async (cityId: string, a: 'hide' | 'show' | 'delete', name: string) => {
    if (a === 'delete' && !window.confirm(`Удалить город «${name}» из рейтинга насовсем? Файл у игрока на устройстве останется.`)) return;
    setBusy(true); try { await adminCall('citySet', { cityId, act: a }); reload(); } finally { setBusy(false); }
  };
  if (error) return <Err e={error} />;
  if (!data) return <Load />;
  const list = data.cities.filter((c) => (only === 'all' || (only === 'hidden' ? c.hidden : c.suspicious)) && `${c.cityName} ${c.playerName}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по городу или игроку" className="min-w-0 flex-1 rounded bg-ink-800 px-2 py-1.5 text-[13px]" />
        {(['all', 'suspicious', 'hidden'] as const).map((k) => <button key={k} className={`${btn} ${only === k ? 'border-yellow-500 text-yellow-300' : ''}`} onClick={() => setOnly(k)}>{k === 'all' ? 'Все' : k === 'suspicious' ? 'Подозрительные' : 'Скрытые'}</button>)}
        <button className={btn} disabled={busy} onClick={() => { void (async () => { let left = 1; let total = 0; while (left > 0) { const r = await adminCall<{ done: number; failed: number; left: number }>('rescore'); total += r.done; left = r.left; if (r.done + r.failed === 0) break; } window.alert(`Пересчитано городов: ${total}`); reload(); })(); }}>Пересчитать рейтинг по новым правилам</button>
        <button className={btn} disabled={busy} onClick={() => { if (window.confirm('Скрыть всех подозрительных (небоскрёбы при малом числе построек)?')) void adminCall('hideSuspicious').then(reload); }}>Скрыть подозрительных</button>
      </div>
      <ul className="mt-3 divide-y divide-ink-700">
        {list.map((c) => (
          <li key={c.cityId} className="flex flex-wrap items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <div className={`truncate text-[13px] ${c.premium ? 'text-yellow-300' : 'text-ink-100'}`}>{c.premium && '★ '}«{c.cityName}» · {c.playerName}{c.hidden && ' · СКРЫТ'}{c.suspicious && ' · ⚠ подозрительный'}</div>
              <div className="text-[11px] text-ink-400">{c.score} баллов · зданий {c.buildings} · высота {c.maxHeight} м · жителей {c.population} · {c.platform} · {day(c.updatedAt)}</div>
            </div>
            <button className={btn} disabled={busy} onClick={() => void act(c.cityId, c.hidden ? 'show' : 'hide', c.cityName)}>{c.hidden ? 'Вернуть' : 'Скрыть'}</button>
            <button className={`${btn} text-red-300`} disabled={busy} onClick={() => void act(c.cityId, 'delete', c.cityName)}>Удалить</button>
          </li>
        ))}
        {list.length === 0 && <li className="py-3 text-[13px] text-ink-400">Ничего не найдено.</li>}
      </ul>
    </div>
  );
}

interface PlayerRow { accountId: string; name: string; platform: string; createdAt: string; banned: boolean; premiumUntil: string; note: string; cities: number; bestScore: number }

function Players() {
  const { data, error, reload } = useData<{ players: PlayerRow[] }>('players');
  const [q, setQ] = useState('');
  const set = (accountId: string, patch: Record<string, unknown>) => void adminCall('playerSet', { accountId, ...patch }).then(reload);
  if (error) return <Err e={error} />;
  if (!data) return <Load />;
  const list = data.players.filter((p) => `${p.name} ${p.accountId}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.bestScore - a.bestScore);
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по имени или id" className="w-full rounded bg-ink-800 px-2 py-1.5 text-[13px]" />
      <ul className="mt-3 divide-y divide-ink-700">
        {list.map((p) => (
          <li key={p.accountId} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className={`truncate text-[13px] ${p.premiumUntil ? 'text-yellow-300' : 'text-ink-100'}`}>{p.premiumUntil && '★ '}{p.name}{p.banned && ' · БАН'}</div>
                <div className="text-[11px] text-ink-400">{p.accountId} · городов {p.cities} · лучший {p.bestScore}{p.premiumUntil && ` · премиум до ${day(p.premiumUntil)}`}{p.note && ` · ${p.note}`}</div>
              </div>
              <button className={btn} onClick={() => set(p.accountId, { banned: !p.banned })}>{p.banned ? 'Разбанить' : 'Забанить'}</button>
              <button className={btn} onClick={() => set(p.accountId, { premiumDays: 30 })}>+30 дн. ★</button>
              <button className={btn} onClick={() => set(p.accountId, { premiumDays: 365 })}>+год ★</button>
              {p.premiumUntil && <button className={btn} onClick={() => set(p.accountId, { premiumDays: 0 })}>Снять ★</button>}
              <button className={btn} onClick={() => { const n = window.prompt('Заметка об игроке', p.note); if (n !== null) set(p.accountId, { note: n }); }}>Заметка</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface AdRow { adId: string; ownerName: string; status: string; reason: string; createdAt: string; image: string }

function Ads() {
  const { data, error, reload } = useData<{ ads: AdRow[] }>('ads');
  const decide = (adId: string, decision: 'approve' | 'reject') => {
    const reason = decision === 'reject' ? window.prompt('Причина отказа (увидит игрок)') ?? '' : '';
    if (decision === 'reject' && reason === '') return;
    void adminCall('adDecide', { adId, decision, reason }).then(reload);
  };
  if (error) return <Err e={error} />;
  if (!data) return <Load />;
  return (
    <div>
      <p className="text-[12px] text-ink-400">Картинки игроков для рекламных щитов. Другие игроки увидят картинку только после вашего одобрения.</p>
      <ul className="mt-3 space-y-4">
        {data.ads.map((a) => (
          <li key={a.adId} className="rounded border border-ink-700 p-3">
            <div className="text-[13px] text-ink-200">{a.ownerName || 'Игрок'} · {day(a.createdAt)} · {a.status === 'pending' ? '⏳ ждёт решения' : a.status === 'approved' ? '✅ одобрено' : `⛔ отклонено${a.reason ? `: ${a.reason}` : ''}`}</div>
            {a.image && <img src={a.image} alt="" className="mt-2 max-h-64 w-full rounded bg-white object-contain" />}
            {a.status === 'pending' && <div className="mt-2 flex gap-2"><button className={`${btn} border-emerald-500 text-emerald-300`} onClick={() => decide(a.adId, 'approve')}>Одобрить</button><button className={`${btn} text-red-300`} onClick={() => decide(a.adId, 'reject')}>Отклонить</button></div>}
          </li>
        ))}
        {data.ads.length === 0 && <li className="text-[13px] text-ink-400">Картинок пока нет.</li>}
      </ul>
    </div>
  );
}

function News() {
  const { data, error, reload } = useData<{ title: string; items: NewsItem[] }>('newsList');
  const [title, setTitle] = useState('');
  const [premium, setPremium] = useState('');
  useEffect(() => { void adminCall<{ premiumText: string }>('settingsGet').then((s) => setPremium(s.premiumText)).catch(() => undefined); }, []);
  const [edit, setEdit] = useState<{ id: string; title: string; body: string; image: string | undefined; pinned: boolean } | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setTitle(data.title); }, [data]);
  const save = async () => {
    if (!edit) return;
    setMsg('');
    try { await adminCall('newsSave', { newsId: edit.id, title: edit.title, body: edit.body, image: edit.image, pinned: edit.pinned }); setEdit(null); reload(); }
    catch (e) { setMsg((e as Error).message); }
  };
  if (error) return <Err e={error} />;
  if (!data) return <Load />;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} className="min-w-0 flex-1 rounded bg-ink-800 px-2 py-1.5 text-[13px]" aria-label="Название блока" />
        <button className={btn} onClick={() => void adminCall('settingsSet', { newsTitle: title }).then(reload)}>Сохранить название блока</button>
      </div>
      <div className="space-y-1 rounded border border-yellow-600/40 p-2">
        <div className="text-[12px] text-yellow-300">Текст для премиум-игроков (показывается в профиле)</div>
        <textarea value={premium} rows={3} maxLength={400} onChange={(e) => setPremium(e.target.value)} className="w-full rounded bg-ink-800 px-2 py-1.5 text-[13px]" aria-label="Текст премиума" />
        <button className={btn} onClick={() => void adminCall('settingsSet', { premiumText: premium }).then(reload)}>Сохранить текст премиума</button>
      </div>
      <button className={btn} onClick={() => setEdit({ id: '', title: '', body: '', image: undefined, pinned: false })}>+ Новая новость</button>
      {edit && (
        <div className="space-y-2 rounded border border-ink-600 p-3">
          <input value={edit.title} maxLength={80} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Заголовок" className="w-full rounded bg-ink-800 px-2 py-1.5 text-[13px]" />
          <textarea value={edit.body} rows={5} maxLength={4000} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder="Текст новости" className="w-full rounded bg-ink-800 px-2 py-1.5 text-[13px]" />
          <label className="flex items-center gap-2 text-[12px] text-ink-300"><input type="checkbox" checked={edit.pinned} onChange={(e) => setEdit({ ...edit, pinned: e.target.checked })} />Закрепить сверху</label>
          <input type="file" accept="image/*" className="block text-[12px]" onChange={(e) => { const f = e.target.files?.[0]; if (f) void compressImage(f, 1100, 200_000).then((image) => setEdit((x) => (x ? { ...x, image } : x))).catch((er: Error) => setMsg(er.message)); }} />
          {edit.image && <div><img src={edit.image} alt="" className="max-h-40 rounded" /><button className={btn} onClick={() => setEdit({ ...edit, image: '' })}>Убрать картинку</button></div>}
          <div className="flex gap-2"><button className={`${btn} border-emerald-500 text-emerald-300`} onClick={() => void save()}>Опубликовать</button><button className={btn} onClick={() => setEdit(null)}>Отмена</button></div>
          <Err e={msg} />
        </div>
      )}
      <ul className="divide-y divide-ink-700">
        {data.items.map((n) => (
          <li key={n.id} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1 truncate text-[13px] text-ink-100">{n.pinned && '📌 '}{n.title} <span className="text-[11px] text-ink-400">{day(n.createdAt)}</span></div>
            <button className={btn} onClick={() => setEdit({ id: n.id, title: n.title, body: n.body, image: undefined, pinned: n.pinned })}>Изменить</button>
            <button className={`${btn} text-red-300`} onClick={() => { if (window.confirm('Удалить новость?')) void adminCall('newsDelete', { newsId: n.id }).then(reload); }}>Удалить</button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-ink-400">При редактировании оставьте поле картинки пустым, чтобы прежняя картинка сохранилась.</p>
    </div>
  );
}

function Log() {
  const { data, error } = useData<{ log: Array<{ at: string; action: string; target: string; detail: string }> }>('log');
  if (error) return <Err e={error} />;
  if (!data) return <Load />;
  return <ul className="space-y-1 text-[12px] text-ink-300">{data.log.map((l, i) => <li key={i}>{new Date(l.at).toLocaleString('ru-RU')} · <b>{l.action}</b> · {l.target} {l.detail}</li>)}{data.log.length === 0 && <li>Журнал пуст.</li>}</ul>;
}

function Cars() {
  const { data, error, reload } = useData<{ cars: Record<string, CarTuning> }>('carsGet');
  const [cars, setCars] = useState<Record<string, CarTuning> | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (data) setCars(data.cars); }, [data]);
  const save = (next: Record<string, CarTuning>): void => { void adminCall('carsSet', { cars: next }).then(() => { setMsg('Сохранено'); reload(); }).catch((e: Error) => setMsg(e.message)); };
  if (!cars) return <p>{error || 'Загрузка…'}</p>;
  return (
    <div className="flex flex-col gap-2">
      {Object.entries(cars).map(([id, car]) => (
        <fieldset key={id} className="flex flex-col gap-1">
          <legend>{id === 'vaz2103' ? 'ВАЗ-2103 «Флагман»' : id}</legend>
          {Object.entries(CAR_FIELDS).map(([k, [label, min, max]]) => (
            <label key={k} className="flex justify-between gap-2 text-[12px]">
              {label}
              <input type="number" step="any" min={min} max={max} className="w-24 rounded border border-ink-600 bg-ink-800 px-1" value={car[k as keyof CarTuning]} onChange={(e) => setCars({ ...cars, [id]: { ...car, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </fieldset>
      ))}
      <div className="flex gap-1.5">
        <button className={btn} onClick={() => save(cars)}>Сохранить</button>
        <button className={btn} onClick={() => save(CAR_DEFAULTS)}>Вернуть стандартные</button>
        <span className="text-[12px]">{msg}</span>
      </div>
    </div>
  );
}
