'use strict';
/* Rabei (ربعي) — widget UI. Renders the state stream from the local server; all session text is set with textContent. */

const COLORS = ['#4f7dff', '#ff5fa8', '#ff9d42', '#9a6bff', '#2fd4c4', '#ffd23f', '#ff6b5e', '#7ee06a'];
const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const ICON = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  jump: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 14l5-5M10.5 9H15v4.5"/>'),
  sound: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11"/>'),
  mute: svg('<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  fold: svg('<path d="M6 15l6-6 6 6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  terminal: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7.5 10l3 2.5-3 2.5M13 15h3.5"/>'),
  edit: svg('<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5 4 20z"/>'),
  read: svg('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  web: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3.2 3 13.800 0 17M12 3.5c-3 3.200-3 13.800 0 17"/>'),
  agent: svg('<rect x="5" y="7" width="14" height="12" rx="3"/><path d="M12 7V4M9.500 12.500v1.500M14.500 12.500v1.500"/>'),
  todo: svg('<path d="M4 7l2 2 3.500-4M4 16l2 2 3.500-4M13 7.500h7M13 16.500h7"/>'),
  ask: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.700 9.500a2.400 2.400 0 114 1.800c-.9.700-1.700 1.200-1.700 2.400M12 17h.01"/>'),
  plug: svg('<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/>'),
  dot: svg('<circle cx="12" cy="12" r="3"/>'),
  inbox: svg('<path d="M4 13l2.500-8h11L20 13v5a2 2 0 01-2 2H6a2 2 0 01-2-2z"/><path d="M4 13h4.500a3.500 3.500 0 007 0H20"/>'),
  history: svg('<path d="M4 12a8 8 0 108-8 8 8 0 00-6.200 3M4 4.500V8h3.500"/><path d="M12 8v4.500l3 1.800"/>'),
};

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const inElectron = !!window.rabei;
document.body.classList.add(inElectron ? 'electron' : 'browser');

let S = null;            // latest state from the server
let detailId = null;     // session open in the detail view
const cards = new Map(); // id → card refs
const prev = new Map();  // id → last status (for sounds)
const drafts = new Map();// reqId → in-progress answers
let detail = null;       // refs of the detail view
let lastToast = 0;

const send = (a) => fetch('/action', { method: 'POST', headers: { 'content-type': 'application/json', 'x-rabei': '1' }, body: JSON.stringify(a) }).then((r) => r.json()).catch(() => ({ ok: false }));

/* ───────── sound ───────── */
// The notes live in sounds.js. One AudioContext, made on first use and woken if the browser paused it.
let actx = null;
function playSound(name, preview, volume) {
  if (!window.RabeiSounds || !S) return;
  const cfg = S.sounds || RabeiSounds.config({});
  if (!preview && (!S.sound || !cfg.events[name] || !cfg.volume)) return;
  try {
    actx = actx || new AudioContext();
    if (actx.state === 'suspended') actx.resume();
    RabeiSounds.schedule(actx, actx.destination, name, volume === undefined ? cfg.volume : volume, actx.currentTime + 0.02);
  } catch { /* sound is optional */ }
}
// A browser keeps audio paused until the page is clicked once; wake it then so later sounds can play.
document.addEventListener('pointerdown', () => { if (actx && actx.state === 'suspended') actx.resume(); }, true);
let soundsPrimed = false; // no sounds for the agents (or phone items) already there when the page opens
let phoneSeenAt = null;

/* ───────── buddy ───────── */
// Each drawing gets its own gradient id: with one shared id, hiding the first buddy (display: none) blanks the
// shading on every other one in Chromium.
let buddySeq = 0;
function buddy() {
  // Tamra, the date. Body stays date-brown; the leaf carries the agent's colour (--c).
  const b = el('div', 'buddy idle');
  const g = 'tsh' + (++buddySeq);
  b.innerHTML =
    '<svg viewBox="0 0 120 140"><defs><radialGradient id="' + g + '" cx="38%" cy="32%" r="78%"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient></defs>' +
    '<ellipse class="shadow" cx="60" cy="134" rx="26" ry="4"/>' +
    '<g transform="translate(60 132)"><g class="all"><g transform="translate(-60 -132)">' +
    '<ellipse class="limb" cx="47" cy="127" rx="10" ry="6.5"/><ellipse class="limb" cx="73" cy="127" rx="10" ry="6.5"/>' +
    '<g transform="translate(28 98)"><g class="armL"><rect class="limb" x="-27" y="-7" width="32" height="14" rx="7"/></g></g>' +
    '<g transform="translate(92 98)"><g class="armR"><rect class="limb" x="-5" y="-7" width="32" height="14" rx="7"/>' +
    '<g class="ticks"><path d="M32 -10l7 -4"/><path d="M34 -1h8"/><path d="M32 8l7 4"/></g></g></g>' +
    '<ellipse class="body" cx="60" cy="80" rx="35" ry="46"/><ellipse cx="60" cy="80" rx="35" ry="46" fill="url(#' + g + ')"/>' +
    '<path class="crease" d="M83 52q9 18 1 36q-6 13 -3 24"/>' +
    '<path class="gloss" d="M36 62q2 -14 14 -20"/><circle cx="33.5" cy="72" r="2.6" fill="#fff" fill-opacity=".5"/>' +
    '<path class="stem" d="M59 16q-1 -3 3 -3.5q4 .5 3.5 4l-1.5 18h-6z"/>' +
    '<path class="leaf" d="M63 27q9 -19 33 -17q-7 19 -33 17z"/>' +
    '<path class="cap" d="M40 38q0 -8 20 -9q20 1 20 9q-3 5 -7 2q-3 5 -7 2q-3 4.5 -6 2q-3 2.5 -6 -2q-4 3 -7 -2q-4 3 -7 -2z"/>' +
    '<g class="f f-idle"><path class="fs" d="M42 80q6 3.5 12 0M66 80q6 3.5 12 0"/><path class="fs" d="M55 91q5 4 10 0"/></g>' +
    '<g class="f f-working"><ellipse class="fc eye" cx="48" cy="79" rx="6" ry="8.5"/><ellipse class="fc eye" cx="72" cy="79" rx="6" ry="8.5"/><g class="pupils"><circle class="pupil" cx="48" cy="79" r="3.3"/><circle class="pupil" cx="72" cy="79" r="3.3"/></g><path class="fs" d="M55 95h10"/></g>' +
    '<g class="f f-permission"><ellipse class="fc" cx="48" cy="78" rx="6.5" ry="9"/><ellipse class="fc" cx="72" cy="78" rx="6.5" ry="9"/><ellipse class="fc" cx="60" cy="96" rx="3.8" ry="4.8"/></g>' +
    '<g class="f f-done"><path class="fs" d="M41 81q7 -10 14 0M65 81q7 -10 14 0"/><path class="fc" d="M50 90h20q-1 11 -10 11t-10 -11z"/></g>' +
    '<g class="f f-error"><path class="fs" d="M43 73l10 10M53 73l-10 10M67 73l10 10M77 73l-10 10"/><path class="fs" d="M54 97q6 -6 12 0"/></g>' +
    '</g></g></g>' +
    '<g class="sparks"><path d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7z" transform="translate(14 44) scale(1.2)"/><path d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7z" transform="translate(106 40)"/><path d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7z" transform="translate(22 18) scale(.8)"/><path d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7z" transform="translate(104 70) scale(.7)"/></g></svg>' +
    '<span class="badge"></span><span class="zz">z</span>';
  return window.RabeiChars ? RabeiChars.dress(b, RabeiChars.current) : b;
}
function setBuddy(b, s) {
  const st = s.status === 'permission' || s.status === 'question' || s.status === 'working' || s.status === 'done' || s.status === 'error' ? s.status : 'idle';
  if (b.dataset.st !== st) { b.dataset.st = st; b.className = 'buddy ' + st; b.querySelector('.badge').textContent = st === 'permission' ? '!' : st === 'question' ? '?' : ''; }
  b.style.setProperty('--c', COLORS[s.color % COLORS.length]);
}

/* ───────── shared bits ───────── */
function setText(node, text, animate) {
  if (node._src === text) return; // compared with what was written, since the Arabic layer may show a translation
  node._src = text; node.textContent = text;
  if (animate) { node.classList.remove('swap'); void node.offsetWidth; node.classList.add('swap'); }
}
function setProgress(refs, s) {
  const working = s.status === 'working';
  const p = s.progress;
  let key, pct, cls = 'track';
  if (p) { key = `p${p.done}/${p.total}|${p.label}`; pct = p.total ? (p.done / p.total) * 100 : 0; }
  else { key = `t${s.toolCount}|${s.status}`; pct = s.toolCount && !working ? 100 : 0; cls += working ? ' indet' : ' rest'; }
  if (refs.pkey !== key) {
    refs.pkey = key;
    refs.lab.textContent = '';
    const b = el('b', null, p ? `${p.done}/${p.total}` : s.toolCount ? String(s.toolCount) : '');
    refs.lab.append(b, document.createTextNode(p ? ' ' + p.label : s.toolCount ? (s.toolCount === 1 ? ' step' : ' steps') : working ? 'Starting' : ''));
  }
  refs.track.className = cls;
  refs.fill.style.width = pct + '%';
}
// Lines added / removed, exactly as the engine counted them from the agent's own edits.
function setDiff(node, e, label) {
  const key = e ? `${label || ''}|${e.add}|${e.del}` : '';
  if (node.dataset.k === key) return;
  const first = node.dataset.k === undefined;
  node.dataset.k = key; node.textContent = '';
  node.classList.toggle('show', !!e);
  if (!e) return;
  if (label) node.append(el('span', 'df', label));
  node.append(el('b', 'da', '+' + e.add), el('b', 'dd', '−' + e.del));
  if (!first) { node.classList.remove('pulse'); void node.offsetWidth; node.classList.add('pulse'); }
}
const totals = (s) => (s.edits && s.edits.length ? { add: s.edits.reduce((n, e) => n + e.add, 0), del: s.edits.reduce((n, e) => n + e.del, 0) } : null);
const filesTip = (s) => (s.edits || []).map((e) => `${e.file}  +${e.add} −${e.del}`).join('\n');
const needs = (s) => (s.permission ? s.permission.reqId : s.question ? s.question.reqId : '');

function permissionBox(s) {
  const box = el('div', 'attnin');
  const cmd = el('div', 'cmd');
  cmd.append(el('b', null, s.permission.tool + (s.permission.detail ? ': ' : '')), document.createTextNode(s.permission.detail || ''));
  const btns = el('div', 'btns');
  const mk = (label, decision, cls) => {
    const b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
    b.onclick = (e) => { e.stopPropagation(); btns.querySelectorAll('button').forEach((x) => (x.disabled = true)); send({ type: 'permission', id: s.id, reqId: s.permission.reqId, decision }); };
    return b;
  };
  btns.append(mk('Allow', 'allow', 'go'));
  if (s.permission.always) { const al = mk('Always', 'always'); al.title = 'Allow ' + s.permission.always + ' for the rest of this session'; btns.append(al); }
  btns.append(mk('Deny', 'deny'), mk('Answer in app', 'pass'));
  box.append(cmd, btns);
  return box;
}

function questionBox(s) {
  const q = s.question;
  const box = el('div', 'attnin');
  const d = drafts.get(q.reqId) || { i: 0, pick: q.questions.map(() => []), other: q.questions.map(() => '') };
  drafts.set(q.reqId, d);
  const answerOf = (k) => (d.other[k].trim() ? [d.other[k].trim()] : d.pick[k]);
  const draw = () => {
    box.textContent = '';
    const cur = q.questions[d.i];
    const head = el('div');
    if (cur.header) head.append(el('span', 'chip', cur.header));
    if (q.questions.length > 1) head.append(el('span', 'qcount', `${d.i + 1} / ${q.questions.length}`));
    const opts = el('div', 'opts');
    cur.options.forEach((o) => {
      const b = el('button', 'opt' + (cur.multiSelect ? ' multi' : '') + (d.pick[d.i].includes(o.label) && !d.other[d.i].trim() ? ' sel' : ''));
      const txt = el('span', null, o.label);
      if (o.description) txt.append(el('small', null, o.description));
      b.append(el('i'), txt);
      b.onclick = (e) => {
        e.stopPropagation();
        d.other[d.i] = '';
        const a = d.pick[d.i];
        if (cur.multiSelect) { const k = a.indexOf(o.label); if (k >= 0) a.splice(k, 1); else a.push(o.label); } else d.pick[d.i] = [o.label];
        draw();
      };
      opts.append(b);
    });
    const other = el('input', 'other');
    other.placeholder = 'Or type your own answer…'; other.value = d.other[d.i];
    other.onclick = (e) => e.stopPropagation();
    other.oninput = () => { d.other[d.i] = other.value; opts.querySelectorAll('.opt').forEach((x) => x.classList.toggle('sel', !other.value.trim() && d.pick[d.i].includes(x.querySelector('span').firstChild.textContent))); go.disabled = !answerOf(d.i).length; };
    other.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !go.disabled) go.click(); };
    const btns = el('div', 'btns');
    const last = d.i === q.questions.length - 1;
    const go = el('button', 'btn go', last ? 'Send' : 'Next');
    go.disabled = !answerOf(d.i).length;
    go.onclick = (e) => {
      e.stopPropagation();
      if (!last) { d.i++; draw(); return; }
      const answers = {};
      q.questions.forEach((x, k) => { answers[x.question] = answerOf(k); });
      btns.querySelectorAll('button').forEach((x) => (x.disabled = true));
      send({ type: 'answer', id: s.id, reqId: q.reqId, answers });
    };
    btns.append(go);
    if (d.i > 0) { const bk = el('button', 'btn', 'Back'); bk.onclick = (e) => { e.stopPropagation(); d.i--; draw(); }; btns.append(bk); }
    const pass = el('button', 'btn', 'Answer in app');
    pass.onclick = (e) => { e.stopPropagation(); send({ type: 'answer', id: s.id, reqId: q.reqId, answers: null }); };
    btns.append(pass);
    box.append(head, el('div', 'q', cur.question), opts, other, btns);
  };
  draw();
  return box;
}

function setAttention(refs, s) {
  const key = needs(s);
  if (refs.attnKey === key) return;
  refs.attnKey = key;
  clearTimeout(refs.attnTimer);
  if (key) {
    refs.attnHost.textContent = '';
    refs.attnHost.append(s.permission ? permissionBox(s) : questionBox(s));
    requestAnimationFrame(() => refs.attn.classList.add('open'));
  } else {
    refs.attn.classList.remove('open');
    refs.attnTimer = setTimeout(() => { refs.attnHost.textContent = ''; }, 520);
  }
}

/* ───────── list ───────── */
// Other agents: a name on the card, and on its page how much ربعي can do for it (docs/agents.md).
const AGENT_UI = { codex: ['Codex', 'Codex · approvals from ربعي'], gemini: ['Gemini CLI', 'Gemini CLI · watch only'], cursor: ['Cursor', 'Cursor · watch only'] };
function makeCard(s) {
  const slot = el('div', 'slot entering');
  const slotin = el('div', 'slotin');
  const card = el('div', 'card');
  const row = el('div', 'row');
  const b = buddy();
  const info = el('div', 'info');
  const title = el('div', 'title');
  const act = el('div', 'act');
  const prog = el('div', 'prog');
  const lab = el('span', 'lab');
  const track = el('div', 'track');
  const fill = el('div', 'fill');
  const diff = el('span', 'diff');
  track.append(fill); prog.append(lab, track, diff); info.append(title, act, prog);
  const side = el('div', 'side');
  const jump = el('button', 'ib jump'); jump.innerHTML = ICON.jump; jump.title = 'Jump to this agent’s window';
  const x = el('button', 'ib x'); x.innerHTML = ICON.x; x.title = 'Cross off';
  side.append(jump, x);
  const atag = el('span', 'atag', AGENT_UI[s.agent] ? AGENT_UI[s.agent][0] : '');
  if (!AGENT_UI[s.agent]) atag.style.display = 'none';
  else jump.style.visibility = 'hidden'; // ربعي cannot tell which window another agent runs in
  row.append(b, info, atag, side);
  const attn = el('div', 'attnbox');
  const attnHost = el('div');
  attn.append(attnHost);
  card.append(row, attn); slotin.append(card); slot.append(slotin);

  row.onclick = () => openDetail(s.id);
  jump.onclick = (e) => { e.stopPropagation(); send({ type: 'focus', id: s.id }); };
  let confirmTimer = null;
  x.onclick = (e) => {
    e.stopPropagation();
    if (x.classList.contains('confirm')) { send({ type: 'dismiss', id: s.id }); return; }
    x.classList.add('confirm'); x.textContent = 'Close';
    confirmTimer = setTimeout(() => { x.classList.remove('confirm'); x.innerHTML = ICON.x; }, 2600);
  };
  slot.addEventListener('animationend', () => slot.classList.remove('entering'), { once: true });
  return { slot, card, b, title, act, lab, track, fill, diff, attn, attnHost, clear: () => clearTimeout(confirmTimer) };
}

function updateCard(c, s) {
  const attn = !!needs(s);
  c.card.className = `card st-${s.status}${attn ? ' attn' : ''}${s.status === 'working' ? ' working' : ''}`;
  setBuddy(c.b, s);
  setText(c.title, s.title);
  setText(c.act, s.activity, true);
  setProgress(c, s);
  setDiff(c.diff, totals(s)); c.diff.title = filesTip(s);
  setAttention(c, s);
}

function renderList() {
  const host = $('cards');
  const live = new Set(S.sessions.map((s) => s.id));
  for (const [id, c] of cards) {
    if (live.has(id)) continue;
    cards.delete(id); c.clear();
    c.slot.classList.add('leaving');
    setTimeout(() => c.slot.remove(), 480);
  }
  S.sessions.forEach((s) => {
    let c = cards.get(s.id);
    if (!c) { c = makeCard(s); cards.set(s.id, c); host.append(c.slot); }
    updateCard(c, s);
  });

  const empty = $('empty');
  const show = S.sessions.length === 0;
  const mode = !show ? '' : S.connectError ? 'error' : S.connected ? 'idle' : 'connect';
  if (empty.dataset.mode !== mode) {
    empty.dataset.mode = mode;
    empty.textContent = '';
    empty.classList.toggle('show', show);
    if (show) {
      const b = buddy();
      setBuddy(b, { status: mode === 'idle' ? 'idle' : 'question', color: 0 });
      empty.append(b);
      if (mode === 'idle') {
        empty.append(el('h3', null, 'No agents running'), el('p', null, 'Send a prompt in any Claude Code session and its buddy shows up here. Sessions that were already open need a restart first.'));
      } else {
        empty.append(el('h3', null, 'Connect Claude Code'), el('p', mode === 'error' ? 'err' : null, mode === 'error' ? S.connectError : 'One click adds ربعي to your Claude Code settings so every session can report here. Your existing settings are backed up and left untouched.'));
        const btn = el('button', 'btn go', 'Connect');
        btn.onclick = () => { btn.disabled = true; send({ type: 'connect' }).then(() => { btn.disabled = false; }); };
        empty.append(btn);
      }
    }
  }
}

/* ───────── detail ───────── */
// A sheet (shortcuts, sounds, characters) covers the views: opening a view closes it, or the view would change
// unseen behind it.
function closeSheets() { closeKeys(); closeSounds(); closeChars(); }
function openDetail(id) {
  closeSheets();
  if (S.folded) send({ type: 'fold', on: false });
  const dir = 'enter-right';
  showHistory = false; showInbox = false;
  detailId = id; detail = null;
  render();
  replay($('viewDetail'), dir);
  $('views').scrollTop = 0;
}
function closeDetail() {
  if (!detailId) return;
  detailId = null; detail = null;
  render();
  replay($('viewList'), 'enter-left');
}
function replay(node, cls) { node.classList.remove('enter-right', 'enter-left'); void node.offsetWidth; node.classList.add(cls); }

function stepRow(t, i, fresh) {
  const r = el('div', 'step ' + t.state + (fresh ? ' fresh' : ''));
  r.style.setProperty('--i', i);
  const ic = el('span', 'ic'); ic.innerHTML = ICON[t.icon] || ICON.dot;
  r.append(el('span', 'mark'), ic, el('span', 'tx', t.text));
  r.dataset.state = t.state;
  return r;
}
function syncSteps(host, map, items, withIcon, firstBuild) {
  const live = new Set(items.map((t) => t.id));
  for (const [id, r] of map) if (!live.has(id)) { r.remove(); map.delete(id); }
  items.forEach((t, i) => {
    const item = withIcon ? t : { ...t, icon: 'todo' };
    let r = map.get(t.id);
    if (!r) { r = stepRow(item, i, !firstBuild); map.set(t.id, r); host.append(r); }
    else {
      if (r.dataset.state !== t.state) { r.dataset.state = t.state; r.className = 'step ' + t.state; }
      const tx = r.querySelector('.tx'); if (tx.textContent !== t.text) tx.textContent = t.text;
    }
  });
}

function buildDetail(s) {
  const host = $('viewDetail');
  host.textContent = '';
  const hero = el('div', 'hero');
  const b = buddy();
  const info = el('div', 'info');
  const title = el('div', 'title'); const act = el('div', 'act');
  const prog = el('div', 'prog'); const lab = el('span', 'lab'); const track = el('div', 'track'); const fill = el('div', 'fill');
  track.append(fill); prog.append(lab, track); info.append(title, act, prog); hero.append(b, info);
  const body = el('div', 'dbody');
  const attn = el('div', 'attnbox'); const attnHost = el('div'); attn.append(attnHost);
  const planHead = el('div', 'sect', 'Plan'); const plan = el('div', 'steps');
  const stepHead = el('div', 'sect', 'Steps'); const steps = el('div', 'steps'); const none = el('div', 'none', 'No steps yet in this turn.');
  const fileHead = el('div', 'sect', 'Files changed'); const files = el('div', 'files');
  const term = el('div', 'term');
  const tt = el('span', 'tt'); tt.innerHTML = ICON.terminal; tt.append(document.createTextNode('Terminal'));
  const cmd = el('pre'); const out = el('pre', 'out');
  term.append(tt, cmd, out);
  const msgHead = el('div', 'sect', 'Last message'); const msg = el('div', 'none');
  const pastHead = el('div', 'sect', 'Earlier in this session'); const past = el('div', 'past');
  const meta = el('div', 'meta');
  const nextHead = el('div', 'sect', 'Next instruction'); const next = el('div', 'cform');
  const nta = document.createElement('textarea'); nta.rows = 2; nta.placeholder = 'Tell this agent what to do next'; nta.onkeydown = (e) => e.stopPropagation();
  const ngo = el('button', 'btn go', 'Continue in a new terminal');
  ngo.onclick = () => { const p = nta.value.trim(); if (!p) { nta.focus(); return; } ngo.disabled = true; send({ type: 'launch', id: s.id, prompt: p }).then((r) => { ngo.disabled = false; if (r && r.ok) nta.value = ''; }); };
  next.append(nta, ngo);
  body.append(attn, planHead, plan, stepHead, steps, none, fileHead, files, term, msgHead, msg, nextHead, next, pastHead, past, meta);
  detailNext = { nextHead, next, nta };
  host.append(hero, body);
  return { id: s.id, hero, b, title, act, lab, track, fill, attn, attnHost, planHead, plan, planMap: new Map(), stepHead, steps, stepMap: new Map(), none, fileHead, files, fileKey: null, term, cmd, out, msgHead, msg, pastHead, past, pastKey: null, meta, first: true };
}

// The full changes of one file, fetched when its row is opened.
function showDiff(host, id, file) {
  fetch('/diff?id=' + encodeURIComponent(id) + '&file=' + encodeURIComponent(file)).then((r) => r.json()).then((j) => {
    host.textContent = '';
    const lines = (j && j.lines) || [];
    if (!lines.length) { host.append(el('div', 'dnone', 'No changes recorded for this file')); return; }
    lines.forEach((l) => {
      const c = l[0] === '+' ? 'a' : l[0] === '-' ? 'r' : l.startsWith('@@') ? 'h' : l === '…' ? 'h' : 'c';
      host.append(el('div', 'dl ' + c, c === 'h' ? (l === '…' ? '… the rest is not shown' : l.length > 2 ? 'line ' + l.slice(3) : '· · ·') : l || ' '));
    });
  }).catch(() => { host.textContent = ''; });
}
let detailNext = null;
function renderDetail(s) {
  if (!detail || detail.id !== s.id) detail = buildDetail(s);
  const d = detail;
  // An agent can be given its next instruction once it has stopped; while it works, its own terminal is the place.
  const canNext = !!S.canLaunch && !s.demo && !AGENT_UI[s.agent] && (s.status === 'done' || s.status === 'idle' || s.status === 'error'); // only Claude Code can be resumed from here
  if (detailNext) detailNext.nextHead.style.display = detailNext.next.style.display = canNext ? '' : 'none';
  d.hero.className = 'hero' + (needs(s) ? ' attn' : '') + (s.status === 'working' ? ' working' : '');
  setBuddy(d.b, s);
  setText(d.title, s.title);
  setText(d.act, s.activity, true);
  setProgress(d, s);
  setAttention(d, s);
  d.attnHost.firstChild && (d.attnHost.firstChild.style.margin = '0 0 10px');

  d.planHead.style.display = d.plan.style.display = s.plan.length ? '' : 'none';
  syncSteps(d.plan, d.planMap, s.plan, false, d.first);
  syncSteps(d.steps, d.stepMap, s.steps, true, d.first);
  d.none.style.display = s.steps.length ? 'none' : '';

  const fk = (s.edits || []).map((e) => `${e.file}|${e.add}|${e.del}`).join(',');
  if (d.fileKey !== fk) {
    d.fileKey = fk; d.files.textContent = '';
    (s.edits || []).forEach((e) => {
      const r = el('div', 'frow' + (d.openFile === e.file ? ' open' : '')); const ic = el('span', 'ic'); ic.innerHTML = ICON.edit;
      r.append(ic, el('span', 'fn', e.file), el('b', 'da', '+' + e.add), el('b', 'dd', '−' + e.del));
      r.title = 'Show the changes';
      r.onclick = () => { d.openFile = d.openFile === e.file ? null : e.file; d.fileKey = null; renderDetail(s); };
      d.files.append(r);
      if (d.openFile === e.file) { const v = el('div', 'dview'); d.files.append(v); showDiff(v, s.id, e.file); }
    });
  }
  d.fileHead.style.display = d.files.style.display = fk ? '' : 'none';

  const t = s.terminal;
  d.term.style.display = t ? '' : 'none';
  if (t) {
    const line = '$ ' + t.command;
    if (d.cmd.dataset.v !== line + t.running) {
      d.cmd.dataset.v = line + t.running; d.cmd.textContent = line;
      if (t.running) d.cmd.append(el('span', 'caret'));
    }
    if (d.out.textContent !== t.output) { d.out.textContent = t.output; d.out.scrollTop = d.out.scrollHeight; }
    d.out.className = 'out' + (t.failed ? ' err' : '');
    d.out.style.display = t.output ? '' : 'none';
  }
  const showMsg = !!s.lastMessage && (s.status === 'done' || s.status === 'error');
  d.msgHead.style.display = d.msg.style.display = showMsg ? '' : 'none';
  if (showMsg) setText(d.msg, s.lastMessage);

  const mine = H.filter((e) => e.sessionId === s.id).slice(0, 3);
  const pk = mine.map((e) => e.id).join(',');
  if (d.pastKey !== pk) { d.pastKey = pk; d.past.textContent = ''; mine.forEach((e, i) => d.past.append(historyItem(e, i, true))); }
  d.pastHead.style.display = d.past.style.display = mine.length ? '' : 'none';

  const tags = [AGENT_UI[s.agent] ? AGENT_UI[s.agent][1] : '', s.project, s.subagents ? `${s.subagents} subagent${s.subagents > 1 ? 's' : ''} running` : '', s.demo ? 'demo' : ''].filter(Boolean);
  if (d.meta.dataset.v !== tags.join('|')) { d.meta.dataset.v = tags.join('|'); d.meta.textContent = ''; tags.forEach((x) => d.meta.append(el('span', 'tag', x))); }
  d.first = false;
}

/* ───────── plan usage ───────── */
let uKey = null;
function renderUsage() {
  const host = $('usage'); const u = S.usage || {};
  const k = JSON.stringify([u.on, u.five, u.week]);
  if (uKey === k) return;
  uKey = k; host.textContent = '';
  host.style.display = u.on ? '' : 'none';
  if (!u.on) return;
  if (!u.five && !u.week) { host.append(el('span', 'unote', 'Plan usage: waiting for a reply in a Claude Code terminal')); return; }
  const meter = (label, w) => {
    if (!w) return;
    const m = el('div', 'um' + (w.pct >= 90 ? ' hot' : w.pct >= 70 ? ' warm' : ''));
    const bar = el('span', 'ub'); const fill = el('span', 'uf'); fill.style.width = Math.min(100, w.pct) + '%'; bar.append(fill);
    m.append(el('span', 'ul', label), bar, el('b', 'up', w.pct + '%'));
    if (w.resetsAt) { const d = new Date(w.resetsAt); const soon = w.resetsAt - Date.now() < 20 * 3600000; m.title = 'Resets ' + (soon ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : dayLabel(w.resetsAt)); }
    host.append(m);
  };
  meter('5 hours', u.five); meter('This week', u.week);
}

/* ───────── start a task ───────── */
let C = null;            // the composer under the agent list
function buildCompose() {
  const host = $('compose');
  const open = el('button', 'btn newtask', '+ New task');
  const form = el('div', 'cform');
  const ta = document.createElement('textarea'); ta.rows = 3; ta.placeholder = 'What should the agent do?';
  const dir = document.createElement('input'); dir.type = 'text'; dir.className = 'other'; dir.placeholder = 'Folder to work in (full path)'; dir.setAttribute('list', 'cfolders'); dir.autocomplete = 'off';
  const dl = document.createElement('datalist'); dl.id = 'cfolders';
  ta.onkeydown = dir.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); };
  const row = el('div', 'btns'); const go = el('button', 'btn go', 'Start agent'); const cancel = el('button', 'btn', 'Cancel');
  row.append(go, cancel);
  form.append(ta, dir, dl, el('p', 'snote', 'Opens a new terminal in that folder and starts Claude Code with your prompt.'), row);
  host.append(open, form);
  const setOpen = (on) => { C.open = on; if (!on) C.inboxId = null; host.classList.toggle('open', on); if (on) setTimeout(() => ta.focus(), 30); };
  open.onclick = () => setOpen(true);
  cancel.onclick = () => setOpen(false);
  go.onclick = () => {
    const prompt = ta.value.trim(); const cwd = dir.value.trim();
    if (!prompt) { ta.focus(); return; }
    if (!cwd) { dir.focus(); return; }
    go.disabled = true;
    send({ type: 'launch', cwd, prompt, inboxId: C.inboxId || undefined }).then((r) => { go.disabled = false; if (r && r.ok) { ta.value = ''; setOpen(false); } });
  };
  C = { host, ta, dir, dl, setOpen, open: false, inboxId: null, key: null };
}
function renderCompose() {
  if (!C) buildCompose();
  C.host.style.display = S.canLaunch ? '' : 'none';
  const f = S.folders || []; const k = f.join('|');
  if (C.key !== k) { C.key = k; C.dl.textContent = ''; f.forEach((d) => { const o = document.createElement('option'); o.value = d; C.dl.append(o); }); if (!C.dir.value && f[0]) C.dir.value = f[0]; }
}
function openCompose(text, inboxId) {
  if (!C) buildCompose();
  closeSheets();
  if (showInbox) toggleInbox(false); if (showHistory) toggleHistory(false); if (detailId) closeDetail();
  C.ta.value = text || ''; C.setOpen(true); C.inboxId = inboxId || null;
}

/* ───────── history ───────── */
let H = [];              // finished tasks, newest first
let hRev = -1;
let showHistory = false;
let hSeen = new Set();
const pad = (n) => String(n).padStart(2, '0');
function fmtDur(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + pad(s % 60) + 's';
  return Math.floor(s / 3600) + 'h ' + pad(Math.floor((s % 3600) / 60)) + 'm';
}
function dayLabel(t) {
  const d = new Date(t); const n = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(n) - day(d)) / 86400000);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(window.RabeiI18n && RabeiI18n.lang === 'ar' ? 'ar-u-nu-latn' : undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}
function historyItem(e, i, compact) {
  const it = el('div', 'hitem' + (!hSeen.has(e.id) && hSeen.size ? ' fresh' : ''));
  it.style.setProperty('--i', Math.min(i, 10));
  const d = new Date(e.endedAt);
  const when = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' · ' + fmtDur(e.endedAt - e.startedAt);
  if (!compact) {
    const head = el('div', 'hhead');
    const dot = el('span', 'hdot'); dot.style.setProperty('--c', COLORS[e.color % COLORS.length]);
    head.append(dot, el('span', 'hwho', e.title), el('span', 'hwhen', when));
    it.append(head);
  }
  if (e.prompt) it.append(el('div', 'hask', e.prompt));
  const res = el('div', 'hres' + (e.result ? '' : ' none'), e.result || (e.outcome === 'unfinished' ? 'Ended before the agent reported a result.' : 'The agent finished without a closing message.'));
  if (e.result) res.onclick = () => it.classList.toggle('open');
  it.append(res);
  const chips = el('div', 'hchips');
  chips.append(el('span', 'hchip ' + (e.outcome === 'done' ? 'ok' : e.outcome === 'error' ? 'bad' : 'warn'), e.outcome === 'done' ? '✓ Done' : e.outcome === 'error' ? 'Error' : 'Stopped early'));
  if (compact) chips.append(el('span', 'hchip', when));
  chips.append(el('span', 'hchip', e.steps + (e.steps === 1 ? ' step' : ' steps')));
  if (e.fileCount) { const c = el('span', 'hchip', e.fileCount + (e.fileCount === 1 ? ' file' : ' files')); c.title = e.files.join('\n') + (e.fileCount > e.files.length ? '\n…' : ''); chips.append(c); }
  if (e.added || e.removed) { const c = el('span', 'hchip lines'); c.append(el('b', 'da', '+' + (e.added || 0)), el('b', 'dd', '−' + (e.removed || 0))); chips.append(c); }
  if (e.failed) chips.append(el('span', 'hchip bad', e.failed + ' failed'));
  if (e.demo) chips.append(el('span', 'hchip', 'demo'));
  it.append(chips);
  return it;
}
// The search box stays put while the list under it is redrawn, so typing is never interrupted.
let hq = '';             // the search words
let HF = null;           // what the server found for hq (null while there is no search)
let hTimer = null;
const HDAYS = [7, 30, 90, 365];
let HS = null;
function buildHistorySearch() {
  const box = el('div', 'hsearch');
  const inp = el('input', 'hq'); inp.type = 'search'; inp.dir = 'auto'; inp.spellcheck = false; inp.maxLength = 200;
  inp.placeholder = 'Search title, prompt, result, project or file';
  inp.setAttribute('aria-label', 'Search history');
  inp.oninput = () => { clearTimeout(hTimer); hTimer = setTimeout(() => searchHistory(inp.value), 140); };
  inp.onkeydown = (e) => { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; searchHistory(''); } };
  box.append(inp);
  const list = el('div', 'hlist');
  const recap = el('div', 'recap');
  $('viewHistory').append(recap, box, list);
  HS = { box, inp, list, recap };
}
function searchHistory(q) {
  hq = String(q || '').trim();
  if (!hq) { HF = null; renderHistory(); return; }
  const asked = hq;
  fetch('/history?q=' + encodeURIComponent(asked)).then((r) => r.json()).then((list) => { if (asked !== hq) return; HF = Array.isArray(list) ? list : []; renderHistory(); }).catch(() => {});
}
function renderHistory() {
  if (!HS) buildHistorySearch();
  const host = HS.list;
  host.textContent = '';
  $('hcount').textContent = hq && HF ? HF.length + ' of ' + H.length : (H.length || '');
  HS.box.style.display = H.length ? '' : 'none';
  const days = S.historyDays || 30;
  const shown = hq && HF ? HF : H;
  renderRecap();
  if (!H.length) {
    const e = el('div', 'hempty'); e.append(el('b', null, 'Nothing finished yet'), el('span', null, 'When an agent finishes a task, its result is listed here.'), document.createTextNode(' '), el('span', null, 'Kept on this computer for ' + days + ' days.'));
    host.append(e);
  } else {
    if (hq && HF && !HF.length) {
      const e = el('div', 'hempty'); e.append(el('b', null, 'No finished task matches this search'), el('span', null, 'Searches the title, prompt, result, project and file names.'));
      host.append(e);
    }
    let last = '';
    shown.forEach((e, i) => {
      const lab = dayLabel(e.endedAt);
      if (lab !== last) { last = lab; host.append(el('div', 'hday', lab)); }
      host.append(historyItem(e, i, false));
    });
    const foot = el('div', 'hfoot');
    const keep = el('label', 'hkeep');
    const sel = el('select'); sel.setAttribute('aria-label', 'Keep history for');
    HDAYS.concat(HDAYS.includes(days) ? [] : [days]).sort((a, b) => a - b).forEach((d) => { const o = el('option', null, d + ' days'); o.value = String(d); if (d === days) o.selected = true; sel.append(o); });
    // A shorter time deletes the older tasks for good, so it asks once more, like Clear history does.
    const sure = el('button', 'btn confirm hsure'); sure.style.display = 'none';
    let sureTimer = null;
    const revert = () => { clearTimeout(sureTimer); sel.value = String(days); sure.style.display = 'none'; };
    sel.onchange = () => {
      const d = Number(sel.value);
      const gone = d < days ? H.filter((e) => e.endedAt < Date.now() - d * 86400000).length : 0;
      if (!gone) { revert(); sel.value = String(d); send({ type: 'history-days', days: d }); return; }
      clearTimeout(sureTimer);
      sure.textContent = 'This removes ' + gone + (gone === 1 ? ' older task' : ' older tasks') + '. Click again to confirm';
      sure.style.display = '';
      sure.onclick = () => { clearTimeout(sureTimer); sure.style.display = 'none'; send({ type: 'history-days', days: d }); };
      sureTimer = setTimeout(revert, 5000);
    };
    keep.append(el('span', null, 'Keep for'), sel);
    foot.append(sure);
    const clear = el('button', 'btn', 'Clear history');
    clear.onclick = () => {
      if (clear.classList.contains('confirm')) { send({ type: 'clear-history' }); return; }
      clear.classList.add('confirm'); clear.textContent = 'Click again to clear';
      setTimeout(() => { clear.classList.remove('confirm'); clear.textContent = 'Clear history'; }, 2600);
    };
    foot.append(keep, clear); host.append(foot);
  }
  hSeen = new Set(H.map((e) => e.id));
}
function loadHistory() {
  fetch('/history').then((r) => r.json()).then((list) => { H = Array.isArray(list) ? list : []; if (detail) detail.pastKey = null; if (hq) searchHistory(hq); renderHistory(); render(); }).catch(() => {});
  loadRecap();
}

/* ───────── weekly recap ───────── */
// Counted by the server from history only (src/recap.js). The image is drawn here with canvas: nothing leaves the computer.
let R = null; let rLang = null; let rNames = false;
let drawnLang = null;
const isAr = () => !!(window.RabeiI18n && RabeiI18n.lang === 'ar');
const LT = (en, ar) => (isAr() ? ar : en); // for text drawn on the canvas, which i18n.js cannot reach
const loc = () => (isAr() ? 'ar-u-nu-latn' : 'en');
function loadRecap() {
  rLang = S && S.lang;
  fetch('/recap').then((r) => r.json()).then((x) => { R = x && x.thisWeek ? x : null; renderRecap(); }).catch(() => {});
}
function weekday(t) { return new Date(t).toLocaleDateString(loc(), { weekday: 'long' }); }
function range(w) { const f = { day: 'numeric', month: 'short' }; return new Date(w.from).toLocaleDateString(loc(), f) + ' – ' + new Date(w.to - 1).toLocaleDateString(loc(), f); }
function renderRecap() {
  if (!HS) return;
  const host = HS.recap;
  host.textContent = '';
  const w = R && R.thisWeek; const l = R && R.lastWeek;
  const any = w && (w.tasks || w.stopped || l.tasks || l.stopped);
  host.style.display = any && !hq ? '' : 'none';
  if (!any) return;
  const head = el('div', 'rhead');
  head.append(el('b', null, 'This week'), el('span', 'rrange', range(w)));
  host.append(head);
  const grid = el('div', 'rgrid');
  const tile = (label, now, before, text) => {
    const t = el('div', 'rtile');
    const v = el('div', 'rval'); if (text) v.append(text); else v.textContent = String(now);
    const d = now - before;
    t.append(v, el('div', 'rlab', label), el('div', 'rvs ' + (d > 0 ? 'up' : d < 0 ? 'down' : ''), 'vs ' + before + ' last week'));
    grid.append(t);
  };
  tile('Tasks finished', w.tasks, l.tasks);
  tile('Steps', w.steps, l.steps);
  tile('Files changed', w.files, l.files);
  const lines = el('span', 'rlines'); lines.append(el('b', 'da', '+' + w.added), el('b', 'dd', '−' + w.removed));
  tile('Lines changed', w.added + w.removed, l.added + l.removed, lines);
  tile('Permissions answered in ربعي', w.permissions, l.permissions);
  host.append(grid);
  const facts = el('div', 'rfacts');
  const fact = (label, value, n) => { const f = el('div', 'rfact'); f.append(el('span', 'rk', label), el('b', null, value)); if (n) f.append(el('span', 'rn', n + (n === 1 ? ' task' : ' tasks'))); facts.append(f); };
  if (w.busiest) fact('Busiest day', weekday(w.busiest.day), w.busiest.tasks);
  if (w.topProject) fact('Top project', w.topProject.name, w.topProject.tasks);
  if (facts.children.length) host.append(facts);
  if (R.partial) host.append(el('div', 'rnote', 'Last week may be incomplete: history is kept for ' + (S.historyDays || 30) + ' days.'));
  const row = el('div', 'rrow');
  const lab = el('label', 'rcheck'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = rNames; cb.onchange = () => { rNames = cb.checked; };
  lab.append(cb, el('span', null, 'Project names in the image'));
  const btn = el('button', 'btn go', 'Export as image');
  btn.onclick = () => { btn.disabled = true; exportRecap(R, rNames).catch(() => {}).finally(() => { btn.disabled = false; }); };
  row.append(lab, btn); host.append(row);
}

// The chosen character, drawn in its happy pose: a copy of the live drawing with its computed colours written inline.
const SNAP_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'display', 'visibility'];
function characterImage(color) {
  const b = buddy(); b.className = 'buddy done rb-snap'; b.style.setProperty('--c', color);
  b.style.cssText += ';position:fixed;left:-2000px;top:0;width:240px;height:280px;';
  document.body.append(b);
  const src = b.querySelector('svg');
  const copy = src.cloneNode(true);
  const a = [src, ...src.querySelectorAll('*')]; const c = [copy, ...copy.querySelectorAll('*')];
  a.forEach((n, i) => { const cs = getComputedStyle(n); const out = SNAP_PROPS.map((p) => p + ':' + cs.getPropertyValue(p)).join(';'); c[i].setAttribute('style', out); });
  b.remove();
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', '600'); copy.setAttribute('height', '700');
  const img = new Image();
  return new Promise((resolve, reject) => { img.onload = () => resolve(img); img.onerror = reject; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy)); });
}
async function exportRecap(r, names) {
  const W = 1080; const Hh = 1920; const w = r.thisWeek; const l = r.lastWeek;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  const FONT = '"Segoe UI", Tahoma, "Noto Sans Arabic", sans-serif';
  g.direction = isAr() ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const bg = g.createLinearGradient(0, 0, 0, Hh); bg.addColorStop(0, '#1d1f25'); bg.addColorStop(1, '#0f1013'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  const glow = g.createRadialGradient(W / 2, 470, 40, W / 2, 470, 520); glow.addColorStop(0, 'rgba(201,255,63,.16)'); glow.addColorStop(1, 'rgba(201,255,63,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, 1000);
  const text = (s, x, y, size, color, weight = 700) => { g.font = weight + ' ' + size + 'px ' + FONT; g.fillStyle = color; g.fillText(s, x, y); };
  text(LT('My week with ربعي', 'أسبوعي مع ربعي'), W / 2, 150, 64, '#f4f5f7', 800);
  text(range(w), W / 2, 215, 38, '#9a9ea8', 600);
  try { const img = await characterImage('#c9ff3f'); g.drawImage(img, W / 2 - 230, 250, 460, 537); } catch { /* the card still works without the drawing */ }
  const fmtVs = (now, before) => LT('vs ' + before + ' last week', 'مقابل ' + before + ' الأسبوع الماضي');
  const tiles = [
    [LT('Tasks finished', 'مهام مكتملة'), w.tasks, l.tasks],
    [LT('Steps', 'خطوات'), w.steps, l.steps],
    [LT('Files changed', 'ملفات معدّلة'), w.files, l.files],
    [LT('Lines changed', 'أسطر معدّلة'), w.added + w.removed, l.added + l.removed],
  ];
  const tx = [W / 2 - 250, W / 2 + 250]; let ty = 840;
  tiles.forEach(([label, now, before], i) => {
    const x = tx[isAr() ? 1 - (i % 2) : i % 2]; const y = ty + Math.floor(i / 2) * 290;
    g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.roundRect(x - 225, y, 450, 260, 36); g.fill();
    text(String(now), x, y + 130, 104, '#c9ff3f', 800);
    text(label, x, y + 185, 36, '#f4f5f7', 700);
    text(fmtVs(now, before), x, y + 232, 28, now > before ? '#7ee06a' : now < before ? '#ff8a95' : '#9a9ea8', 600);
  });
  // Up to three facts, centred between the tiles (end at 1680) and the footer (1860).
  const facts = [[LT('Permissions answered in ربعي', 'أذونات أُجيبت من ربعي'), String(w.permissions)]];
  if (w.busiest) facts.push([LT('Busiest day', 'أكثر الأيام عملًا'), weekday(w.busiest.day)]);
  if (names && w.topProject) facts.push([LT('Top project', 'المشروع الأبرز'), w.topProject.name]);
  const STEP = 128; let y = 1430 + Math.round((400 - facts.length * STEP) / 2) + 34;
  for (const [label, value] of facts) { text(label, W / 2, y, 34, '#9a9ea8', 600); text(value, W / 2, y + 60, 52, '#f4f5f7', 800); y += STEP; }
  g.direction = 'ltr'; text('Rabei · github.com/joe7182/rabei-claude-code', W / 2, Hh - 48, 28, '#5d616b', 600);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (!blob) throw new Error('no image');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  const d = new Date(w.from); a.download = 'rabei-week-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.png';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function toggleHistory(on) {
  if (on) closeSheets();
  showHistory = on; if (on) showInbox = false;
  if (on && S.folded) send({ type: 'fold', on: false });
  render();
  replay(on ? $('viewHistory') : (detailId ? $('viewDetail') : $('viewList')), on ? 'enter-right' : 'enter-left');
  $('views').scrollTop = 0;
  if (on && HS && H.length) HS.inp.focus();
}

/* ───────── phone inbox ───────── */
let showInbox = false;
let I = [];              // links sent from the phone, newest first
let iRev = -1;
let iKey = null;
const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return 'link'; } };
// What ربعي read of the post on this computer (src/reader.js), when "Read posts" is on.
const readOf = (e) => (S.reader && S.reader.items && S.reader.items[e.id]) || null;
const READ_DONE = ['read', 'partial', 'caption'];
const promptFor = (e) => {
  const r = readOf(e);
  let p = 'Break down this video and help me make my own version of it: ' + e.url + (e.note ? '\nWhat I liked: ' + e.note : '');
  if (r && r.path && READ_DONE.includes(r.status)) {
    p += '\n\nربعي already read this post on this computer. Read this file first: ' + r.path;
    p += r.status === 'caption' ? '\nOnly its caption could be read; the file says why.' : '\nIt has the caption and, where the post has them, a transcript with timestamps and images (frames from the video, or the post\'s own pictures): look at those images too.' + (r.status === 'partial' ? ' Some parts could not be read; the file says which.' : '');
  }
  return p;
};
const READ_STEP = { meta: 'Reading the post…', slides: 'Fetching the images…', download: 'Downloading the video…', frames: 'Taking frames and sound…', transcript: 'Transcribing… this can take a few minutes' };
function readBlock(e) {
  const r = readOf(e);
  const box = el('div', 'iread');
  const st = !r ? 'none' : r.status;
  const label = { none: 'Not read yet', waiting: 'Waiting to be read', reading: READ_STEP[r && r.step] || 'Reading the post…', read: 'Read ✓', partial: 'Read in part', caption: 'Caption only', failed: 'Could not read' }[st] || st;
  const head = el('div', 'irhead');
  head.append(el('span', 'irs st-' + st, label));
  if (!r || !['waiting', 'reading'].includes(r.status)) { const b = el('button', 'btn', r ? 'Read again' : 'Read now'); b.onclick = () => send({ type: 'read-item', id: e.id }); head.append(b); }
  if (r && r.path && READ_DONE.includes(r.status)) head.append(copyBtn('Copy path', r.path));
  box.append(head);
  if (r && r.reason && r.status !== 'read') String(r.reason).split('\n').forEach((x) => box.append(el('div', 'irwhy', x)));
  if (r && (r.author || r.handle)) box.append(el('div', 'irc irauth', [r.author, r.handle ? '@' + r.handle : ''].filter(Boolean).join(' · ')));
  if (r && r.caption) box.append(el('div', 'irc ircap', r.caption));
  if (r && r.transcript) box.append(el('div', 'irc irtr', '“' + r.transcript + '”'));
  return box;
}
function readerSetup() {
  const rd = S.reader || { on: false };
  const box = el('div', 'setup');
  box.append(el('div', 'sect', 'Reading posts'));
  const lab = el('label', 'check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!rd.on;
  cb.onchange = () => send({ type: 'reader', on: cb.checked });
  lab.append(cb, document.createTextNode('Read posts on this computer'));
  box.append(lab, el('p', 'snote', 'Downloads the video to this computer to transcribe it and take a few frames, then deletes the video. Instagram may block it at any time.'));
  if (rd.on) { // transcripts are made in Arabic or English only
    box.append(el('p', 'snote', 'Transcript language'));
    const seg = el('div', 'seg');
    [['auto', 'Auto (Arabic or English)'], ['ar', 'Arabic'], ['en', 'English']].forEach(([v, label]) => { const b = el('button', 'segb' + ((rd.lang || 'auto') === v ? ' on' : ''), label); b.onclick = () => send({ type: 'reader-lang', lang: v }); seg.append(b); });
    box.append(seg);
  }
  if (rd.on && rd.tools) {
    const miss = [['ytdlp', 'yt-dlp', 'pip install yt-dlp'], ['ffmpeg', 'ffmpeg', 'winget install Gyan.FFmpeg'], ['whisper', 'whisper', 'pip install openai-whisper']].filter(([k]) => !rd.tools[k]);
    if (!miss.length) box.append(el('p', 'snote ok', 'Ready: yt-dlp, ffmpeg and whisper were found on this computer.'));
    miss.forEach(([, name, cmd]) => box.append(el('p', 'snote err', 'Not available on this computer: install ' + name + ' (' + cmd + ')')));
  }
  return box;
}
function copyBtn(label, text) {
  const b = el('button', 'btn', label);
  b.onclick = () => { navigator.clipboard.writeText(text).then(() => { b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = label; }, 1500); }, () => { b.textContent = 'Could not copy'; }); };
  return b;
}
function inboxItem(e, i) {
  const it = el('div', 'hitem' + (e.done ? ' idone' : ''));
  it.style.setProperty('--i', Math.min(i, 10));
  const d = new Date(e.at);
  const head = el('div', 'hhead');
  head.append(el('span', 'hchip ' + (e.source === 'telegram' ? 'tg' : 'nt'), e.source === 'telegram' ? 'Telegram' : e.source === 'relay' ? 'Phone' : 'Notion'), el('span', 'hwho', hostOf(e.url)), el('span', 'hwhen', dayLabel(e.at) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())));
  it.append(head, el('div', 'ilink', e.url));
  if (e.note) it.append(el('div', 'hask', e.note));
  if (S.reader && S.reader.on) it.append(readBlock(e));
  const btns = el('div', 'btns');
  const go = copyBtn('Copy prompt', promptFor(e)); go.classList.add('go');
  const done = el('button', 'btn', e.done ? 'Not done' : 'Done'); done.onclick = () => send({ type: 'inbox-done', id: e.id });
  const rm = el('button', 'btn', 'Remove'); rm.onclick = () => send({ type: 'inbox-remove', id: e.id });
  if (S.canLaunch) { const st = el('button', 'btn go', 'Start agent'); st.onclick = () => openCompose(promptFor(e), e.id); go.classList.remove('go'); btns.append(st); }
  btns.append(go, copyBtn('Copy link', e.url), done, rm);
  it.append(btns);
  return it;
}
function phoneSetup() {
  const p = { channel: '', telegram: {}, notion: {}, relay: {}, ...(S.phone || {}) };
  const box = el('div', 'setup');
  box.append(el('div', 'sect', 'Send from your phone'));
  const seg = el('div', 'seg');
  [['telegram', 'Telegram'], ['notion', 'Notion'], ['relay', 'Relay'], ['', 'Off']].forEach(([v, label]) => {
    const b = el('button', 'segb' + (p.channel === v ? ' on' : ''), label);
    b.onclick = () => send({ type: 'phone', channel: v });
    seg.append(b);
  });
  box.append(seg);
  const field = (ph) => { const i = el('input', 'other'); i.type = 'password'; i.placeholder = ph; i.autocomplete = 'off'; i.onkeydown = (e) => e.stopPropagation(); return i; };
  const note = (text, cls) => el('p', 'snote' + (cls ? ' ' + cls : ''), text);
  if (p.channel === 'telegram') {
    const t = p.telegram;
    if (!t.ready) {
      const tok = field('Bot token from @BotFather');
      const save = el('button', 'btn go', 'Save'); save.onclick = () => tok.value.trim() && send({ type: 'phone', telegramToken: tok.value });
      box.append(note('Make your own bot in Telegram with @BotFather, then paste its token here. It stays on this computer.'), tok, save);
    } else if (!t.paired) {
      box.append(note(t.bot ? 'Open @' + t.bot + ' in Telegram and send it this code:' : 'Connecting to Telegram…'));
      if (t.code && t.bot) box.append(el('div', 'code', t.code));
    } else {
      box.append(note('Connected to @' + (t.bot || 'your bot') + ' ✓  Share any reel or link to that chat.', 'ok'));
      const lab = el('label', 'check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!t.approvals;
      cb.onchange = () => send({ type: 'phone', approvals: cb.checked });
      lab.append(cb, document.createTextNode('Send permission requests to my phone (the command text goes through Telegram)'));
      box.append(lab);
    }
    if (t.error) box.append(note(t.error, 'err'));
    if (t.ready) { const f = el('button', 'btn', 'Forget this bot'); f.onclick = () => send({ type: 'phone', forgetTelegram: true }); box.append(f); }
  } else if (p.channel === 'notion') {
    const nn = p.notion;
    if (!nn.ready) {
      const tok = field('Notion integration secret'); const db = field('Link to the database'); db.type = 'text';
      const save = el('button', 'btn go', 'Save'); save.onclick = () => tok.value.trim() && db.value.trim() && send({ type: 'phone', notionToken: tok.value, notionDatabase: db.value });
      box.append(note('Create an integration at notion.so/profile/integrations, connect it to your inbox database, then paste both here. They stay on this computer.'), tok, db, save);
    } else {
      box.append(note(nn.ok ? 'Reading your Notion database ✓  New pages with a link show up here within about 20 seconds.' : 'Connecting to Notion…', nn.ok ? 'ok' : ''));
      if (nn.error) box.append(note(nn.error, 'err'));
      const f = el('button', 'btn', 'Forget this database'); f.onclick = () => send({ type: 'phone', forgetNotion: true }); box.append(f);
    }
  } else if (p.channel === 'relay') {
    const rl = p.relay;
    if (!rl.ready) {
      const addr = field('Your relay address (https://…)'); addr.type = 'text'; const key = field('Relay key');
      const save = el('button', 'btn go', 'Save'); save.onclick = () => addr.value.trim() && key.value.trim() && send({ type: 'phone', relayUrl: addr.value, relayKey: key.value });
      box.append(note('Deploy your own free relay (see docs/phone-setup.md), then paste its address and key here. An iPhone Shortcut sends links to it and ربعي collects them.'), addr, key, save);
    } else {
      box.append(note(rl.ok ? 'Collecting from ' + rl.host + ' ✓  Links sent from your Shortcut show up here within about 20 seconds.' : 'Connecting to ' + rl.host + '…', rl.ok ? 'ok' : ''));
      if (rl.error) box.append(note(rl.error, 'err'));
      const f = el('button', 'btn', 'Forget this relay'); f.onclick = () => send({ type: 'phone', forgetRelay: true }); box.append(f);
    }
  } else {
    box.append(note('Pick Telegram, Notion or your own relay to send reels and links from your phone to this computer. Telegram can also show permission requests on your phone.'));
  }
  return box;
}
function renderInbox() {
  const key = iRev + '|' + JSON.stringify(S.phone) + '|' + JSON.stringify(S.reader) + '|' + I.map((e) => e.id + e.done).join(',');
  if (iKey === key) return;
  const host = $('viewInbox');
  if (iKey !== null && host.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value) return; // do not wipe what is being typed
  iKey = key;
  host.textContent = '';
  if (!I.length) {
    const e = el('div', 'hempty'); e.append(el('b', null, 'Nothing sent yet'), document.createTextNode('Share a reel or a link from your phone and it lands here, ready to hand to an agent.'));
    host.append(e);
  } else {
    I.forEach((e, i) => host.append(inboxItem(e, i)));
  }
  host.append(readerSetup(), phoneSetup());
}
function loadInbox() { fetch('/inbox').then((r) => r.json()).then((list) => { I = Array.isArray(list) ? list : []; render(); }).catch(() => {}); }
function toggleInbox(on) {
  if (on) closeSheets();
  showInbox = on; if (on) showHistory = false;
  if (on && S.folded) send({ type: 'fold', on: false });
  render();
  replay(on ? $('viewInbox') : (detailId ? $('viewDetail') : $('viewList')), on ? 'enter-right' : 'enter-left');
  $('views').scrollTop = 0;
}

/* ───────── pill (top of the screen) ───────── */
let flash = { id: null, until: 0 }; // an agent that just finished holds the pill for a moment
let now = null;
function focusOf() {
  const list = S.sessions;
  const t = Date.now();
  const byRecent = (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0);
  return list.find(needs) || list.find((s) => s.id === flash.id && flash.until > t)
    || list.filter((s) => s.status === 'working').sort(byRecent)[0] || [...list].sort(byRecent)[0] || null;
}
function renderNow(f) {
  if (!now) {
    const host = $('now');
    const b = buddy(); const nt = el('span', 'nt'); const title = el('span', 'ntitle'); const act = el('span', 'nact'); const diff = el('span', 'diff');
    nt.append(title, act); host.append(b, nt, diff);
    host.onclick = () => (now.fresh ? toggleInbox(true) : send({ type: 'fold', on: false }));
    now = { host, b, title, act, diff };
  }
  const last = S.inbox && S.inbox.last;
  now.fresh = !!last && Date.now() - last.at < 9000 && !(f && needs(f));
  if (now.fresh) { // something just arrived from the phone
    setBuddy(now.b, { status: 'done', color: 7 }); setText(now.title, 'New from your phone'); setText(now.act, hostOf(last.url), true); setDiff(now.diff, null);
    now.host.className = 'now st-done';
    if (now.freshAt !== last.at) { now.freshAt = last.at; setTimeout(render, 9100); }
  } else if (f) {
    setBuddy(now.b, f); setText(now.title, f.title); setText(now.act, f.activity, true); setDiff(now.diff, totals(f));
    now.host.className = 'now st-' + f.status + (needs(f) ? ' attn' : '');
  } else {
    setBuddy(now.b, { status: 'idle', color: 7 }); setText(now.title, 'ربعي');
    setText(now.act, S.connected ? 'No agents running' : 'Not connected to Claude Code'); setDiff(now.diff, null);
    now.host.className = 'now';
  }
}

/* ───────── drop or paste a file on the widget ───────── */
// Only the path is used, placed in a prompt: on an agent's page it goes into Next instruction, elsewhere into
// New task. Paths come from Electron (preload); a plain browser has none, so there a drop does nothing at all.
const canPath = inElectron && typeof window.rabei.pathForFile === 'function' && !!window.RabeiPaths;
const hasFiles = (dt) => !!dt && [...(dt.types || [])].includes('Files');
let dragDepth = 0;
function pathBox() {
  if (!S) return null;
  if (detailId && detailNext && detailNext.next.style.display !== 'none' && !showHistory && !showInbox) return detailNext.nta;
  if (!S.canLaunch) return null;
  if (S.folded) send({ type: 'fold', on: false });
  if (!C || !C.open) openCompose('');
  return C.ta;
}
function putPaths(paths) {
  const add = RabeiPaths.join(paths);
  if (!add) return false;
  const ta = pathBox();
  if (!ta) return false;
  const r = RabeiPaths.insert(ta.value, add, document.activeElement === ta ? ta.selectionStart : ta.value.length);
  ta.value = r.text; ta.focus(); ta.setSelectionRange(r.at, r.at);
  return true;
}
const pathsOf = (files) => (canPath ? [...files].map((f) => window.rabei.pathForFile(f)).filter(Boolean) : []);
function dropReady(on) {
  $('panel').classList.toggle('drop-ready', on);
  let hint = $('drophint');
  if (on && !hint) { hint = el('div', 'drophint', 'Drop to put the file path in the prompt'); hint.id = 'drophint'; $('panel').append(hint); }
}
// File drops are always taken from the page, so a browser never opens the file in place of the widget.
// Text and links are not touched.
document.addEventListener('dragenter', (e) => { if (!hasFiles(e.dataTransfer)) return; e.preventDefault(); if (canPath && ++dragDepth === 1) dropReady(true); });
// dragover repeats every ~50 ms while a drag is over the page; if it stops (a drag cancelled or ended
// outside without a dragleave reaching us), clear the hint anyway.
let dragIdle = 0;
document.addEventListener('dragover', (e) => {
  if (!hasFiles(e.dataTransfer)) return;
  e.preventDefault(); e.dataTransfer.dropEffect = canPath ? 'copy' : 'none';
  if (!canPath) return;
  if (!dragDepth) { dragDepth = 1; dropReady(true); }
  clearTimeout(dragIdle); dragIdle = setTimeout(() => { dragDepth = 0; dropReady(false); }, 400);
});
document.addEventListener('dragleave', (e) => { if (!hasFiles(e.dataTransfer) || !canPath) return; if (--dragDepth <= 0) { dragDepth = 0; dropReady(false); } });
document.addEventListener('drop', (e) => {
  if (!hasFiles(e.dataTransfer)) return;
  e.preventDefault();
  dragDepth = 0; clearTimeout(dragIdle); if (canPath) dropReady(false);
  putPaths(pathsOf(e.dataTransfer.files));
});
// Pasting on the widget itself (not into a text box): copied files, or text that is nothing but paths.
document.addEventListener('paste', (e) => {
  const t = e.target;
  if (!canPath || (t && t.closest && t.closest('input, textarea, [contenteditable]'))) return;
  const cd = e.clipboardData; if (!cd) return;
  const paths = cd.files && cd.files.length ? pathsOf(cd.files) : (RabeiPaths.parse(cd.getData('text')) || []);
  if (paths.length && putPaths(paths)) e.preventDefault();
});

/* ───────── keyboard shortcuts ───────── */
// A sheet over the panel, opened from the tray menu. The keys themselves are registered by main.js.
const KEY_ROWS = [
  ['toggle', 'Show or hide ربعي'], ['expand', 'Open the pill'], ['jump', 'Go to the agent that needs you'],
  ['allow', 'Allow the waiting request'], ['newTask', 'New task'],
];
const KEY_ERR = { taken: 'Another app already uses these keys', duplicate: 'Another shortcut here already uses these keys', invalid: 'Windows refused these keys' };
let K = null; // { host, sig, rec }
function accelFrom(e) {
  // The physical key (e.code) is used so the same keys work in any keyboard language; when it is missing
  // (some remote desktops and input tools leave it empty) the typed key is used instead.
  const typed = String(e.key || '');
  const k = e.code || (/^[a-z]$/i.test(typed) ? 'Key' + typed.toUpperCase() : /^\d$/.test(typed) ? 'Digit' + typed : typed === ' ' ? 'Space' : typed);
  const key = /^Key[A-Z]$/.test(k) ? k.slice(3) : /^Digit\d$/.test(k) ? k.slice(5) : /^F\d{1,2}$/.test(k) ? k
    : { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete', Backspace: 'Backspace', Tab: 'Tab' }[k];
  if (!key) return null; // a modifier on its own, or a key shortcuts cannot use
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super', key].filter(Boolean).join('+');
}
function stopRecording() {
  if (!K || !K.rec) return;
  window.removeEventListener('keydown', K.rec.onKey, true);
  K.rec = null; K.sig = null;
  if (inElectron && window.rabei.pauseKeys) window.rabei.pauseKeys(false);
  renderKeys();
}
function openKeys() {
  closeSounds(); closeChars();
  if (S && S.folded) send({ type: 'fold', on: false });
  if (!K) { K = { host: el('div', 'ksheet'), sig: null, rec: null }; $('views').after(K.host); }
  K.host.style.display = ''; K.sig = null; $('panel').classList.add('in-keys');
  renderKeys();
}
function closeKeys() { if (!K) return; stopRecording(); K.host.style.display = 'none'; $('panel').classList.remove('in-keys'); }
function renderKeys() {
  if (!K || K.host.style.display === 'none' || !S || !S.shortcuts) return;
  const sc = S.shortcuts; const sig = JSON.stringify(sc) + (S.lang || '');
  if (K.rec || sig === K.sig) return;
  K.sig = sig;
  const h = K.host; h.textContent = '';
  const head = el('div', 'khead');
  const close = el('button', 'ib'); close.innerHTML = ICON.x; close.title = 'Close'; close.setAttribute('aria-label', 'Close'); close.onclick = closeKeys;
  head.append(el('b', null, 'Keyboard shortcuts'), close);
  h.append(head, el('div', 'knote', inElectron ? 'They work anywhere on the computer while ربعي is running.' : 'Shortcuts work in the desktop app only.'));
  for (const [id, label] of KEY_ROWS) {
    const c = sc.keys[id]; const st = sc.status && sc.status[id];
    const row = el('div', 'krow' + (c.on ? '' : ' off'));
    const sw = el('input'); sw.type = 'checkbox'; sw.checked = c.on; sw.setAttribute('aria-label', label);
    sw.onchange = () => send({ type: 'shortcut', id, on: sw.checked });
    const name = el('span', 'kname', label);
    const chip = el('button', 'kkey', c.key); chip.title = 'Click, then press the new keys';
    chip.onclick = () => {
      if (K.rec) return;
      chip.textContent = 'Press the new keys… (Esc to cancel)'; chip.classList.add('rec');
      const onKey = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Escape') { stopRecording(); return; }
        const a = accelFrom(e);
        if (!a || !a.includes('+')) return; // keep listening until a modifier is held with the key
        stopRecording();
        send({ type: 'shortcut', id, key: a });
      };
      K.rec = { onKey };
      if (inElectron && window.rabei.pauseKeys) window.rabei.pauseKeys(true);
      window.addEventListener('keydown', onKey, true);
    };
    row.append(sw, name, chip);
    if (c.on && st && st.error) row.append(el('div', 'kerr', KEY_ERR[st.error] || st.error));
    if (id === 'allow') row.append(el('div', 'khelp', 'Allows only when exactly one request is waiting, and shows what it allowed.'));
    h.append(row);
  }
  const foot = el('div', 'kfoot');
  const reset = el('button', 'btn', 'Reset to defaults'); reset.onclick = () => send({ type: 'shortcut-reset' });
  foot.append(reset); h.append(foot);
}

/* ───────── sounds ───────── */
// A sheet over the panel, opened from the tray menu: the volume, each sound on or off, and a way to hear it.
const SOUND_ROWS = [
  ['start', 'An agent starts a task'], ['permission', 'An agent asks for permission'], ['question', 'An agent asks you a question'],
  ['done', 'A task is done'], ['error', 'A task stopped with an error'], ['phone', 'Something new from your phone'],
];
let SN = null; // { host, lang, vol, volVal, off, onBtn, rows }
// The character picker: the same choice as the tray's Character menu, inside the widget.
let CH = null; // { host, grid, sig }
function openChars() {
  closeKeys(); closeSounds();
  if (S && S.folded) send({ type: 'fold', on: false });
  if (!CH) { CH = { host: el('div', 'ksheet'), sig: null }; $('views').after(CH.host); }
  CH.host.style.display = ''; $('panel').classList.add('in-chars');
  renderChars();
}
function closeChars() { if (!CH) return; CH.host.style.display = 'none'; $('panel').classList.remove('in-chars'); }
function renderChars() {
  if (!CH || CH.host.style.display === 'none' || !S || !window.RabeiChars) return;
  const cur = RabeiChars.has(S.character) || S.character === 'tamra' ? S.character : 'tamra';
  const sig = S.lang + '|' + cur;
  if (CH.sig === sig) return;
  const first = CH.sig === null || CH.sig.split('|')[0] !== S.lang;
  CH.sig = sig;
  if (first) { // built once per language; after that only the selected tile changes, so nothing restarts
    const h = CH.host; h.textContent = '';
    const head = el('div', 'khead');
    const close = el('button', 'ib'); close.innerHTML = ICON.x; close.title = 'Close'; close.setAttribute('aria-label', 'Close'); close.onclick = closeChars;
    head.append(el('b', null, 'Character'), close);
    CH.grid = el('div', 'cgrid');
    for (const c of RabeiChars.list) {
      const t = el('button', 'ctile'); t.dataset.id = c.id;
      const b = buddy(); b.dataset.pick = '1'; b.className = 'buddy working'; RabeiChars.dress(b, c.id);
      t.append(b, el('span', 'cname', S.lang === 'ar' ? c.ar : c.name));
      t.onclick = () => send({ type: 'character', id: c.id });
      CH.grid.append(t);
    }
    h.append(head, el('div', 'knote', 'Choose the character that shows for every agent.'), CH.grid);
  }
  CH.grid.querySelectorAll('.ctile').forEach((t) => {
    const on = t.dataset.id === cur;
    t.classList.toggle('sel', on); t.setAttribute('aria-pressed', on ? 'true' : 'false');
    t.querySelector('.buddy').className = 'buddy ' + (on ? 'done' : 'working');
  });
}
function openSounds() {
  closeKeys(); closeChars();
  if (S && S.folded) send({ type: 'fold', on: false });
  if (!SN) { SN = { host: el('div', 'ksheet'), lang: null }; $('views').after(SN.host); }
  SN.host.style.display = ''; $('panel').classList.add('in-sounds');
  renderSounds();
}
function closeSounds() { if (!SN) return; SN.host.style.display = 'none'; $('panel').classList.remove('in-sounds'); }
function renderSounds() {
  if (!SN || SN.host.style.display === 'none' || !S || !S.sounds) return;
  if (SN.lang !== S.lang) { // built once per language, then only updated, so the slider is never rebuilt under the mouse
    SN.lang = S.lang;
    const h = SN.host; h.textContent = '';
    const head = el('div', 'khead');
    const close = el('button', 'ib'); close.innerHTML = ICON.x; close.title = 'Close'; close.setAttribute('aria-label', 'Close'); close.onclick = closeSounds;
    head.append(el('b', null, 'Sounds'), close);
    SN.off = el('div', 'knote', 'Sound is off, so none of these will play.');
    SN.onBtn = el('button', 'btn', 'Turn sound on'); SN.onBtn.onclick = () => send({ type: 'sound', on: true });
    SN.off.append(' ', SN.onBtn);
    const vrow = el('div', 'krow svol');
    SN.vol = el('input'); SN.vol.type = 'range'; SN.vol.min = '0'; SN.vol.max = '100'; SN.vol.step = '5'; SN.vol.setAttribute('aria-label', 'Volume');
    SN.volVal = el('span', 'kkey svolv');
    SN.vol.oninput = () => { SN.volVal.textContent = SN.vol.value + '%'; };
    SN.vol.onchange = () => { const v = Number(SN.vol.value); send({ type: 'sound-volume', volume: v }); playSound('done', true, v); };
    vrow.append(el('span', 'kname', 'Volume'), SN.vol, SN.volVal);
    h.append(head, SN.off, el('div', 'knote', 'Made on this computer from simple notes; each lasts under a second.'), vrow);
    SN.rows = {};
    for (const [id, label] of SOUND_ROWS) {
      const row = el('div', 'krow');
      const sw = el('input'); sw.type = 'checkbox'; sw.setAttribute('aria-label', label);
      sw.onchange = () => send({ type: 'sound-event', id, on: sw.checked });
      const play = el('button', 'kkey', 'Play'); play.onclick = () => playSound(id, true);
      row.append(sw, el('span', 'kname', label), play);
      if (id === 'start') row.append(el('div', 'khelp', 'Off at first: it plays every time you give an agent a task.'));
      SN.rows[id] = { row, sw }; h.append(row);
    }
  }
  const cfg = S.sounds;
  SN.off.style.display = S.sound ? 'none' : '';
  if (document.activeElement !== SN.vol) { SN.vol.value = String(cfg.volume); SN.volVal.textContent = cfg.volume + '%'; }
  for (const [id] of SOUND_ROWS) { const r = SN.rows[id]; r.sw.checked = !!cfg.events[id]; r.row.classList.toggle('off', !cfg.events[id] || !S.sound); }
}

/* ───────── frame ───────── */
function render() {
  if (!S) return;
  const cur = detailId && S.sessions.find((s) => s.id === detailId);
  if (detailId && !cur) { detailId = null; detail = null; replay($('viewList'), 'enter-left'); }
  const anyAttn = S.sessions.some((s) => needs(s) || s.status === 'permission');
  const anyWork = S.sessions.some((s) => s.status === 'working');
  const panel = $('panel');
  // In pill mode an agent that needs you opens the pill by itself, showing only that agent, and it closes again once answered.
  const peek = !!S.island && !!S.folded && anyAttn;
  const folded = !!S.folded && !peek;
  const focus = focusOf();
  document.body.classList.toggle('island', !!S.island);
  panel.classList.toggle('peek', peek);
  renderNow(focus);
  // Dates are written in the language of the moment they are drawn: redraw the lists that show them when it changes.
  if (S.lang !== drawnLang) { const was = drawnLang; drawnLang = S.lang; if (was !== null) { if (HS) renderHistory(); if (detail) detail.pastKey = null; } }
  if (S.historyRev !== undefined && S.historyRev !== hRev) { hRev = S.historyRev; loadHistory(); }
  else if (showHistory && rLang !== S.lang) loadRecap(); // the week starts on another day in the other language
  if (S.inbox && S.inbox.rev !== iRev) { iRev = S.inbox.rev; loadInbox(); }
  const open = S.inbox ? S.inbox.open : 0;
  $('btnInbox').classList.toggle('has', open > 0); $('icount').textContent = open || '';
  panel.classList.toggle('in-inbox', showInbox && !folded && !peek);
  if (showInbox) renderInbox();
  renderCompose();
  renderUsage();
  panel.classList.toggle('in-history', showHistory && !showInbox && !folded && !peek);
  panel.classList.toggle('in-detail', !!detailId && !folded && !showHistory && !showInbox && !peek);
  panel.classList.toggle('folded', folded);
  panel.classList.toggle('attn', anyAttn);
  $('live').className = 'live' + (anyAttn ? ' attn' : anyWork ? ' on' : '');
  const count = $('count');
  if (count.textContent !== String(S.sessions.length)) { count.textContent = S.sessions.length; count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); }
  const sb = $('btnSound');
  if (sb.dataset.on !== String(S.sound)) { sb.dataset.on = String(S.sound); sb.innerHTML = S.sound ? ICON.sound : ICON.mute; sb.classList.toggle('off', !S.sound); }
  $('btnFold').title = S.folded ? 'Expand' : 'Collapse';
  $('btnJump').style.visibility = cur && cur.canJump ? '' : 'hidden';

  // mini buddies: the other agents while one is open, or everyone while collapsed
  const minis = $('minis');
  const want = folded && S.island ? S.sessions.filter((s) => s !== focus) : folded || detailId ? S.sessions : [];
  const sig = want.map((s) => s.id + s.status + (s.id === detailId)).join(',') + (folded ? '|f' : '');
  if (minis.dataset.sig !== sig) {
    const had = new Set((minis.dataset.ids || '').split(',').filter(Boolean));
    minis.dataset.sig = sig; minis.dataset.ids = want.map((s) => s.id).join(',');
    minis.textContent = '';
    want.forEach((s) => {
      const m = el('button', 'mini' + (s.id === detailId && !folded ? ' cur' : '') + (needs(s) ? ' attn' : '') + (s.status === 'working' ? ' working' : ''));
      m.style.setProperty('--c', COLORS[s.color % COLORS.length]);
      if (had.has(s.id)) m.style.animationName = 'none';
      m.title = s.title + ' — ' + s.activity;
      m.onclick = () => openDetail(s.id);
      minis.append(m);
    });
  }

  renderList();
  if (cur) renderDetail(cur);
  renderKeys();
  renderSounds();
  renderChars();

  // sounds on real status changes only; when several agents change at once, only the most urgent plays
  const URGENT = { start: 1, done: 2, phone: 3, error: 4, question: 5, permission: 6 };
  let toPlay = null;
  for (const s of S.sessions) {
    const was = prev.get(s.id);
    const snd = soundsPrimed && window.RabeiSounds ? RabeiSounds.eventFor(was, s.status) : null;
    if (snd && (!toPlay || URGENT[snd] > URGENT[toPlay])) toPlay = snd;
    if (was !== undefined && was !== s.status && (s.status === 'done' || s.status === 'error')) { flash = { id: s.id, until: Date.now() + 6000 }; setTimeout(render, 6100); }
    prev.set(s.id, s.status);
  }
  for (const id of [...prev.keys()]) if (!S.sessions.some((s) => s.id === id)) prev.delete(id);
  const lastPhone = S.inbox && S.inbox.last; // something new from the phone: the moment the pill says so
  if (soundsPrimed && window.RabeiSounds && RabeiSounds.phoneArrived(phoneSeenAt, lastPhone) && (!toPlay || URGENT.phone > URGENT[toPlay])) toPlay = 'phone';
  phoneSeenAt = lastPhone ? lastPhone.at : null;
  if (toPlay) playSound(toPlay);
  soundsPrimed = true;
  for (const id of [...drafts.keys()]) if (!S.sessions.some((s) => s.question && s.question.reqId === id)) drafts.delete(id);

  if (S.toast && S.toast.id !== lastToast) {
    lastToast = S.toast.id;
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = el('div', 'toast', S.toast.msg);
    $('views').after(t);
    setTimeout(() => t.remove(), 4200);
  }
}

/* ───────── wiring ───────── */
$('btnBack').innerHTML = ICON.back;
$('btnJump').innerHTML = ICON.jump;
$('btnFold').innerHTML = ICON.fold;
$('btnHide').innerHTML = ICON.x;
$('btnHist').innerHTML = ICON.history;
$('btnInbox').innerHTML = ICON.inbox;
$('btnInbox').onclick = () => toggleInbox(!showInbox);
$('btnChar').innerHTML = svg('<circle cx="12" cy="12" r="8.5"/><path d="M9 10.5v.5M15 10.5v.5M8.8 14.2q3.2 3 6.4 0"/>');
$('btnChar').onclick = () => (CH && CH.host.style.display !== 'none' ? closeChars() : openChars());
$('btnHist').onclick = () => toggleHistory(!showHistory);
$('btnBack').onclick = () => (showInbox ? toggleInbox(false) : showHistory ? toggleHistory(false) : closeDetail());
$('btnJump').onclick = () => detailId && send({ type: 'focus', id: detailId });
$('btnSound').onclick = () => send({ type: 'sound', on: !S.sound });
$('btnFold').onclick = () => send({ type: 'fold', on: !S.folded });
$('btnHide').onclick = () => { if (inElectron) window.rabei.hide(); else send({ type: 'fold', on: true }); };
if (!inElectron) $('btnHide').style.display = 'none';
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && CH && CH.host.style.display !== 'none') { closeChars(); return; } if (e.key === 'Escape' && K && K.host.style.display !== 'none') { closeKeys(); return; } if (e.key === 'Escape' && SN && SN.host.style.display !== 'none') { closeSounds(); return; } if (e.key === 'Escape') { if (showInbox) toggleInbox(false); else if (showHistory) toggleHistory(false); else closeDetail(); } });

if (inElectron && window.rabei.onCommand) {
  // Sent by the tray menu and the global shortcuts (main.js).
  window.rabei.onCommand((c) => {
    if (!S) return;
    if (c.type === 'keys') openKeys();
    else if (c.type === 'sounds') openSounds();
    else if (c.type === 'compose') { if (S.folded) send({ type: 'fold', on: false }); openCompose(''); }
    else if (c.type === 'open' && S.sessions.some((s) => s.id === c.id)) { if (showInbox) toggleInbox(false); if (showHistory) toggleHistory(false); openDetail(c.id); }
  });
}
if (inElectron) {
  // The window is a tall transparent strip; only the panel itself should catch the mouse.
  let over = null;
  let dragging = false;
  const set = (v) => { if (dragging) return; if (v !== over) { over = v; window.rabei.interactive(v); } };
  document.addEventListener('mousemove', (e) => set(!!(e.target.closest && e.target.closest('.panel'))));
  document.addEventListener('mouseleave', () => set(false));
  set(false);
  // Where the panel is, so the main process can take the mouse while a file from another app is
  // dragged over it (a drag sends no mousemove). Sent only when it changes.
  let sentRect = '';
  const reportRect = () => {
    const r = $('panel').getBoundingClientRect();
    const v = { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    const k = v.x + ',' + v.y + ',' + v.width + ',' + v.height;
    if (k !== sentRect) { sentRect = k; window.rabei.panelRect(v); }
  };
  new ResizeObserver(reportRect).observe($('panel'));
  setInterval(reportRect, 500); // the panel also moves without changing size (the pill folding, the window placed)
  reportRect();

  // Drag the header (anywhere that is not a button) to move the widget; the spot is remembered.
  const bar = $('bar');
  bar.classList.add('grab');
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button') || (S && S.island)) return;
    dragging = true;
    bar.setPointerCapture(e.pointerId);
    bar.classList.add('grabbing');
    window.rabei.drag('start');
  });
  bar.addEventListener('pointermove', () => { if (dragging) window.rabei.drag('move'); });
  const drop = (e) => {
    if (!dragging) return;
    dragging = false;
    bar.classList.remove('grabbing');
    try { bar.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    window.rabei.drag('end');
  };
  bar.addEventListener('pointerup', drop);
  bar.addEventListener('pointercancel', drop);
}

function connect() {
  const es = new EventSource('/events');
  es.onmessage = (e) => { S = JSON.parse(e.data); if (window.RabeiI18n) RabeiI18n.set(S.lang); if (window.RabeiChars) RabeiChars.dressAll(S.character); render(); };
  es.onerror = () => { es.close(); setTimeout(connect, 1000); };
}
connect();
