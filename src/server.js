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

const UI = path.join(__dirname, 'ui');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const PREFS = path.join(os.homedir(), '.agent-huddle', 'prefs.json');

function loadPrefs() { try { return JSON.parse(fs.readFileSync(PREFS, 'utf8')); } catch { return {}; } }
function savePrefs(p) { try { fs.mkdirSync(path.dirname(PREFS), { recursive: true }); fs.writeFileSync(PREFS, JSON.stringify(p, null, 2)); } catch { /* prefs are optional */ } }

function start({ port = Number(process.env.AGENT_HUDDLE_PORT) || 47821, demo = false, logFile = process.env.AGENT_HUDDLE_LOG || '', historyFile } = {}) {
  const history = createHistory(historyFile ? { file: historyFile } : {});
  const prefs = { sound: true, folded: false, ...loadPrefs() };
  const clients = new Set();
  let conn = install.status(port);
  if (conn.connected && prefs.autoConnect === undefined) { prefs.autoConnect = true; savePrefs(prefs); } // connected by an earlier version
  let demoStop = null;
  let toast = null;

  const state = () => ({ sessions: hub.snapshot(), sound: prefs.sound, folded: prefs.folded, connected: conn.connected, connectError: conn.error || null, demo: !!demoStop, toast, historyRev: history.rev, historyCount: history.count });
  const push = () => { const data = 'data: ' + JSON.stringify(state()) + '\n\n'; for (const c of clients) c.write(data); };
  const hub = createHub({ onChange: push, onHistory: (e) => { history.add(e); push(); }, isAlive: platform.isAlive });
  const say = (msg) => { toast = { id: Date.now(), msg }; push(); };

  const reaper = setInterval(() => hub.reap(), 4000);
  const connPoll = setInterval(() => { const n = install.status(port); if (n.connected !== conn.connected || n.error !== conn.error) { conn = n; push(); } }, 5000);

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
      case 'fold': prefs.folded = !!a.on; savePrefs(prefs); push(); return { ok: true };
      case 'connect':
      case 'disconnect':
        try { conn = install[a.type](port); prefs.autoConnect = a.type === 'connect'; savePrefs(prefs); if (a.type === 'connect' && !a.quiet) say('Connected — start or restart a Claude Code session'); }
        catch (e) { conn = { connected: false, error: 'Could not update settings.json: ' + e.message }; }
        push();
        return { ok: conn.connected === (a.type === 'connect'), error: conn.error };
      case 'demo': setDemo(!!a.on); return { ok: true };
      case 'clear-history': history.clear(); push(); return { ok: true };
      default: return hub.action(a);
    }
  }

  const readBody = (req) => new Promise((resolve, reject) => {
    let b = ''; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > 8 << 20) { reject(new Error('too large')); req.destroy(); } else b += c; });
    req.on('end', () => resolve(b));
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
        if (req.headers['x-huddle'] !== '1') return json(res, 403, { error: 'forbidden' });
        const body = await readBody(req);
        let data; try { data = JSON.parse(body); } catch { return json(res, 400, { error: 'bad json' }); }

        if (url.pathname === '/hook') {
          if (logFile) fs.appendFile(logFile, body.trim() + '\n', () => {});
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
        if (url.pathname === '/action') return json(res, 200, await act(data));
        return json(res, 404, { error: 'not found' });
      }

      if (req.method !== 'GET') return json(res, 405, { error: 'method' });
      if (url.pathname === '/history') return json(res, 200, history.list());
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
    server.listen(port, '127.0.0.1', () => { platform.warmup(); if (demo) setDemo(true); resolve(); });
  });

  return {
    ready, port, hub, act, state, prefs,
    setPref: (k, v) => { if (v == null) delete prefs[k]; else prefs[k] = v; savePrefs(prefs); },
    onChange: (fn) => { const c = { write: () => fn(state()) }; clients.add(c); return () => clients.delete(c); },
    close: () => { clearInterval(reaper); clearInterval(connPoll); if (demoStop) demoStop(); history.flush(); platform.shutdown(); for (const c of clients) if (c.end) c.end(); server.close(); },
  };
}

module.exports = { start };

if (require.main === module) {
  const s = start({ demo: process.argv.includes('--demo') });
  s.ready.then(() => console.log('Rabei server on http://127.0.0.1:' + s.port), (e) => { console.error('Could not start: ' + e.message); process.exit(1); });
}
