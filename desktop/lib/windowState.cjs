'use strict';
/** Запоминает размер, положение и «развёрнутость» окна между запусками. Если сохранённое окно оказалось вне экранов (сменили монитор), используются размеры по умолчанию. */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = { width: 1280, height: 800 };

function intersects(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** @param {string} dir папка данных приложения @param {{ bounds: {x:number,y:number,width:number,height:number} }[]} displays */
function loadWindowState(dir, displays) {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(dir, 'window-state.json'), 'utf8'));
    const ok = ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(s[k]));
    if (!ok || s.width < 640 || s.height < 480) return { ...DEFAULTS, maximized: s.maximized === true };
    const visible = displays.some((d) => intersects(s, d.bounds));
    if (!visible) return { ...DEFAULTS, maximized: s.maximized === true };
    return { x: s.x, y: s.y, width: s.width, height: s.height, maximized: s.maximized === true };
  } catch {
    return { ...DEFAULTS, maximized: false };
  }
}

function saveWindowState(dir, win) {
  try {
    const maximized = win.isMaximized();
    // В развёрнутом состоянии сохраняем обычные размеры, чтобы после «свернуть из полного» окно не оставалось огромным.
    const b = maximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(path.join(dir, 'window-state.json'), JSON.stringify({ ...b, maximized }));
  } catch { /* не критично */ }
}

module.exports = { loadWindowState, saveWindowState, DEFAULTS };
