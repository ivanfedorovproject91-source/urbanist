import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { HomePage } from '@/pages/HomePage';
import { WorkspacePage } from '@/pages/WorkspacePage';
import { CityVisitPage } from '@/pages/CityVisitPage';
import { useRatingStore } from '@/stores/ratingStore';
import { getPlatform } from '@/modules/telegram';
import { DevTelegramBar } from '@/modules/telegram/DevTelegramBar';
import { CloudDialog } from '@/components/CloudDialog';
import { useCloudStore } from '@/stores/cloudStore';
import { useEditorStore } from '@/stores/editorStore';

// BASE_URL задаётся переменной VITE_BASE при сборке (например, /urbanist/ для GitHub Pages).
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

let deepLinkHandled = false;

/** Ссылка «погулять по городу» из Telegram (startapp=city_<id>) или ВК (#city=<id>). */
function DeepLink() {
  const navigate = useNavigate();
  useEffect(() => {
    if (deepLinkHandled) return;
    deepLinkHandled = true;
    const m = /^city_([A-Za-z0-9-]{1,64})$/.exec(getPlatform().getStartParam() ?? '');
    if (m) navigate(`/city/${m[1]}`);
  }, [navigate]);
  return null;
}

export function App() {
  // Общий рейтинг: автоматическое обновление опубликованных городов.
  useEffect(() => { useRatingStore.getState().init(); }, []);
  // Облако: восстановление сессии, автоматический вход в Telegram, автосинхронизация (если облако настроено).
  useEffect(() => { void useCloudStore.getState().init(); }, []);
  const cloudOpen = useEditorStore((s) => s.cloudOpen);
  const setCloudOpen = useEditorStore((s) => s.setCloudOpen);
  const routes = (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/project/:id" element={<WorkspacePage />} />
      <Route path="/city/:cityId" element={<CityVisitPage />} />
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
  return (
    <BrowserRouter basename={basename}>
      <DeepLink />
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
