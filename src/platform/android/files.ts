/**
 * Сохранение файла проекта в Android. Файл пишется во временный каталог приложения (разрешения не нужны) и передаётся
 * системному меню «Поделиться»: оттуда его можно сохранить в «Файлы», на диск или отправить в другое приложение.
 * Импорт идёт через обычный <input type="file">: Capacitor открывает системный выбор файлов.
 */
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { SaveMode } from '@/utils/download';

export class AndroidSaveError extends Error {}

function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120) || 'city.json';
}

export async function saveTextFileAndroid(fileName: string, text: string): Promise<SaveMode> {
  const name = safeName(fileName);
  let uri: string;
  try {
    const written = await Filesystem.writeFile({ path: `exports/${name}`, data: text, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true });
    uri = written.uri;
  } catch (e) {
    throw new AndroidSaveError(`Не удалось подготовить файл проекта: ${e instanceof Error ? e.message : String(e)}`);
  }
  try {
    await Share.share({ title: name, dialogTitle: 'Сохранить или отправить город', files: [uri] });
    return 'shared';
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/cancel/i.test(msg)) return 'cancelled';
    throw new AndroidSaveError(`Не удалось открыть меню «Поделиться»: ${msg}`);
  }
}

/** Делиться текстовой ссылкой через системное меню. */
export async function shareLinkAndroid(link: string): Promise<boolean> {
  try { await Share.share({ url: link, dialogTitle: 'Поделиться' }); return true; } catch { return false; }
}

/** Удаляет временные файлы экспорта (вызывается при запуске). */
export async function cleanupExports(): Promise<void> {
  try { await Filesystem.rmdir({ path: 'exports', directory: Directory.Cache, recursive: true }); } catch { /* каталога нет */ }
}
