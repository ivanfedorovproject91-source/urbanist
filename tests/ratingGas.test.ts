import { readFileSync } from 'node:fs';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
// @ts-expect-error сценарий сборки без описаний типов
import { bundleServer } from '../server/build.mjs';
import { row, snapshotOf } from './helpers/cityFixtures';
import { TG_TOKEN, telegramInitData } from './helpers/ratingServer';

/** Имитация сервисов Google: достаточная, чтобы выполнить собранный Code.gs целиком. */
function google() {
  const sheets = new Map<string, unknown[][]>();
  const files = new Map<string, string>();
  const props = new Map<string, string>([['TELEGRAM_BOT_TOKEN', TG_TOKEN]]);
  const cache = new Map<string, string>();
  const formulas: string[] = [];
  // как в Таблицах: апостроф означает «это текст», строка с «=» без него стала бы формулой
  const store = (v: unknown): unknown => {
    if (typeof v !== 'string') return v;
    if (v.startsWith("'")) return v.slice(1);
    if (v.startsWith('=')) formulas.push(v);
    return v;
  };
  const sheet = (data: unknown[][]) => ({
    appendRow: (r: unknown[]) => { data.push(r.map(store)); },
    setFrozenRows: () => {},
    getDataRange: () => ({ getValues: () => data.map((r) => [...r]) }),
    getRange: (line: number) => ({ setValues: (v: unknown[][]) => { data[line - 1] = v[0].map(store); } }),
    deleteRow: (line: number) => { data.splice(line - 1, 1); },
  });
  const signed = (b: Buffer) => [...b].map((x) => (x > 127 ? x - 256 : x));
  const bytes = (a: number[]) => Buffer.from(a.map((x) => x & 0xff));
  const file = (id: string) => ({ getId: () => id, getBlob: () => ({ getDataAsString: () => files.get(id) }), setTrashed: () => { files.delete(id); } });
  const folder = { getId: () => 'folder', createFile: (_n: string, content: string) => { const id = randomUUID(); files.set(id, content); return file(id); } };
  const context = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n: string) => (sheets.has(n) ? sheet(sheets.get(n)!) : null),
        insertSheet: (n: string) => { sheets.set(n, []); return sheet(sheets.get(n)!); },
      }),
      flush: () => {},
    },
    DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: file },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.get(k) ?? null, put: (k: string, v: string) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text: string) => ({ setMimeType: () => ({ text }) }) },
    Utilities: {
      getUuid: () => randomUUID(),
      newBlob: (s: string) => ({ getBytes: () => signed(Buffer.from(s, 'utf8')) }),
      computeHmacSha256Signature: (value: number[], key: number[]) => signed(createHmac('sha256', bytes(key)).update(bytes(value)).digest()),
      computeDigest: (_a: unknown, value: number[]) => signed(createHash('sha256').update(bytes(value)).digest()),
      DigestAlgorithm: { SHA_256: 'sha256' },
    },
  };
  return { context, sheets, files, formulas };
}

describe('собранный сервер Google Apps Script', () => {
  it('файл в репозитории соответствует исходникам (иначе: npm run build:server)', async () => {
    expect(readFileSync('google-sheets-server/Code.gs', 'utf8')).toBe(await bundleServer());
  });

  it('публикует город в таблицу и отдаёт рейтинг; имя не становится формулой', () => {
    const g = google();
    const ctx = vm.createContext(g.context);
    vm.runInContext(readFileSync('google-sheets-server/Code.gs', 'utf8'), ctx);
    const post = (body: unknown) => {
      (ctx as Record<string, unknown>).input = { postData: { contents: JSON.stringify(body) } };
      return JSON.parse((vm.runInContext('doPost(input)', ctx) as { text: string }).text);
    };
    vm.runInContext('setup()', ctx);
    const auth = { type: 'telegram', data: telegramInitData(5, Math.floor(Date.now() / 1000)) };
    const published = post({ action: 'publish', auth, playerName: '=IMPORTXML("x")', projectId: '2026-01-01', snapshot: snapshotOf('=1+1', row(8)) });
    expect(published).toMatchObject({ ok: true, data: { place: 1, version: 1 } });
    const top = post({ action: 'top' });
    expect(top.data.rows[0]).toMatchObject({ playerName: '=IMPORTXML("x")', cityName: '=1+1' });
    expect(post({ action: 'me', auth }).data.cities[0].projectId).toBe('2026-01-01');
    expect(post({ action: 'city', cityId: published.data.cityId }).data.snapshot.objects).toHaveLength(8);
    expect(g.formulas).toEqual([]);
    expect(g.files.size).toBe(1);
  });
});
