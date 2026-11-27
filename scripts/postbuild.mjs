// GitHub Pages не умеет SPA-перенаправления: копия index.html как 404.html
// позволяет открывать прямые ссылки вида /project/<id>.
import { copyFileSync, existsSync } from 'node:fs';

if (existsSync('dist/index.html')) {
  copyFileSync('dist/index.html', 'dist/404.html');
  console.log('postbuild: dist/404.html создан');
}
