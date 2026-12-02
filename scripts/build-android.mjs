// Production-сборка веба для Android-оболочки: корень «/» (внутри приложения нет подпути GitHub Pages) + синхронизация Capacitor.
import { spawnSync } from 'node:child_process';

const env = { ...process.env, VITE_BASE: '/' };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run('npm', ['run', 'build']);
run('npx', ['cap', 'sync', 'android']);
