'use strict';
// Local server: receives Claude Code hook events, streams state to the widget UI, takes its actions.
// Listens on 127.0.0.1 only.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHub } = require('./core');
const platform = require('./platform');
const install = require('./install');
const { runDemo } = require('./demo');
const { createHistory } = require('./history');
const { weeklyRecap } = require('./recap');
const { createInbox } = require('./inbox');
const { createReader } = require('./reader');
const { createRemote } = require('./remote');
const { createUsage } = require('./usage');
const shortcuts = require('./shortcuts');
const sounds = require('./ui/sounds');
const { AGENTS, createAdapter } = require('./agents');
const { dataDir, readKept } = require('./datadir');
const LEGACY = require('./legacy');

const UI = path.join(__dirname, 'ui');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function readPrefs(file) { return readKept(file, (v) => !!v && typeof v === 'object' && !Array.isArray(v)) || {}; }
function writePrefs(file, p) { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(p, null, 2)); } catch { /* prefs are optional */ } }

const defaultPort = () => Number(process.env.RABEI_PORT || process.env[LEGACY.PORT_ENV]) || 47821;
// Free when nothing listens on it, e.g. no other copy of ربعي (an older one has another app name, so the
// single-instance lock does not see it).
const portFree = (port) => new Promise((ok) => { const s = http.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });

function start({ port = defaultPort(), demo = false, logFile = process.env.RABEI_LOG || '', historyFile, inboxFile, remoteFile, prefsFile = path.join(dataDir(), 'prefs.json'), agentFiles = {}, reader: readerOpts = {}, notice = '' } = {}) {
  const savePrefs = (p) => writePrefs(prefsFile, p);
  const saved = readPrefs(prefsFile);
  const history = createHistory({ ...(historyFile ? { file: historyFile } : {}), ...(saved.historyDays ? { keepDays: saved.historyDays } : {}) });
  // A link from the phone is read on this computer only when the user turned "Read posts" on (src/reader.js).
  const inbox = createInbox({ ...(inboxFile ? { file: inboxFile } : {}), onAdd: (it) => { if (prefs.readPosts) reader.enqueue(it); } });
  let remote = null;
  // The pill at the top of the screen is the default look; it rests collapsed until someone chose otherwise.
  const prefs = { sound: true, island: true, folded: false, ...saved, ...(saved.island === undefined ? { folded: true } : {}) };
  const clients = new Set();
  const reader = createReader({ ...readerOpts, onChange: () => push(), language: () => prefs.readLang || 'auto' });
  const readerState = () => ({ on: !!prefs.readPosts, lang: prefs.readLang || 'auto', tools: prefs.readPosts ? reader.tools() : null, items: reader.views() }); // tools are looked up only once reading is on
  const prune = () => reader.prune({ keepDays: history.keepDays, keep: inbox.list().map((e) => e.id) });
  const usage = createUsage();
  let usageOn = install.usageStatus(port);
  let conn = install.status(port);
  // Other agents: connected only when the user chooses so in the tray. Each status is read from its own file.
  const agentFile = (n) => agentFiles[n] || install.agentPath(n);
  const agentState = () => Object.fromEntries(Object.keys(AGENTS).map((n) => { const st = install.agentStatus(n, port, agentFile(n)); return [n, { connected: st.connected, error: st.error || null, approvals: AGENTS[n].approvals, label: AGENTS[n].label }]; }));
  let agents = agentState();
  const adapter = createAdapter();
  if (conn.connected && prefs.autoConnect === undefined) { prefs.autoConnect = true; savePrefs(prefs); } // connected by an earlier version
  let demoStop = null;
  let toast = null;
  let keyStatus = null; // set by the desktop app after it registers the shortcuts; null in a plain browser

  const state = () => ({ sessions: hub.snapshot(), sound: prefs.sound, folded: prefs.folded, island: !!prefs.island, lang: prefs.lang === 'en' ? 'en' : 'ar', character: prefs.character || 'tamra', connected: conn.connected, connectError: conn.error || null, demo: !!demoStop, toast, historyRev: history.rev, historyCount: history.count, historyDays: history.keepDays, shortcuts: { keys: shortcuts.config(prefs.shortcuts), status: keyStatus }, sounds: sounds.config(prefs), agents, reader: readerState(),
    inbox: { rev: inbox.rev, open: inbox.open, last: inbox.last }, phone: remote ? remote.status() : null, folders: folders(), canLaunch: process.platform === 'win32', usage: { on: !!usageOn.on, ...(usageOn.on ? usage.view() || {} : {}) } });
  // Folders a new task can start in: the last one used, then where agents are or were working.
  const folders = () => {
    const out = [];
    const add = (d) => { if (d && typeof d === 'string' && !out.includes(d)) out.push(d); };
    add(prefs.lastCwd);
    for (const s of hub.snapshot()) if (!s.demo) add(s.cwd);
    for (const e of history.list()) { if (out.length >= 8) break; if (!e.demo) add(e.cwd); }
    return out.slice(0, 8);
  };
  const push = () => { if (remote) remote.sync(); const data = 'data: ' + JSON.stringify(state()) + '\n\n'; for (const c of clients) c.write(data); };
  const hub = createHub({ onChange: push, onHistory: (e) => { history.add(e); push(); }, isAlive: platform.isAlive });
  const say = (msg) => { toast = { id: Date.now(), msg }; push(); };
  if (notice) toast = { id: Date.now(), msg: String(notice) }; // e.g. the data folder could not be moved (src/datadir.js)
  remote = createRemote({ ...(remoteFile ? { file: remoteFile } : {}), inbox, hub, onChange: () => push(), lang: () => (prefs.lang === 'en' ? 'en' : 'ar') });

  const reaper = setInterval(() => hub.reap(), 4000);
  prune(); const pruner = setInterval(prune, 3600 * 1000); if (pruner.unref) pruner.unref();
  const connPoll = setInterval(() => { const n = install.status(port); const u = install.usageStatus(port); const g = agentState(); if (n.connected !== conn.connected || n.error !== conn.error || u.on !== usageOn.on || JSON.stringify(g) !== JSON.stringify(agents)) { conn = n; usageOn = u; agents = g; push(); } }, 5000);

  function setDemo(on) {
    if (demoStop) { demoStop(); demoStop = null; }
    hub.clearDemo();
    history.dropDemo();
    if (on) demoStop = runDemo(hub);
    push();
  }

  async function act(a) {
    switch (a.type) {
      case 'focus': {
        const s = hub.get(a.id);
        if (!s) return { ok: false, error: 'unknown session' };
        if (s.demo) { say('Demo agent — nothing to jump to'); return { ok: true }; }
        const r = await platform.focus(s.pid, s.project);
        if (!r.ok) say(r.error || 'Could not find that window');
        return r;
      }
      case 'sound': prefs.sound = !!a.on; savePrefs(prefs); push(); return { ok: true };
      case 'sound-volume': { // 0 to 100
        const v = sounds.volume(a.volume, null); if (v === null) return { ok: false };
        prefs.soundVolume = v; savePrefs(prefs); push(); return { ok: true };
      }
      case 'sound-event': { // one of the five sounds on or off
        if (!sounds.EVENTS.includes(a.id)) return { ok: false };
        prefs.soundEvents = { ...(prefs.soundEvents || {}), [a.id]: !!a.on }; savePrefs(prefs); push(); return { ok: true };
      }
      case 'fold': prefs.folded = !!a.on; savePrefs(prefs); push(); return { ok: true };
      case 'character': if (typeof a.id !== 'string' || !/^[a-z0-9-]{1,20}$/.test(a.id)) return { ok: false }; prefs.character = a.id; savePrefs(prefs); push(); return { ok: true };
      case 'lang': prefs.lang = a.lang === 'en' ? 'en' : 'ar'; savePrefs(prefs); push(); return { ok: true };
      case 'island': prefs.island = !!a.on; if (a.on) prefs.folded = true; savePrefs(prefs); push(); return { ok: true };
      case 'connect':
      case 'disconnect':
        try { conn = install[a.type](port); prefs.autoConnect = a.type === 'connect'; savePrefs(prefs); if (a.type === 'connect' && !a.quiet) say('Connected — start or restart a Claude Code session'); }
        catch (e) { conn = { connected: false, error: 'Could not update settings.json: ' + e.message }; }
        push();
        return { ok: conn.connected === (a.type === 'connect'), error: conn.error };
      case 'agent-connect': { // Codex, Gemini CLI or Cursor; only that agent's own file is touched
        const n = String(a.name || ''); if (!AGENTS[n]) return { ok: false, error: 'unknown agent' };
        let st;
        try { st = a.on ? install.agentConnect(n, port, agentFile(n)) : install.agentDisconnect(n, port, agentFile(n)); }
        catch (e) { st = { connected: false, error: 'Could not update ' + agentFile(n) + ': ' + e.message }; }
        agents = agentState();
        if (st.error) say(st.error);
        else if (a.on) say(n === 'codex' ? 'Connected to Codex — open Codex and trust ربعي’s hooks with /hooks' : n === 'gemini' ? 'Connected to Gemini CLI — watch only: answer permissions in the terminal' : 'Connected to Cursor — watch only');
        push();
        return { ok: !st.error && st.connected === !!a.on, error: st.error || null };
      }
      case 'launch': {
        if (typeof a.prompt !== 'string' || (a.id === undefined && typeof a.cwd !== 'string') || (a.id !== undefined && typeof a.id !== 'string')) return { ok: false, error: 'bad request' };
        let cwd = a.cwd; let resume;
        if (a.id) { // continue an agent that is listed in the widget
          const s = hub.get(a.id);
          if (!s) return { ok: false, error: 'unknown session' };
          if (s.demo) { say('Demo agent — nothing to continue'); return { ok: true }; }
          if (s.agent && s.agent !== 'claude') { say('Continue this agent in its own app'); return { ok: false, error: 'not Claude Code' }; }
          cwd = s.cwd; resume = s.id;
        }
        const r = await platform.launch({ cwd, prompt: a.prompt, resume });
        if (r.ok) { prefs.lastCwd = cwd; savePrefs(prefs); say(resume ? 'Continuing in a new terminal' : 'Agent started in a new terminal'); if (typeof a.inboxId === 'string') inbox.done(a.inboxId); }
        else say(r.error);
        push();
        return r;
      }
      case 'usage':
        try { usageOn = install.usageSet(!!a.on, port); if (usageOn.error) say(usageOn.error); else if (a.on) say('Plan usage shows after your next Claude Code reply in a terminal'); }
        catch (e) { say('Could not update settings.json: ' + e.message); }
        push();
        return { ok: !!usageOn.on === !!a.on };
      case 'demo': setDemo(!!a.on); return { ok: true };
      case 'clear-history': history.clear(); push(); return { ok: true };
      case 'shortcut': { // change one shortcut's keys or switch it on/off; main.js re-registers on the next push
        const cur = shortcuts.config(prefs.shortcuts);
        if (typeof a.id !== 'string' || !Object.prototype.hasOwnProperty.call(cur, a.id)) return { ok: false, error: 'unknown shortcut' }; // not 'toString' or '__proto__'
        if (a.key !== undefined && !shortcuts.valid(a.key)) { say('Use at least Ctrl or Alt with one letter, number or F-key'); return { ok: false, error: 'invalid' }; }
        cur[a.id] = { key: a.key !== undefined ? a.key : cur[a.id].key, on: a.on !== undefined ? !!a.on : cur[a.id].on };
        prefs.shortcuts = cur; savePrefs(prefs); push(); return { ok: true };
      }
      case 'shortcut-reset': delete prefs.shortcuts; savePrefs(prefs); push(); return { ok: true };
      case 'keyboard-allow': { // the Allow shortcut: only ever the single waiting request, and always said out loud
        const p = shortcuts.pickAllow(hub.snapshot());
        if (!p.ok) { say(p.reason === 'none' ? 'No permission request is waiting' : p.count + ' requests are waiting — answer them in the widget'); return { ok: false, error: p.reason }; }
        const r = hub.action({ type: 'permission', id: p.id, reqId: p.reqId, decision: 'allow' });
        if (r.ok) say('Allowed from the keyboard: ' + p.tool + (p.detail ? ' · ' + p.detail : ''));
        return { ...r, tool: p.tool, detail: p.detail };
      }
      case 'history-days': history.setKeepDays(a.days); prefs.historyDays = history.keepDays; savePrefs(prefs); prune(); push(); return { ok: true };
      case 'phone': { const r = remote.configure(a); if (!r.ok) say(r.error); return r; }
      case 'inbox-done': { const ok = inbox.done(a.id); push(); return { ok }; }
      case 'inbox-remove': { const ok = inbox.remove(a.id); reader.remove(String(a.id || '')); push(); return { ok }; }
      case 'inbox-clear': inbox.clear(); reader.clear(); push(); return { ok: true };
      case 'reader': prefs.readPosts = !!a.on; savePrefs(prefs); if (prefs.readPosts) reader.refreshTools(); push(); return { ok: true };
      case 'reader-lang': if (!['auto', 'ar', 'en'].includes(a.lang)) return { ok: false }; prefs.readLang = a.lang; savePrefs(prefs); push(); return { ok: true };
      case 'read-item': { // "Read now" / "Read again" on one inbox item
        if (!prefs.readPosts) return { ok: false, error: 'Reading posts is off' };
        const it = inbox.list().find((e) => e.id === a.id);
        if (!it) return { ok: false, error: 'unknown item' };
        return reader.enqueue(it);
      }
      default: return hub.action(a);
    }
  }

  const readBody = (req) => new Promise((resolve, reject) => {
    // Bytes are joined before decoding: decoding each chunk alone breaks Arabic letters split between chunks.
    const parts = []; let n = 0; let over = false;
    req.on('data', (c) => { if (over) return; n += c.length; if (n > 8 << 20) { over = true; reject(Object.assign(new Error('too large'), { status: 413 })); } else parts.push(c); });
    req.on('end', () => { if (!over) resolve(Buffer.concat(parts).toString('utf8')); });
    req.on('error', reject);
  });
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(obj == null ? '' : JSON.stringify(obj)); };

  const server = http.createServer(async (req, res) => {
    try {
      // Only this machine, only our own origin: blocks other websites from poking the widget.
      const host = String(req.headers.host || '');
      if (host !== '127.0.0.1:' + port && host !== 'localhost:' + port) return json(res, 403, { error: 'forbidden' });
      const url = new URL(req.url, 'http://x');

      if (req.method === 'POST') {
        if (req.headers['x-rabei'] !== '1' && req.headers[LEGACY.HEADER] !== '1') return json(res, 403, { error: 'forbidden' }); // LEGACY: the old header, from sessions opened before the hooks were rewritten
        let body; try { body = await readBody(req); } catch (e) { res.setHeader('connection', 'close'); json(res, e.status || 400, { error: e.message }); req.resume(); return; }
        let data; try { data = JSON.parse(body); } catch { return json(res, 400, { error: 'bad json' }); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return json(res, 400, { error: 'expected a JSON object' });

        if (url.pathname === '/hook' && url.searchParams.get('agent')) { // another agent, through its curl command
          const name = url.searchParams.get('agent');
          if (!AGENTS[name] || !data || typeof data !== 'object') return json(res, 400, { error: 'unknown agent' });
          if (logFile) fs.appendFile(logFile, name + ' ' + body.trim() + '\n', () => {});
          let out = null; let finished = false; const waiting = [];
          res.on('close', () => { if (!finished) for (const [sid, rid] of waiting) hub.abandon(sid, rid); });
          for (const e of adapter.toHub(name, data)) { // no process id: the sender is a short-lived curl, not the agent
            const p = hub.ingest(e); const rid = hub.pendingId(e.session_id); if (rid) waiting.push([e.session_id, rid]);
            const r = await p; if (r) out = r;
          }
          finished = true;
          if (res.destroyed) return;
          const answer = adapter.reply(name, data, out);
          if (answer === null) { res.writeHead(200); return res.end(); } // no decision: no output at all (Codex: "Exit 0 with no output is treated as success")
          return json(res, 200, answer);
        }
        if (url.pathname === '/hook') {
          if (logFile) fs.appendFile(logFile, body.trim() + '\n', () => {});
          if (data && typeof data === 'object') delete data._agent; // only the route above marks other agents
          const known = hub.get(data.session_id);
          if ((!known || !known.pid) && data.hook_event_name !== 'SessionEnd') {
            data._pid = await Promise.race([platform.pidOfPort(req.socket.remotePort, port), new Promise((r) => setTimeout(() => r(null), 1200))]);
          }
          const pending = hub.ingest(data);
          const reqId = hub.pendingId(data.session_id);
          let finished = false;
          res.on('close', () => { if (!finished && reqId) hub.abandon(data.session_id, reqId); });
          const out = await pending;
          finished = true;
          if (res.destroyed) return;
          if (logFile && out) fs.appendFile(logFile, '>> ' + JSON.stringify(out) + '\n', () => {});
          return json(res, 200, out);
        }
        if (url.pathname === '/status') { // Claude Code's status line: take the usage, answer with the line to show
          const line = usage.ingest(data); push();
          res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(line);
        }
        if (url.pathname === '/action') return json(res, 200, await act(data));
        return json(res, 404, { error: 'not found' });
      }

      if (req.method !== 'GET') return json(res, 405, { error: 'method' });
      if (url.pathname === '/history') return json(res, 200, url.searchParams.get('q') ? history.search(url.searchParams.get('q').slice(0, 200)) : history.list());
      // Weeks start on Saturday in the Arabic interface and on Monday in the English one.
      if (url.pathname === '/recap') return json(res, 200, weeklyRecap(history.list(), { weekStart: prefs.lang === 'en' ? 1 : 6, keepDays: history.keepDays }));
      if (url.pathname === '/inbox') return json(res, 200, inbox.list().map((e) => { const v = reader.view(e.id); return { ...e, read: v ? { status: v.status, reason: v.reason, path: v.path } : null }; }));
      if (url.pathname === '/diff') return json(res, 200, { lines: hub.diff(url.searchParams.get('id') || '', url.searchParams.get('file') || '') });
      if (url.pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write('retry: 1000\n\ndata: ' + JSON.stringify(state()) + '\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      const name = url.pathname === '/' ? 'index.html' : path.basename(url.pathname);
      const file = path.join(UI, name);
      if (!TYPES[path.extname(name)] || !fs.existsSync(file)) return json(res, 404, { error: 'not found' });
      res.writeHead(200, { 'content-type': TYPES[path.extname(name)], 'cache-control': 'no-store' });
      res.end(fs.readFileSync(file));
    } catch (e) {
      if (!res.headersSent) json(res, 500, { error: 'server error' });
    }
  });
  server.requestTimeout = 0; server.headersTimeout = 0; server.timeout = 0; server.keepAliveTimeout = 0;

  const ready = new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => { platform.warmup(); remote.start(); if (demo) setDemo(true); resolve(); });
  });

  return {
    ready, port, hub, inbox, act, state, prefs, say,
    // Called from inside an onChange listener, so the new state is sent after the current push has finished.
    setShortcutStatus: (st) => { keyStatus = st; setImmediate(push); },
    setPref: (k, v) => { if (v == null) delete prefs[k]; else prefs[k] = v; savePrefs(prefs); },
    onChange: (fn) => { const c = { write: () => fn(state()) }; clients.add(c); return () => clients.delete(c); },
    close: () => { clearInterval(reaper); clearInterval(connPoll); clearInterval(pruner); reader.stop(); if (demoStop) demoStop(); remote.stop(); inbox.flush(); history.flush(); platform.shutdown(); for (const c of clients) if (c.end) c.end(); server.close(); },
  };
}

module.exports = { defaultPort, portFree, start };

if (require.main === module) {
  const s = start({ demo: process.argv.includes('--demo') });
  s.ready.then(() => console.log('Rabei server on http://127.0.0.1:' + s.port), (e) => { console.error('Could not start: ' + e.message); process.exit(1); });
}
