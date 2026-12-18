'use strict';
// Keyboard shortcuts that work anywhere on the computer (Electron globalShortcut, wired in main.js).
// This file holds only the rules: which actions exist, which key combinations are accepted, how
// registration results are reported, and which request "Allow" may answer.

// Ctrl+Alt+letter: rarely taken by Windows or common apps. Alt+Shift is avoided on purpose: Windows uses
// it to switch keyboard language, which Arabic/English users press all the time.
const DEFAULTS = {
  toggle: { key: 'Ctrl+Alt+R', on: true },   // show / hide the widget
  expand: { key: 'Ctrl+Alt+E', on: true },   // open the pill
  jump: { key: 'Ctrl+Alt+J', on: true },     // go to the agent that needs an answer
  allow: { key: 'Ctrl+Alt+Y', on: false },   // allow the one waiting request: off until switched on
  newTask: { key: 'Ctrl+Alt+N', on: true },  // open New task
};

const MODS = new Set(['Ctrl', 'Control', 'CommandOrControl', 'CmdOrCtrl', 'Alt', 'Option', 'Shift', 'Super', 'Meta', 'Command', 'Cmd']);
const KEY = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete|Backspace|Tab)$/;
const canon = (m) => ({ Control: 'Ctrl', CmdOrCtrl: 'CommandOrControl', Option: 'Alt', Cmd: 'Command', Meta: 'Super' }[m] || m);

// One key and at least one modifier other than Shift alone (Shift+letter is just typing).
function valid(s) {
  if (typeof s !== 'string' || !s || s.length > 60) return false;
  const parts = s.split('+');
  const key = parts.pop();
  if (!KEY.test(key) || !parts.length) return false;
  const seen = new Set();
  for (const p of parts) { if (!MODS.has(p) || seen.has(canon(p))) return false; seen.add(canon(p)); }
  return [...seen].some((m) => m !== 'Shift');
}

// Saved choices on top of the defaults; anything unknown or malformed is dropped.
function config(saved) {
  const out = {};
  for (const [id, d] of Object.entries(DEFAULTS)) {
    const s = saved && typeof saved === 'object' && saved[id] && typeof saved[id] === 'object' ? saved[id] : {};
    out[id] = { key: valid(s.key) ? s.key : d.key, on: typeof s.on === 'boolean' ? s.on : d.on };
  }
  return out;
}

const same = (a, b) => a.split('+').map(canon).sort().join('+') === b.split('+').map(canon).sort().join('+');

// Register what is switched on. Each result is { key, on, ok, error? }; error is 'taken' (another app holds
// the keys), 'duplicate' (an earlier action already uses them) or 'invalid' (Electron refused them).
function apply(gs, cfg, handlers) {
  try { gs.unregisterAll(); } catch { /* nothing registered */ }
  const status = {}; const used = [];
  for (const [id, c] of Object.entries(cfg)) {
    const r = { key: c.key, on: c.on, ok: false };
    status[id] = r;
    if (!c.on) continue;
    if (used.some((k) => same(k, c.key))) { r.error = 'duplicate'; continue; }
    try {
      const fn = handlers[id] || (() => {});
      if (gs.register(c.key, fn)) { r.ok = true; used.push(c.key); } else r.error = 'taken';
    } catch { r.error = 'invalid'; }
  }
  return status;
}

// "Allow" from the keyboard answers a request only when it cannot be the wrong one: exactly one waiting.
function pickAllow(sessions) {
  const waiting = (sessions || []).filter((s) => s && s.permission && s.permission.reqId);
  if (waiting.length !== 1) return { ok: false, reason: waiting.length ? 'many' : 'none', count: waiting.length };
  const s = waiting[0];
  return { ok: true, id: s.id, reqId: s.permission.reqId, tool: s.permission.tool, detail: s.permission.detail };
}

module.exports = { DEFAULTS, valid, config, apply, pickAllow };
