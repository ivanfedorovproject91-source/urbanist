/** Админ-панель, новости проекта и модерация картинок щитов: обращения к серверу рейтинга. */
import { callRating } from './api';
import { getAuth } from './identity';
import { textHash } from './snapshot';

export interface NewsItem { id: string; title: string; body: string; image: string; createdAt: string; pinned: boolean }
export interface NewsResponse { title: string; items: NewsItem[] }
export interface AdStatus { hash: string; status: 'pending' | 'approved' | 'rejected'; reason: string }

export const fetchNews = (): Promise<NewsResponse> => callRating<NewsResponse>('news');
export const adminCall = <T>(op: string, body: Record<string, unknown> = {}): Promise<T> => callRating<T>('admin', { auth: getAuth(), op, ...body });

/** Админ-панель доступна только изнутри Telegram: сервер проверяет подпись и ваш идентификатор. */
export async function checkAdmin(): Promise<boolean> {
  // в обычной сборке — только Telegram; при локальной проверке (npm run dev) сервер сам решает, кто админ
  if (getAuth().type !== 'telegram' && !import.meta.env.DEV) return false;
  try { return (await callRating<{ admin: boolean }>('amIAdmin', { auth: getAuth() })).admin; } catch { return false; }
}

export const submitAdImage = (image: string, cityId = '', objectId = '', slot = 'adImage'): Promise<{ status: AdStatus['status']; hash: string }> =>
  callRating('adSubmit', { auth: getAuth(), image, cityId, objectId, slot });

export async function adStatuses(images: string[]): Promise<Record<string, AdStatus>> {
  const hashes = images.map(textHash);
  if (!hashes.length) return {};
  const res = await callRating<{ ads: AdStatus[] }>('adStatus', { auth: getAuth(), hashes });
  return Object.fromEntries(res.ads.map((a) => [a.hash, a]));
}

/** Картинка → JPEG не больше maxChars (уменьшает размер и качество, пока не влезет). */
export function compressImage(file: File, maxSide: number, maxChars: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      for (let k = Math.min(1, maxSide / Math.max(img.width, img.height)); k > 0.15; k *= 0.8) {
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); if (!g) break;
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.82, 0.7, 0.58, 0.45]) { const url = c.toDataURL('image/jpeg', q); if (url.length <= maxChars) { resolve(url); return; } }
      }
      reject(new Error('Картинка слишком сложная'));
    };
    img.onerror = () => reject(new Error('Не удалось открыть картинку. Попробуйте JPG или PNG'));
    img.src = URL.createObjectURL(file);
  });
}
