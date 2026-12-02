import { CityRatingCard } from '@/components/rating/CityRatingCard';
import { Inbox } from '@/components/rating/Inbox';
import { Leaderboard } from '@/components/rating/Leaderboard';
import { Profile } from '@/components/rating/Profile';
import { ratingMeta } from '@/modules/rating/meta';
import { useRatingStore } from '@/stores/ratingStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CityForm } from '@/components/CityForm';
import { fmt, useT } from '@/i18n/ru';
import { createProject } from '@/modules/city/createProject';
import { projectRepository, type ProjectSummary } from '@/modules/save/projectRepository';
import { createSyntheticProject } from '@/modules/city/syntheticProject';
import { exportProjectToFile, importProjectText } from '@/modules/save/exchangeStorage';
import { useCloudStore } from '@/stores/cloudStore';
import { useEditorStore } from '@/stores/editorStore';
import type { PassportInput } from '@/modules/city/createProject';

export function HomePage() {
  const t = useT();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const dataVersion = useCloudStore((s) => s.dataVersion);
  const cloudConfigured = useCloudStore((s) => s.configured);
  const cloudAuth = useCloudStore((s) => s.auth);
  const setCloudOpen = useEditorStore((s) => s.setCloudOpen);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    try {
      setProjects(await projectRepository.list());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.home.storageError);
    }
  }, [t]);

  useEffect(() => { void reload(); }, [reload, dataVersion]);

  const [ratingOpen, setRatingOpen] = useState<string | null>(null);
  // Запросы соавторов проверяются, пока открыта главная страница.
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') void useRatingStore.getState().refreshMe(); };
    check();
    void useRatingStore.getState().syncPublished();
    const timer = setInterval(check, 90_000);
    return () => clearInterval(timer);
  }, []);

  const create = async (passport: PassportInput) => {
    try {
      const project = createProject(passport);
      await projectRepository.put(project);
      navigate(`/project/${project.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.home.storageError);
    }
  };

  const [building, setBuilding] = useState(false);
  const makeSynthetic = async (count: number) => {
    if (!window.confirm(fmt(t.home.syntheticConfirm, { n: count.toLocaleString('ru-RU') }))) return;
    setBuilding(true); setError(null); setInfo(null);
    try {
      const id = await createSyntheticProject(count);
      navigate(`/project/${id}?perf=1`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать тестовый город');
      setBuilding(false);
    }
  };

  const exportOne = async (p: ProjectSummary) => {
    setInfo(null);
    try { await exportProjectToFile(p.id); } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось экспортировать проект'); }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null); setInfo(null);
    try {
      const out = await importProjectText(await file.text());
      setInfo(`Импортировано: «${out.name}», объектов ${out.objects}${out.warnings.length ? `. ${out.warnings.join('; ')}` : ''}`);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось импортировать файл');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const remove = async (p: ProjectSummary) => {
    const inRating = await ratingMeta.published(p.id);
    const note = inRating ? '\n\nГород останется в общем рейтинге. Чтобы убрать его оттуда, сначала нажмите «Рейтинг» → «Снять».' : '';
    if (!window.confirm(fmt(t.home.confirmRemove, { name: p.name || p.cityName }) + note)) return;
    await projectRepository.remove(p.id);
    await ratingMeta.forget(p.id);
    await reload();
  };

  return (
    <div className="h-full overflow-y-auto bg-ink-900">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-xl font-semibold tracking-wide text-ink-100">{t.appName}</h1>
        <p className="mb-8 text-ink-400">{t.appSubtitle}</p>

        <Inbox onChanged={() => void reload()} />

        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[11px] uppercase tracking-wide text-ink-400">{t.home.title}</h2>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => fileRef.current?.click()} className="rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700">{t.cloud.import}</button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void importFile(e.target.files?.[0])} />
            <button onClick={() => setCloudOpen(true)} className="rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700">
              {t.cloud.button}{cloudConfigured && cloudAuth === 'signedIn' ? ' ✓' : ''}
            </button>
            {!creating && (
              <button onClick={() => setCreating(true)} className="rounded bg-accent-dim px-3 py-1.5 text-ink-100 hover:bg-accent">
                {t.home.newCity}
              </button>
            )}
          </div>
        </div>

        {creating && <div className="mb-4"><CityForm onSubmit={create} onCancel={() => setCreating(false)} /></div>}
        {error && <p className="mb-3 text-red-400">{error}</p>}
        {info && <p className="mb-3 text-emerald-300">{info}</p>}

        {projects && projects.length === 0 && !creating && <p className="text-ink-400">{t.home.empty}</p>}
        <ul className="divide-y divide-ink-700 rounded border border-ink-700">
          {(projects ?? []).map((p) => (
            <li key={p.id} className="bg-ink-800 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-ink-100">{p.name || p.cityName}</div>
                <div className="text-[12px] text-ink-400">
                  {p.cityName} · {t.home.updated}: {p.updatedAt ? new Date(p.updatedAt).toLocaleString('ru-RU') : '—'}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button onClick={() => navigate(`/project/${p.id}`)} className="rounded border border-ink-600 px-2.5 py-1 hover:bg-ink-700">{t.home.open}</button>
                <button onClick={() => setRatingOpen(ratingOpen === p.id ? null : p.id)} aria-expanded={ratingOpen === p.id} className="rounded border border-ink-600 px-2.5 py-1 hover:bg-ink-700">🏆<span className="sr-only">Рейтинг</span></button>
                <button onClick={() => void exportOne(p)} className="rounded border border-ink-600 px-2.5 py-1 hover:bg-ink-700">{t.cloud.exportShort}</button>
                <button onClick={() => void remove(p)} className="rounded border border-ink-600 px-2.5 py-1 text-red-300 hover:bg-ink-700">{t.home.remove}</button>
              </div>
              </div>
              {ratingOpen === p.id && (
                <div className="mt-3 border-t border-ink-700 pt-3">
                  <CityRatingCard projectId={p.id} onOpenProject={(id) => navigate(`/project/${id}`)} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12px] text-ink-400">{t.home.localNote}</p>

        <details className="mt-6 rounded border border-ink-700 p-3">
          <summary className="cursor-pointer text-ink-300">{t.home.perfTitle}</summary>
          <p className="mt-2 text-[12px] text-ink-400">{t.home.perfNote}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[5000, 20000, 50000].map((n) => (
              <button key={n} disabled={building} onClick={() => void makeSynthetic(n)} className="rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700 disabled:text-ink-500">
                {n.toLocaleString('ru-RU')}
              </button>
            ))}
          </div>
          {building && <p className="mt-2 text-[12px] text-ink-300">{t.home.perfBuilding}</p>}
        </details>

        <Profile localIds={new Set((projects ?? []).map((p) => p.id))} onChanged={() => void reload()} />
        <Leaderboard />

        <p className="mt-8 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-400">
          <a href={`${import.meta.env.BASE_URL}privacy.html`} className="inline-flex min-h-[44px] items-center underline">{t.legal.privacy}</a>
          <a href={`${import.meta.env.BASE_URL}terms.html`} className="inline-flex min-h-[44px] items-center underline">{t.legal.terms}</a>
        </p>
      </div>
    </div>
  );
}
