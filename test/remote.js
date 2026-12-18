// Phone inbox + phone approval tests. Telegram and Notion are replaced by a scripted fetch, so nothing leaves this computer.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createHub } = require('../src/core');
const { createInbox } = require('../src/inbox');
const { createRemote, parseShare, notionItem, databaseId } = require('../src/remote');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const until = async (fn, ms = 1500) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting'); await new Promise((r) => setTimeout(r, 5)); } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-'));

// A fake Telegram: getUpdates hands out queued updates one batch at a time, everything else is recorded.
function fakeTelegram() {
  const calls = []; const queue = []; let waiter = null; let id = 100;
  const push = (u) => { queue.push({ update_id: ++id, ...u }); if (waiter) { const w = waiter; waiter = null; w(); } };
  const fetchImpl = async (url, opt) => {
    const method = url.split('/').pop(); const body = JSON.parse(opt.body || '{}');
    const ok = (result) => ({ json: async () => ({ ok: true, result }) });
    if (method === 'getMe') return ok({ username: 'my_rabei_bot' });
    if (method === 'getUpdates') {
      if (!queue.length) await new Promise((res, rej) => { waiter = res; opt.signal.addEventListener('abort', () => rej(new Error('aborted'))); });
      return ok(queue.splice(0));
    }
    calls.push({ method, body });
    return ok({ message_id: 500 + calls.length });
  };
  return { fetchImpl, push, calls };
}
const msg = (chat, text, mid = 1) => ({ message: { message_id: mid, chat: { id: chat }, text } });

(async () => {
  await t('a shared message becomes a link plus the note around it', async () => {
    assert.deepEqual(parseShare('love the hook https://www.instagram.com/reel/Abc123/?igsh=x. '), { url: 'https://www.instagram.com/reel/Abc123/?igsh=x', note: 'love the hook' });
    assert.equal(parseShare('no link here'), null);
  });

  await t('inbox: saves to disk, newest first, the same share is not added twice, done and clear work', async () => {
    const file = path.join(tmp(), 'inbox.json');
    const a = createInbox({ file });
    assert.ok(a.add({ url: 'https://a.example/1', note: '', source: 'telegram', extId: 't1' }));
    assert.equal(a.add({ url: 'https://a.example/1', note: '', source: 'telegram', extId: 't1' }), null);
    const second = a.add({ url: 'https://a.example/2', note: 'n', source: 'notion', extId: 'n1' });
    assert.deepEqual(a.list().map((e) => e.url), ['https://a.example/2', 'https://a.example/1']);
    a.done(second.id); assert.equal(a.open, 1);
    a.flush();
    const b = createInbox({ file }); assert.equal(b.list().length, 2); assert.equal(b.list()[0].done, true);
    b.clear(); assert.equal(b.list().length, 0);
  });

  await t('telegram: strangers are ignored until the pairing code is sent, then links land in the inbox', async () => {
    const dir = tmp(); const tg = fakeTelegram();
    const inbox = createInbox({ file: path.join(dir, 'inbox.json') });
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox, hub: createHub(), fetchImpl: tg.fetchImpl });
    r.configure({ channel: 'telegram', telegramToken: '123:abc' });
    await until(() => r.status().telegram.bot === 'my_rabei_bot');
    const code = r.status().telegram.code; assert.match(code, /^\d{6}$/);
    tg.push(msg(999, 'https://evil.example/x'));        // not paired: ignored
    tg.push(msg(42, code));
    await until(() => r.status().telegram.paired);
    assert.equal(r.status().telegram.code, null);
    assert.equal(inbox.list().length, 0);
    tg.push(msg(999, 'https://evil.example/y', 7));     // someone else's chat: still ignored
    tg.push(msg(42, 'nice one https://www.instagram.com/reel/Zz9/', 8));
    await until(() => inbox.list().length === 1);
    assert.deepEqual([inbox.list()[0].url, inbox.list()[0].note, inbox.list()[0].source], ['https://www.instagram.com/reel/Zz9/', 'nice one', 'telegram']);
    assert.ok(!JSON.stringify(r.status()).includes('123:abc'), 'the token is never sent to the widget');
    r.stop();
  });

  await t('telegram: a permission request is sent to the phone and Allow there answers the agent', async () => {
    const dir = tmp(); const tg = fakeTelegram(); const hub = createHub();
    fs.writeFileSync(path.join(dir, 'remote.json'), JSON.stringify({ channel: 'telegram', telegram: { token: '1:a', chatId: 42, approvals: true }, notion: {} }));
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox: createInbox({ file: path.join(dir, 'i.json') }), hub, fetchImpl: tg.fetchImpl });
    r.start();
    const answer = hub.ingest({ session_id: 's1', hook_event_name: 'PermissionRequest', cwd: '/w/shop', tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await new Promise((res) => setImmediate(res)); r.sync();
    await until(() => tg.calls.some((c) => c.method === 'sendMessage'));
    const sent = tg.calls.find((c) => c.method === 'sendMessage').body;
    assert.equal(sent.chat_id, 42); assert.ok(sent.text.includes('npm test'));
    const allow = sent.reply_markup.inline_keyboard[0][0].callback_data;
    tg.push({ callback_query: { id: 'q0', data: allow, message: { message_id: 501, chat: { id: 999 } } } }); // a stranger pressing it does nothing
    tg.push({ callback_query: { id: 'q1', data: allow, message: { message_id: 501, chat: { id: 42 } } } });
    const out = await answer;
    assert.deepEqual(out.hookSpecificOutput.decision, { behavior: 'allow' });
    r.stop();
  });

  await t('telegram: with the Arabic interface, the bot writes in Arabic', async () => {
    const dir = tmp(); const tg = fakeTelegram(); const hub = createHub();
    fs.writeFileSync(path.join(dir, 'remote.json'), JSON.stringify({ channel: 'telegram', telegram: { token: '1:a', chatId: 42, approvals: true }, notion: {} }));
    const inbox = createInbox({ file: path.join(dir, 'i.json') });
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox, hub, fetchImpl: tg.fetchImpl, lang: () => 'ar' });
    r.start();
    hub.ingest({ session_id: 's1', hook_event_name: 'PermissionRequest', cwd: '/w/shop', session_title: 'Cart fix', tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await new Promise((res) => setImmediate(res)); r.sync();
    await until(() => tg.calls.some((c) => c.method === 'sendMessage'));
    const sent = tg.calls.find((c) => c.method === 'sendMessage').body;
    assert.ok(sent.text.includes('يحتاج إلى إذن') && sent.text.includes('Cart fix') && sent.text.includes('npm test'));
    assert.deepEqual(sent.reply_markup.inline_keyboard[0].map((b) => b.text), ['✅ سماح', '⛔ رفض']);
    tg.push(msg(42, 'look https://www.instagram.com/reel/AR1/', 7));
    await until(() => inbox.list().length === 1);
    await until(() => tg.calls.some((c) => c.method === 'sendMessage' && /تم الحفظ/.test(c.body.text)));
    r.stop();
  });
  await t('telegram: with approvals switched off nothing about the agent is sent', async () => {
    const dir = tmp(); const tg = fakeTelegram(); const hub = createHub();
    fs.writeFileSync(path.join(dir, 'remote.json'), JSON.stringify({ channel: 'telegram', telegram: { token: '1:a', chatId: 42, approvals: false }, notion: {} }));
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox: createInbox({ file: path.join(dir, 'i.json') }), hub, fetchImpl: tg.fetchImpl });
    r.start();
    hub.ingest({ session_id: 's1', hook_event_name: 'PermissionRequest', cwd: '/w', tool_name: 'Bash', tool_input: { command: 'secret' } });
    await new Promise((res) => setImmediate(res)); r.sync();
    await new Promise((res) => setTimeout(res, 40));
    assert.equal(tg.calls.length, 0);
    r.stop();
  });

  await t('notion: a page is read from whichever columns hold the link and the note', async () => {
    assert.equal(databaseId('https://www.notion.so/me/Reel-Inbox-0a1b2c3d4e5f60718293a4b5c6d7e8f9?v=1'), '0a1b2c3d4e5f60718293a4b5c6d7e8f9');
    const page = { id: 'p1', properties: {
      Name: { type: 'title', title: [{ plain_text: 'Hook idea' }] },
      Link: { type: 'url', url: 'https://www.instagram.com/reel/Q1/' },
      'What I liked': { type: 'rich_text', rich_text: [{ plain_text: 'the first 2 seconds' }] } } };
    assert.deepEqual(notionItem(page), { url: 'https://www.instagram.com/reel/Q1/', note: 'the first 2 seconds', extId: 'n:p1' });
    const titleOnly = { id: 'p2', properties: { Name: { type: 'title', title: [{ plain_text: 'https://x.example/v see pacing' }] } } };
    assert.deepEqual(notionItem(titleOnly), { url: 'https://x.example/v', note: 'see pacing', extId: 'n:p2' });
    assert.equal(notionItem({ id: 'p3', properties: { Name: { type: 'title', title: [{ plain_text: 'no link' }] } } }), null);
  });

  await t('notion: new pages in the database land in the inbox once', async () => {
    const dir = tmp(); const seen = [];
    const fetchImpl = async (url, opt) => { seen.push({ url, auth: opt.headers.authorization, body: JSON.parse(opt.body) });
      return { ok: true, json: async () => ({ results: [{ id: 'p1', properties: { Link: { type: 'url', url: 'https://www.instagram.com/reel/N1/' } } }] }) }; };
    const inbox = createInbox({ file: path.join(dir, 'inbox.json') });
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox, hub: createHub(), fetchImpl, pollMs: 15 });
    r.configure({ channel: 'notion', notionToken: 'ntn_x', notionDatabase: '0a1b2c3d4e5f60718293a4b5c6d7e8f9' });
    await until(() => seen.length >= 3);
    assert.equal(inbox.list().length, 1); assert.equal(inbox.list()[0].source, 'notion');
    assert.ok(seen[0].url.endsWith('/v1/databases/0a1b2c3d4e5f60718293a4b5c6d7e8f9/query')); assert.equal(seen[0].auth, 'Bearer ntn_x');
    assert.ok(seen[0].body.filter.created_time.on_or_after, 'only pages added after setup are read');
    assert.equal(r.status().notion.ok, true);
    r.stop();
  });

  // The relay is the same code that gets deployed; here it runs in memory.
  const { handle } = await import('../relay/worker.mjs');
  const KEY = 'k'.repeat(32);
  const fakeKV = () => { const m = new Map(); return { get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, v); }, m }; };
  const call = (env, method, p, body, key = KEY) => handle(new Request('https://relay.example' + p, { method, headers: key ? { authorization: 'Bearer ' + key } : {}, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);

  await t('relay: without the key nothing can be added or read; a short key never works', async () => {
    const env = { KEY, INBOX: fakeKV() };
    assert.equal((await call(env, 'POST', '/send', { url: 'https://a.example' }, '')).status, 401);
    assert.equal((await call(env, 'GET', '/pull', undefined, 'wrong'.repeat(7).slice(0, 32))).status, 401);
    assert.equal((await call({ KEY: 'short', INBOX: fakeKV() }, 'GET', '/pull', undefined, 'short')).status, 401);
    assert.equal(env.INBOX.m.size, 0);
    assert.equal((await call(env, 'GET', '/', undefined, '')).status, 200, 'the health check says nothing private');
  });
  await t('relay: a sent link waits until it is collected and acknowledged', async () => {
    const env = { KEY, INBOX: fakeKV() };
    assert.equal((await call(env, 'POST', '/send', { url: 'https://www.instagram.com/reel/R1/', note: 'pacing' })).status, 200);
    assert.equal((await call(env, 'POST', '/send', 'look https://www.instagram.com/reel/R2/ great hook')).status, 200, 'plain shared text works too');
    assert.equal((await call(env, 'POST', '/send', { url: 'not a link' })).status, 400);
    const items = (await (await call(env, 'GET', '/pull')).json()).items;
    assert.deepEqual(items.map((e) => [e.url, e.note]), [['https://www.instagram.com/reel/R1/', 'pacing'], ['https://www.instagram.com/reel/R2/', 'look great hook']]);
    await call(env, 'POST', '/ack', { ids: [items[0].id] });
    assert.equal((await (await call(env, 'GET', '/pull')).json()).items.length, 1);
  });
  await t('relay: a link waits 7 days at most, and at most 100 wait (the oldest is dropped first)', async () => {
    const env = { KEY, INBOX: fakeKV() };
    const day = 24 * 3600 * 1000;
    env.INBOX.m.set('pending', JSON.stringify([
      { id: 'old', url: 'https://www.instagram.com/reel/OLD/', note: '', at: Date.now() - 7 * day - 1000 },
      { id: 'six', url: 'https://www.instagram.com/reel/SIX/', note: '', at: Date.now() - 6 * day },
    ]));
    const left = (await (await call(env, 'GET', '/pull')).json()).items;
    assert.deepEqual(left.map((e) => e.id), ['six'], 'a link sent over 7 days ago is gone; one sent 6 days ago still waits');
    for (let i = 0; i < 105; i++) await call(env, 'POST', '/send', { url: 'https://www.instagram.com/reel/N' + i + '/' });
    const all = (await (await call(env, 'GET', '/pull')).json()).items;
    assert.equal(all.length, 100);
    assert.equal(all[0].url, 'https://www.instagram.com/reel/N5/', 'the six oldest were dropped');
    assert.equal(all[99].url, 'https://www.instagram.com/reel/N104/');
  });
  await t('relay channel: ربعي collects from the relay once, then clears it there', async () => {
    const dir = tmp(); const env = { KEY, INBOX: fakeKV() };
    const fetchImpl = (url, opt) => handle(new Request(url, opt), env);
    const inbox = createInbox({ file: path.join(dir, 'inbox.json') });
    const r = createRemote({ file: path.join(dir, 'remote.json'), inbox, hub: createHub(), fetchImpl, pollMs: 15 });
    assert.equal(r.configure({ channel: 'relay', relayUrl: 'http://example.com', relayKey: KEY }).ok, false, 'a plain http address is refused');
    assert.equal(r.configure({ channel: 'relay', relayUrl: 'https://relay.example/', relayKey: KEY }).ok, true);
    await call(env, 'POST', '/send', { url: 'https://www.instagram.com/reel/R9/', note: 'from phone' });
    await until(() => inbox.list().length === 1);
    assert.deepEqual([inbox.list()[0].url, inbox.list()[0].note, inbox.list()[0].source], ['https://www.instagram.com/reel/R9/', 'from phone', 'relay']);
    await until(() => JSON.parse(env.INBOX.m.get('pending')).length === 0);
    assert.ok(fs.existsSync(path.join(dir, 'inbox.json')), 'the links were saved on this computer before the relay forgot them');
    assert.equal(r.status().relay.ok, true);
    assert.ok(!JSON.stringify(r.status()).includes(KEY));
    r.stop();
  });

  console.log(`\n${n} tests passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
