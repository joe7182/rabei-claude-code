'use strict';
// Connects / disconnects Rabei to Claude Code by adding HTTP hooks to the user's settings.json.
// Only entries pointing at our own local URL are ever added or removed; everything else is left untouched.
const fs = require('fs');
const os = require('os');
const path = require('path');
const LEGACY = require('./legacy');

const MARK = '/hook?app=rabei';
const HEADER = 'x-rabei';
// Entries an older version wrote carry the old mark: they count as ours to replace or remove, never as connected.
const OLD_MARK = `/hook?app=${LEGACY.APP}`;
// SessionStart cannot use HTTP hooks; a session simply appears on its first prompt instead.
const EVENTS = {
  UserPromptSubmit: 5, PreToolUse: 3600, PermissionRequest: 3600, PostToolUse: 5, PostToolUseFailure: 5,
  PermissionDenied: 5, Notification: 5, SubagentStart: 5, SubagentStop: 5, PreCompact: 5, Stop: 5, StopFailure: 5, SessionEnd: 2,
};

const settingsPath = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
const isOurs = (h) => h && h.type === 'http' && typeof h.url === 'string' && (h.url.includes(MARK) || h.url.includes(OLD_MARK));

function read(file) {
  if (!fs.existsSync(file)) return {};
  const raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  if (!raw.trim()) return {};
  const json = JSON.parse(raw); // a broken settings file is reported, never overwritten
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('settings.json is not an object');
  return json;
}

function strip(settings) {
  const hooks = settings.hooks;
  if (!hooks || typeof hooks !== 'object') return;
  for (const ev of Object.keys(hooks)) {
    if (!Array.isArray(hooks[ev])) continue;
    hooks[ev] = hooks[ev]
      .map((g) => (g && Array.isArray(g.hooks) ? { ...g, hooks: g.hooks.filter((h) => !isOurs(h)) } : g))
      .filter((g) => !(g && Array.isArray(g.hooks) && g.hooks.length === 0));
    if (hooks[ev].length === 0) delete hooks[ev];
  }
  if (Object.keys(hooks).length === 0) delete settings.hooks;
}

function write(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    const bak = file + '.before-rabei.bak'; // a backup from an older version, if any, is left where it is
    if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
  }
  const tmp = file + '.rabei-tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function status(port, file = settingsPath()) {
  try {
    const s = read(file);
    const url = `http://127.0.0.1:${port}${MARK}`;
    const ok = Object.keys(EVENTS).every((ev) => Array.isArray(s.hooks && s.hooks[ev]) && s.hooks[ev].some((g) => g && Array.isArray(g.hooks) && g.hooks.some((h) => isOurs(h) && h.url === url && !!h.headers && h.headers[HEADER] === '1')));
    return { connected: ok, file };
  } catch (e) {
    return { connected: false, file, error: 'Could not read settings.json: ' + e.message };
  }
}

function connect(port, file = settingsPath()) {
  const s = read(file);
  strip(s);
  s.hooks = s.hooks || {};
  const url = `http://127.0.0.1:${port}${MARK}`;
  for (const [ev, timeout] of Object.entries(EVENTS)) {
    (s.hooks[ev] = s.hooks[ev] || []).push({ hooks: [{ type: 'http', url, timeout, headers: { [HEADER]: '1' } }] });
  }
  write(file, s);
  return status(port, file);
}

function disconnect(port, file = settingsPath()) {
  const s = read(file);
  strip(s);
  write(file, s);
  return status(port, file);
}

// Plan usage is opt-in. It needs a status line command, because that is where Claude Code reports the limits.
// Ours is added only when the user has no status line, and only ours is ever removed.
const MARKU = '/status?app=rabei';
const OLD_MARKU = `/status?app=${LEGACY.APP}`;
const usageCommand = (port) => `${process.platform === 'win32' ? 'curl.exe' : 'curl'} -s -m 2 -X POST -H "${HEADER}: 1" -H "content-type: application/json" --data-binary @- "http://127.0.0.1:${port}${MARKU}"`;
const isOurLine = (l) => !!l && typeof l.command === 'string' && (l.command.includes(MARKU) || l.command.includes(OLD_MARKU));
function usageStatus(port, file = settingsPath()) {
  try { const l = read(file).statusLine; return { on: isOurLine(l) && l.command.includes(MARKU), other: !!l && !isOurLine(l) }; } catch (e) { return { on: false, other: false, error: 'Could not read settings.json: ' + e.message }; }
}
function usageSet(on, port, file = settingsPath()) {
  const s = read(file);
  if (on) {
    if (s.statusLine && !isOurLine(s.statusLine)) return { on: false, other: true, error: 'You already have your own status line in Claude Code, so ربعي left it alone' };
    s.statusLine = { type: 'command', command: usageCommand(port) };
  } else {
    if (!isOurLine(s.statusLine)) return usageStatus(port, file);
    delete s.statusLine;
  }
  write(file, s);
  return usageStatus(port, file);
}

// Other agents (docs/agents.md). They only run commands for hooks, so each entry is a curl.exe command that
// passes the event to ربعي. Same rules as above: only entries carrying our mark are added or removed, a broken
// file is reported and left alone, and the first write keeps a backup.
const MARKA = '/hook?app=rabei&agent=';
const OLD_MARKA = `/hook?app=${LEGACY.APP}&agent=`;
const home = () => os.homedir();
const AGENT_HOOKS = {
  // %USERPROFILE%\.codex\hooks.json, or $CODEX_HOME\hooks.json. Timeouts in seconds.
  codex: { file: () => path.join(process.env.CODEX_HOME || path.join(home(), '.codex'), 'hooks.json'), ms: false, flat: false,
    events: { SessionStart: 5, SessionEnd: 2, UserPromptSubmit: 5, PreToolUse: 5, PostToolUse: 5, PermissionRequest: 3600, Stop: 5 } },
  // ~/.gemini/settings.json (user settings). Timeouts in milliseconds.
  gemini: { file: () => path.join(home(), '.gemini', 'settings.json'), ms: true, flat: false,
    events: { SessionStart: 5, SessionEnd: 2, BeforeAgent: 5, BeforeTool: 5, AfterTool: 5, Notification: 5, AfterAgent: 5 } },
  // ~/.cursor/hooks.json, { "version": 1, "hooks": { event: [ { command, timeout } ] } }. Only hooks that report
  // what already happened: none of them can hold or block anything.
  cursor: { file: () => path.join(home(), '.cursor', 'hooks.json'), ms: false, flat: true, version: 1,
    events: { sessionStart: 5, sessionEnd: 2, postToolUse: 5, postToolUseFailure: 5, afterAgentResponse: 5, stop: 5 } },
};
const agentCommand = (name, port, secs) => `${process.platform === 'win32' ? 'curl.exe' : 'curl'} -s -m ${secs} -X POST -H "${HEADER}: 1" -H "content-type: application/json" --data-binary "@-" "http://127.0.0.1:${port}${MARKA}${name}"`; // "@-" quoted: bare @ is an operator in PowerShell, which Cursor uses on Windows
const isOurCmd = (h) => !!h && typeof h.command === 'string' && (h.command.includes(MARKA) || h.command.includes(OLD_MARKA));
const agentPath = (name) => { const a = AGENT_HOOKS[name]; if (!a) throw new Error('unknown agent: ' + name); return a.file(); };

function agentRead(name, file) {
  const a = AGENT_HOOKS[name]; if (!a) throw new Error('unknown agent: ' + name);
  const s = read(file);
  if (a.version && s.version !== undefined && s.version !== a.version) throw new Error(`${path.basename(file)} has version ${s.version}; ربعي only knows version ${a.version}`);
  return { a, s };
}
function agentStrip(a, s) {
  const hooks = s.hooks;
  if (!hooks || typeof hooks !== 'object') return;
  for (const ev of Object.keys(hooks)) {
    if (!Array.isArray(hooks[ev])) continue;
    hooks[ev] = a.flat ? hooks[ev].filter((h) => !isOurCmd(h))
      : hooks[ev].map((g) => (g && Array.isArray(g.hooks) ? { ...g, hooks: g.hooks.filter((h) => !isOurCmd(h)) } : g)).filter((g) => !(g && Array.isArray(g.hooks) && g.hooks.length === 0));
    if (hooks[ev].length === 0) delete hooks[ev];
  }
  if (Object.keys(hooks).length === 0) delete s.hooks;
}
function agentStatus(name, port, file = agentPath(name)) {
  try {
    const { a, s } = agentRead(name, file);
    const want = (secs) => agentCommand(name, port, secs);
    const has = (ev, secs) => Array.isArray(s.hooks && s.hooks[ev]) && s.hooks[ev].some((g) => (a.flat ? [g] : (g && g.hooks) || []).some((h) => isOurCmd(h) && h.command === want(secs)));
    return { connected: Object.entries(a.events).every(([ev, secs]) => has(ev, secs)), file };
  } catch (e) {
    return { connected: false, file, error: `Could not read ${path.basename(file)}: ` + e.message };
  }
}
function agentConnect(name, port, file = agentPath(name)) {
  const { a, s } = agentRead(name, file);
  const created = !s.hooks && Object.keys(s).length === 0;
  agentStrip(a, s);
  if (a.version && s.version === undefined) s.version = a.version;
  s.hooks = s.hooks || {};
  for (const [ev, secs] of Object.entries(a.events)) {
    const h = { type: 'command', command: agentCommand(name, port, secs), timeout: a.ms ? secs * 1000 : secs };
    if (name === 'gemini') h.name = 'rabei';
    (s.hooks[ev] = s.hooks[ev] || []).push(a.flat ? { command: h.command, timeout: h.timeout } : { hooks: [h] });
  }
  if (created && a.version) { const { version, ...rest } = s; Object.assign(s, { version }, rest); }
  write(file, s);
  return agentStatus(name, port, file);
}
function agentDisconnect(name, port, file = agentPath(name)) {
  const { a, s } = agentRead(name, file);
  if (!fs.existsSync(file)) return agentStatus(name, port, file);
  agentStrip(a, s);
  write(file, s);
  return agentStatus(name, port, file);
}

module.exports = { status, connect, disconnect, settingsPath, EVENTS, usageStatus, usageSet, agentStatus, agentConnect, agentDisconnect, agentPath, AGENT_HOOKS };

if (require.main === module) {
  const cmd = process.argv[2];
  const port = Number(process.env.RABEI_PORT || process.env[LEGACY.PORT_ENV]) || 47821;
  const fn = { connect, disconnect, status }[cmd];
  if (!fn) { console.log('usage: node src/install.js connect|disconnect|status'); process.exit(1); }
  console.log(fn(port));
}
