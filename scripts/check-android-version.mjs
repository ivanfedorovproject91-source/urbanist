// Защита от публикации с неизменным versionCode. Сравнивает android/version.properties с базовой веткой (по умолчанию origin/main).
// Использование: node scripts/check-android-version.mjs [базовая_ссылка_git]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const parse = (text) => Object.fromEntries(text.split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('=')).map(([k, ...v]) => [k.trim(), v.join('=').trim()]));
const cur = parse(readFileSync('android/version.properties', 'utf8'));
const code = Number(cur.VERSION_CODE);
if (!Number.isInteger(code) || code < 1) { console.error('VERSION_CODE должен быть целым числом ≥ 1'); process.exit(1); }
if (!/^\d+\.\d+\.\d+$/.test(cur.VERSION_NAME ?? '')) { console.error('VERSION_NAME должен иметь вид X.Y.Z'); process.exit(1); }

const base = process.argv[2] ?? 'origin/main';
let prev = null;
try {
  prev = parse(execFileSync('git', ['show', `${base}:android/version.properties`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
} catch { console.log(`Версия в ${base} не найдена — первая публикация, проверка пропущена.`); }

if (prev) {
  const prevCode = Number(prev.VERSION_CODE);
  if (cur.VERSION_NAME !== prev.VERSION_NAME && code <= prevCode) {
    console.error(`VERSION_NAME изменён (${prev.VERSION_NAME} → ${cur.VERSION_NAME}), но VERSION_CODE не увеличен (${prevCode} → ${code}).`);
    process.exit(1);
  }
  if (code < prevCode) { console.error(`VERSION_CODE уменьшился (${prevCode} → ${code}).`); process.exit(1); }
}
console.log(`Версия Android: ${cur.VERSION_NAME} (${code}) — ок.`);
