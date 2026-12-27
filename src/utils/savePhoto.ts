import { callRating } from '@/modules/rating/api';
import { getAuth } from '@/modules/rating/identity';
import { isAndroidApp } from '@/platform/detect';

/** Сохраняет снимок тем способом, который доступен на платформе. Возвращает подсказку пользователю. */
export async function savePhoto(canvas: HTMLCanvasElement): Promise<string> {
  const name = `urbanist-${Date.now()}.jpg`;
  const url = canvas.toDataURL('image/jpeg', 0.92);
  const auth = getAuth();
  if (auth.type === 'telegram') {
    await callRating('photo', { auth, image: url });
    return 'Фото отправлено в чат с ботом';
  }
  if (isAndroidApp()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const file = await Filesystem.writeFile({ path: `exports/${name}`, data: url.split(',')[1]!, directory: Directory.Cache, recursive: true });
    await Share.share({ files: [file.uri] });
    return 'Готово';
  }
  const blob = await (await fetch(url).catch(() => null))?.blob() ?? await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), 'image/jpeg', 0.92));
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return 'Готово';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'Фото скачано';
}
