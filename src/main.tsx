import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@/app/App';
import { getPlatform, initPlatform, isMockRequested } from '@/modules/telegram';
import { loadTelegramSdk, looksLikeTelegram } from '@/modules/telegram/loader';
import '@/styles/index.css';

async function bootstrap(): Promise<void> {
  if (!isMockRequested() && looksLikeTelegram()) await loadTelegramSdk();
  initPlatform();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  // Экран запуска Android скрывается, когда интерфейс уже на экране (нет белого/пустого кадра).
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__urbanistBooted = true; document.getElementById('boot-screen')?.remove(); getPlatform().onReady?.(); }));
}

void bootstrap();
