# Публикация сайта (HTTPS)

Telegram открывает Mini App только по HTTPS с валидным сертификатом, поэтому сайт публикуется на хостинге с HTTPS. Три готовых варианта; для Telegram удобнее всего постоянный адрес без изменений.

## Вариант 1. GitHub Pages (в репозитории уже есть workflow)

1. Загрузите проект в репозиторий GitHub (ветка `main`).
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. После пуша в `main` запустится `.github/workflows/deploy.yml`: установка, проверка типов, тесты, сборка, публикация. Адрес: `https://<пользователь>.github.io/<репозиторий>/`.
4. Базовый путь `/<репозиторий>/` подставляется автоматически (`VITE_BASE`). Для собственного домена или репозитория `<пользователь>.github.io` задайте переменную репозитория (Settings → Secrets and variables → Actions → Variables): `VITE_BASE` = `/`.
5. Прямые ссылки (`/project/...`) работают благодаря `404.html`, который создаёт `scripts/postbuild.mjs`.

## Вариант 2. Cloudflare Pages или Netlify

Подключите репозиторий. Build command: `npm run build`, output: `dist`, переменная `VITE_BASE=/` (или не задавайте). Файлы `public/_redirects` (SPA) и `public/_headers` (заголовки) подхватываются автоматически.

## Вариант 3. Vercel

Подключите репозиторий, Framework: Vite. `vercel.json` содержит SPA-перенаправление и заголовки.

## Заголовки безопасности

`frame-ancestors` разрешает встраивание только с доменов Telegram (Telegram Web открывает Mini App во фрейме). Не добавляйте `X-Frame-Options: DENY`. GitHub Pages не позволяет задавать заголовки — для Telegram Web и для Mini App на телефоне и в десктопном клиенте это не мешает, но при желании полной защиты используйте Cloudflare Pages/Netlify/Vercel.

## Проверка после публикации

- Адрес открывается в браузере, обновление страницы на `/project/<id>` не даёт 404-ошибки приложения.
- Адрес открывается в Telegram (см. `docs/TELEGRAM.md`).

> package-lock.json: после первого локального `npm install` закоммитьте полученный `package-lock.json` и замените `npm install` на `npm ci` в workflow.
