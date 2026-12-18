'use strict';
// File paths dropped or pasted on the widget become text in a prompt. Only the path is used: no file is
// opened, read or sent anywhere. Loaded by the widget (window.RabeiPaths) and by the tests (require).
(function (root) {
  // Quoted when a space or a character the shell treats specially is in it. Windows paths cannot hold ".
  const quote = (p) => (/[\s&()^;,'`!%=[\]{}]/.test(p) ? '"' + p + '"' : p);

  function join(list) {
    const seen = new Set(); const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const p = typeof raw === 'string' ? raw.trim() : '';
      if (!p || seen.has(p)) continue;
      seen.add(p); out.push(quote(p));
    }
    return out.join(' ');
  }

  // Put `add` into `text` at position `at`, with one space on each side where there is text.
  function insert(text, add, at) {
    text = String(text || '');
    const i = Math.max(0, Math.min(Number.isFinite(at) ? at : text.length, text.length));
    const before = text.slice(0, i).replace(/\s+$/, ''); const after = text.slice(i).replace(/^\s+/, '');
    const head = before + (before ? ' ' : '') + add;
    return { text: head + (after ? ' ' + after : ''), at: head.length };
  }

  // Pasted text is taken as paths only when every non-empty line is one absolute Windows path
  // (C:\… or C:/…, or \\server\share\…), optionally in quotes. Anything else is left as ordinary text.
  const ABS = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/\s]+[\\/])/;
  const BAD = /[<>"|?*\u0000-\u001f]/;
  function parse(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length || lines.length > 20) return null;
    const out = [];
    for (let l of lines) {
      if (l.length > 2 && l[0] === '"' && l[l.length - 1] === '"') l = l.slice(1, -1);
      if (l.length > 400 || !ABS.test(l) || BAD.test(l.slice(2))) return null;
      out.push(l);
    }
    return out;
  }

  const api = { join, insert, parse };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RabeiPaths = api;
})(typeof window !== 'undefined' ? window : this);
