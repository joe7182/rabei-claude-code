'use strict';
// Finished tasks, kept on this computer only (~/.rabei/history.json). Demo entries are never saved.
const fs = require('fs');
const { dataDir, readKept } = require('./datadir');
const path = require('path');

const DAY = 24 * 3600 * 1000;
const DEFAULT_DAYS = 30;
const MAX = 3000;
const days = (d, fallback) => { const n = Math.round(Number(d)); return Number.isFinite(n) && n >= 1 ? Math.min(n, 365) : fallback; };

// Search text is folded so that the same word matches however it was typed: English case, and in Arabic
// the hamza forms of alef, diacritics, tatweel, ى/ي, ة/ه and Arabic-Indic digits.
function fold(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0));
}
const haystack = (e) => fold([e.title, e.prompt, e.result, e.project, ...(Array.isArray(e.files) ? e.files : [])].join('\n'));
// Finished tasks whose title, prompt, result, project or file names contain every word of the query.
function searchHistory(list, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list.slice();
  return list.filter((e) => { const h = haystack(e); return words.every((w) => h.includes(w)); });
}

function createHistory({ file = path.join(dataDir(), 'history.json'), now = () => Date.now(), keepDays = DEFAULT_DAYS } = {}) {
  let keep = days(keepDays, DEFAULT_DAYS);
  let items = [];
  try {
    const raw = readKept(file, Array.isArray);
    if (raw) items = raw.filter((e) => e && typeof e.id === 'string' && Number.isFinite(e.endedAt));
  } catch { /* no history yet */ }
  let rev = 0;
  let timer = null;

  const prune = () => { const min = now() - keep * DAY; items = items.filter((e) => e.endedAt >= min).slice(-MAX); };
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
    search: (q) => searchHistory(items.slice().reverse(), q),
    setKeepDays(d) { const n = days(d, keep); if (n === keep) return; const c = items.length; keep = n; prune(); if (items.length !== c) { rev++; save(); } },
    get keepDays() { return keep; },
    clear() { items = []; rev++; save(); },
    dropDemo() { const n = items.length; items = items.filter((e) => !e.demo); if (items.length !== n) rev++; },
    flush: () => { if (timer) { clearTimeout(timer); flush(); } },
    get rev() { return rev; },
    get count() { return items.length; },
  };
}

module.exports = { createHistory, searchHistory, fold };
