'use strict';
/**
 * Раздача файлов веб-сборки по адресу app://urbanist/… (см. main.cjs). Вынесено отдельно, чтобы проверять тестами.
 * Приложение — одностраничное (маршруты вида /city/<id>), поэтому путь без расширения, которого нет на диске,
 * получает index.html. Запрос несуществующего файла с расширением (картинка, скрипт) — честная ошибка 404.
 */
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

const defaultIsFile = (p) => {
  try { return fs.statSync(p).isFile(); } catch { return false; }
};

/** Тип содержимого по расширению; неизвестное — безопасный двоичный тип. */
function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Путь к файлу на диске для адреса запроса или null (ответить 404).
 * @param {string} root абсолютная папка веб-сборки
 * @param {string} requestUrl адрес вида app://urbanist/city/abc
 * @param {(p: string) => boolean} [isFile] проверка существования файла (подменяется в тестах)
 */
function resolveAppFile(root, requestUrl, isFile = defaultIsFile) {
  const base = path.resolve(root);
  let pathname;
  try { pathname = decodeURIComponent(new URL(requestUrl).pathname); } catch { return null; }
  if (pathname.includes('\0')) return null;

  const rel = pathname.replace(/^[/\\]+/, '');
  const index = path.join(base, 'index.html');
  if (rel === '') return index;

  const candidate = path.resolve(base, rel);
  if (candidate !== base && !candidate.startsWith(base + path.sep)) return null; // выход за пределы папки сборки
  if (isFile(candidate)) return candidate;
  if (path.extname(rel) !== '') return null;
  return index;
}

module.exports = { resolveAppFile, mimeFor };
