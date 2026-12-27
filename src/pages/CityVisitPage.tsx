import { PlayToggle } from '@/components/play/PlayToggle';
import { usePlayStore } from '@/stores/playStore';
/**
 * Прогулка по городу другого игрока. Город загружается только в память: проект не открывается и ничего
 * не сохраняется, а карта работает в режиме «только просмотр».
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { inputClass } from '@/components/Field';
import { MapView } from '@/components/MapView';
import { CityRatingCard } from '@/components/rating/CityRatingCard';
import { WalkControls } from '@/components/rating/WalkControls';
import { btn, errorText, Messages, num, PlayerNameInput, primaryBtn, RankBadge, useAction } from '@/components/rating/ui';
import { db } from '@/database/db';
import { DEFAULT_TILT } from '@/engine/camera/orbit';
import { cityModel } from '@/modules/city/model';
import { boundsOfObject } from '@/modules/city/objects';
import { callRating } from '@/modules/rating/api';
import { getAuth } from '@/modules/rating/identity';
import type { CollabMeta } from '@/modules/rating/meta';
import type { LeaderRow } from '@/modules/rating/protocol';
import { createCollabCopy, fetchCity, previewProposal } from '@/modules/rating/service';
import { shareCity } from '@/modules/rating/share';
import type { CitySnapshot } from '@/modules/rating/snapshot';
import { getPlatform, usesSystemBack } from '@/modules/telegram';
import { useBackButton } from '@/modules/telegram/useBackButton';
import { useCityStore } from '@/stores/cityStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore } from '@/stores/projectStore';
import { useRatingStore } from '@/stores/ratingStore';
import type { CityObject } from '@/types/objects';

interface Loaded { snapshot: CitySnapshot; info: LeaderRow | null; conflicts: number }

function fitCamera(objects: CityObject[]) {
  if (objects.length === 0) return { center: { x: 0, y: 0 }, zoom: 1 };
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const o of objects) {
    const b = boundsOfObject(o);
    minX = Math.min(minX, b.minX); minY = Math.min(minY, b.minY); maxX = Math.max(maxX, b.maxX); maxY = Math.max(maxY, b.maxY);
  }
  const screen = Math.min(window.innerWidth, window.innerHeight);
  const zoom = Math.min(8, Math.max(0.05, (screen * 1.3) / Math.max(100, maxX - minX, maxY - minY)));
  return { center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, zoom };
}

export function CityVisitPage() {
  const { cityId = '' } = useParams<{ cityId: string }>();
  const playing = usePlayStore((st) => st.active);
  useEffect(() => () => usePlayStore.getState().exit(), []);
  const [query] = useSearchParams();
  const proposalId = query.get('preview');
  const navigate = useNavigate();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const mode = useEditorStore((s) => s.mode);
  const setMode = useEditorStore((s) => s.setMode);
  const platform = getPlatform();

  useBackButton(usesSystemBack() ? () => navigate('/') : null);

  useEffect(() => {
    let alive = true;
    setData(null); setError(null); setPanel(false);
    useEditorStore.setState({ readOnly: true });
    useEditorStore.getState().setTool('select');
    void (async () => {
      try {
        // сначала дописывается и закрывается мой открытый проект
        await useProjectStore.getState().close();
        const loaded: Loaded & { highlight: string[] } = proposalId
          ? { ...(await previewProposal(cityId, proposalId)), info: null }
          : await fetchCity(cityId).then((c) => ({ snapshot: c.snapshot, info: c.info, conflicts: 0, highlight: [] }));
        if (!alive) return;
        cityModel.load(loaded.snapshot.objects);
        const editor = useEditorStore.getState();
        for (const key of Object.keys(editor.layers) as Array<keyof typeof editor.layers>) editor.setLayer(key, true);
        editor.setTimelineYear(null);
        editor.setSelection(loaded.highlight);
        editor.setPanels(false, false);
        editor.setCamera(fitCamera(loaded.snapshot.objects));
        useEditorStore.setState({ mode: '3d', azimuth: 30, tilt: DEFAULT_TILT });
        setData(loaded);
      } catch (e) {
        if (alive) setError(errorText(e));
      }
    })();
    return () => {
      alive = false;
      cityModel.clear();
      useEditorStore.setState({ readOnly: false, selection: [] });
    };
  }, [cityId, proposalId]);

  const back = <button className={`${btn} shrink-0`} aria-label="Выйти из города" onClick={() => navigate('/')}>←<span className="ml-1 hidden sm:inline">Назад</span></button>;

  if (!data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-ink-900 p-6 text-center">
        {error ? <p className="max-w-md text-red-400">{error}</p> : <p className="text-ink-400">Едем в гости…</p>}
        {back}
      </div>
    );
  }

  const { passport } = data.snapshot.project;

  return (
    <div className="flex h-full flex-col bg-ink-950">
      <header className="flex shrink-0 items-center gap-2 border-b border-ink-700 bg-ink-900 px-3 py-1.5">
        {!platform.isTelegram && back}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-medium text-ink-100">«{passport.name}»</h1>
          <p className="truncate text-[12px] text-ink-400">
            {proposalId ? 'Предпросмотр правок соавтора — ничего не изменено' : data.info ? `№${data.info.place} · мэр ${data.info.playerName}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 overflow-hidden rounded border border-ink-600" role="group">
          {(['2d', '3d'] as const).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)} className={`px-2.5 py-1 uppercase ${mode === m ? 'bg-ink-700 text-ink-100' : 'text-ink-300'}`}>{m}</button>
          ))}
        </div>
        <button className={`${btn} shrink-0 ${panel ? 'bg-ink-700' : ''}`} aria-expanded={panel} onClick={() => setPanel(!panel)}>О городе</button>
      </header>
      <div className="relative min-h-0 flex-1">
        <MapView />
        <ObjectCard />
        <WalkControls />
        {!playing && <PlayToggle />}
        {proposalId && data.conflicts > 0 && (
          <p className="absolute inset-x-3 top-3 rounded border border-amber-700 bg-amber-950/90 p-2 text-[12px] text-amber-300">
            Не будет применено правок: {data.conflicts} — эти объекты вы меняли сами.
          </p>
        )}
        {panel && (
          <aside className="absolute inset-y-0 right-0 z-30 w-80 max-w-full space-y-4 overflow-y-auto border-l border-ink-700 bg-ink-900 p-3">
            <div className="flex justify-end"><button className={btn} onClick={() => setPanel(false)}>Закрыть</button></div>
            {data.info && <RankBadge score={data.info.score} />}
            <dl className="space-y-1 text-[12px]">
              {data.info && <div>👥 Население: {num(data.info.population)}</div>}
              {data.info && <div>🏢 Зданий: {num(data.info.buildings)} · самое высокое {num(data.info.maxHeight)} м</div>}
              {passport.foundedYear !== null && <div>📅 Основан в {passport.foundedYear} году</div>}
              {[passport.region, passport.country].filter(Boolean).join(', ')}
            </dl>
            {passport.description && <p className="select-text whitespace-pre-wrap text-[12px] text-ink-300">{passport.description}</p>}
            {passport.history && <p className="select-text whitespace-pre-wrap text-[12px] text-ink-400">{passport.history}</p>}
            {!proposalId && <CollaborationBox cityId={cityId} />}
          </aside>
        )}
      </div>
    </div>
  );
}

/** Сведения об объекте, которого коснулись. */
function ObjectCard() {
  const selection = useEditorStore((s) => s.selection);
  useCityStore((s) => s.revision);
  const o = selection.length === 1 ? cityModel.get(selection[0]) : undefined;
  if (!o) return null;
  return (
    <div className="absolute left-3 top-3 max-w-[70%] rounded border border-ink-600 bg-ink-900/90 px-3 py-2">
      <div className="truncate text-ink-100">{o.name}</div>
      <div className="text-[12px] text-ink-400">
        {[o.kind === 'building' ? `этажей: ${o.floors}` : '', o.yearBuilt ? `построено в ${o.yearBuilt} г.` : ''].filter(Boolean).join(' · ')}
      </div>
    </div>
  );
}

/** Разрешение на редактирование: запрос автору, ответ и копия для правок. */
function CollaborationBox({ cityId }: { cityId: string }) {
  const me = useRatingStore((s) => s.me);
  const meError = useRatingStore((s) => s.meError);
  const name = useRatingStore((s) => s.playerName);
  const { busy, error, info, run } = useAction();
  const [message, setMessage] = useState('');
  const [copyId, setCopyId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    void useRatingStore.getState().refreshMe();
    // уже есть копия этого города на устройстве — не создавать вторую
    void db.ratingMeta.where('key').startsWith('collab:').toArray().then(async (rows) => {
      for (const r of rows.reverse()) {
        const id = r.key.slice(7);
        if ((r.value as CollabMeta).cityId === cityId && (await db.projects.get(id))) { setCopyId(id); return; }
      }
    });
  }, [cityId]);

  const shareButton = <button className={btn} onClick={() => void run(() => shareCity(cityId))}>Поделиться ссылкой на город</button>;
  const mine = me?.cities.find((c) => c.cityId === cityId);
  const request = me?.outgoing.find((r) => r.cityId === cityId);

  return (
    <div className="space-y-2 border-t border-ink-700 pt-3">
      {mine && <p className="text-ink-200">Это ваш город. Так его видят другие игроки.</p>}
      {!me && <p className="text-[12px] text-ink-400">{meError ?? 'Проверяем ваши права…'}</p>}
      {me && !mine && (
        <>
          <p className="text-[12px] text-ink-400">🔒 Здесь можно только гулять. Менять город без согласия автора нельзя.</p>
          {copyId && <CityRatingCard projectId={copyId} onOpenProject={(id) => navigate(`/project/${id}`)} />}
          {copyId && <button className={btn} onClick={() => navigate(`/project/${copyId}`)}>Открыть мою копию</button>}
          {request?.status === 'approved' && !copyId && (
            <>
              <p className="text-[12px] text-emerald-300">Автор разрешил вам предлагать правки.</p>
              <button className={primaryBtn} disabled={busy} onClick={() => void run(async () => { navigate(`/project/${await createCollabCopy(cityId)}`); })}>
                {busy ? 'Копируем…' : '🛠 Создать копию и строить'}
              </button>
            </>
          )}
          {request?.status === 'pending' && <p className="text-[12px] text-amber-300">Запрос отправлен. Ждём ответа автора.</p>}
          {(request?.status === 'denied' || request?.status === 'revoked') && (
            <p className="text-[12px] text-red-300">{request.status === 'denied' ? 'Автор отказал в доступе.' : 'Автор отозвал разрешение.'} Повторить запрос можно через сутки.</p>
          )}
          {request?.status !== 'pending' && request?.status !== 'approved' && (
            <>
              {!me.name && <PlayerNameInput />}
              <textarea className={inputClass} rows={2} maxLength={300} value={message} placeholder="Сообщение автору: что хотите построить" onChange={(e) => setMessage(e.target.value)} />
              <button
                className={primaryBtn} disabled={busy || name.trim().length < 2}
                onClick={() => void run(async () => {
                  await callRating('requestAccess', { auth: getAuth(), playerName: name, cityId, message });
                  await useRatingStore.getState().refreshMe();
                  return 'Запрос отправлен автору';
                })}
              >
                ✋ Попросить разрешение на редактирование
              </button>
            </>
          )}
        </>
      )}
      {shareButton}
      <Messages error={error} info={info} />
    </div>
  );
}
