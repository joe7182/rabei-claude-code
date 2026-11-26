'use strict';
// Connects / disconnects Rabei to Claude Code by adding HTTP hooks to the user's settings.json.
// Only entries pointing at our own local URL are ever added or removed; everything else is left untouched.
const fs = require('fs');
const os = require('os');
const path = require('path');

const MARK = '/hook?app=agent-huddle';
// SessionStart cannot use HTTP hooks; a session simply appears on its first prompt instead.
const EVENTS = {
  UserPromptSubmit: 5, PreToolUse: 3600, PermissionRequest: 3600, PostToolUse: 5, PostToolUseFailure: 5,
  PermissionDenied: 5, Notification: 5, SubagentStart: 5, SubagentStop: 5, PreCompact: 5, Stop: 5, StopFailure: 5, SessionEnd: 2,
};

const settingsPath = () => path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
const isOurs = (h) => h && h.type === 'http' && typeof h.url === 'string' && h.url.includes(MARK);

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
    const bak = file + '.before-agent-huddle.bak';
    if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
  }
  const tmp = file + '.huddle-tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function status(port, file = settingsPath()) {
  try {
    const s = read(file);
    const url = `http://127.0.0.1:${port}${MARK}`;
    const ok = Object.keys(EVENTS).every((ev) => Array.isArray(s.hooks && s.hooks[ev]) && s.hooks[ev].some((g) => g && Array.isArray(g.hooks) && g.hooks.some((h) => isOurs(h) && h.url === url)));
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
    (s.hooks[ev] = s.hooks[ev] || []).push({ hooks: [{ type: 'http', url, timeout, headers: { 'x-huddle': '1' } }] });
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

module.exports = { status, connect, disconnect, settingsPath, EVENTS };

if (require.main === module) {
  const cmd = process.argv[2];
  const port = Number(process.env.AGENT_HUDDLE_PORT) || 47821;
  const fn = { connect, disconnect, status }[cmd];
  if (!fn) { console.log('usage: node src/install.js connect|disconnect|status'); process.exit(1); }
  console.log(fn(port));
}
