// Robustness tests for the local server: garbage requests, every action with wrong types, quick conflicting
// actions, closing in the middle of a read, and damaged files on start. Everything runs against temp folders;
// terminals, window focus and settings files are replaced so nothing outside the temp folders is touched.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-robust-'));
process.env.CLAUDE_CONFIG_DIR = path.join(root, 'claude'); // Connect / plan usage write here, never to the real settings
const platform = require('../src/platform');
const launches = []; platform.launch = async (r) => { launches.push(r); return { ok: false, error: 'test: no terminal' }; };
platform.focus = async () => ({ ok: false, error: 'test: no window' });
platform.pidOfPort = async () => null;
const { start } = require('../src/server');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let port = 47940;
const tools = { ytdlp: 'yt', ffmpeg: 'ff', whisper: { cmd: 'py', pre: [] } };
function boot(dir, extra = {}) {
  const f = (x) => path.join(dir, x);
  const p = port++;
  const srv = start({ port: p, logFile: extra.logFile || '', historyFile: f('history.json'), inboxFile: f('inbox.json'), remoteFile: f('remote.json'), prefsFile: f('prefs.json'),
    agentFiles: { codex: f('codex.json'), gemini: f('gemini.json'), cursor: f('cursor.json') },
    reader: { dir: f('reads'), modelDir: f('models'), findTools: () => tools, run: async () => ({ code: 1, stdout: '', stderr: 'ERROR: test' }), ...(extra.reader || {}) } });
  const req = (method, pth, body, headers = {}) => new Promise((ok, no) => {
    const r = http.request({ host: '127.0.0.1', port: p, path: pth, method, headers: { 'x-rabei': '1', 'content-type': 'application/json', ...headers } }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => ok({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    r.on('error', no); if (body !== undefined) r.write(body); r.end();
  });
  return { srv, port: p, req, file: f };
}
const GARBAGE = [undefined, null, true, false, 0, -1, 1.5, 1e300, '', 'x', 'x'.repeat(20000), [], ['C:\\'], [1, 2], {}, { a: 1 }, '__proto__', 'constructor', 'toString', '../../etc', 'C:\\'];
const FIELDS = ['on', 'id', 'lang', 'volume', 'days', 'key', 'name', 'cwd', 'prompt', 'inboxId', 'quiet', 'reqId', 'decision', 'answers'];
const TYPES = ['focus', 'sound', 'sound-volume', 'sound-event', 'fold', 'character', 'lang', 'island', 'connect', 'disconnect', 'agent-connect', 'launch', 'usage', 'demo',
  'clear-history', 'shortcut', 'shortcut-reset', 'keyboard-allow', 'history-days', 'inbox-done', 'inbox-remove', 'inbox-clear', 'reader', 'reader-lang', 'read-item',
  'permission', 'answer', 'dismiss', 'nope', '', '__proto__', 'constructor'];
function checkPrefs(file) {
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(p && typeof p === 'object' && !Array.isArray(p), 'prefs is an object');
  for (const k of ['sound', 'folded', 'island']) assert.equal(typeof p[k], 'boolean', k);
  if (p.lang !== undefined) assert.ok(['ar', 'en'].includes(p.lang), 'lang ' + p.lang);
  if (p.character !== undefined) assert.match(p.character, /^[a-z0-9-]{1,20}$/, 'character');
  if (p.soundVolume !== undefined) assert.ok(Number.isFinite(p.soundVolume) && p.soundVolume >= 0 && p.soundVolume <= 100, 'volume');
  if (p.historyDays !== undefined) assert.ok(Number.isInteger(p.historyDays) && p.historyDays > 0, 'historyDays ' + p.historyDays);
  if (p.readLang !== undefined) assert.ok(['auto', 'ar', 'en'].includes(p.readLang));
  if (p.lastCwd !== undefined) assert.equal(typeof p.lastCwd, 'string');
  if (p.shortcuts !== undefined) for (const [k, v] of Object.entries(p.shortcuts)) { assert.ok(!['__proto__', 'constructor', 'toString'].includes(k), 'shortcut ' + k); assert.equal(typeof v.on, 'boolean'); assert.equal(typeof v.key, 'string'); }
  if (p.soundEvents !== undefined) for (const v of Object.values(p.soundEvents)) assert.equal(typeof v, 'boolean');
  return p;
}

(async () => {
  await t('server: malformed JSON, empty and non-object bodies, wrong methods and paths get a clear 4xx, never a 500', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const { srv, req } = boot(dir);
    try {
      await srv.ready;
      for (const p of ['/hook', '/hook?agent=codex', '/status', '/action']) {
        for (const body of ['{', '', 'nul', '"', '[1,', '\u0000']) assert.equal((await req('POST', p, body)).status, 400, p + ' ' + JSON.stringify(body));
        for (const body of ['null', '1', '"x"', '[]', 'true']) { const r = await req('POST', p, body); assert.ok(r.status === 400 || r.status === 200, p + ' ' + body + ' -> ' + r.status); assert.notEqual(r.status, 500); }
      }
      assert.equal((await req('PUT', '/action', '{}')).status, 405);
      assert.equal((await req('GET', '/nope.exe')).status, 404);
      assert.equal((await req('GET', '/..%2f..%2fpackage.json')).status, 404);
      assert.equal((await req('POST', '/action', '{}', { 'x-rabei': '' })).status, 403);
      assert.equal((await req('POST', '/action', '{}', { host: 'evil.example' })).status, 403, 'another site cannot reach it');
      assert.ok(srv.state().sessions.every((s) => typeof s.id === 'string'), 'nothing odd became a session');
    } finally { srv.close(); }
  });
  await t('server: a body over the limit is refused with 413 and the server keeps working', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const { srv, req } = boot(dir);
    try {
      await srv.ready;
      const r = await req('POST', '/hook', '{"x":"' + 'a'.repeat(9 << 20) + '"}').catch((e) => ({ status: 'closed:' + e.code }));
      assert.ok(r.status === 413 || String(r.status).startsWith('closed:'), String(r.status));
      assert.equal((await req('POST', '/action', JSON.stringify({ type: 'sound', on: true }))).status, 200, 'still answering');
    } finally { srv.close(); }
  });
  await t('server: Arabic text split across network chunks arrives intact', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const log = path.join(dir, 'hooks.log'); const { srv, req } = boot(dir, { logFile: log });
    try {
      await srv.ready;
      const prompt = 'أصلح السلة '.repeat(30000) + 'النهاية';
      const r = await req('POST', '/hook', JSON.stringify({ session_id: 'ar1', cwd: 'C:\\w', hook_event_name: 'UserPromptSubmit', prompt }));
      assert.equal(r.status, 200);
      const s = srv.state().sessions.find((x) => x.id === 'ar1');
      assert.ok(s && !s.title.includes('\uFFFD'), 'no broken characters in the title');
      await wait(200); const logged = JSON.parse(fs.readFileSync(log, 'utf8').split('\n')[0]);
      assert.equal(logged.prompt, prompt, 'the whole prompt arrives byte for byte');
      const inboxBody = JSON.stringify({ type: 'nope', text: 'ب'.repeat(200000) });
      assert.equal((await req('POST', '/action', inboxBody)).status, 200);
    } finally { srv.close(); }
  });
  await t('server: every action with missing or wrong-typed fields never throws, never starts a terminal, and never corrupts prefs', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const { srv, req, file } = boot(dir);
    try {
      await srv.ready;
      let calls = 0;
      for (const type of TYPES) {
        const payloads = [{ type }];
        for (const g of GARBAGE) {
          const all = { type }; for (const k of FIELDS) all[k] = g; payloads.push(all);
          for (const k of FIELDS) payloads.push({ type, [k]: g });
        }
        for (const p of payloads) {
          const r = await req('POST', '/action', JSON.stringify(p)); calls++;
          assert.equal(r.status, 200, type + ' ' + JSON.stringify(p).slice(0, 120) + ' -> ' + r.status + ' ' + r.text.slice(0, 120));
          const out = JSON.parse(r.text); assert.ok(out && typeof out === 'object', 'an object comes back');
          if (fs.existsSync(file('prefs.json'))) { try { checkPrefs(file('prefs.json')); } catch (e) { e.message = 'after ' + JSON.stringify(p).slice(0, 160) + ': ' + e.message; throw e; } }
        }
        srv.state(); // the state can still be built after each action type
        if (fs.existsSync(file('prefs.json'))) { try { checkPrefs(file('prefs.json')); } catch (e) { e.message = 'after ' + type + ': ' + e.message; throw e; } }
      }
      await req('POST', '/action', JSON.stringify({ type: 'demo', on: false }));
      assert.ok(launches.every((l) => typeof l.cwd === 'string' && typeof l.prompt === 'string'), 'only text reaches the terminal launcher (which then checks the folder exists)');
      const p = checkPrefs(file('prefs.json'));
      assert.ok(calls > 10000, 'many requests were sent: ' + calls);
      const st = srv.state(); assert.ok(['ar', 'en'].includes(st.lang)); assert.equal(typeof st.character, 'string');
      void p;
    } finally { srv.close(); }
  });
  await t('server: a launch needs a real folder and text, both as strings', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const { srv } = boot(dir);
    try {
      await srv.ready; launches.length = 0;
      for (const a of [{ cwd: [dir], prompt: 'x' }, { cwd: dir, prompt: ['x'] }, { cwd: { toString: 1 }, prompt: 'x' }, { cwd: dir, prompt: 5 }]) {
        const r = await srv.act({ type: 'launch', ...a }); assert.equal(r.ok, false, JSON.stringify(a));
      }
      assert.equal(launches.length, 0);
      await srv.act({ type: 'launch', cwd: dir, prompt: 'fix it' }); assert.equal(launches.length, 1, 'a proper request is passed on');
    } finally { srv.close(); }
  });
  await t('server: two answers to one permission at the same moment: exactly one wins and the agent gets one reply', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const { srv, req } = boot(dir);
    try {
      await srv.ready;
      const hook = req('POST', '/hook', JSON.stringify({ session_id: 'p1', cwd: 'C:\\w', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }));
      let s; for (let i = 0; i < 100 && !(s = srv.state().sessions.find((x) => x.id === 'p1' && x.permission)); i++) await wait(10);
      const [a, b] = await Promise.all([
        req('POST', '/action', JSON.stringify({ type: 'permission', id: 'p1', reqId: s.permission.reqId, decision: 'allow' })),
        req('POST', '/action', JSON.stringify({ type: 'permission', id: 'p1', reqId: s.permission.reqId, decision: 'deny' })),
      ]);
      const oks = [a, b].map((r) => JSON.parse(r.text).ok); assert.deepEqual(oks.filter(Boolean).length, 1, JSON.stringify(oks));
      const out = JSON.parse((await hook).text); assert.equal(out.hookSpecificOutput.decision.behavior, oks[0] ? 'allow' : 'deny');
      // Switching reading on and off quickly ends in the last state asked for.
      await Promise.all([srv.act({ type: 'reader', on: true }), srv.act({ type: 'reader', on: false }), srv.act({ type: 'reader', on: true })]);
      assert.equal(srv.state().reader.on, true);
    } finally { srv.close(); }
  });
  await t('server: closing in the middle of a read stops the tool and the next start says the read was stopped', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-'));
    let aborted = false; let started;
    const hang = (cmd, args, opts) => new Promise((ok) => { started(); const sig = opts && opts.signal; if (sig) sig.addEventListener('abort', () => { aborted = true; ok({ code: null, stdout: '', stderr: '', timedOut: false, error: 'stopped' }); }); });
    const b1 = boot(dir, { reader: { run: hang } });
    await b1.srv.ready;
    const went = new Promise((r) => { started = r; });
    await b1.srv.act({ type: 'reader', on: true });
    b1.srv.inbox.add({ url: 'https://www.instagram.com/reel/ABC/', text: 'x', source: 'test' });
    await went; b1.srv.close(); await wait(100);
    assert.equal(aborted, true, 'the running tool is stopped');
    const b2 = boot(dir); await b2.srv.ready;
    try {
      const v = b2.srv.state().reader.items; const one = Object.values(v)[0] || v[0];
      assert.ok(one, JSON.stringify(v)); assert.equal(one.status, "failed", JSON.stringify(v)); assert.match(one.reason, /Stopped before it finished/, JSON.stringify(v));
    } finally { b2.srv.close(); }
  });
  await t('server: damaged history, inbox, prefs and phone files on start: it starts, and a damaged file is kept aside, not overwritten', async () => {
    const dir = fs.mkdtempSync(path.join(root, 's-')); const f = (x) => path.join(dir, x);
    fs.writeFileSync(f('history.json'), '[{"id":"h1","endedAt":17'); // cut off mid-write
    fs.writeFileSync(f('inbox.json'), '[{"id":"i1","url":"https://x.y/1"},{"id":5,"url":{}},null,{"id":"i3","url":"https://x.y/3","at":"soon"}]');
    fs.writeFileSync(f('prefs.json'), '"just a string"');
    fs.writeFileSync(f('remote.json'), 'null');
    const { srv, req } = boot(dir);
    try {
      await srv.ready;
      const st = srv.state(); assert.equal(st.historyCount, 0); assert.ok(['ar', 'en'].includes(st.lang));
      const asides = fs.readdirSync(dir).filter((x) => x.startsWith('history.json.broken-'));
      assert.equal(asides.length, 1, 'the damaged history is kept aside: ' + fs.readdirSync(dir));
      assert.equal(fs.readFileSync(path.join(dir, asides[0]), 'utf8'), '[{"id":"h1","endedAt":17');
      const inbox = JSON.parse((await req('GET', '/inbox')).text);
      assert.deepEqual(inbox.map((e) => e.id).sort(), ['i1', 'i3'], 'only well-formed items are loaded');
      assert.equal((await req('POST', '/action', JSON.stringify({ type: 'sound', on: false }))).status, 200);
      const p = checkPrefs(f('prefs.json')); assert.equal(p[0], undefined, 'no characters of the bad string were spread into prefs');
      assert.equal((await req('GET', '/history')).status, 200);
      assert.equal((await req('GET', '/history?q=x')).status, 200);
    } finally { srv.close(); }
  });

  await t('hover: a file dragged from another app can land: the window takes the mouse while the cursor is over the panel', async () => {
    const { inside, cleanRect, hoverPoll } = require('../src/hover');
    const win = { x: 1000, y: 0, width: 380, height: 900 };
    const rect = cleanRect({ x: 18, y: 0, width: 344, height: 415 });
    assert.equal(inside({ x: 1100, y: 200 }, win, rect), true);
    assert.equal(inside({ x: 1017, y: 200 }, win, rect), false, 'left of the panel, on the transparent strip');
    assert.equal(inside({ x: 1100, y: 416 }, win, rect), false, 'below the panel');
    assert.equal(inside({ x: 1100, y: 200 }, win, null), false, 'no rectangle reported yet');
    for (const bad of [null, 'x', {}, { x: 'a', y: 0, width: 1, height: 1 }, { x: 0, y: 0, width: -5, height: 10 }, { x: NaN, y: 0, width: 1, height: 1 }, { x: 0, y: 0, width: 1e9, height: 1 }]) assert.equal(cleanRect(bad), null, JSON.stringify(bad));
    // The poll: it flips only on a change, and never while the header is being dragged.
    let cur = { x: 0, y: 0 }; let dragging = false; const calls = [];
    const p = hoverPoll({ cursor: () => cur, bounds: () => win, rect: () => rect, busy: () => dragging, set: (on) => calls.push(on), every: 5 });
    try {
      p.tick(); p.tick(); assert.deepEqual(calls, [false]);
      cur = { x: 1100, y: 200 }; p.tick(); p.tick(); assert.deepEqual(calls, [false, true]);
      dragging = true; cur = { x: 0, y: 0 }; p.tick(); assert.deepEqual(calls, [false, true]);
      dragging = false; p.tick(); assert.deepEqual(calls, [false, true, false]);
      p.seen(true); p.tick(); assert.deepEqual(calls, [false, true, false, false], 'a change the page made itself is corrected on the next tick');
      cur = { x: 1100, y: 200 }; await wait(30); assert.equal(calls[calls.length - 1], true, 'it runs on its own timer');
    } finally { p.stop(); }
    const after = calls.length; await wait(30); assert.equal(calls.length, after, 'stopped');
    const broken = hoverPoll({ cursor: () => { throw new Error('no screen'); }, bounds: () => win, rect: () => rect, set: () => {}, every: 5 });
    broken.tick(); broken.stop();
  });

  await t('arabic: the setup notes, the progress labels and the Telegram pairing line all have Arabic', async () => {
    const vm = require('vm');
    const box = { window: {}, document: { addEventListener() {} }, MutationObserver: class { observe() {} } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/ui/i18n.js'), 'utf8'), box);
    const tr = box.window.RabeiI18n.tr;
    const app = fs.readFileSync(path.join(__dirname, '../src/ui/app.js'), 'utf8');
    const notes = [...app.matchAll(/\bnote\('((?:[^'\\]|\\.)+)'[,)]/g)].map((m) => m[1].replace(/\\'/g, "'"));
    assert.ok(notes.length >= 3, 'found the setup notes');
    for (const x of notes) assert.ok(tr(x), 'no Arabic for: ' + x);
    const core = fs.readFileSync(path.join(__dirname, '../src/core.js'), 'utf8');
    for (const x of ['Complete', 'Planned']) { assert.ok(core.includes("'" + x + "'"), x + ' is still a core label'); assert.ok(tr(x), 'no Arabic for: ' + x); }
    assert.match(tr('Open @my_bot in Telegram and send it this code:') || '', /@my_bot/);
  });

  fs.rmSync(root, { recursive: true, force: true });
  console.log(`\n${n} tests passed`);
  process.exit(0);
})().catch((e) => { console.error('FAIL', e); fs.rmSync(root, { recursive: true, force: true }); process.exit(1); });
