import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { Crypto } from '../../server/auth';
import { createServer, TABLES, type Row, type ServerDeps, type Store, type TableName } from '../../server/core';

export const nodeCrypto: Crypto = {
  utf8: (text) => [...Buffer.from(text, 'utf8')],
  hmacSha256: (key, message) => [...createHmac('sha256', Buffer.from(key)).update(Buffer.from(message)).digest()],
  sha256: (message) => [...createHash('sha256').update(Buffer.from(message)).digest()],
};

export function memoryStore(): Store & { files: Map<string, string> } {
  const tables = new Map<TableName, Row[]>();
  const rows = (t: TableName): Row[] => tables.get(t) ?? (tables.set(t, []), tables.get(t)!);
  const files = new Map<string, string>();
  return {
    files,
    all: (t) => rows(t).map((r) => ({ ...r })),
    insert: (t, row) => { rows(t).push({ ...row }); },
    update(t, key, patch) { const r = rows(t).find((x) => String(x[TABLES[t][0]]) === key); if (r) Object.assign(r, patch); },
    remove(t, key) { const i = rows(t).findIndex((x) => String(x[TABLES[t][0]]) === key); if (i >= 0) rows(t).splice(i, 1); },
    writeFile(content) { const id = randomUUID(); files.set(id, content); return id; },
    readFile(id) { const f = files.get(id); if (f === undefined) throw new Error('нет файла'); return f; },
    deleteFile: (id) => { files.delete(id); },
  };
}

export const TG_TOKEN = '123456:TEST-token';
export const VK_KEY = 'vk-secure-key';
export const VK_APP = '51000000';

export function testServer() {
  const store = memoryStore();
  const clock = { ms: Date.parse('2026-12-01T10:00:00Z') };
  const hits = new Map<string, number>();
  const deps: ServerDeps = {
    store, crypto: nodeCrypto, config: { telegramBotToken: TG_TOKEN, vkSecureKey: VK_KEY, vkAppId: VK_APP },
    now: () => clock.ms, uuid: () => randomUUID(), randomHex: () => randomBytes(32).toString('hex'),
    hit: (k) => { const n = (hits.get(k) ?? 0) + 1; hits.set(k, n); return n; },
  };
  return { store, clock, server: createServer(deps) };
}

export function telegramInitData(userId: number, authDate: number, token = TG_TOKEN): string {
  const fields: Record<string, string> = { auth_date: String(authDate), query_id: 'q', user: JSON.stringify({ id: userId, first_name: 'Тест & Ко' }) };
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

export function vkLaunchParams(userId: number, ts: number, key = VK_KEY): string {
  const params: Record<string, string> = { vk_user_id: String(userId), vk_app_id: VK_APP, vk_ts: String(ts), vk_platform: 'mobile_web', vk_access_token_settings: 'friends,photos', vk_language: 'ru' };
  const check = Object.keys(params).sort().map((k) => `${k}=${encodeURIComponent(params[k])}`).join('&');
  const sign = createHmac('sha256', key).update(check).digest('base64url');
  return `?${new URLSearchParams({ ...params, sign, utm: 'x' }).toString()}`;
}
