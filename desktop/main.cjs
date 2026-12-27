'use strict';
/**
 * Urbanist для Windows: оболочка Electron вокруг обычной веб-сборки конструктора.
 * Веб-сборка лежит в папке web/ (её создаёт scripts/build-desktop.mjs) и открывается по адресу app://urbanist/,
 * поэтому работает без интернета; рейтинг и облако ходят в сеть так же, как на сайте.
 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, screen, shell } = require('electron');

const { resolveAppFile, mimeFor } = require('./lib/appFiles.cjs');
const { SCHEME, findAuthLink } = require('./lib/deepLink.cjs');
const { loadWindowState, saveWindowState } = require('./lib/windowState.cjs');
const { createUpdater } = require('./lib/updater.cjs');

const APP_ORIGIN = 'app://urbanist';
const APP_ID = 'ru.urbanist.app';
const BACKGROUND = '#0f1115';

protocol.registerSchemesAsPrivileged([
  // standard + secure: нужны для localStorage, IndexedDB (Dexie), Web Crypto и воркеров, как у обычного сайта по https.
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

app.setAppUserModelId(APP_ID);

/** @type {BrowserWindow | null} */
let mainWindow = null;
let unsavedChanges = false;
let quitting = false;
/** Ссылка входа, пришедшая до готовности окна. */
let pendingAuthLink = findAuthLink(process.argv);

const webRoot = () => (app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, 'web'));

const updater = createUpdater({
  app,
  dialog,
  getWindow: () => mainWindow,
  hasUnsaved: () => unsavedChanges,
  beforeInstall: () => { quitting = true; },
});

// Только один экземпляр: вторая копия (в том числе запущенная ссылкой из письма) передаёт управление первой.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    deliverAuthLink(findAuthLink(argv));
  });
  start();
}

function deliverAuthLink(link) {
  if (!link) return;
  if (mainWindow && !mainWindow.webContents.isLoading()) mainWindow.webContents.send('auth-callback', link);
  else pendingAuthLink = link;
}

function isHttpUrl(value) {
  try { const u = new URL(value); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; }
}

function openExternal(url) {
  if (isHttpUrl(url)) void shell.openExternal(url);
}

/** Сообщения принимаются только от нашей страницы. */
function trusted(event) {
  const url = event.senderFrame && event.senderFrame.url;
  return typeof url === 'string' && url.startsWith(`${APP_ORIGIN}/`);
}

function registerIpc() {
  ipcMain.on('app:get-version', (event) => { event.returnValue = trusted(event) ? app.getVersion() : ''; });
  ipcMain.on('app:set-unsaved', (event, on) => { if (trusted(event)) unsavedChanges = on === true; });
  ipcMain.on('app:open-external', (event, url) => { if (trusted(event) && typeof url === 'string') openExternal(url); });
}

function registerAppProtocol() {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'urbanist') return new Response('Forbidden', { status: 403 });
    const file = resolveAppFile(webRoot(), request.url);
    if (!file) return new Response('Not found', { status: 404 });
    try {
      const body = await fs.promises.readFile(file);
      return new Response(body, { headers: { 'content-type': mimeFor(file) } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function hardenSession() {
  const allowed = new Set(['clipboard-sanitized-write', 'fullscreen', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => callback(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
}

function buildMenu() {
  const template = [
    { label: 'Вид', submenu: [{ label: 'Полный экран', role: 'togglefullscreen' }] },
    {
      label: 'Справка',
      submenu: [
        { label: 'Проверить обновления…', click: () => updater.checkNow() },
        { label: 'О программе', click: () => void dialog.showMessageBox(mainWindow ?? undefined, { type: 'info', title: 'Urbanist', message: `Urbanist ${app.getVersion()}`, detail: 'Конструктор городов', buttons: ['OK'] }) },
      ],
    },
  ];
  if (!app.isPackaged) template.push({ label: 'Разработка', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const state = loadWindowState(app.getPath('userData'), screen.getAllDisplays());
  const win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 800,
    minHeight: 560,
    show: false,
    backgroundColor: BACKGROUND,
    title: 'Urbanist',
    // В установленной программе значок берётся из самого Urbanist.exe; файл значка нужен только при запуске из исходников.
    ...(app.isPackaged ? {} : { icon: path.join(__dirname, 'build', 'icon.ico') }),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow = win;
  if (state.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());

  // Внешние ссылки открываются в браузере, а не внутри приложения.
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${APP_ORIGIN}/`)) return;
    event.preventDefault();
    openExternal(url);
  });
  win.webContents.on('did-finish-load', () => {
    if (pendingAuthLink) { win.webContents.send('auth-callback', pendingAuthLink); pendingAuthLink = null; }
  });

  // Кнопка мыши «Назад» работает как в браузере.
  win.on('app-command', (_event, command) => {
    const history = win.webContents.navigationHistory;
    if (command === 'browser-backward' && history.canGoBack()) history.goBack();
    else if (command === 'browser-forward' && history.canGoForward()) history.goForward();
  });

  win.on('close', (event) => {
    saveWindowState(app.getPath('userData'), win);
    if (quitting || !unsavedChanges) return;
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      title: 'Urbanist',
      message: 'Есть несохранённые изменения.',
      detail: 'Если закрыть программу сейчас, последние правки могут пропасть.',
      buttons: ['Закрыть', 'Отмена'],
      defaultId: 1,
      cancelId: 1,
    });
    if (choice === 1) event.preventDefault();
  });
  win.on('closed', () => { mainWindow = null; });

  void win.loadURL(`${APP_ORIGIN}/`);
}

function start() {
  // Ссылки urbanist://auth из письма открываются в этой программе (запись в реестре текущего пользователя).
  if (app.isPackaged) app.setAsDefaultProtocolClient(SCHEME);
  else if (process.defaultApp && process.argv.length >= 2) app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);

  app.whenReady().then(() => {
    registerAppProtocol();
    registerIpc();
    hardenSession();
    buildMenu();
    createWindow();
    updater.start();
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
}
