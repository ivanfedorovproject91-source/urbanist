// Сборка приложения для Windows: production-веб с корнем «/» копируется в desktop/web.
// С ключом --installer дополнительно собирается установщик (нужен Windows; на сервере это делает windows-build.yml).
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, rmSync } from 'node:fs';

const env = { ...process.env, VITE_BASE: '/' };
const run = (cmd, args, extra = {}) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32', ...extra });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

run('npm', ['run', 'build']);
if (!existsSync('dist/index.html')) {
  console.error('build-desktop: после сборки нет dist/index.html');
  process.exit(1);
}
rmSync('desktop/web', { recursive: true, force: true });
cpSync('dist', 'desktop/web', { recursive: true });
console.log('build-desktop: веб-сборка скопирована в desktop/web');

if (process.argv.includes('--installer')) {
  run('npm', ['ci'], { cwd: 'desktop' });
  run('npm', ['run', 'dist'], { cwd: 'desktop' });
  console.log('build-desktop: установщик лежит в desktop/dist');
}
