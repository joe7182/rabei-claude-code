'use strict';
// Links sent from the phone (a reel to break down, a page to read). Kept on this computer only
// (~/.rabei/inbox.json). Any agent on this machine can read it at http://127.0.0.1:<port>/inbox.
const fs = require('fs');
const { dataDir, readKept } = require('./datadir');
const path = require('path');
const crypto = require('crypto');

const MAX = 200;

function createInbox({ file = path.join(dataDir(), 'inbox.json'), now = () => Date.now(), onAdd = () => {} } = {}) {
  let items = [];
  try {
    const raw = readKept(file, Array.isArray);
    if (raw) items = raw.filter((e) => e && typeof e.id === 'string' && typeof e.url === 'string').map((e) => (Number.isFinite(e.at) ? e : { ...e, at: now() }));
  } catch { /* nothing sent yet */ }
  let rev = 0;
  let timer = null;
  let last = null;

  const flush = () => {
    timer = null;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(items));
      fs.renameSync(tmp, file);
    } catch { /* best-effort; the widget keeps working */ }
  };
  const save = () => { rev++; if (!timer) { timer = setTimeout(flush, 400); if (timer.unref) timer.unref(); } };

  return {
    // Returns the new item, or null when this exact share was already taken in.
    add({ url, note = '', source, extId }) {
      if (!url || (extId && items.some((e) => e.extId === extId))) return null;
      const item = { id: crypto.randomUUID(), url: String(url), note: String(note || '').slice(0, 500), source, extId: extId || null, at: now(), done: false };
      items.push(item);
      if (items.length > MAX) items = items.slice(-MAX);
      last = { at: item.at, url: item.url, source };
      save();
      onAdd(item);
      return item;
    },
    done(id) { const e = items.find((x) => x.id === id); if (!e) return false; e.done = !e.done; save(); return true; },
    remove(id) { const n = items.length; items = items.filter((x) => x.id !== id); if (items.length !== n) save(); return items.length !== n; },
    clear() { items = []; last = null; save(); },
    list: () => items.slice().reverse(),
    flush: () => { if (timer) { clearTimeout(timer); flush(); } },
    get rev() { return rev; },
    get open() { return items.filter((e) => !e.done).length; },
    get last() { return last; },
  };
}

module.exports = { createInbox };
