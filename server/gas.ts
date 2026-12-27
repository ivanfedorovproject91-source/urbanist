/**
 * Адаптер для Google Apps Script: Google Таблица — листы с данными, Google Диск — файлы городов
 * (в одну ячейку помещается не больше 50 000 символов, а город занимает мегабайты).
 * Собирается в один файл google-sheets-server/Code.gs командой `npm run build:server`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServer, MAX_BODY_CHARS, MAX_UNPACKED_CHARS, READ_ONLY_ACTIONS, TABLES, type Cell, type Row, type ServerDeps, type Store, type TableName } from './core';

declare const SpreadsheetApp: any;
declare const DriveApp: any;
declare const PropertiesService: any;
declare const CacheService: any;
declare const LockService: any;
declare const ContentService: any;
declare const Utilities: any;

declare const UrlFetchApp: { fetch(url: string, options: Record<string, unknown>): { getResponseCode(): number } };
const FOLDER_PROPERTY = 'CITY_FOLDER_ID';

/** Любая строка пишется как текст: имя вида «=ФОРМУЛА()» не должно стать формулой, а дата — датой. */
const toCell = (v: Cell): Cell => (typeof v === 'string' && v !== '' ? `'${v}` : v);

function sheetStore(): Store {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const cache = new Map<TableName, { sheet: any; header: string[]; rows: Row[] }>();

  const open = (table: TableName) => {
    let t = cache.get(table);
    if (t) return t;
    let sheet = book.getSheetByName(table);
    if (!sheet) {
      sheet = book.insertSheet(table);
      sheet.appendRow([...TABLES[table]]);
      sheet.setFrozenRows(1);
    }
    const values: Cell[][] = sheet.getDataRange().getValues();
    let header = values[0].map(String);
    // новые столбцы дописываются справа: существующие данные не затрагиваются
    const missing = TABLES[table].filter((h) => !header.includes(h));
    if (missing.length) {
      sheet.getRange(1, header.length + 1, 1, missing.length).setValues([[...missing]]);
      header = [...header, ...missing];
    }
    const rows = values.slice(1).map((line) => Object.fromEntries(header.map((h, i) => [h, line[i]])) as Row);
    t = { sheet, header, rows };
    cache.set(table, t);
    return t;
  };

  const indexOf = (table: TableName, key: string): number => {
    const t = open(table);
    return t.rows.findIndex((r) => String(r[TABLES[table][0]]) === key);
  };

  const folder = () => {
    const props = PropertiesService.getScriptProperties();
    const id = props.getProperty(FOLDER_PROPERTY);
    if (id) return DriveApp.getFolderById(id);
    const created = DriveApp.createFolder('URBANIST — города рейтинга');
    props.setProperty(FOLDER_PROPERTY, created.getId());
    return created;
  };

  return {
    all: (table) => open(table).rows.map((r) => ({ ...r })),
    insert(table, row) {
      const t = open(table);
      t.sheet.appendRow(t.header.map((h) => toCell(row[h] ?? '')));
      t.rows.push({ ...row });
    },
    update(table, key, patch) {
      const i = indexOf(table, key);
      if (i < 0) return;
      const t = open(table);
      t.rows[i] = { ...t.rows[i], ...patch };
      t.sheet.getRange(i + 2, 1, 1, t.header.length).setValues([t.header.map((h) => toCell(t.rows[i][h] ?? ''))]);
    },
    remove(table, key) {
      const i = indexOf(table, key);
      if (i < 0) return;
      const t = open(table);
      t.sheet.deleteRow(i + 2);
      t.rows.splice(i, 1);
    },
    writeFile: (content) => folder().createFile(`city-${Utilities.getUuid()}.json`, content, 'application/json').getId(),
    readFile: (id) => DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'),
    deleteFile(id) {
      try { DriveApp.getFileById(id).setTrashed(true); } catch { /* файл уже удалён вручную */ }
    },
  };
}

function deps(): ServerDeps {
  const props = PropertiesService.getScriptProperties();
  const signed = (bytes: number[]): number[] => bytes.map((b) => (b > 127 ? b - 256 : b));
  const unsigned = (bytes: number[]): number[] => bytes.map((b) => b & 0xff);
  return {
    store: sheetStore(),
    crypto: {
      utf8: (text) => unsigned(Utilities.newBlob(text).getBytes()),
      hmacSha256: (key, message) => unsigned(Utilities.computeHmacSha256Signature(signed(message), signed(key))),
      sha256: (message) => unsigned(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signed(message))),
    },
    config: {
      telegramBotToken: props.getProperty('TELEGRAM_BOT_TOKEN') || undefined,
      vkSecureKey: props.getProperty('VK_SECURE_KEY') || undefined,
      vkAppId: props.getProperty('VK_APP_ID') || undefined,
      // по умолчанию — Telegram владельца проекта; свои значения можно задать свойством ADMIN_IDS (через запятую)
      adminIds: (props.getProperty('ADMIN_IDS') || 'tg:495666166').split(',').map((s: string) => s.trim()).filter(Boolean),
    },
    now: () => Date.now(),
    uuid: () => Utilities.getUuid(),
    randomHex: () => `${Utilities.getUuid()}${Utilities.getUuid()}`.replace(/-/g, ''),
    sendPhoto(chatId, base64) {
      const res = UrlFetchApp.fetch(`https://api.telegram.org/bot${props.getProperty('TELEGRAM_BOT_TOKEN')}/sendDocument`, {
        method: 'post', muteHttpExceptions: true,
        payload: { chat_id: chatId, document: Utilities.newBlob(Utilities.base64Decode(base64), 'image/jpeg', 'urbanist.jpg') },
      });
      return res.getResponseCode() === 200;
    },
    hit(key, ttlSeconds) {
      const cache = CacheService.getScriptCache();
      const next = Number(cache.get(`hit:${key}`) || 0) + 1;
      cache.put(`hit:${key}`, String(next), ttlSeconds);
      return next;
    },
  };
}

const reply = (value: unknown) => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
const failure = (code: string, message: string) => reply({ ok: false, error: { code, message } });

export function doGet() {
  return reply({ ok: true, data: { service: 'urbanist-rating', version: 1 } });
}

export function doPost(e: any) {
  const text: string = e?.postData?.contents ?? '';
  if (text.length > MAX_BODY_CHARS) return failure('too_large', 'Слишком большой запрос');
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return failure('bad_request', 'Некорректный запрос'); }
  if (!body || typeof body !== 'object') return failure('bad_request', 'Некорректный запрос');
  // большие города приходят сжатыми (gzip в base64): распаковываем и разбираем как обычный запрос
  if (typeof body.z === 'string') {
    try {
      const unpacked = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(body.z), 'application/x-gzip')).getDataAsString('UTF-8');
      if (unpacked.length > MAX_UNPACKED_CHARS) return failure('too_large', 'Город слишком большой для рейтинга');
      body = JSON.parse(unpacked);
    } catch { return failure('bad_request', 'Не удалось распаковать запрос'); }
    if (!body || typeof body !== 'object') return failure('bad_request', 'Некорректный запрос');
  }

  // Изменения выполняются по очереди, чтобы два игрока не перезаписали строки друг друга.
  const lock = READ_ONLY_ACTIONS.has(String(body.action)) ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(25_000)) return failure('busy', 'Сервер занят. Повторите через минуту.');
  try {
    const result = createServer(deps()).handle(body);
    if (lock) SpreadsheetApp.flush();
    return reply(result);
  } catch {
    return failure('server', 'Ошибка сервера рейтинга');
  } finally {
    lock?.releaseLock();
  }
}

/** Запустите один раз из редактора: создаст листы и попросит нужные разрешения Google. */
export function setup(): void {
  // запрашивает разрешение на обращение к Telegram
  if (typeof UrlFetchApp !== 'undefined') UrlFetchApp.fetch('https://api.telegram.org', { muteHttpExceptions: true });
  const store = sheetStore();
  for (const table of Object.keys(TABLES) as TableName[]) store.all(table);
  const id = store.writeFile('{}');
  store.deleteFile(id);
}
