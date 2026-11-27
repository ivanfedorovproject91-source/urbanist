const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';

/**
 * Скрипт Telegram подгружается только если приложение, похоже, открыто в Telegram:
 * в обычном браузере он не нужен и не должен задерживать запуск.
 * Загрузка выполняется до React Router, пока параметры запуска ещё в адресе (#tgWebAppData=...).
 */
export function looksLikeTelegram(): boolean {
  if (window.location.hash.includes('tgWebApp')) return true;
  try {
    if (sessionStorage.getItem('__telegram__initParams')) return true;
  } catch { /* sessionStorage может быть недоступен */ }
  return /Telegram/i.test(navigator.userAgent);
}

export function loadTelegramSdk(timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    if (window.Telegram?.WebApp) { resolve(); return; }
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => resolve(); // без SDK приложение работает как обычный сайт
    setTimeout(resolve, timeoutMs);
    document.head.appendChild(s);
  });
}
