/** Локальный сервер рейтинга для разработки (данные в памяти): npm run dev:rating, затем VITE_RATING_URL=http://localhost:8787 */
import { createServer } from 'node:http';
import { testServer } from './ratingServer';

const { server, clock } = testServer();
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
