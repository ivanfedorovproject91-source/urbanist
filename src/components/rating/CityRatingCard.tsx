/** Всё о моём городе в рейтинге: баллы, участие, приглашение посмотреть. Для копии чужого города — отправка правок. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { inputClass } from '@/components/Field';
import { ratingConfigured } from '@/modules/rating/config';
import { ratingMeta, type CollabMeta, type PublishedMeta } from '@/modules/rating/meta';
import { RatingError } from '@/modules/rating/api';
import { scoreCity, type CityScore } from '@/modules/rating/score';
import { collabChanges, createCollabCopy, localScore, publishCity, sendCollabChanges, unpublishCity } from '@/modules/rating/service';
import { shareCity } from '@/modules/rating/share';
import { countChanges } from '@/modules/rating/snapshot';
import { cityModel } from '@/modules/city/model';
import { useCityStore } from '@/stores/cityStore';
import { useProjectStore } from '@/stores/projectStore';
import { useRatingStore } from '@/stores/ratingStore';
import { ScoreDetails } from './ScoreDetails';
import { btn, Messages, num, PlayerNameInput, primaryBtn, RankBadge, useAction } from './ui';

interface Props {
  projectId: string;
  /** Проект открыт в редакторе: баллы считаются по модели и меняются по ходу строительства. */
  live?: boolean;
  /** Открыть другой проект (свежую копию для соавторства). */
  onOpenProject?: (id: string) => void;
}

export function CityRatingCard({ projectId, live = false, onOpenProject }: Props) {
  const [score, setScore] = useState<CityScore | null>(null);
  const [pub, setPub] = useState<PublishedMeta | null>(null);
  const [collab, setCollab] = useState<CollabMeta | null | undefined>(undefined);
  const [synthetic, setSynthetic] = useState(false);
  const revision = useCityStore((s) => s.committedRevision);
  const published = useRatingStore((s) => s.published);

  const reload = async () => {
    setPub(await ratingMeta.published(projectId));
    setCollab(await ratingMeta.collab(projectId));
    setSynthetic(await ratingMeta.isSynthetic(projectId));
  };
  useEffect(() => { void reload(); }, [projectId, published]);

  useEffect(() => {
    if (!live) { void localScore(projectId).then(setScore).catch(() => setScore(null)); return; }
    // расчёт откладывается, чтобы не мешать строительству
    const t = setTimeout(() => setScore(scoreCity(cityModel.list())), score ? 600 : 0);
    return () => clearTimeout(t);
  }, [projectId, live, revision]);

  if (collab === undefined || !score) return <p className="text-[12px] text-ink-400">Считаем баллы…</p>;
  if (collab) return <CollabCard projectId={projectId} meta={collab} live={live} reload={reload} onOpenProject={onOpenProject} />;

  return (
    <div className="space-y-3">
      <RankBadge score={score.score} />
      <ScoreDetails s={score} />
      {synthetic
        ? <p className="text-[12px] text-ink-400">Тестовые города в рейтинге не участвуют.</p>
        : <Participation projectId={projectId} pub={pub} live={live} reload={reload} />}
    </div>
  );
}

function Participation({ projectId, pub, live, reload }: { projectId: string; pub: PublishedMeta | null; live: boolean; reload: () => Promise<void> }) {
  const { busy, error, info, run } = useAction();
  const name = useRatingStore((s) => s.playerName);
  const issue = useRatingStore((s) => s.issues[projectId]);
  const [conflict, setConflict] = useState(false);

  if (!ratingConfigured()) return <p className="text-[12px] text-ink-400">Общий рейтинг ещё не подключён (инструкция: docs/RATING.md).</p>;

  const publish = (force = false) => run(async () => {
    if (live) await useProjectStore.getState().saveNow();
    try {
      const res = await publishCity(projectId, { force });
      setConflict(false);
      useRatingStore.getState().clearIssue(projectId);
      useRatingStore.getState().bump();
      await reload();
      void useRatingStore.getState().refreshMe();
      return `Город в рейтинге: ${res.place}-е место из ${res.total}`;
    } catch (e) {
      if (e instanceof RatingError && e.code === 'conflict') setConflict(true);
      throw e;
    }
  });

  const hasConflict = conflict || issue?.code === 'conflict';

  return (
    <div className="space-y-2 border-t border-ink-700 pt-3">
      {!pub && (
        <>
          <PlayerNameInput />
          <p className="text-[12px] text-ink-400">Другие игроки увидят название города, ваше имя и карту со всеми описаниями. Изменить ваш город без вашего согласия они не смогут.</p>
          <button className={`${primaryBtn} w-full`} disabled={busy || name.trim().length < 2} onClick={() => void publish()}>
            {busy ? 'Отправляем…' : '🏆 Участвовать в рейтинге'}
          </button>
        </>
      )}
      {pub && (
        <>
          <p className="text-[12px] text-emerald-300">✓ Город участвует в рейтинге</p>
          <label className="flex items-center gap-2 text-[12px] text-ink-300">
            <input
              type="checkbox" checked={pub.auto}
              onChange={(e) => void ratingMeta.setPublished(projectId, { ...pub, auto: e.target.checked }).then(reload)}
            />
            Обновлять автоматически
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy} onClick={() => void publish()}>{busy ? 'Отправляем…' : 'Обновить сейчас'}</button>
            <button className={btn} disabled={busy} onClick={() => void run(() => shareCity(pub.cityId))}>Поделиться</button>
            <Link className={btn} to={`/city/${pub.cityId}`}>Как видят другие</Link>
            <button
              className={`${btn} text-red-300`} disabled={busy}
              onClick={() => {
                if (!window.confirm('Убрать город из рейтинга? Запросы и правки соавторов будут удалены. Сам проект останется у вас.')) return;
                void run(async () => { await unpublishCity(pub.cityId, projectId); useRatingStore.getState().bump(); await reload(); void useRatingStore.getState().refreshMe(); });
              }}
            >
              Снять
            </button>
          </div>
        </>
      )}
      {hasConflict && (
        <div className="space-y-1 rounded border border-amber-700 bg-amber-950 p-2 text-[12px] text-amber-300">
          <p>В рейтинге лежит другая версия этого города, или он снят с рейтинга. Так бывает, если вы пользуетесь другим устройством. Опубликовать город с этого устройства?</p>
          <button className={btn} disabled={busy} onClick={() => void publish(true)}>Да, опубликовать</button>
        </div>
      )}
      {issue && issue.code !== 'conflict' && !error && <p className="text-[12px] text-amber-300">Автообновление не прошло: {issue.message}</p>}
      <Messages error={conflict ? null : error} info={info} />
    </div>
  );
}

function CollabCard({ projectId, meta, live, reload, onOpenProject }: { projectId: string; meta: CollabMeta; live: boolean; reload: () => Promise<void>; onOpenProject?: (id: string) => void }) {
  const { busy, error, info, run } = useAction();
  const name = useRatingStore((s) => s.playerName);
  const me = useRatingStore((s) => s.me);
  const [note, setNote] = useState('');
  const sent = me?.myProposals.find((p) => p.proposalId === meta.sentProposalId);

  useEffect(() => { void useRatingStore.getState().refreshMe(); }, []);

  return (
    <div className="space-y-2">
      <p className="text-ink-100">🤝 Копия города «{meta.cityName}», автор — {meta.ownerName}</p>
      <p className="text-[12px] text-ink-400">Вы меняете свою копию. В город автора попадёт только то, что он сам посмотрит и примет.</p>
      {sent?.status === 'pending' && <p className="text-[12px] text-amber-300">Правки отправлены и ждут решения автора. Новая отправка заменит предыдущую.</p>}
      {sent?.status === 'rejected' && <p className="text-[12px] text-red-300">Автор отклонил последние правки.</p>}
      {sent?.status === 'accepted' ? (
        <>
          <p className="text-[12px] text-emerald-300">Автор принял ваши правки. Чтобы продолжить, возьмите свежую копию.</p>
          <button className={primaryBtn} disabled={busy} onClick={() => void run(async () => { const id = await createCollabCopy(meta.cityId); onOpenProject?.(id); })}>
            Взять свежую копию
          </button>
        </>
      ) : (
        <>
          {!me?.name && <PlayerNameInput />}
          <input className={inputClass} value={note} maxLength={300} placeholder="Комментарий для автора: что вы сделали" onChange={(e) => setNote(e.target.value)} />
          <button
            className={`${primaryBtn} w-full`} disabled={busy || name.trim().length < 2}
            onClick={() => void run(async () => {
              if (live) await useProjectStore.getState().saveNow();
              const c = countChanges(await collabChanges(projectId));
              if (c.added + c.changed + c.removed > 0 && !window.confirm(`Отправить автору: добавлено ${num(c.added)}, изменено ${num(c.changed)}, удалено ${num(c.removed)}?`)) return;
              await sendCollabChanges(projectId, note);
              await reload();
              await useRatingStore.getState().refreshMe();
              return 'Правки отправлены автору';
            })}
          >
            {busy ? 'Отправляем…' : 'Отправить правки автору'}
          </button>
        </>
      )}
      <Link className="block text-[12px] text-accent" to={`/city/${meta.cityId}`}>Посмотреть город автора</Link>
      <Messages error={error} info={info} />
    </div>
  );
}
