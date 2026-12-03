'use strict';
/**
 * Ссылки urbanist://… приходят из браузера как аргумент командной строки (первый запуск или второй экземпляр).
 * Принимаем только вход по ссылке из письма (urbanist://auth…) и ничего другого: всё остальное игнорируется.
 */
const SCHEME = 'urbanist';

/** Первая допустимая ссылка входа среди аргументов командной строки или null. */
function findAuthLink(argv) {
  for (const arg of argv) {
    if (typeof arg !== 'string' || arg.length > 8192) continue;
    let url;
    try { url = new URL(arg); } catch { continue; }
    if (url.protocol === `${SCHEME}:` && url.hostname === 'auth') return arg;
  }
  return null;
}

module.exports = { SCHEME, findAuthLink };
