// Tests for the move to the name ربعي: the data folder moves once, and what an older version wrote on this
// computer (hook entries, status line, other agents' commands, the request header) is still recognised.
// Everything runs against temp folders; the real home and the real settings files are never touched.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const LEGACY = require('../src/legacy');
const { migrate } = require('../src/datadir');
const install = require('../src/install');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-' + p + '-'));
const OLD_HOOK = `/hook?app=${LEGACY.APP}`;
const OLD_STATUS = `/status?app=${LEGACY.APP}`;
const oldEntry = (port, timeout) => ({ hooks: [{ type: 'http', url: `http://127.0.0.1:${port}${OLD_HOOK}`, timeout, headers: { [LEGACY.HEADER]: '1' } }] });
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const urls = (s) => Object.values(s.hooks || {}).flat().flatMap((g) => (g.hooks || [g]).map((h) => h.url || h.command));

(async () => {
  await t('data folder: only the old one exists, so it is moved whole, secrets and reads included', async () => {
    const home = tmp('home'); const old = path.join(home, LEGACY.DIR);
    fs.mkdirSync(path.join(old, 'reads', 'abc'), { recursive: true });
    const files = { 'prefs.json': '{"lang":"ar"}', 'history.json': '[]', 'inbox.json': '[]', 'remote.json': 'S1', 'relay-key.txt': 'S2', 'reads/abc/read.md': '# r' };
    for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(old, f), v);
    const r = migrate({ home });
    assert.equal(r.dir, path.join(home, '.rabei')); assert.equal(r.moved, true); assert.equal(r.notice, undefined);
    assert.equal(fs.existsSync(old), false, 'moved, not copied');
    for (const [f, v] of Object.entries(files)) assert.equal(fs.readFileSync(path.join(r.dir, f), 'utf8'), v, f);
    assert.equal(migrate({ home }).moved, false, 'the second start has nothing to do');
    fs.rmSync(home, { recursive: true, force: true });
  });
  await t('data folder: when both exist, neither is touched and the new one is used', async () => {
    const home = tmp('home'); const old = path.join(home, LEGACY.DIR); const dir = path.join(home, '.rabei');
    fs.mkdirSync(old); fs.mkdirSync(dir); fs.writeFileSync(path.join(old, 'prefs.json'), 'old'); fs.writeFileSync(path.join(dir, 'prefs.json'), 'new');
    const r = migrate({ home });
    assert.equal(r.dir, dir); assert.equal(r.moved, false);
    assert.equal(fs.readFileSync(path.join(old, 'prefs.json'), 'utf8'), 'old'); assert.equal(fs.readFileSync(path.join(dir, 'prefs.json'), 'utf8'), 'new');
    fs.rmSync(home, { recursive: true, force: true });
  });
  await t('data folder: when neither exists, nothing is created until something is saved', async () => {
    const home = tmp('home'); const r = migrate({ home });
    assert.equal(r.dir, path.join(home, '.rabei')); assert.equal(r.moved, false); assert.deepEqual(fs.readdirSync(home), []);
    fs.rmSync(home, { recursive: true, force: true });
  });
  await t('data folder: if it cannot be moved it is copied, the old one stays, and a notice says so without the old name', async () => {
    const home = tmp('home'); const old = path.join(home, LEGACY.DIR);
    fs.mkdirSync(old); fs.writeFileSync(path.join(old, 'prefs.json'), 'p');
    const r = migrate({ home, rename: () => { throw Object.assign(new Error('busy'), { code: 'EBUSY' }); } });
    assert.equal(r.copied, true); assert.equal(fs.readFileSync(path.join(r.dir, 'prefs.json'), 'utf8'), 'p'); assert.ok(fs.existsSync(path.join(old, 'prefs.json')));
    assert.ok(r.notice && !/huddle/i.test(r.notice), r.notice);
    // Copy fails too: the half-made copy is removed and the old folder keeps being used, so nothing seems lost.
    const home2 = tmp('home'); const old2 = path.join(home2, LEGACY.DIR); fs.mkdirSync(old2); fs.writeFileSync(path.join(old2, 'prefs.json'), 'p');
    const r2 = migrate({ home: home2, rename: () => { throw new Error('busy'); }, copy: (a, b) => { fs.mkdirSync(b); throw new Error('disk full'); } });
    assert.equal(r2.dir, old2); assert.equal(fs.existsSync(path.join(home2, '.rabei')), false); assert.ok(r2.notice && !/huddle/i.test(r2.notice));
    fs.rmSync(home, { recursive: true, force: true }); fs.rmSync(home2, { recursive: true, force: true });
  });
  await t('data folder: the app moves it only when its port is free (no other copy, old or new, is running)', async () => {
    const { portFree } = require('../src/server');
    const busy = require('http').createServer(); await new Promise((ok) => busy.listen(47937, '127.0.0.1', ok));
    assert.equal(await portFree(47937), false); await new Promise((ok) => busy.close(ok)); assert.equal(await portFree(47937), true);
    const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
    assert.match(main, /\(await portFree\(defaultPort\(\)\)\) \? migrate\(\) : \{\}/, 'main.js checks the port before moving');
    assert.ok(main.indexOf('migrate()') < main.indexOf('srv = start('), 'and moves before the server reads anything');
  });
  await t('Claude Code hooks from the old version: not "connected", replaced on connect without duplicates, removed on disconnect', async () => {
    const dir = tmp('cc'); const f = path.join(dir, 'settings.json');
    const mine = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] }, model: 'opus' };
    const s = JSON.parse(JSON.stringify(mine));
    for (const [ev, secs] of Object.entries(install.EVENTS)) (s.hooks[ev] = s.hooks[ev] || []).push(oldEntry(47821, secs));
    fs.writeFileSync(f, JSON.stringify(s));
    fs.writeFileSync(f + `.before-${LEGACY.APP}.bak`, JSON.stringify(mine));
    assert.equal(install.status(47821, f).connected, false, 'only the current mark counts');
    assert.equal(install.connect(47821, f).connected, true);
    const after = read(f);
    assert.ok(urls(after).every((u) => !u.includes(LEGACY.APP)), 'no old entry is left');
    assert.equal(urls(after).filter((u) => u.includes('/hook?app=rabei')).length, Object.keys(install.EVENTS).length, 'one entry per event');
    assert.deepEqual(after.hooks.Stop[0], mine.hooks.Stop[0], 'the user\'s own hook is untouched'); assert.equal(after.model, 'opus');
    assert.equal(after.hooks.PermissionRequest[0].hooks[0].headers['x-rabei'], '1');
    assert.deepEqual(read(f + `.before-${LEGACY.APP}.bak`), mine, 'the old backup is left where it is');
    assert.ok(fs.existsSync(f + '.before-rabei.bak'), 'a backup under the new name is made before the first write');
    // Both marks present at once (a half-finished upgrade): disconnect removes both.
    const both = read(f); both.hooks.Stop.push(oldEntry(47821, 5)); fs.writeFileSync(f, JSON.stringify(both));
    assert.equal(install.disconnect(47821, f).connected, false);
    assert.deepEqual(read(f), mine);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('status line from the old version: counted as ours, replaced on switch-on, removed on switch-off', async () => {
    const dir = tmp('cc'); const f = path.join(dir, 'settings.json');
    const oldLine = { type: 'command', command: `curl.exe -s -m 2 -X POST -H "${LEGACY.HEADER}: 1" --data-binary @- "http://127.0.0.1:47821${OLD_STATUS}"` };
    fs.writeFileSync(f, JSON.stringify({ statusLine: oldLine }));
    assert.deepEqual(install.usageStatus(47821, f), { on: false, other: false }, 'not on, and not someone else\'s');
    assert.equal(install.usageSet(true, 47821, f).on, true);
    const cmd = read(f).statusLine.command; assert.ok(cmd.includes('/status?app=rabei') && cmd.includes('x-rabei: 1') && !cmd.includes(LEGACY.APP));
    fs.writeFileSync(f, JSON.stringify({ statusLine: oldLine }));
    assert.equal(install.usageSet(false, 47821, f).on, false); assert.equal(read(f).statusLine, undefined);
    fs.writeFileSync(f, JSON.stringify({ statusLine: { type: 'command', command: 'mine.sh' } }));
    assert.equal(install.usageSet(false, 47821, f).other, true); assert.equal(read(f).statusLine.command, 'mine.sh', 'someone else\'s line is never touched');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('other agents\' entries from the old version: not "connected", replaced on connect, removed on disconnect', async () => {
    const dir = tmp('agents');
    for (const name of ['codex', 'gemini', 'cursor']) {
      const a = install.AGENT_HOOKS[name]; const f = path.join(dir, name + '.json');
      const own = a.flat ? { command: 'mine.sh' } : { hooks: [{ type: 'command', command: 'mine.sh' }] };
      const s = { ...(a.version ? { version: a.version } : {}), hooks: {} };
      const ev0 = Object.keys(a.events)[0]; s.hooks[ev0] = [own];
      for (const [ev, secs] of Object.entries(a.events)) {
        const cmd = `curl.exe -s -m ${secs} -X POST -H "${LEGACY.HEADER}: 1" --data-binary "@-" "http://127.0.0.1:47821${OLD_HOOK}&agent=${name}"`;
        (s.hooks[ev] = s.hooks[ev] || []).push(a.flat ? { command: cmd, timeout: secs } : { hooks: [{ type: 'command', command: cmd, timeout: secs }] });
      }
      fs.writeFileSync(f, JSON.stringify(s));
      assert.equal(install.agentStatus(name, 47821, f).connected, false, name);
      assert.equal(install.agentConnect(name, 47821, f).connected, true, name);
      const after = read(f);
      assert.ok(urls(after).every((u) => !u.includes(LEGACY.APP)), name + ': no old entry left');
      assert.equal(urls(after).filter((u) => u.includes('/hook?app=rabei&agent=' + name)).length, Object.keys(a.events).length, name + ': one per event');
      assert.deepEqual(after.hooks[ev0][0], own, name + ': the user\'s own entry is untouched');
      fs.writeFileSync(f, JSON.stringify(s));
      install.agentDisconnect(name, 47821, f);
      assert.deepEqual(read(f).hooks, { [ev0]: [own] }, name + ': disconnect removes old entries too');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('server: accepts the current header and the old one (open sessions keep working), and refuses neither', async () => {
    const { start } = require('../src/server');
    const dir = tmp('srv'); const file = (x) => path.join(dir, x);
    const srv = start({ port: 47936, historyFile: file('h.json'), inboxFile: file('i.json'), remoteFile: file('r.json'), prefsFile: file('p.json'), agentFiles: { codex: file('c.json'), gemini: file('g.json'), cursor: file('u.json') }, reader: { dir: file('reads') } });
    const post = (p, headers, body) => fetch('http://127.0.0.1:47936' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    try {
      await srv.ready;
      for (const [q, h] of [['/hook?app=rabei', { 'x-rabei': '1' }], [OLD_HOOK, { [LEGACY.HEADER]: '1' }]]) {
        const r = await post(q, h, { session_id: 'z' + q.length, cwd: 'C:\\w', hook_event_name: 'UserPromptSubmit', prompt: 'hi' });
        assert.equal(r.status, 200, q);
      }
      assert.equal(srv.state().sessions.length, 2, 'both sessions arrived');
      assert.equal((await post('/status?app=rabei', { 'x-rabei': '1' }, {})).status, 200);
      assert.equal((await post(OLD_STATUS, { [LEGACY.HEADER]: '1' }, {})).status, 200);
      assert.equal((await post('/action', { 'x-rabei': '1' }, { type: 'sound', on: false })).status, 200);
      assert.equal((await post('/action', { [LEGACY.HEADER]: '1' }, { type: 'sound', on: true })).status, 200);
      for (const p of ['/hook?app=rabei', '/status?app=rabei', '/action']) assert.equal((await post(p, {}, {})).status, 403, p + ' without a header');
      assert.equal((await post('/action', { 'x-rabei': 'yes' }, {})).status, 403);
    } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  });

  console.log(`\n${n} tests passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
