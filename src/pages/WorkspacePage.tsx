import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DrawingBar } from '@/components/DrawingBar';
import { LeftPanel } from '@/components/LeftPanel';
import { PerfOverlay } from '@/components/PerfOverlay';
import { MapView } from '@/components/MapView';
import { RightPanel } from '@/components/RightPanel';
import { ScaleBar } from '@/components/ScaleBar';
import { StatusBar } from '@/components/StatusBar';
import { TimelineBar } from '@/components/TimelineBar';
import { TopBar } from '@/components/TopBar';
import { View3DControls } from '@/components/View3DControls';
import { PlayToggle } from '@/components/play/PlayToggle';
import { usePlayStore } from '@/stores/playStore';
import { voxelSession } from '@/modules/voxel/session';
import { useT } from '@/i18n/ru';
import { handleShortcut } from '@/modules/city/actions';
import { getPlatform, usesSystemBack } from '@/modules/telegram';
import { useBackButton } from '@/modules/telegram/useBackButton';
import { useEditorStore } from '@/stores/editorStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useProjectStore } from '@/stores/projectStore';

export function WorkspacePage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const loadState = useProjectStore((s) => s.loadState);
  const loadError = useProjectStore((s) => s.loadError);
  const leftOpen = useEditorStore((s) => s.leftOpen);
  const rightOpen = useEditorStore((s) => s.rightOpen);
  const mode = useEditorStore((s) => s.mode);
  const playing = usePlayStore((s) => s.active);
  const navigate = useNavigate();
  const status = useProjectStore((s) => s.status);
  const platform = getPlatform();

  // Telegram: системная кнопка «Назад» возвращает к списку проектов после записи изменений.
  useBackButton(
    usesSystemBack()
      ? () => { void useProjectStore.getState().close().then(() => navigate('/')); }
      : null,
  );

  // Telegram: подтверждение закрытия окна, пока есть незаписанные изменения.
  useEffect(() => { platform.setClosingConfirmation(status !== 'saved'); }, [status, platform]);
  useEffect(() => () => getPlatform().setClosingConfirmation(false), []);

  // Пользовательская библиотека шаблонов (общая для всех проектов).
  useEffect(() => { void useLibraryStore.getState().load(); }, []);

  // Загрузка и закрытие проекта (закрытие дожидается записи несохранённых изменений).
  useEffect(() => {
    if (!id) return;
    void useProjectStore.getState().open(id);
    void voxelSession.open(id);
    return () => { usePlayStore.getState().exit(); void useProjectStore.getState().close(); void voxelSession.close(); };
  }, [id]);

  // Восстановление вида из проекта и сохранение изменений вида.
  useEffect(() => {
    if (loadState !== 'ready') return;
    const view = useProjectStore.getState().project!.view;
    const editor = useEditorStore.getState();
    editor.setCamera({ center: view.center, zoom: view.zoom });
    editor.setShowGrid(view.showGrid);
    editor.setGreenGround(view.greenGround);
    useEditorStore.setState({ mode: view.mode, azimuth: view.azimuth, tilt: view.tilt });
    const compact = window.matchMedia('(max-width: 767px)').matches;
    editor.setPanels(!compact, !compact);
    return useEditorStore.subscribe((s, prev) => {
      if (s.camera !== prev.camera || s.showGrid !== prev.showGrid || s.greenGround !== prev.greenGround || s.mode !== prev.mode || s.azimuth !== prev.azimuth || s.tilt !== prev.tilt) {
        useProjectStore.getState().setView({
          center: s.camera.center, zoom: s.camera.zoom, showGrid: s.showGrid, greenGround: s.greenGround, mode: s.mode, azimuth: s.azimuth, tilt: s.tilt,
        });
      }
    });
  }, [loadState, id]);

  // Кубический режим: выход из него возвращает панели; при переключении в 2D он выключается.
  useEffect(() => {
    if (!playing) return;
    if (mode === '2d') { usePlayStore.getState().exit(); return; }
    return () => {
      const saved = usePlayStore.getState().panels;
      if (saved) useEditorStore.getState().setPanels(saved.left, saved.right);
    };
  }, [playing, mode]);

  // Ctrl/Cmd+S.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void useProjectStore.getState().saveNow();
        return;
      }
      if (handleShortcut(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loadState === 'error') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-ink-900 p-6 text-center">
        <p className="text-red-400">{t.workspace.loadFailed}</p>
        <p className="max-w-md text-ink-400">{loadError}</p>
        <Link to="/" className="rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700">{t.workspace.backToProjects}</Link>
      </div>
    );
  }
  if (loadState !== 'ready') {
    return <div className="flex h-full items-center justify-center bg-ink-900 text-ink-400">{t.workspace.loading}</div>;
  }

  return (
    <div className="flex h-full flex-col bg-ink-950">
      {!playing && <TopBar />}
      <div className="relative flex min-h-0 flex-1">
        {leftOpen && <div className="absolute inset-y-0 left-0 z-20 md:static"><LeftPanel /></div>}
        <main className="relative min-w-0 flex-1">
          <MapView />
          {!playing && (mode === '2d' ? <ScaleBar /> : <View3DControls />)}
          {!playing && <DrawingBar />}
          {!playing && <TimelineBar />}
          {!playing && <PlayToggle />}
          {new URLSearchParams(window.location.search).get('perf') === '1' && <PerfOverlay />}
        </main>
        {rightOpen && <div className="absolute inset-y-0 right-0 z-20 md:static"><RightPanel /></div>}
      </div>
      {!playing && <StatusBar />}
    </div>
  );
}
