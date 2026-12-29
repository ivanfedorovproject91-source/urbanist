/**
 * Сервер рейтинга URBANIST: вся логика без привязки к Google. Хранилище, криптография и часы передаются
 * снаружи, поэтому сервер проверяется обычными тестами, а в Google работает через server/gas.ts.
 */
import {
  buildSnapshot, countChanges, MAX_SNAPSHOT_CHARS, MIN_PUBLISH_OBJECTS, parseChanges, parseSnapshot, textHash,
} from '@/modules/rating/snapshot';
import { likeMultiplier, RULES_VERSION } from '@/modules/rating/quality';
import { scoreCity } from '@/modules/rating/score';
import { moderateSnapshotAds, premiumActive, premiumText, publicCars, publicNews, runAdmin, submitAd, type AdminCtx } from './admin';
import {
  SORTS, type AccessRequest, type CityResponse, type LeaderRow, type MeResponse, type Platform, type ProposalInfo,
  type PublishResponse, type RequestStatus, type SortKey, type TopResponse,
} from '@/modules/rating/protocol';
import type { CityObject } from '@/types/objects';
import { ApiError, verifyAuth, type AuthConfig, type Crypto, type Identity } from './auth';

export type Cell = string | number | boolean;
export type Row = Record<string, Cell>;

/** Листы таблицы и их столбцы. Первый столбец — ключ строки. */
export const TABLES = {
  Cities: ['cityId', 'cityName', 'playerName', 'score', 'weekBase', 'weekKey', 'population', 'maxHeight', 'green', 'buildings', 'platform', 'hidden', 'version', 'updatedAt', 'createdAt', 'publishedMs', 'ownerId', 'projectId', 'fileId', 'fingerprint', 'quality', 'rawScore', 'ruleVer', 'views'],
  Players: ['accountId', 'name', 'platform', 'createdAt', 'banned', 'premiumUntil', 'note'],
  Links: ['identity', 'accountId'],
  LinkCodes: ['codeHash', 'accountId', 'expiresMs'],
  Requests: ['requestId', 'cityId', 'fromId', 'message', 'status', 'updatedAt'],
  Moderation: ['adId', 'ownerId', 'cityId', 'objectId', 'slot', 'hash', 'fileId', 'status', 'reason', 'createdAt', 'decidedAt'],
  News: ['newsId', 'title', 'body', 'fileId', 'pinned', 'createdAt', 'updatedAt'],
  Settings: ['key', 'value'],
  AdminLog: ['logId', 'at', 'admin', 'action', 'target', 'detail'],
  Likes: ['likeId', 'cityId', 'accountId', 'createdAt'],
  Proposals: ['proposalId', 'cityId', 'fromId', 'note', 'added', 'changed', 'removed', 'baseVersion', 'fileId', 'status', 'createdAt'],
} as const;

export type TableName = keyof typeof TABLES;

export interface Store {
  all(table: TableName): Row[];
  insert(table: TableName, row: Row): void;
  /** Изменить строку с указанным ключом (первый столбец). */
  update(table: TableName, key: string, patch: Row): void;
  remove(table: TableName, key: string): void;
  writeFile(content: string): string;
  readFile(id: string): string;
  deleteFile(id: string): void;
}

export interface ServerDeps {
  store: Store;
  crypto: Crypto;
  config: AuthConfig;
  now(): number;
  uuid(): string;
  /** Случайные байты для кодов привязки. */
  randomHex(): string;
  /** Простой счётчик с временем жизни — ограничение частоты. Возвращает новое значение. */
  sendPhoto?(chatId: string, base64: string): boolean;
  hit(key: string, ttlSeconds: number): number;
}

export const LIMITS = {
  citiesPerPlayer: 10,
  publishIntervalMs: 15_000,
  pendingRequestsPerPlayer: 20,
  pendingProposalsPerCity: 20,
  topDefault: 50,
  topMax: 100,
  newGuestsPerHour: 300,
  linkAttempts: 8,
  linkCodeTtlMs: 10 * 60 * 1000,
  likesPerDay: 30,
} as const;

/** Предел размера запроса по сети (сжатые города короче в 5–10 раз) и после распаковки. */
export const MAX_BODY_CHARS = 30_000_000;
export const MAX_UNPACKED_CHARS = MAX_SNAPSHOT_CHARS + 200_000;

/** Действия, не изменяющие таблицу: выполняются без блокировки. */
export const READ_ONLY_ACTIONS = new Set(['photo', 'ping', 'top', 'city', 'me', 'myCity', 'proposal', 'news', 'cars']);

/** Ключ недели — дата понедельника (UTC): по нему считается «прорыв недели». */
export function weekKey(ms: number): string {
  const d = new Date(ms);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// управляющие символы и невидимые «переключатели направления» в именах не допускаются
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Отпечаток планировки: не даёт выложить точную копию чужого города под своим именем. */
export function fingerprint(objects: CityObject[]): string {
  const blds = objects.filter((o) => o.kind === 'building');
  if (blds.length < 15) return '';
  let minX = Infinity;
  let minY = Infinity;
  for (const b of blds) if (b.kind === 'building') { minX = Math.min(minX, b.center.x); minY = Math.min(minY, b.center.y); }
  const parts: string[] = [];
  for (const b of blds) if (b.kind === 'building') parts.push(`${Math.round(b.length)},${Math.round(b.width)},${b.floors},${Math.round(b.center.x - minX)},${Math.round(b.center.y - minY)}`);
  return textHash(parts.sort().join(';'));
}

const str = (v: Cell | undefined): string => String(v ?? '');
const num = (v: Cell | undefined): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
const flag = (v: Cell | undefined): boolean => v === true || ['1', 'true', 'да', 'TRUE'].includes(str(v).trim());
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 100;

export function createServer(deps: ServerDeps) {
  const { store } = deps;
  const iso = (): string => new Date(deps.now()).toISOString();
  const find = (table: TableName, key: string): Row | undefined => store.all(table).find((r) => str(r[TABLES[table][0]]) === key);
  const hexHash = (text: string): string => deps.crypto.sha256(deps.crypto.utf8(text)).map((b) => (b & 0xff).toString(16).padStart(2, '0')).join('');

  // ---------- модерация: владелец таблицы ставит 1 в столбце hidden (город) или banned (игрок) ----------
  const bannedAccounts = (): Set<string> => new Set(store.all('Players').filter((p) => flag(p.banned)).map((p) => str(p.accountId)));

  // ---------- рейтинг ----------
  const gainOf = (r: Row, week: string): number => (str(r.weekKey) === week ? Math.max(0, num(r.score) - num(r.weekBase)) : 0);

  /** Сколько лайков у каждого города (по таблице Likes). */
  function likeCounts(): Map<string, number> {
    const m = new Map<string, number>();
    for (const l of store.all('Likes')) m.set(str(l.cityId), (m.get(str(l.cityId)) ?? 0) + 1);
    return m;
  }

  function ranked(sort: SortKey): LeaderRow[] {
    const week = weekKey(deps.now());
    const banned = bannedAccounts();
    const premiumIds = new Set(store.all('Players').filter((p) => premiumActive(p, deps.now())).map((p) => str(p.accountId)));
    const likes = likeCounts();
    const rows = store.all('Cities').filter((r) => !flag(r.hidden) && !banned.has(str(r.ownerId))).map((r): LeaderRow => {
      const n = likes.get(str(r.cityId)) ?? 0;
      return {
        premium: premiumIds.has(str(r.ownerId)), place: 0, cityId: str(r.cityId), cityName: str(r.cityName), playerName: str(r.playerName), platform: str(r.platform) as Platform,
        // итоговый рейтинг: баллы города с учётом качества × множитель лайков
        score: Math.round(num(r.score) * likeMultiplier(n)), baseScore: num(r.score), likes: n, quality: num(r.quality) || 0,
        weekGain: gainOf(r, week), population: num(r.population), maxHeight: num(r.maxHeight), green: num(r.green),
        buildings: num(r.buildings), updatedAt: str(r.updatedAt), views: num(r.views),
      };
    });
    const value = (r: LeaderRow): number => (sort === 'week' ? r.weekGain : sort === 'population' ? r.population : sort === 'height' ? r.maxHeight : sort === 'green' ? r.green : sort === 'likes' ? r.likes : r.score);
    const list = sort === 'score' ? rows : rows.filter((r) => value(r) > 0);
    // при равенстве выше тот, кто набрал результат раньше
    list.sort((a, b) => value(b) - value(a) || b.score - a.score || (a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0));
    list.forEach((r, i) => { r.place = i + 1; });
    return list;
  }

  function top(body: Record<string, unknown>): TopResponse {
    const sort = SORTS.includes(body.sort as SortKey) ? (body.sort as SortKey) : 'score';
    const limit = Math.min(LIMITS.topMax, Math.max(1, Math.floor(Number(body.limit)) || LIMITS.topDefault));
    const focusIds = new Set(Array.isArray(body.focus) ? body.focus.slice(0, 20).filter(isId) : []);
    const list = ranked(sort);
    return { rows: list.slice(0, limit), total: list.length, focus: list.filter((r) => focusIds.has(r.cityId)) };
  }

  const visibleCity = (cityId: unknown): Row => {
    const row = isId(cityId) ? find('Cities', cityId) : undefined;
    if (!row || flag(row.hidden) || bannedAccounts().has(str(row.ownerId))) throw new ApiError('not_found', 'Город не найден: возможно, автор снял его с рейтинга');
    return row;
  };

  function city(body: Record<string, unknown>): CityResponse {
    const row = visibleCity(body.cityId);
    const info = ranked('score').find((r) => r.cityId === str(row.cityId))!;
    return { info, version: num(row.version), snapshot: JSON.parse(store.readFile(str(row.fileId))) };
  }

  // ---------- игрок ----------
  const accountOf = (who: Identity): string => str(find('Links', who.id)?.accountId) || who.id;

  function ensurePlayer(accountId: string, platform: Platform, rawName: unknown): string {
    const name = cleanText(rawName, 40);
    const existing = find('Players', accountId);
    if (existing && flag(existing.banned)) throw new ApiError('banned', 'Участие в рейтинге ограничено модератором');
    if (existing) {
      if (name && name !== str(existing.name)) {
        store.update('Players', accountId, { name });
        for (const c of store.all('Cities')) if (str(c.ownerId) === accountId) store.update('Cities', str(c.cityId), { playerName: name });
      }
      return name || str(existing.name);
    }
    if (name.length < 2) throw new ApiError('name_required', 'Укажите имя игрока (не короче 2 символов)');
    if (platform === 'web' && deps.hit('new-guests', 3600) > LIMITS.newGuestsPerHour) throw new ApiError('busy', 'Слишком много новых игроков за последний час. Попробуйте позже.');
    store.insert('Players', { accountId, name, platform, createdAt: iso() });
    return name;
  }

  const nameOf = (accountId: string): string => str(find('Players', accountId)?.name) || 'Игрок';

  const ownCity = (accountId: string, cityId: unknown): Row => {
    const row = isId(cityId) ? find('Cities', cityId) : undefined;
    if (!row || str(row.ownerId) !== accountId) throw new ApiError('forbidden', 'Это не ваш город');
    return row;
  };

  // ---------- публикация ----------
  function publish(accountId: string, platform: Platform, body: Record<string, unknown>): PublishResponse {
    const projectId = body.projectId;
    if (!isId(projectId)) throw new ApiError('bad_request', 'Нет идентификатора проекта');
    const text = JSON.stringify(body.snapshot ?? null);
    if (text.length > MAX_SNAPSHOT_CHARS) throw new ApiError('too_large', 'Город слишком большой для рейтинга');
    const parsed = parseSnapshot(body.snapshot);
    if (parsed.objects.length < MIN_PUBLISH_OBJECTS) throw new ApiError('too_small', `Для участия постройте хотя бы ${MIN_PUBLISH_OBJECTS} объектов`);
    if (parsed.project.passport.history.startsWith('Синтетический город')) throw new ApiError('synthetic', 'Тестовые города не участвуют в рейтинге');
    const cityName = cleanText(parsed.project.passport.name || parsed.project.name, 60);
    if (!cityName) throw new ApiError('bad_request', 'У города должно быть название');

    const cities = store.all('Cities');
    const existing = cities.find((c) => str(c.ownerId) === accountId && str(c.projectId) === projectId);
    if (existing) {
      if (deps.now() - num(existing.publishedMs) < LIMITS.publishIntervalMs) throw new ApiError('too_often', 'Слишком часто. Повторите через несколько секунд.');
      if (body.force !== true && Number(body.baseVersion) !== num(existing.version)) {
        throw new ApiError('conflict', 'В рейтинге лежит другая версия этого города (например, опубликованная с другого устройства)');
      }
    } else if (body.force !== true && Number(body.baseVersion) > 0) {
      // иначе автообновление на втором устройстве вернуло бы город, который автор снял с рейтинга
      throw new ApiError('conflict', 'Этот город снят с рейтинга (возможно, с другого устройства)');
    } else if (cities.filter((c) => str(c.ownerId) === accountId).length >= LIMITS.citiesPerPlayer) {
      throw new ApiError('limit', `Не больше ${LIMITS.citiesPerPlayer} городов от одного игрока`);
    }

    const print = fingerprint(parsed.objects);
    if (print && cities.some((c) => str(c.fingerprint) === print && str(c.ownerId) !== accountId)) {
      throw new ApiError('copy', 'Такой город уже есть в рейтинге у другого игрока. Копии чужих городов не принимаются.');
    }

    const playerName = ensurePlayer(accountId, platform, body.playerName);
    const cityId = existing ? str(existing.cityId) : deps.uuid();
    const details = scoreCity(parsed.objects, new Date(deps.now()).getUTCFullYear());
    // картинки рекламных щитов видят другие игроки только после одобрения модератором
    moderateSnapshotAds(adCtx(accountId), accountId, cityId, parsed.objects as unknown as Array<{ id: string; type?: string; adImage?: string }>);
    const snapshot = buildSnapshot({ ...parsed.project, passport: { ...parsed.project.passport, name: cityName } }, parsed.objects, cityId);
    const fileId = store.writeFile(JSON.stringify(snapshot));
    const week = weekKey(deps.now());
    // база недели: баллы до первого изменения на этой неделе; у нового города прирост начинается с нуля
    const weekBase = !existing ? details.score : str(existing.weekKey) === week ? num(existing.weekBase) : num(existing.score);
    const version = existing ? num(existing.version) + 1 : 1;
    const fields: Row = {
      cityName, playerName, score: details.score, weekBase, weekKey: week, population: details.metrics.population,
      maxHeight: details.metrics.maxHeight, green: details.metrics.greenPoints, buildings: details.metrics.buildings,
      version, updatedAt: iso(), publishedMs: deps.now(), fileId, fingerprint: print,
    };
    if (existing) {
      store.update('Cities', cityId, fields);
      store.deleteFile(str(existing.fileId));
    } else {
      store.insert('Cities', { cityId, platform, hidden: '', createdAt: iso(), ownerId: accountId, projectId, ...fields });
    }
    const list = ranked('score');
    return { cityId, version, score: details.score, details, place: list.find((r) => r.cityId === cityId)?.place ?? 0, total: list.length };
  }

  function removeProposal(p: Row): void {
    if (str(p.fileId)) store.deleteFile(str(p.fileId));
    store.remove('Proposals', str(p.proposalId));
  }

  function dropCity(cityId: string, fileId: string): void {
    for (const l of store.all('Likes')) if (str(l.cityId) === cityId) store.remove('Likes', str(l.likeId));
    for (const r of store.all('Requests')) if (str(r.cityId) === cityId) store.remove('Requests', str(r.requestId));
    for (const p of store.all('Proposals')) if (str(p.cityId) === cityId) removeProposal(p);
    for (const l of store.all('Likes')) if (str(l.cityId) === cityId) store.remove('Likes', str(l.likeId));
    store.deleteFile(fileId);
    store.remove('Cities', cityId);
  }
  const adCtx = (adminId: string): AdminCtx => ({
    store, now: deps.now, uuid: deps.uuid, adminId,
    removeCity: (id) => { const row = find('Cities', id); if (row) dropCity(id, str(row.fileId)); },
  });
  const isAdmin = (identity: string): boolean => (deps.config.adminIds ?? []).includes(identity);

  function unpublish(accountId: string, body: Record<string, unknown>): { ok: true } {
    const row = ownCity(accountId, body.cityId);
    const cityId = str(row.cityId);
    // иначе скрытый модератором город можно было бы удалить и сразу опубликовать заново
    if (flag(row.hidden)) throw new ApiError('hidden', 'Город скрыт модератором. Снять и опубликовать его заново нельзя.');
    for (const r of store.all('Requests')) if (str(r.cityId) === cityId) store.remove('Requests', str(r.requestId));
    for (const p of store.all('Proposals')) if (str(p.cityId) === cityId) removeProposal(p);
    store.deleteFile(str(row.fileId));
    store.remove('Cities', cityId);
    return { ok: true };
  }

  // ---------- доступ на редактирование ----------
  function requestAccess(accountId: string, platform: Platform, body: Record<string, unknown>): { requestId: string; status: RequestStatus } {
    const row = visibleCity(body.cityId);
    if (str(row.ownerId) === accountId) throw new ApiError('own_city', 'Это ваш собственный город');
    ensurePlayer(accountId, platform, body.playerName);
    const requests = store.all('Requests');
    const mine = requests.find((r) => str(r.cityId) === str(row.cityId) && str(r.fromId) === accountId);
    if (mine && (str(mine.status) === 'pending' || str(mine.status) === 'approved')) return { requestId: str(mine.requestId), status: str(mine.status) as RequestStatus };
    if (requests.filter((r) => str(r.fromId) === accountId && str(r.status) === 'pending').length >= LIMITS.pendingRequestsPerPlayer) {
      throw new ApiError('limit', 'Слишком много запросов без ответа');
    }
    // повторный запрос после отказа — не чаще раза в сутки
    if (mine && deps.now() - Date.parse(str(mine.updatedAt)) < 24 * 3600 * 1000) throw new ApiError('too_often', 'Автор уже ответил на ваш запрос. Повторить можно через сутки.');
    const message = cleanText(body.message, 300);
    if (mine) {
      store.update('Requests', str(mine.requestId), { message, status: 'pending', updatedAt: iso() });
      return { requestId: str(mine.requestId), status: 'pending' };
    }
    const requestId = deps.uuid();
    store.insert('Requests', { requestId, cityId: str(row.cityId), fromId: accountId, message, status: 'pending', updatedAt: iso() });
    return { requestId, status: 'pending' };
  }

  function resolveRequest(accountId: string, body: Record<string, unknown>): { status: RequestStatus } {
    const req = isId(body.requestId) ? find('Requests', body.requestId) : undefined;
    if (!req) throw new ApiError('not_found', 'Запрос не найден');
    ownCity(accountId, str(req.cityId));
    const next: Record<string, RequestStatus> = { approve: 'approved', deny: 'denied', revoke: 'revoked' };
    const status = next[str(body.decision as Cell)];
    const from = str(req.status);
    if (!status || (status === 'revoked' ? from !== 'approved' : from !== 'pending')) throw new ApiError('bad_request', 'Это действие сейчас недоступно');
    store.update('Requests', str(req.requestId), { status, updatedAt: iso() });
    if (status === 'revoked') {
      for (const p of store.all('Proposals')) if (str(p.cityId) === str(req.cityId) && str(p.fromId) === str(req.fromId) && str(p.status) === 'pending') removeProposal(p);
    }
    return { status };
  }

  const hasAccess = (accountId: string, cityId: string): boolean =>
    store.all('Requests').some((r) => str(r.cityId) === cityId && str(r.fromId) === accountId && str(r.status) === 'approved');

  function submitProposal(accountId: string, body: Record<string, unknown>): { proposalId: string } {
    const row = visibleCity(body.cityId);
    const cityId = str(row.cityId);
    if (bannedAccounts().has(accountId)) throw new ApiError('banned', 'Участие в рейтинге ограничено модератором');
    if (!hasAccess(accountId, cityId)) throw new ApiError('forbidden', 'Автор не давал вам разрешение на редактирование этого города');
    if (JSON.stringify(body.changes ?? null).length > MAX_SNAPSHOT_CHARS) throw new ApiError('too_large', 'Слишком большой объём правок');
    const changes = parseChanges(body.changes, cityId);
    const counts = countChanges(changes);
    if (counts.added + counts.changed + counts.removed === 0) throw new ApiError('empty', 'Изменений нет');
    const proposals = store.all('Proposals');
    // новая отправка заменяет предыдущую нерассмотренную от того же соавтора
    for (const p of proposals) if (str(p.cityId) === cityId && str(p.fromId) === accountId) removeProposal(p);
    if (proposals.filter((p) => str(p.cityId) === cityId && str(p.fromId) !== accountId && str(p.status) === 'pending').length >= LIMITS.pendingProposalsPerCity) {
      throw new ApiError('limit', 'У автора слишком много нерассмотренных правок');
    }
    const proposalId = deps.uuid();
    store.insert('Proposals', {
      proposalId, cityId, fromId: accountId, note: cleanText(body.note, 300), ...counts,
      baseVersion: Math.max(0, Math.floor(Number(body.baseVersion)) || 0), fileId: store.writeFile(JSON.stringify(changes)), status: 'pending', createdAt: iso(),
    });
    return { proposalId };
  }

  /** Просмотр города в рейтинге: один зачёт на игрока и город за 6 часов, свой город не считается. */
  function view(accountId: string, body: Record<string, unknown>): { views: number } {
    const row = visibleCity(body.cityId);
    const cityId = str(row.cityId);
    if (str(row.ownerId) !== accountId && deps.hit(`view:${accountId}:${cityId}`, 6 * 3600) === 1) store.update('Cities', cityId, { views: num(row.views) + 1 });
    return { views: num(find('Cities', cityId)?.views) };
  }

  /** Лайк городу другого игрока: один на город, не за свой, не чаще 30 в сутки, только тем, у кого есть свой город в рейтинге. */
  function like(accountId: string, body: Record<string, unknown>): { likes: number; liked: boolean } {
    const row = visibleCity(body.cityId);
    const cityId = str(row.cityId);
    if (bannedAccounts().has(accountId)) throw new ApiError('banned', 'Участие в рейтинге ограничено модератором');
    if (str(row.ownerId) === accountId) throw new ApiError('own_city', 'За свой город лайк поставить нельзя');
    const all = store.all('Likes');
    const mine = all.find((l) => str(l.cityId) === cityId && str(l.accountId) === accountId);
    const want = body.on !== false;
    if (!want) {
      if (mine) store.remove('Likes', str(mine.likeId));
    } else if (!mine) {
      if (!store.all('Cities').some((c) => str(c.ownerId) === accountId && !flag(c.hidden))) throw new ApiError('need_city', 'Лайки ставят игроки со своим городом в рейтинге: опубликуйте свой город.');
      const since = deps.now() - 24 * 3600 * 1000;
      if (all.filter((l) => str(l.accountId) === accountId && Date.parse(str(l.createdAt)) > since).length >= LIMITS.likesPerDay) throw new ApiError('limit', 'Сегодня вы уже поставили много лайков. Продолжите завтра.');
      store.insert('Likes', { likeId: deps.uuid(), cityId, accountId, createdAt: iso() });
    }
    const count = store.all('Likes').filter((l) => str(l.cityId) === cityId).length;
    return { likes: count, liked: want };
  }

  function ownProposal(accountId: string, proposalId: unknown): Row {
    const p = isId(proposalId) ? find('Proposals', proposalId) : undefined;
    if (!p) throw new ApiError('not_found', 'Правки не найдены: возможно, соавтор прислал новые');
    ownCity(accountId, str(p.cityId));
    if (str(p.status) !== 'pending') throw new ApiError('bad_request', 'Эти правки уже рассмотрены');
    return p;
  }

  function proposal(accountId: string, body: Record<string, unknown>): { changes: unknown } {
    const p = ownProposal(accountId, body.proposalId);
    return { changes: JSON.parse(store.readFile(str(p.fileId))) };
  }

  function resolveProposal(accountId: string, body: Record<string, unknown>): { ok: true } {
    const p = ownProposal(accountId, body.proposalId);
    if (body.decision !== 'accept' && body.decision !== 'reject') throw new ApiError('bad_request', 'Неизвестное решение');
    store.deleteFile(str(p.fileId));
    store.update('Proposals', str(p.proposalId), { status: body.decision === 'accept' ? 'accepted' : 'rejected', fileId: '' });
    return { ok: true };
  }

  // ---------- кабинет ----------
  function me(accountId: string): MeResponse {
    const cities = store.all('Cities');
    const byId = new Map(cities.map((c) => [str(c.cityId), c]));
    const toRequest = (r: Row): AccessRequest => {
      const c = byId.get(str(r.cityId));
      return {
        requestId: str(r.requestId), cityId: str(r.cityId), cityName: str(c?.cityName), ownerName: str(c?.playerName),
        fromName: nameOf(str(r.fromId)), message: str(r.message), status: str(r.status) as RequestStatus, updatedAt: str(r.updatedAt),
      };
    };
    const toProposal = (p: Row): ProposalInfo => ({
      proposalId: str(p.proposalId), cityId: str(p.cityId), cityName: str(byId.get(str(p.cityId))?.cityName), fromName: nameOf(str(p.fromId)),
      note: str(p.note), added: num(p.added), changed: num(p.changed), removed: num(p.removed), status: str(p.status) as ProposalInfo['status'], createdAt: str(p.createdAt),
    });
    const isMyCity = (r: Row): boolean => str(byId.get(str(r.cityId))?.ownerId) === accountId;
    const requests = store.all('Requests').filter((r) => byId.has(str(r.cityId)));
    const proposals = store.all('Proposals').filter((r) => byId.has(str(r.cityId)));
    return {
      liked: store.all('Likes').filter((l) => str(l.accountId) === accountId).map((l) => str(l.cityId)),
      name: str(find('Players', accountId)?.name),
      premium: premiumActive(find('Players', accountId), deps.now()),
      premiumUntil: premiumActive(find('Players', accountId), deps.now()) ? str(find('Players', accountId)?.premiumUntil) : '',
      premiumText: premiumActive(find('Players', accountId), deps.now()) ? premiumText(store) : '',
      cities: cities.filter((c) => str(c.ownerId) === accountId).map((c) => ({
        cityId: str(c.cityId), projectId: str(c.projectId), cityName: str(c.cityName), score: num(c.score), version: num(c.version), updatedAt: str(c.updatedAt), hidden: flag(c.hidden),
      })),
      incoming: requests.filter((r) => isMyCity(r) && str(r.status) === 'pending').map(toRequest),
      granted: requests.filter((r) => isMyCity(r) && str(r.status) === 'approved').map(toRequest),
      proposals: proposals.filter((p) => isMyCity(p) && str(p.status) === 'pending').map(toProposal),
      outgoing: requests.filter((r) => str(r.fromId) === accountId).map(toRequest),
      myProposals: proposals.filter((p) => str(p.fromId) === accountId).map(toProposal),
    };
  }

  /** Снимок собственного города — чтобы продолжить строить на другом устройстве. */
  function myCity(accountId: string, body: Record<string, unknown>): { version: number; projectId: string; snapshot: unknown } {
    const row = ownCity(accountId, body.cityId);
    return { version: num(row.version), projectId: str(row.projectId), snapshot: JSON.parse(store.readFile(str(row.fileId))) };
  }

  // ---------- один игрок на разных устройствах ----------
  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  function linkCreate(accountId: string, platform: Platform, body: Record<string, unknown>): { code: string; expiresAt: string } {
    ensurePlayer(accountId, platform, body.playerName);
    for (const c of store.all('LinkCodes')) if (str(c.accountId) === accountId || num(c.expiresMs) < deps.now()) store.remove('LinkCodes', str(c.codeHash));
    const random = deps.randomHex();
    let code = '';
    for (let i = 0; i < 10; i++) code += CODE_ALPHABET[parseInt(random.slice(i * 2, i * 2 + 2), 16) % CODE_ALPHABET.length];
    const expiresMs = deps.now() + LIMITS.linkCodeTtlMs;
    store.insert('LinkCodes', { codeHash: hexHash(code), accountId, expiresMs });
    return { code, expiresAt: new Date(expiresMs).toISOString() };
  }

  /** Устройство, на котором ввели код, переходит в учётную запись, где код получен; города и запросы переносятся. */
  function linkUse(who: Identity, accountId: string, body: Record<string, unknown>): { name: string } {
    if (deps.hit(`link:${who.id}`, 600) > LIMITS.linkAttempts) throw new ApiError('too_often', 'Слишком много попыток. Подождите 10 минут.');
    const code = str(body.code as Cell).toUpperCase().replace(/[\s-]+/g, '');
    const found = find('LinkCodes', hexHash(code));
    if (!found || num(found.expiresMs) < deps.now()) throw new ApiError('bad_code', 'Код недействителен или истёк');
    const target = str(found.accountId);
    if (target === accountId) throw new ApiError('same_account', 'Это код той же самой учётной записи');
    const name = nameOf(target);
    const banned = bannedAccounts();
    if (banned.has(accountId) || banned.has(target)) throw new ApiError('banned', 'Участие в рейтинге ограничено модератором');

    for (const c of store.all('Cities')) if (str(c.ownerId) === accountId) store.update('Cities', str(c.cityId), { ownerId: target, playerName: name });
    const cities = new Map(store.all('Cities').map((c) => [str(c.cityId), str(c.ownerId)]));
    for (const r of store.all('Requests')) {
      if (str(r.fromId) !== accountId) continue;
      const duplicate = store.all('Requests').some((x) => str(x.fromId) === target && str(x.cityId) === str(r.cityId));
      if (duplicate || cities.get(str(r.cityId)) === target) store.remove('Requests', str(r.requestId));
      else store.update('Requests', str(r.requestId), { fromId: target });
    }
    for (const p of store.all('Proposals')) {
      if (str(p.fromId) !== accountId) continue;
      if (cities.get(str(p.cityId)) === target) removeProposal(p);
      else store.update('Proposals', str(p.proposalId), { fromId: target });
    }
    for (const l of store.all('Links')) if (str(l.accountId) === accountId) store.update('Links', str(l.identity), { accountId: target });
    for (const identity of new Set([who.id, accountId])) {
      if (identity === target) continue;
      if (find('Links', identity)) store.update('Links', identity, { accountId: target });
      else store.insert('Links', { identity, accountId: target });
    }
    if (find('Players', accountId)) store.remove('Players', accountId);
    store.remove('LinkCodes', str(found.codeHash));
    return { name };
  }

  function dispatch(body: Record<string, unknown>): unknown {
    const action = str(body.action as Cell);
    if (action === 'ping') return { service: 'urbanist-rating', version: 1 };
    if (action === 'top') return top(body);
    if (action === 'city') return city(body);
    if (action === 'cars') return { cars: publicCars(store) };
    if (action === 'news') return publicNews(store);

    const who = verifyAuth(body.auth, deps.config, deps.crypto, deps.now());
    const accountId = accountOf(who);
    switch (action) {
        case 'photo': {
          const image = String(body.image ?? '');
          if (who.platform !== 'telegram' || !deps.sendPhoto) throw new ApiError('bad_request', 'Отправка фото доступна только в Telegram');
          if (deps.hit(`photo:${who.id}`, 600) > 10) throw new ApiError('too_often', 'Слишком много фото подряд. Подождите 10 минут.');
          if (image.length > 6_000_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) throw new ApiError('too_large', 'Фото не подходит для отправки');
          if (!deps.sendPhoto(who.id.slice(3), image.slice(23))) throw new ApiError('server', 'Telegram не принял фото. Напишите боту /start и повторите.');
          return { ok: true };
        }
      case 'me': return me(accountId);
      case 'setName': return { name: ensurePlayer(accountId, who.platform, body.playerName) };
      case 'publish': return publish(accountId, who.platform, body);
      case 'unpublish': return unpublish(accountId, body);
      case 'myCity': return myCity(accountId, body);
      case 'requestAccess': return requestAccess(accountId, who.platform, body);
      case 'resolveRequest': return resolveRequest(accountId, body);
      case 'submitProposal': return submitProposal(accountId, body);
      case 'proposal': return proposal(accountId, body);
      case 'resolveProposal': return resolveProposal(accountId, body);
      case 'like': return like(accountId, body);
      case 'view': return view(accountId, body);
      case 'linkCreate': return linkCreate(accountId, who.platform, body);
      case 'linkUse': return linkUse(who, accountId, body);
      case 'adSubmit': {
        if (bannedAccounts().has(accountId)) throw new ApiError('banned', 'Участие в рейтинге ограничено модератором');
        return submitAd(adCtx(accountId), accountId, body.image, String(body.cityId ?? ''), String(body.objectId ?? ''), body.slot);
      }
      case 'adStatus': {
        const hashes = new Set(Array.isArray(body.hashes) ? body.hashes.slice(0, 50).map(str) : []);
        return { ads: store.all('Moderation').filter((r) => hashes.has(str(r.hash))).map((r) => ({ hash: str(r.hash), status: str(r.status), reason: str(r.reason) })) };
      }
      case 'admin':
        if (!isAdmin(who.id)) throw new ApiError('forbidden', 'Нет доступа');
        return runAdmin(adCtx(who.id), body);
      case 'amIAdmin': return { admin: isAdmin(who.id) };
      default: throw new ApiError('bad_request', 'Неизвестное действие');
    }
  }

  return {
    handle(body: Record<string, unknown>): { ok: true; data: unknown } | { ok: false; error: { code: string; message: string } } {
      try {
        return { ok: true, data: dispatch(body) };
      } catch (e) {
        if (e instanceof ApiError) return { ok: false, error: { code: e.code, message: e.message } };
        if (e instanceof Error && (e.name === 'SnapshotError' || e.name === 'ProjectFormatError')) return { ok: false, error: { code: 'bad_request', message: e.message } };
        return { ok: false, error: { code: 'server', message: 'Ошибка сервера рейтинга' } };
      }
    },
  };
}
