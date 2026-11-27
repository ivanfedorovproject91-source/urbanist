import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { HomePage } from '@/pages/HomePage';
import { WorkspacePage } from '@/pages/WorkspacePage';
import { getPlatform } from '@/modules/telegram';
import { DevTelegramBar } from '@/modules/telegram/DevTelegramBar';
import { CloudDialog } from '@/components/CloudDialog';
import { useCloudStore } from '@/stores/cloudStore';
import { useEditorStore } from '@/stores/editorStore';

// BASE_URL задаётся переменной VITE_BASE при сборке (например, /urbanist/ для GitHub Pages).
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

export function App() {
  // Облако: восстановление сессии, автоматический вход в Telegram, автосинхронизация (если облако настроено).
  useEffect(() => { void useCloudStore.getState().init(); }, []);
  const cloudOpen = useEditorStore((s) => s.cloudOpen);
  const setCloudOpen = useEditorStore((s) => s.setCloudOpen);
  const routes = (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/project/:id" element={<WorkspacePage />} />
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
  return (
    <BrowserRouter basename={basename}>
      {getPlatform().kind === 'mock' ? (
        <div className="flex h-full flex-col">
          <DevTelegramBar />
          <div className="min-h-0 flex-1">{routes}</div>
        </div>
      ) : routes}
      {cloudOpen && <CloudDialog onClose={() => setCloudOpen(false)} />}
    </BrowserRouter>
  );
}
