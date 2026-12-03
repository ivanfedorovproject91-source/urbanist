'use strict';
/**
 * Автообновление. Каждая новая сборка из основной ветки публикуется в релиз «windows-latest» (см.
 * .github/workflows/windows-build.yml). Программа сверяется с ним при запуске и раз в несколько часов, скачивает
 * новую версию в фоне и устанавливает её при закрытии (или сразу, если игрок согласится перезапустить).
 * Адрес источника обновлений записывает electron-builder из desktop/electron-builder.yml.
 */
const CHECK_FIRST_MS = 15_000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

/**
 * @param {{
 *   app: import('electron').App,
 *   dialog: import('electron').Dialog,
 *   getWindow: () => import('electron').BrowserWindow | null,
 *   hasUnsaved: () => boolean,
 *   beforeInstall: () => void,
 * }} deps
 */
function createUpdater({ app, dialog, getWindow, hasUnsaved, beforeInstall }) {
  // Обновляется только установленная программа: из исходников (npm start) источника обновлений нет.
  const enabled = app.isPackaged;
  let autoUpdater = null;
  let manual = false;
  let downloadedVersion = null;

  const box = (options) => {
    const win = getWindow();
    return win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options);
  };

  async function offerRestart(version) {
    const { response } = await box({
      type: 'info',
      title: 'Urbanist — обновление',
      message: `Готова новая версия Urbanist ${version}`,
      detail: 'Перезапустить программу сейчас, чтобы установить её? Города сохраняются автоматически. Если выбрать «Позже», обновление установится при закрытии программы.',
      buttons: ['Перезапустить и обновить', 'Позже'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) install();
  }

  function install() {
    beforeInstall();
    // Тихая установка поверх существующей и повторный запуск программы.
    autoUpdater.quitAndInstall(true, true);
  }

  function init() {
    if (!enabled || autoUpdater) return;
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.logger = console;

    autoUpdater.on('update-downloaded', (info) => {
      downloadedVersion = info.version;
      // Не прерываем игрока посреди работы: при несохранённых изменениях обновление ждёт закрытия программы.
      if (manual || !hasUnsaved()) void offerRestart(info.version);
      manual = false;
    });
    autoUpdater.on('update-not-available', () => {
      if (manual) void box({ type: 'info', title: 'Urbanist', message: 'Установлена последняя версия.', buttons: ['OK'] });
      manual = false;
    });
    autoUpdater.on('error', (err) => {
      console.error('[updater]', err && err.message ? err.message : err);
      if (manual) void box({ type: 'warning', title: 'Urbanist', message: 'Не удалось проверить обновления.', detail: 'Проверьте подключение к интернету и попробуйте ещё раз.', buttons: ['OK'] });
      manual = false;
    });
  }

  function check() {
    if (!autoUpdater) return;
    autoUpdater.checkForUpdates().catch((e) => console.error('[updater]', e && e.message ? e.message : e));
  }

  return {
    enabled,
    /** Фоновые проверки: через 15 секунд после запуска и затем раз в 4 часа. */
    start() {
      if (!enabled) return;
      init();
      setTimeout(check, CHECK_FIRST_MS).unref();
      setInterval(check, CHECK_EVERY_MS).unref();
    },
    /** Пункт меню «Проверить обновления». */
    checkNow() {
      if (!enabled) {
        void box({ type: 'info', title: 'Urbanist', message: 'Обновления работают только в установленной программе.', buttons: ['OK'] });
        return;
      }
      init();
      if (downloadedVersion) { void offerRestart(downloadedVersion); return; }
      manual = true;
      check();
    },
  };
}

module.exports = { createUpdater };
