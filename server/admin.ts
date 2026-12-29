/**
 * Админ-панель, новости проекта и модерация картинок рекламных щитов.
 * Всё хранится в отдельных листах таблицы: города и рейтинг игроков эти данные не затрагивают.
 */
import { cleanCars } from '../src/modules/voxel/carTuning';
import { RULES_VERSION } from '@/modules/rating/quality';
import { scoreCity } from '@/modules/rating/score';
import { parseSnapshot, textHash } from '@/modules/rating/snapshot';
import { ApiError } from './auth';
import type { Row, Store } from './core';
const str = (v: unknown): string => String(v ?? '');
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const flag = (v: unknown): boolean => v === true || ['1', 'true', 'да', 'TRUE'].includes(str(v).trim());

export const AD_MAX_CHARS = 100_000;
export const NEWS_IMAGE_MAX_CHARS = 220_000;
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
export const isJpeg = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && JPEG.test(v);
export const adHash = (image: string): string => textHash(image);

export interface AdminCtx {
  store: Store;
  now: () => number;
  uuid: () => string;
  /** Убрать город из рейтинга вместе с заявками и файлами. */
  removeCity: (cityId: string) => void;
  adminId: string;
}

const text = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

/** Подозрительный город: очень высокие здания при малом числе построек (спам небоскрёбами). */
export const isSuspicious = (c: Row): boolean => num(c.maxHeight) >= 150 && num(c.buildings) < 40;

export function readSetting(store: Store, key: string, fallback: string): string {
  const row = store.all('Settings').find((r) => str(r.key) === key);
  return row ? str(row.value) : fallback;
}

function writeSetting(store: Store, key: string, value: string): void {
  if (store.all('Settings').some((r) => str(r.key) === key)) store.update('Settings', key, { value });
  else store.insert('Settings', { key, value });
}

/** Понедельник недели (ключ недели, как в рейтинге). */
function weekMonday(ms: number): string {
  const d = new Date(ms);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export const DEFAULT_PREMIUM_TEXT = 'Спасибо, что поддерживаете проект! У вас активен премиум: ваш город выделен золотом в рейтинге и виден всем игрокам.';
export const premiumText = (store: Store): string => readSetting(store, 'premiumText', DEFAULT_PREMIUM_TEXT) || DEFAULT_PREMIUM_TEXT;

export const premiumActive = (p: Row | undefined, nowMs: number): boolean => !!p && Date.parse(str(p.premiumUntil)) > nowMs;

/** Публичные новости: заголовок блока и записи (картинки внутри ответа). */
export function publicCars(store: Parameters<typeof publicNews>[0]) {
  let raw: unknown = null;
  try { raw = JSON.parse(readSetting(store, 'cars', '') || 'null'); } catch { raw = null; }
  return cleanCars(raw);
}

export function publicNews(store: Store): { title: string; items: Array<{ id: string; title: string; body: string; image: string; createdAt: string; pinned: boolean }> } {
  const rows = store.all('News').sort((a, b) => (flag(b.pinned) ? 1 : 0) - (flag(a.pinned) ? 1 : 0) || (str(a.createdAt) < str(b.createdAt) ? 1 : -1))  .slice(0, 8);
  return {
    title: readSetting(store, 'newsTitle', 'Новости проекта'),
    // картинки читаются с Google Drive медленно: только у трёх свежих новостей
    items: rows.map((r, i) => {
      let image = '';
      if (i < 3 && str(r.fileId)) try { image = store.readFile(str(r.fileId)); } catch { image = ''; }
      return { id: str(r.newsId), title: str(r.title), body: str(r.body), image, createdAt: str(r.createdAt), pinned: flag(r.pinned) };
    }),
  };
}

/** Статус картинки щита. Новую картинку кладёт в очередь на модерацию. */
const AD_SLOTS = ['adImage', 'adImage2', 'adImage3', 'adImage4'] as const;
const cleanSlot = (v: unknown): string => (AD_SLOTS as readonly string[]).includes(String(v)) ? String(v) : 'adImage';

export function submitAd(ctx: AdminCtx, owner: string, image: unknown, cityId = '', objectId = '', slot: unknown = 'adImage'): { status: string; hash: string } {
  if (!isJpeg(image, AD_MAX_CHARS)) throw new ApiError('bad_request', 'Картинка не подходит: нужен JPEG до 100 КБ');
  const hash = adHash(image);
  const found = ctx.store.all('Moderation').find((r) => str(r.hash) === hash);
  if (found) return { status: str(found.status), hash };
  const pending = ctx.store.all('Moderation').filter((r) => str(r.ownerId) === owner && str(r.status) === 'pending').length;
  if (pending >= 5) throw new ApiError('limit', 'У вас уже есть картинки, ожидающие проверки. Дождитесь решения.');
  ctx.store.insert('Moderation', {
    adId: ctx.uuid(), ownerId: owner, cityId, objectId, slot: cleanSlot(slot), hash, fileId: ctx.store.writeFile(image), status: 'pending', reason: '', createdAt: new Date(ctx.now()).toISOString(), decidedAt: '',
  });
  return { status: 'pending', hash };
}

/** Что игрок увидит у других в опубликованном городе: одобренные картинки остаются, остальные убираются. */
export function moderateSnapshotAds(ctx: AdminCtx, owner: string, cityId: string, objects: Array<Record<string, unknown> & { id: string }>): number {
  let stripped = 0;
  for (const o of objects) {
    // у щита, домов с баннерами и палатки картинки проходят проверку; остальные картинки убираются так же, как раньше
    for (const slot of AD_SLOTS) {
      const image = o[slot];
      if (typeof image !== 'string' || !image) continue;
      if (slot === 'adImage' && !(o.type === 'billboard' || o.banner || o.type === 'shawarmaTent')) continue;
      const status = submitAdSafe(ctx, owner, image, cityId, o.id, slot);
      if (status !== 'approved') { o[slot] = ''; stripped++; }
    }
  }
  return stripped;
}
function submitAdSafe(ctx: AdminCtx, owner: string, image: string, cityId: string, objectId: string, slot: string): string {
  try { return submitAd(ctx, owner, image, cityId, objectId, slot).status; } catch { return 'pending'; }
}

const log = (ctx: AdminCtx, action: string, target: string, detail = ''): void => {
  ctx.store.insert('AdminLog', { logId: ctx.uuid(), at: new Date(ctx.now()).toISOString(), admin: ctx.adminId, action, target, detail: detail.slice(0, 300) });
};

const byDay = (rows: Row[], field: string, days: number, now: number): Array<{ day: string; n: number }> => {
  const out: Array<{ day: string; n: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now - i * 86400000).toISOString().slice(0, 10);
    out.push({ day, n: rows.filter((r) => str(r[field]).slice(0, 10) === day).length });
  }
  return out;
};

export function runAdmin(ctx: AdminCtx, body: Record<string, unknown>): unknown {
  const { store } = ctx;
  const now = ctx.now();
  const op = str(body.op);
  const players = (): Row[] => store.all('Players');
  const cities = (): Row[] => store.all('Cities');
  switch (op) {
    case 'overview': {
      const p = players(); const c = cities(); const ads = store.all('Moderation');
      const visible = c.filter((r) => !flag(r.hidden));
      const platforms: Record<string, number> = {};
      for (const r of p) platforms[str(r.platform)] = (platforms[str(r.platform)] ?? 0) + 1;
      return {
        players: p.length, banned: p.filter((r) => flag(r.banned)).length, premium: p.filter((r) => premiumActive(r, now)).length,
        cities: c.length, visible: visible.length, hidden: c.length - visible.length, suspicious: visible.filter(isSuspicious).length,
        pendingAds: ads.filter((r) => str(r.status) === 'pending').length, platforms,
        avgScore: visible.length ? Math.round(visible.reduce((s, r) => s + num(r.score), 0) / visible.length) : 0,
        newPlayers: byDay(p, 'createdAt', 14, now), newCities: byDay(c, 'createdAt', 14, now), updatedCities: byDay(c, 'updatedAt', 14, now),
        top: visible.sort((a, b) => num(b.score) - num(a.score)).slice(0, 5).map((r) => ({ cityName: str(r.cityName), playerName: str(r.playerName), score: num(r.score) })),
      };
    }
    case 'cities': {
      const pl = new Map(players().map((r) => [str(r.accountId), r]));
      return {
        cities: cities().sort((a, b) => num(b.score) - num(a.score)).map((r) => ({
          cityId: str(r.cityId), cityName: str(r.cityName), playerName: str(r.playerName), ownerId: str(r.ownerId), platform: str(r.platform),
          score: num(r.score), buildings: num(r.buildings), maxHeight: num(r.maxHeight), population: num(r.population),
          hidden: flag(r.hidden), suspicious: isSuspicious(r), premium: premiumActive(pl.get(str(r.ownerId)), now), updatedAt: str(r.updatedAt),
        })),
      };
    }
    case 'citySet': {
      const id = str(body.cityId); const row = cities().find((r) => str(r.cityId) === id);
      if (!row) throw new ApiError('not_found', 'Город не найден');
      const action = str(body.act);
      if (action === 'hide' || action === 'show') { store.update('Cities', id, { hidden: action === 'hide' ? 'да' : '' }); log(ctx, `city.${action}`, id, str(row.cityName)); }
      else if (action === 'delete') { ctx.removeCity(id); log(ctx, 'city.delete', id, str(row.cityName)); }
      else throw new ApiError('bad_request', 'Неизвестное действие');
      return { ok: true };
    }
    case 'rescore': {
      // пересчёт городов по новым правилам рейтинга пачками: ничего не удаляется, меняются только баллы и качество
      const todo = cities().filter((r) => num(r.ruleVer) !== RULES_VERSION);
      let done = 0; let failed = 0;
      const week = weekMonday(now);
      for (const r of todo.slice(0, 3)) {
        try {
          const snap = parseSnapshot(JSON.parse(store.readFile(str(r.fileId))));
          const d = scoreCity(snap.objects, new Date(now).getUTCFullYear());
          store.update('Cities', str(r.cityId), {
            score: d.score, rawScore: d.rawScore, quality: Math.round(d.quality.value * 100), ruleVer: RULES_VERSION,
            weekBase: d.score, weekKey: week, population: d.metrics.population, maxHeight: d.metrics.maxHeight, green: d.metrics.greenPoints, buildings: d.metrics.buildings,
          });
          done++;
        } catch { store.update('Cities', str(r.cityId), { ruleVer: RULES_VERSION }); failed++; }
      }
      log(ctx, 'rating.rescore', '', `пересчитано: ${done}, пропущено: ${failed}`);
      return { done, failed, left: Math.max(0, todo.length - 3) };
    }
    case 'hideSuspicious': {
      let n = 0;
      for (const r of cities()) if (!flag(r.hidden) && isSuspicious(r)) { store.update('Cities', str(r.cityId), { hidden: 'да' }); n++; }
      log(ctx, 'city.hideSuspicious', '', `скрыто: ${n}`);
      return { hidden: n };
    }
    case 'players': {
      const c = cities();
      return {
        players: players().map((r) => {
          const mine = c.filter((x) => str(x.ownerId) === str(r.accountId));
          return {
            accountId: str(r.accountId), name: str(r.name), platform: str(r.platform), createdAt: str(r.createdAt), banned: flag(r.banned),
            premiumUntil: premiumActive(r, now) ? str(r.premiumUntil) : '', note: str(r.note), cities: mine.length, bestScore: Math.max(0, ...mine.map((x) => num(x.score))),
          };
        }),
      };
    }
    case 'playerSet': {
      const id = str(body.accountId); const row = players().find((r) => str(r.accountId) === id);
      if (!row) throw new ApiError('not_found', 'Игрок не найден');
      const patch: Row = {}; const notes: string[] = [];
      if (typeof body.banned === 'boolean') { patch.banned = body.banned ? 'да' : ''; notes.push(body.banned ? 'бан' : 'разбан'); }
      if (typeof body.premiumDays === 'number' && Number.isFinite(body.premiumDays)) {
        const days = Math.max(0, Math.min(3650, Math.round(body.premiumDays)));
        const from = Math.max(now, premiumActive(row, now) ? Date.parse(str(row.premiumUntil)) : 0);
        patch.premiumUntil = days === 0 ? '' : new Date(from + days * 86400000).toISOString();
        notes.push(days === 0 ? 'премиум снят' : `премиум +${days} дн.`);
      }
      if (typeof body.note === 'string') { patch.note = text(body.note, 200); notes.push('заметка'); }
      if (!notes.length) throw new ApiError('bad_request', 'Нечего менять');
      store.update('Players', id, patch); log(ctx, 'player.set', `${id} ${str(row.name)}`, notes.join(', '));
      return { ok: true };
    }
    case 'ads': {
      return {
        ads: store.all('Moderation').sort((a, b) => (str(a.status) === 'pending' ? 0 : 1) - (str(b.status) === 'pending' ? 0 : 1) || (str(a.createdAt) < str(b.createdAt) ? 1 : -1)).slice(0, 40).map((r) => {
          let image = '';
          if (str(r.status) === 'pending' && str(r.fileId)) try { image = store.readFile(str(r.fileId)); } catch { image = ''; }
          const owner = players().find((p) => str(p.accountId) === str(r.ownerId));
          return { adId: str(r.adId), ownerName: str(owner?.name), ownerId: str(r.ownerId), status: str(r.status), reason: str(r.reason), createdAt: str(r.createdAt), image };
        }),
      };
    }
    case 'adDecide': {
      const id = str(body.adId); const ad = store.all('Moderation').find((r) => str(r.adId) === id);
      if (!ad) throw new ApiError('not_found', 'Картинка не найдена');
      const approve = body.decision === 'approve';
      if (!approve && body.decision !== 'reject') throw new ApiError('bad_request', 'Неизвестное решение');
      store.update('Moderation', id, { status: approve ? 'approved' : 'rejected', reason: approve ? '' : text(body.reason, 200), decidedAt: new Date(now).toISOString() });
      if (approve) {
        // сразу показываем картинку в уже опубликованных городах автора
        const image = str(ad.fileId) ? store.readFile(str(ad.fileId)) : '';
        for (const c of cities().filter((x) => str(x.ownerId) === str(ad.ownerId))) {
          const snap = JSON.parse(store.readFile(str(c.fileId))) as { objects?: Array<Record<string, unknown> & { id: string }> };
          let changed = false;
          for (const o of snap.objects ?? []) if (o.id === str(ad.objectId) && image) { o[cleanSlot(ad.slot)] = image; changed = true; }
          if (changed) { const old = str(c.fileId); store.update('Cities', str(c.cityId), { fileId: store.writeFile(JSON.stringify(snap)) }); store.deleteFile(old); }
        }
      }
      log(ctx, `ad.${approve ? 'approve' : 'reject'}`, id, str(ad.ownerId));
      return { ok: true };
    }
    case 'newsList':
      return publicNews(store);
    case 'newsSave': {
      const title = text(body.title, 80); const content = text(body.body, 4000);
      if (!title) throw new ApiError('bad_request', 'Нужен заголовок новости');
      const image = body.image;
      if (image !== undefined && image !== '' && !isJpeg(image, NEWS_IMAGE_MAX_CHARS)) throw new ApiError('bad_request', 'Картинка новости: JPEG до 160 КБ');
      const id = str(body.newsId); const existing = id ? store.all('News').find((r) => str(r.newsId) === id) : undefined;
      const stamp = new Date(now).toISOString();
      let fileId = existing ? str(existing.fileId) : '';
      if (typeof image === 'string') { if (fileId) store.deleteFile(fileId); fileId = image ? store.writeFile(image) : ''; }
      const fields = { title, body: content, fileId, pinned: body.pinned === true ? 'да' : '', updatedAt: stamp };
      if (existing) store.update('News', id, fields);
      else store.insert('News', { newsId: ctx.uuid(), createdAt: stamp, ...fields });
      log(ctx, existing ? 'news.edit' : 'news.add', id, title);
      return { ok: true };
    }
    case 'newsDelete': {
      const id = str(body.newsId); const row = store.all('News').find((r) => str(r.newsId) === id);
      if (!row) throw new ApiError('not_found', 'Новость не найдена');
      if (str(row.fileId)) store.deleteFile(str(row.fileId));
      store.remove('News', id); log(ctx, 'news.delete', id, str(row.title));
      return { ok: true };
    }
    case 'settingsGet':
      return { newsTitle: readSetting(store, 'newsTitle', 'Новости проекта'), premiumText: premiumText(store) };
    case 'settingsSet': {
      let changed = false;
      if (body.newsTitle !== undefined) {
        const title = text(body.newsTitle, 40);
        if (!title) throw new ApiError('bad_request', 'Название блока не может быть пустым');
        writeSetting(store, 'newsTitle', title); log(ctx, 'settings.newsTitle', '', title); changed = true;
      }
      if (body.premiumText !== undefined) {
        const note = text(body.premiumText, 400);
        writeSetting(store, 'premiumText', note); log(ctx, 'settings.premiumText', '', note.slice(0, 80)); changed = true;
      }
      if (!changed) throw new ApiError('bad_request', 'Нечего менять');
      return { ok: true };
    }
    case 'carsGet':
      return { cars: publicCars(store) };
    case 'carsSet': {
      writeSetting(store, 'cars', JSON.stringify(cleanCars(body.cars))); log(ctx, 'settings.cars', '', '');
      return { ok: true };
    }
    case 'log':
      return { log: store.all('AdminLog').sort((a, b) => (str(a.at) < str(b.at) ? 1 : -1)).slice(0, 100).map((r) => ({ at: str(r.at), action: str(r.action), target: str(r.target), detail: str(r.detail) })) };
    default:
      throw new ApiError('bad_request', 'Неизвестная команда админ-панели');
  }
}
