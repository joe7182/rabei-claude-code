// ربعي relay — a tiny mailbox between your phone and your computer.
// The phone POSTs a link here; ربعي on your computer collects it. Nothing else is stored.
// Runs on Cloudflare Workers (free plan) with one KV namespace bound as INBOX and one secret named KEY.
// Deploy your own copy: the key is yours, and only someone holding it can add or read links.

const MAX_PENDING = 100;            // links waiting to be collected; past this, the oldest waiting link is dropped
const TTL_SECONDS = 7 * 24 * 3600;  // each uncollected link is dropped 7 days after it was sent
const URL_RE = /https?:\/\/[^\s<>"']+/i;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function authed(req, env) {
  const h = req.headers.get('authorization') || '';
  const got = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  const key = String(env.KEY || '');
  if (key.length < 16 || got.length !== key.length) return false; // a short or missing key never opens the door
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

// A link older than TTL_SECONDS is dropped when the list is next read, so every link gets its own 7 days.
// (The storage's own expiry also clears the whole list once nothing has been sent or collected for 7 days.)
const load = async (env, now = Date.now()) => {
  try {
    const v = JSON.parse((await env.INBOX.get('pending')) || '[]');
    return Array.isArray(v) ? v.filter((e) => e && Number.isFinite(e.at) && now - e.at < TTL_SECONDS * 1000) : [];
  } catch { return []; }
};
const store = (env, items) => env.INBOX.put('pending', JSON.stringify(items), { expirationTtl: TTL_SECONDS });

export async function handle(req, env) {
  const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
  if (req.method === 'GET' && path === '/') return json({ ok: true, service: 'rabei-relay' });
  if (!authed(req, env)) return json({ ok: false, error: 'unauthorized' }, 401);

  if (req.method === 'POST' && path === '/send') {
    const raw = (await req.text()).slice(0, 4000);
    let url = ''; let note = '';
    try { const b = JSON.parse(raw); url = String(b.url || b.text || ''); note = String(b.note || ''); } catch { url = raw; }
    const m = URL_RE.exec(url);
    if (!m) return json({ ok: false, error: 'no link found' }, 400);
    if (!note) note = url.replace(m[0], ' ').replace(/\s+/g, ' ').trim(); // text shared around the link
    const item = { id: crypto.randomUUID(), url: m[0].replace(/[).,;!?]+$/, '').slice(0, 2000), note: note.slice(0, 500), at: Date.now() };
    const items = await load(env);
    items.push(item);
    await store(env, items.slice(-MAX_PENDING));
    return json({ ok: true, id: item.id });
  }
  if (req.method === 'GET' && path === '/pull') return json({ ok: true, items: await load(env) });
  if (req.method === 'POST' && path === '/ack') {
    let ids = [];
    try { ids = (JSON.parse(await req.text()).ids || []).map(String); } catch { return json({ ok: false, error: 'bad json' }, 400); }
    const items = await load(env);
    const left = items.filter((e) => !ids.includes(e.id));
    if (left.length !== items.length) await store(env, left);
    return json({ ok: true, left: left.length });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

export default { fetch: handle };
