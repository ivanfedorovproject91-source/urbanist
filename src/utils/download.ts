import { isAndroidApp } from '@/platform/detect';

export type SaveMode = 'shared' | 'downloaded' | 'cancelled';

interface ShareNavigator {
  canShare?: (data: { files: File[] }) => boolean;
  share?: (data: { files: File[]; title?: string }) => Promise<void>;
}

/**
 * Сохраняет текст как файл. На сенсорных устройствах, где есть системное меню «Поделиться» (в том числе в окне
 * Telegram), открывается оно — обычная ссылка скачивания там часто не срабатывает. Иначе — обычное скачивание.
 */
export async function saveTextFile(fileName: string, text: string): Promise<SaveMode> {
  if (isAndroidApp()) {
    const { saveTextFileAndroid } = await import('@/platform/android/files');
    return saveTextFileAndroid(fileName, text);
  }
  const nav = navigator as Navigator & ShareNavigator;
  const file = new File([text], fileName, { type: 'application/json' });
  if (nav.canShare && nav.share && window.matchMedia('(pointer: coarse)').matches && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // иначе пробуем обычное скачивание
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
