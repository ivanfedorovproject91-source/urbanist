import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Оболочка Android для URBANIST. Веб-часть общая с сайтом: Capacitor упаковывает собранную папку dist/
 * как встроенную (резервную) версию. applicationId менять после первой публикации нельзя.
 */
const config: CapacitorConfig = {
  appId: 'ru.urbanist.app',
  appName: 'URBANIST',
  webDir: 'dist',
  android: {
    // только HTTPS внутри оболочки; смешанное содержимое запрещено
    allowMixedContent: false,
    backgroundColor: '#101214',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false, // скрывается вручную, когда интерфейс готов (src/platform/android)
      backgroundColor: '#101214',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
    },
    // Android 15+ принудительно рисует интерфейс под системными панелями: отступы берутся из env(safe-area-inset-*)
    // (в стилях уже используются --app-inset-*). Иконки панелей светлые на тёмном фоне.
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
    StatusBar: { style: 'DARK', backgroundColor: '#16181b', overlaysWebView: false },
    Keyboard: { resize: 'native', resizeOnFullScreen: true },
  },
};

export default config;
