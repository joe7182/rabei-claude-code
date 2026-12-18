'use strict';
// Where ربعي keeps its files on this computer: ~/.rabei (prefs, history, inbox, phone keys, reads).
// On first start, a data folder left by an older version is moved here (see src/legacy.js). An existing
// ~/.rabei is never merged into or overwritten.
const fs = require('fs');
const os = require('os');
const path = require('path');
const LEGACY = require('./legacy');

const NAME = '.rabei';
let active = null; // set by migrate(); until then, the usual place
const dataDir = () => active || path.join(os.homedir(), NAME);

const copyTree = (from, to) => fs.cpSync(from, to, { recursive: true, errorOnExist: true, force: false });

// Returns { dir, moved, copied?, notice? }. notice is a sentence for a toast; it never names the old folder.
function migrate({ home = os.homedir(), rename = fs.renameSync, copy = copyTree } = {}) {
  const dir = path.join(home, NAME);
  const old = path.join(home, LEGACY.DIR);
  active = dir;
  if (fs.existsSync(dir) || !fs.existsSync(old)) return { dir, moved: false };
  try { rename(old, dir); return { dir, moved: true }; } catch { /* in use (another copy running) or a different drive: copy instead */ }
  try {
    copy(old, dir);
    return { dir, moved: false, copied: true, notice: 'ربعي copied its data to its new folder (~/.rabei). The old folder could not be moved, so it was left in place.' };
  } catch {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* nothing to remove */ }
    active = old; // keep using the folder that has the data, so nothing seems lost
    return { dir: old, moved: false, notice: 'ربعي could not move its data to its new folder (~/.rabei), so it keeps using the old one for now.' };
  }
}

// Reads one of ربعي's JSON files. A file that is there but cannot be used (damaged, cut off, edited by hand)
// is renamed to <file>.broken-<time> and null is returned, so the next save cannot overwrite what was in it.
function readKept(file, ok = () => true) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch { return null; }
  if (!raw.trim()) return null;
  try { const v = JSON.parse(raw.replace(/^\uFEFF/, '')); if (ok(v)) return v; } catch { /* damaged */ }
  try { fs.renameSync(file, file + '.broken-' + new Date().toISOString().replace(/[:.]/g, '-')); } catch { /* leave it */ }
  return null;
}

module.exports = { dataDir, migrate, readKept, NAME };
