import { Link } from 'react-router-dom';
import { useT } from '@/i18n/ru';
import { getPlatform } from '@/modules/telegram';
import { redo, undo } from '@/modules/city/actions';
import { useCityStore } from '@/stores/cityStore';
import { useCloudStore, type SyncState } from '@/stores/cloudStore';
import { useEditorStore } from '@/stores/editorStore';
import { useProjectStore, type SaveStatus } from '@/stores/projectStore';

const STATUS_COLOR: Record<SaveStatus, string> = {
  saved: 'text-emerald-400',
  saving: 'text-ink-300',
  pending: 'text-amber-400',
  error: 'text-red-400',
};

const SYNC_COLOR: Record<SyncState, string> = {
  off: 'text-ink-400', idle: 'text-emerald-400', syncing: 'text-ink-300', pending: 'text-amber-400', offline: 'text-amber-400', error: 'text-red-400',
};

const btn = 'rounded border border-ink-600 px-2.5 py-1 hover:bg-ink-700';

export function TopBar() {
  const t = useT();
  const project = useProjectStore((s) => s.project);
  const status = useProjectStore((s) => s.status);
  const saveError = useProjectStore((s) => s.saveError);
  const renameProject = useProjectStore((s) => s.renameProject);
  const saveNow = useProjectStore((s) => s.saveNow);
  const { leftOpen, rightOpen, toggleLeft, toggleRight, recenter, mode, setMode } = useEditorStore();
  const { canUndo, canRedo, undoLabel, redoLabel } = useCityStore();
  const cloudConfigured = useCloudStore((s) => s.configured);
  const cloudAuth = useCloudStore((s) => s.auth);
  const sync = useCloudStore((s) => s.sync);
  const setCloudOpen = useEditorStore((s) => s.setCloudOpen);
  const inTelegram = getPlatform().isTelegram; // в Telegram возврат — системная кнопка «Назад»

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b border-ink-700 bg-ink-900 px-3 sm:gap-3">
      {!inTelegram && <Link to="/" className="shrink-0 text-ink-300 hover:text-ink-100">{t.workspace.projects}</Link>}
      <input
        aria-label={t.workspace.projectName}
        value={project?.name ?? ''}
        onChange={(e) => renameProject(e.target.value)}
        className="hidden w-56 min-w-0 rounded border border-transparent bg-transparent px-1.5 py-1 font-medium text-ink-100 hover:border-ink-600 focus:border-accent focus:outline-none sm:block"
      />
      <span className="hidden truncate text-ink-400 md:inline">{project?.passport.name}</span>

      <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
        <span title={saveError ?? undefined} className={`hidden text-[12px] sm:inline ${STATUS_COLOR[status]}`}>{t.status[status]}</span>
        <button className={`${btn} disabled:cursor-not-allowed disabled:text-ink-500`} disabled={!canUndo} onClick={undo} title={undoLabel ? `${t.undo}: ${undoLabel} (Ctrl+Z)` : t.undo} aria-label={t.undo}>
          <span aria-hidden>↶</span><span className="ml-1 hidden lg:inline">{t.undo}</span>
        </button>
        <button className={`${btn} disabled:cursor-not-allowed disabled:text-ink-500`} disabled={!canRedo} onClick={redo} title={redoLabel ? `${t.redo}: ${redoLabel} (Ctrl+Y)` : t.redo} aria-label={t.redo}>
          <span aria-hidden>↷</span><span className="ml-1 hidden lg:inline">{t.redo}</span>
        </button>
        {cloudConfigured && cloudAuth === 'signedIn' && <span className={`hidden text-[12px] lg:inline ${SYNC_COLOR[sync]}`}>{t.sync[sync]}</span>}
        <button className={`${btn} hidden sm:inline`} onClick={() => setCloudOpen(true)}>{t.cloud.button}</button>
        <button className={`${btn} hidden sm:inline`} onClick={() => void saveNow()}>{t.workspace.save}</button>
        <button className={`${btn} hidden md:inline`} onClick={recenter}>{t.workspace.recenter}</button>
        <div className="flex overflow-hidden rounded border border-ink-600" role="group">
          <button title={t.workspace.mode2dHint} aria-pressed={mode === '2d'} onClick={() => setMode('2d')} className={`px-2.5 py-1 ${mode === '2d' ? 'bg-ink-700 text-ink-100' : 'text-ink-300 hover:bg-ink-800'}`}>{t.workspace.mode2d}</button>
          <button title={t.workspace.mode3dHint} aria-pressed={mode === '3d'} onClick={() => setMode('3d')} className={`px-2.5 py-1 ${mode === '3d' ? 'bg-ink-700 text-ink-100' : 'text-ink-300 hover:bg-ink-800'}`}>{t.workspace.mode3d}</button>
        </div>
        <button aria-label={t.workspace.toggleLeft} title={t.workspace.toggleLeft} className={`${btn} ${leftOpen ? 'bg-ink-700' : ''}`} onClick={toggleLeft}>
          <span className="sm:hidden">☰</span><span className="hidden sm:inline">{t.workspace.toggleLeft}</span>
        </button>
        <button aria-label={t.workspace.toggleRight} title={t.workspace.toggleRight} className={`${btn} ${rightOpen ? 'bg-ink-700' : ''}`} onClick={toggleRight}>
          <span className="sm:hidden">▤</span><span className="hidden sm:inline">{t.workspace.toggleRight}</span>
        </button>
      </div>
    </header>
  );
}
