'use strict';
// Finished tasks, kept on this computer only (~/.agent-huddle/history.json). Demo entries are never saved.
const fs = require('fs');
const os = require('os');
const path = require('path');

const KEEP_MS = 7 * 24 * 3600 * 1000;
const MAX = 400;

function createHistory({ file = path.join(os.homedir(), '.agent-huddle', 'history.json'), now = () => Date.now() } = {}) {
  let items = [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(raw)) items = raw.filter((e) => e && e.id && e.endedAt);
  } catch { /* no history yet */ }
  let rev = 0;
  let timer = null;

  const prune = () => { const min = now() - KEEP_MS; items = items.filter((e) => e.endedAt >= min).slice(-MAX); };
  const flush = () => {
    timer = null;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(items.filter((e) => !e.demo)));
      fs.renameSync(tmp, file);
    } catch { /* history is best-effort; the widget keeps working */ }
  };
  const save = () => { if (!timer) { timer = setTimeout(flush, 400); if (timer.unref) timer.unref(); } };
  prune();

  return {
    add(entry) { items.push(entry); prune(); rev++; if (!entry.demo) save(); },
    list: () => items.slice().reverse(),
    clear() { items = []; rev++; save(); },
    dropDemo() { const n = items.length; items = items.filter((e) => !e.demo); if (items.length !== n) rev++; },
    flush: () => { if (timer) { clearTimeout(timer); flush(); } },
    get rev() { return rev; },
    get count() { return items.length; },
  };
}

module.exports = { createHistory };
