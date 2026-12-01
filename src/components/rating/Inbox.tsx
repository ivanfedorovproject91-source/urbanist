/** Запросы на редактирование и присланные правки: мои решения как автора и ответы мне как соавтору. */
import { useNavigate } from 'react-router-dom';
import { callRating } from '@/modules/rating/api';
import { getAuth } from '@/modules/rating/identity';
import type { AccessRequest, ProposalInfo } from '@/modules/rating/protocol';
import { acceptProposal } from '@/modules/rating/service';
import { useRatingStore } from '@/stores/ratingStore';
import { btn, Messages, num, primaryBtn, useAction } from './ui';

const STATUS: Record<AccessRequest['status'], string> = {
  pending: 'ждёт ответа автора', approved: 'разрешено', denied: 'отказано', revoked: 'разрешение отозвано',
};

export function Inbox({ onChanged }: { onChanged: () => void }) {
  const me = useRatingStore((s) => s.me);
  const navigate = useNavigate();
  const { busy, error, info, run } = useAction();
  if (!me) return null;
  if (me.incoming.length + me.proposals.length + me.granted.length + me.outgoing.length === 0) return null;

  const after = async () => { await useRatingStore.getState().refreshMe(); useRatingStore.getState().bump(); onChanged(); };

  const decide = (r: AccessRequest, decision: 'approve' | 'deny' | 'revoke') =>
    void run(async () => { await callRating('resolveRequest', { auth: getAuth(), requestId: r.requestId, decision }); await after(); });

  const accept = (p: ProposalInfo) => {
    const city = me.cities.find((c) => c.cityId === p.cityId);
    if (!city) return;
    if (!window.confirm('Принять правки? Они появятся в вашем городе. Перед этим сохранится копия проекта «как было».')) return;
    void run(async () => {
      const r = await acceptProposal(p, city);
      await after();
      return `Принято изменений: ${num(r.applied)}${r.conflicts ? `. Пропущено ${num(r.conflicts)}: эти объекты вы меняли сами` : ''}${r.publishError ? `. Город в рейтинге обновится позже: ${r.publishError}` : ''}`;
    });
  };

  const card = 'space-y-2 rounded border border-ink-700 bg-ink-800 p-3';

  return (
    <section aria-label="Запросы и правки" className="mb-6 space-y-2">
      <h2 className="text-[11px] uppercase tracking-wide text-ink-400">Совместное строительство</h2>
      <Messages error={error} info={info} />
      {me.incoming.map((r) => (
        <div key={r.requestId} className={`${card} border-accent-dim`}>
          <p className="text-ink-100">✋ {r.fromName} просит разрешение редактировать «{r.cityName}»</p>
          {r.message && <p className="select-text text-[12px] text-ink-300">«{r.message}»</p>}
          <div className="flex gap-2">
            <button className={primaryBtn} disabled={busy} onClick={() => decide(r, 'approve')}>Разрешить</button>
            <button className={btn} disabled={busy} onClick={() => decide(r, 'deny')}>Отказать</button>
          </div>
        </div>
      ))}
      {me.proposals.map((p) => (
        <div key={p.proposalId} className={`${card} border-accent-dim`}>
          <p className="text-ink-100">📐 {p.fromName} прислал правки для «{p.cityName}»</p>
          <p className="text-[12px] text-ink-400">Добавлено {num(p.added)}, изменено {num(p.changed)}, удалено {num(p.removed)}</p>
          {p.note && <p className="select-text text-[12px] text-ink-300">«{p.note}»</p>}
          <div className="flex flex-wrap gap-2">
            <button className={btn} onClick={() => navigate(`/city/${p.cityId}?preview=${p.proposalId}`)}>Посмотреть</button>
            <button className={primaryBtn} disabled={busy} onClick={() => accept(p)}>Принять</button>
            <button
              className={`${btn} text-red-300`} disabled={busy}
              onClick={() => { if (window.confirm('Отклонить эти правки?')) void run(async () => { await callRating('resolveProposal', { auth: getAuth(), proposalId: p.proposalId, decision: 'reject' }); await after(); }); }}
            >
              Отклонить
            </button>
          </div>
        </div>
      ))}
      {me.granted.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer text-ink-300">Кому разрешено предлагать правки: {me.granted.length}</summary>
          {me.granted.map((r) => (
            <div key={r.requestId} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">{r.fromName} · «{r.cityName}»</span>
              <button className={`${btn} text-red-300`} disabled={busy} onClick={() => decide(r, 'revoke')}>Отозвать</button>
            </div>
          ))}
        </details>
      )}
      {me.outgoing.length > 0 && (
        <details className={card} open={me.outgoing.some((r) => r.status === 'approved')}>
          <summary className="cursor-pointer text-ink-300">Мои запросы к чужим городам: {me.outgoing.length}</summary>
          {me.outgoing.map((r) => (
            <div key={r.requestId} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">«{r.cityName}» ({r.ownerName}) — {STATUS[r.status]}</span>
              <button className={btn} onClick={() => navigate(`/city/${r.cityId}`)}>Открыть</button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
