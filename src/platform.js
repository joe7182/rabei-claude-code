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
  // A script made from the bundled source each start: it goes in the temp folder, never in the data folder,
  // so an early write there cannot stand in the way of moving an older data folder (src/datadir.js).
  const file = path.join(os.tmpdir(), 'rabei-helper-' + process.pid + '.ps1');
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

// Start (or continue) a Claude Code session in a new terminal window.
// The prompt and the session id travel in environment variables and are read by PowerShell as plain
// values, so nothing the user typed (or a link that arrived from the phone) is ever parsed as a command.
function launchSpec({ cwd, prompt, resume } = {}, plat = process.platform) {
  if (plat !== 'win32') return { ok: false, error: 'Starting a session from ربعي works on Windows only for now' };
  const text = String(prompt || '').trim().slice(0, 8000);
  if (!text) return { ok: false, error: 'Write what the agent should do first' };
  let dir = false; try { dir = fs.statSync(String(cwd || '')).isDirectory(); } catch { /* not there */ }
  if (!dir) return { ok: false, error: 'That folder does not exist' };
  if (resume !== undefined && resume !== null && resume !== '' && !/^[0-9a-f]{8}-[0-9a-f-]{20,40}$/i.test(String(resume))) return { ok: false, error: 'That session cannot be continued' };
  const env = { ...process.env, RABEI_PROMPT: text };
  // Windows PowerShell drops double quotes inside an argument unless they are escaped, so the script escapes them.
  const arg = `($env:RABEI_PROMPT -replace '"','\\"')`;
  let script = 'claude ' + arg;
  if (resume) { env.RABEI_SESSION = String(resume); script = 'claude --resume $env:RABEI_SESSION ' + arg; }
  // `start` gives the session a real console window. The script is fixed text, sent base64-encoded, so the
  // command line holds nothing that came from outside.
  const line = 'start "Rabei" powershell.exe -NoLogo -NoExit -EncodedCommand ' + Buffer.from(script, 'utf16le').toString('base64');
  return { ok: true, file: 'cmd.exe', args: ['/d', '/c', line], script, options: { cwd: String(cwd), env, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true } };
}
function launch(req) {
  const spec = launchSpec(req);
  if (!spec.ok) return Promise.resolve(spec);
  return new Promise((resolve) => {
    try {
      const child = spawn(spec.file, spec.args, spec.options);
      child.once('error', (e) => resolve({ ok: false, error: 'Could not open a terminal: ' + e.message }));
      child.once('spawn', () => { child.unref(); resolve({ ok: true }); });
    } catch (e) { resolve({ ok: false, error: 'Could not open a terminal: ' + e.message }); }
  });
}

function warmup() { if (process.platform === 'win32') { try { winHelper(); } catch { /* jump will report the error */ } } }
function shutdown() {
  if (helper && !helper.dead) { try { helper.child.kill(); } catch { /* already gone */ } }
  setTimeout(() => fs.rm(path.join(os.tmpdir(), 'rabei-helper-' + process.pid + '.ps1'), { force: true }, () => {}), 500).unref();
}

module.exports = { pidOfPort, isAlive, focus, launch, launchSpec, warmup, shutdown };
