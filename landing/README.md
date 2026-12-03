# Urbanist — презентационная страница

Эта папка содержит отдельный статический лендинг. Основное приложение не изменяется.

## Публикация через Cloudflare Pages

1. Открой https://dash.cloudflare.com/ и войди или создай аккаунт.
2. Перейди в **Workers & Pages → Create application → Pages → Connect to Git**.
3. Подключи GitHub и выбери репозиторий `ivanfedorovproject91-source/urbanist`.
4. Укажи:
   - **Production branch:** `landing-page`
   - **Root directory:** `landing`
   - **Framework preset:** `None`
   - **Build command:** оставить пустым
   - **Build output directory:** `.`
5. Нажми **Save and Deploy**.

Cloudflare выдаст временный адрес вида `имя-проекта.pages.dev`.

## Подключение домена

После регистрации домена в Cloudflare Pages открой проект → **Custom domains** → **Set up a custom domain** и добавь `urbanist.ru`. Следуй инструкциям Cloudflare по DNS/NS. Не меняй DNS-записи наугад и не отключай текущий GitHub Pages.

Для браузерной версии позже можно подключить `app.urbanist.ru` непосредственно в настройках GitHub Pages исходного приложения. Перед этим нужно убедиться, что домен зарегистрирован и DNS настроен.

## Кнопки

- Windows: GitHub Release `windows-latest` (ссылка на постоянный установщик).
- Браузер: текущий GitHub Pages проекта.
- Telegram: официальный бот проекта.
- Android и VK: кнопки пока помечены как готовящиеся — добавим адреса после появления публичного APK и ссылки VK Mini App.

## Обновление лендинга

Изменения в папке `landing/` публикуются Cloudflare Pages после push в ветку `landing-page`. Основная ветка `main` и текущая публикация GitHub Pages не затрагиваются.
