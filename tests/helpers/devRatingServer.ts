/** Локальный сервер рейтинга для разработки (данные в памяти): npm run dev:rating, затем VITE_RATING_URL=http://localhost:8787 */
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer as createRatingServer } from '../../server/core';
import { memoryStore, nodeCrypto, TG_TOKEN } from './ratingServer';

// Только для проверки на своём компьютере: здесь админом считается любой вход, данные живут в памяти и пропадают при остановке.
const clock = { ms: Date.now() };
const hits = new Map<string, number>();
const server = createRatingServer({
  store: memoryStore(), crypto: nodeCrypto, config: { telegramBotToken: TG_TOKEN, adminIds: { includes: () => true } as unknown as string[] },
  now: () => clock.ms, uuid: () => randomUUID(), randomHex: () => randomBytes(32).toString('hex'),
  hit: (k) => { const n = (hits.get(k) ?? 0) + 1; hits.set(k, n); return n; },
});
createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    clock.ms = Date.now();
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    let parsed: Record<string, unknown> = {};
    try { parsed = JSON.parse(body); } catch { /* GET */ }
    res.end(JSON.stringify(server.handle(parsed)));
  });
}).listen(8787, () => console.log('rating dev server: http://localhost:8787'));
