// Собирает сервер рейтинга в один файл для вставки в редактор Google Apps Script.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

export async function bundleServer() {
  const result = await build({
    entryPoints: [`${root}server/gas.ts`],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'UrbanistServer',
    target: 'es2019',
    charset: 'utf8',
    alias: { '@': `${root}src` },
    legalComments: 'none',
    absWorkingDir: root,
  });
  return [
    '// СГЕНЕРИРОВАННЫЙ ФАЙЛ — не редактировать. Исходники: server/, сборка: npm run build:server',
    '// Сервер общего рейтинга URBANIST для Google Таблиц. Инструкция: docs/RATING.md',
    result.outputFiles[0].text,
    'function doGet() { return UrbanistServer.doGet(); }',
    'function doPost(e) { return UrbanistServer.doPost(e); }',
    'function setup() { UrbanistServer.setup(); }',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(`${root}google-sheets-server`, { recursive: true });
  writeFileSync(`${root}google-sheets-server/Code.gs`, await bundleServer());
  console.log('google-sheets-server/Code.gs собран');
}
