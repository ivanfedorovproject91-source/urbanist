/** Мой профиль в рейтинге: имя, мои города с других устройств, объединение учётных записей. */
import { useState } from 'react';
import { inputClass } from '@/components/Field';
import { callRating } from '@/modules/rating/api';
import { getAuth } from '@/modules/rating/identity';
import { downloadMyCity, unpublishCity } from '@/modules/rating/service';
import { useRatingStore } from '@/stores/ratingStore';
import { btn, Messages, num, PlayerNameInput, primaryBtn, useAction } from './ui';

export function Profile({ localIds, onChanged }: { localIds: Set<string>; onChanged: () => void }) {
  const me = useRatingStore((s) => s.me);
  const meError = useRatingStore((s) => s.meError);
  const name = useRatingStore((s) => s.playerName);
  const { busy, error, info, run } = useAction();
  const [code, setCode] = useState('');
  const [myCode, setMyCode] = useState<string | null>(null);
  const remote = (me?.cities ?? []).filter((c) => !localIds.has(c.projectId));
  const hidden = (me?.cities ?? []).filter((c) => c.hidden);

  const after = async () => { await useRatingStore.getState().refreshMe(); useRatingStore.getState().bump(); onChanged(); };

  return (
    <>
      {me?.premium && (
        <div className="mt-2 flex items-start gap-3 rounded-lg border border-yellow-500/50 bg-gradient-to-r from-yellow-500/20 via-amber-500/10 to-transparent p-3" role="status">
          <span aria-hidden className="mt-0.5 text-2xl leading-none text-yellow-300">★</span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-wide text-yellow-300">ПРЕМИУМ{me.premiumUntil ? ` · до ${new Date(me.premiumUntil).toLocaleDateString('ru-RU')}` : ''}</div>
            {me.premiumText && <p className="mt-0.5 text-[13px] text-ink-200">{me.premiumText}</p>}
          </div>
        </div>
      )}
      {meError && <p className="mt-2 text-[12px] text-amber-300">Рейтинг: {meError}</p>}
      {hidden.map((c) => <p key={c.cityId} className="mt-2 text-[12px] text-amber-300">Город «{c.cityName}» скрыт из рейтинга модератором.</p>)}
      {remote.length > 0 && (
        <div className="mt-3 space-y-2 rounded border border-ink-700 p-3">
          <h3 className="text-ink-200">Мои города в рейтинге, которых нет на этом устройстве</h3>
          {remote.map((c) => (
            <div key={c.cityId} className="flex flex-wrap items-center justify-between gap-2">
              <span>«{c.cityName}» · {num(c.score)} баллов</span>
              <span className="flex gap-2">
                <button className={btn} disabled={busy} onClick={() => void run(async () => { await downloadMyCity(c); await after(); return 'Город загружен на это устройство'; })}>Загрузить сюда</button>
                <button className={`${btn} text-red-300`} disabled={busy} onClick={() => { if (window.confirm(`Убрать «${c.cityName}» из рейтинга?`)) void run(async () => { await unpublishCity(c.cityId, null); await after(); }); }}>Снять</button>
              </span>
            </div>
          ))}
        </div>
      )}
      <details className="mt-3 rounded border border-ink-700 p-3">
        <summary className="cursor-pointer text-ink-300">Профиль игрока{name ? `: ${name}` : ''}</summary>
        <div className="mt-3 space-y-3">
          <PlayerNameInput />
          <button className={btn} disabled={busy || name.trim().length < 2} onClick={() => void run(async () => { await callRating('setName', { auth: getAuth(), playerName: name }); await after(); return 'Имя сохранено'; })}>Сохранить имя</button>
          <div className="space-y-2 border-t border-ink-700 pt-3">
            <h3 className="text-ink-200">Один профиль на сайте, в Telegram и ВК</h3>
            <p className="text-[12px] text-ink-400">На основном устройстве получите код и введите его на втором. Второе перейдёт в тот же профиль вместе со своими городами. Код действует 10 минут.</p>
            <button className={btn} disabled={busy || name.trim().length < 2} onClick={() => void run(async () => { const r = await callRating<{ code: string }>('linkCreate', { auth: getAuth(), playerName: name }); setMyCode(r.code); })}>Получить код</button>
            {myCode && <p className="select-text font-mono text-lg tracking-widest text-ink-100">{myCode}</p>}
            <p className="text-[12px] text-amber-300">Никому не сообщайте код и не вводите чужой: тот, кто выдал код, получит управление вашими городами.</p>
            <div className="flex gap-2">
              <input className={inputClass} value={code} maxLength={14} placeholder="Код с другого вашего устройства" onChange={(e) => setCode(e.target.value)} />
              <button
                className={primaryBtn} disabled={busy || code.trim().length < 10}
                onClick={() => { if (window.confirm('Это ваш собственный код? Это устройство и его города перейдут в тот профиль. Отменить это будет нельзя.')) void run(async () => { const r = await callRating<{ name: string }>('linkUse', { auth: getAuth(), code }); setCode(''); useRatingStore.getState().setPlayerName(r.name); await after(); return `Готово. Теперь вы в профиле «${r.name}».`; }); }}
              >
                Ввести
              </button>
            </div>
          </div>
        </div>
      </details>
      <Messages error={error} info={info} />
    </>
  );
}
