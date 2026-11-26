'use strict';
// OS-specific pieces: which process owns a local TCP connection, and bringing an agent's window to the front.
const { execFile, spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const run = (cmd, args, timeout = 1500) =>
  new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 8 << 20 }, (err, stdout) => resolve(err ? '' : String(stdout)));
  });

// PID of the local process whose socket (127.0.0.1:clientPort) is connected to our server.
// This is how a session is tied to its real Claude Code process — read from the OS, not assumed.
async function pidOfPort(clientPort, serverPort) {
  if (process.platform === 'win32') {
    const out = await run('netstat', ['-ano', '-p', 'TCP']);
    for (const line of out.split(/\r?\n/)) {
      const p = line.trim().split(/\s+/);
      if (p.length >= 5 && p[1].endsWith(':' + clientPort) && p[2].endsWith(':' + serverPort)) {
        const pid = Number(p[4]);
        if (pid > 0) return pid;
      }
    }
    return null;
  }
  const out = await run('lsof', ['-nP', '-iTCP:' + clientPort, '-sTCP:ESTABLISHED', '-Fp']);
  for (const line of out.split('\n')) {
    if (line[0] === 'p') {
      const pid = Number(line.slice(1));
      if (pid > 0 && pid !== process.pid) return pid;
    }
  }
  return null;
}

function isAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// ── Windows: one long-lived PowerShell helper so "jump" is instant ──
let helper = null;
function winHelper() {
  if (helper && !helper.dead) return helper;
  const src = fs.readFileSync(path.join(__dirname, 'win', 'helper.ps1'), 'utf8'); // readable from inside an asar too
  const dir = path.join(os.homedir(), '.agent-huddle');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'helper.ps1');
  fs.writeFileSync(file, src);
  const child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const h = { child, dead: false, queue: [], buf: '', ready: false };
  const fail = () => { h.dead = true; for (const q of h.queue.splice(0)) q({ ok: false, error: 'window helper stopped' }); };
  child.on('error', fail);
  child.on('exit', fail);
  child.stdout.on('data', (d) => {
    h.buf += d;
    let i;
    while ((i = h.buf.indexOf('\n')) >= 0) {
      const line = h.buf.slice(0, i).trim();
      h.buf = h.buf.slice(i + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.ready) { h.ready = true; continue; }
      const q = h.queue.shift();
      if (q) q(msg);
    }
  });
  helper = h;
  return h;
}
function winCall(line) {
  return new Promise((resolve) => {
    const h = winHelper();
    const t = setTimeout(() => { const i = h.queue.indexOf(done); if (i >= 0) h.queue.splice(i, 1); resolve({ ok: false, error: 'window helper timed out' }); }, 8000);
    const done = (m) => { clearTimeout(t); resolve(m); };
    h.queue.push(done);
    try { h.child.stdin.write(line + '\n'); } catch { done({ ok: false, error: 'window helper unavailable' }); }
  });
}

// ── macOS: walk up to the .app that hosts the process and activate it ──
async function macFocus(pid) {
  let cur = pid;
  for (let i = 0; i < 24 && cur > 1; i++) {
    const out = (await run('ps', ['-o', 'ppid=,comm=', '-p', String(cur)])).trim();
    if (!out) break;
    const m = /^(\d+)\s+(.*)$/.exec(out);
    if (!m) break;
    const app = /^(.*?\.app)\//.exec(m[2]);
    if (app && !/Helper/.test(m[2])) {
      await run('open', ['-a', app[1]]);
      return { ok: true, name: path.basename(app[1], '.app') };
    }
    cur = Number(m[1]);
  }
  return { ok: false, error: 'no window found for this agent' };
}

async function focus(pid, hint) {
  if (!pid) return { ok: false, error: 'this agent has no window to jump to' };
  if (process.platform === 'win32') return winCall('focus ' + pid + ' ' + Buffer.from(hint || '', 'utf8').toString('base64'));
  if (process.platform === 'darwin') return macFocus(pid);
  return { ok: false, error: 'jump is not supported on this system yet' };
}

function warmup() { if (process.platform === 'win32') { try { winHelper(); } catch { /* jump will report the error */ } } }
function shutdown() { if (helper && !helper.dead) { try { helper.child.kill(); } catch { /* already gone */ } } }

module.exports = { pidOfPort, isAlive, focus, warmup, shutdown };
