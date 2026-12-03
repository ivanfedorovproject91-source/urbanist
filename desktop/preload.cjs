'use strict';
/**
 * Мост между страницей и оболочкой. Страница работает в песочнице без доступа к Node.js и видит только эти функции
 * как window.urbanistDesktop (тип описан в src/vite-env-extra.d.ts).
 */
const { contextBridge, ipcRenderer } = require('electron');

const listeners = new Set();
/** Ссылка входа могла прийти раньше, чем страница на неё подписалась (запуск по ссылке из письма): держим её до подписки. */
const pending = [];

ipcRenderer.on('auth-callback', (_event, url) => {
  if (typeof url !== 'string') return;
  if (listeners.size === 0) { pending.push(url); return; }
  for (const cb of listeners) cb(url);
});

contextBridge.exposeInMainWorld('urbanistDesktop', {
  isDesktop: true,
  platform: process.platform,
  version: ipcRenderer.sendSync('app:get-version'),
  setUnsavedChanges: (on) => { ipcRenderer.send('app:set-unsaved', on === true); },
  openExternal: (url) => { if (typeof url === 'string') ipcRenderer.send('app:open-external', url); },
  onAuthCallback: (cb) => {
    if (typeof cb !== 'function') return () => {};
    listeners.add(cb);
    for (const url of pending.splice(0)) cb(url);
    return () => { listeners.delete(cb); };
  },
});
