// Try the relay on this computer only (nothing is hosted, links are kept in memory):
//   node relay/local.mjs <key of at least 16 characters> [port]
import http from 'node:http';
import { handle } from './worker.mjs';
const KEY = process.argv[2] || ''; const port = Number(process.argv[3]) || 8787;
if (KEY.length < 16) { console.error('Give a key of at least 16 characters.'); process.exit(1); }
const mem = new Map();
const env = { KEY, INBOX: { get: async (k) => (mem.has(k) ? mem.get(k) : null), put: async (k, v) => { mem.set(k, v); } } };
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await handle(new Request('http://127.0.0.1:' + port + req.url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
}).listen(port, '127.0.0.1', () => console.log('relay on http://127.0.0.1:' + port));
