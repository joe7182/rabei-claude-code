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
  history: svg('<path d="M4 12a8 8 0 108-8 8 8 0 00-6.200 3M4 4.500V8h3.500"/><path d="M12 8v4.500l3 1.800"/>'),
};

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const inElectron = !!window.huddle;
document.body.classList.add(inElectron ? 'electron' : 'browser');

let S = null;            // latest state from the server
let detailId = null;     // session open in the detail view
const cards = new Map(); // id → card refs
const prev = new Map();  // id → last status (for sounds)
const drafts = new Map();// reqId → in-progress answers
let detail = null;       // refs of the detail view
let lastToast = 0;

const send = (a) => fetch('/action', { method: 'POST', headers: { 'content-type': 'application/json', 'x-huddle': '1' }, body: JSON.stringify(a) }).then((r) => r.json()).catch(() => ({ ok: false }));

/* ───────── sound ───────── */
let actx = null;
function tone(notes, type = 'sine', vol = 0.07) {
  if (!S || !S.sound) return;
  try {
    actx = actx || new AudioContext();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + 0.01;
    notes.forEach(([f, at, dur]) => {
      const o = actx.createOscillator(); const g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(vol, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(actx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
    });
  } catch { /* sound is optional */ }
}
const SOUND = {
  permission: () => tone([[660, 0, 0.16], [880, 0.12, 0.28]], 'triangle'),
  question: () => tone([[587, 0, 0.14], [740, 0.1, 0.14], [988, 0.2, 0.3]], 'sine'),
  done: () => tone([[523, 0, 0.5], [659, 0.07, 0.5], [784, 0.14, 0.6]], 'sine', 0.05),
  error: () => tone([[311, 0, 0.2], [233, 0.14, 0.34]], 'triangle'),
};

/* ───────── buddy ───────── */
function buddy() {
  const b = el('div', 'buddy idle');
  b.innerHTML =
    '<svg viewBox="0 0 40 48"><ellipse class="shadow" cx="20" cy="45" rx="13" ry="2.200"/>' +
    '<g class="all"><rect class="arm" x="33" y="6" width="5" height="14" rx="2.500"/>' +
    '<rect class="leg legL" x="10" y="33" width="6.500" height="10" rx="2"/><rect class="leg legR" x="23.500" y="33" width="6.500" height="10" rx="2"/>' +
    '<rect class="body" x="4" y="3" width="32" height="34" rx="7.500"/>' +
    '<g class="eyes"><rect class="eye" x="11.500" y="13.500" width="5.500" height="6.500" rx="1.600"/><rect class="eye" x="23" y="13.500" width="5.500" height="6.500" rx="1.600"/></g>' +
    '<rect class="mouth" x="12" y="26" width="9.500" height="2.600" rx="1.300"/><path class="smile" d="M13 25.500q7 6 14 0"/></g></svg>' +
    '<i class="spark"></i><i class="spark"></i><i class="spark"></i><i class="spark"></i><span class="badge"></span><span class="zz">z</span>';
  return b;
}
function setBuddy(b, s) {
  const st = s.status === 'permission' || s.status === 'question' || s.status === 'working' || s.status === 'done' || s.status === 'error' ? s.status : 'idle';
  if (b.dataset.st !== st) { b.dataset.st = st; b.className = 'buddy ' + st; b.querySelector('.badge').textContent = st === 'permission' ? '!' : st === 'question' ? '?' : ''; }
  b.style.setProperty('--c', COLORS[s.color % COLORS.length]);
}

/* ───────── shared bits ───────── */
function setText(node, text, animate) {
  if (node.textContent === text) return;
  node.textContent = text;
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
  btns.append(mk('Allow', 'allow', 'go'), mk('Deny', 'deny'), mk('Answer in app', 'pass'));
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
  track.append(fill); prog.append(lab, track); info.append(title, act, prog);
  const side = el('div', 'side');
  const jump = el('button', 'ib jump'); jump.innerHTML = ICON.jump; jump.title = 'Jump to this agent’s window';
  const x = el('button', 'ib x'); x.innerHTML = ICON.x; x.title = 'Cross off';
  side.append(jump, x);
  row.append(b, info, side);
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
  return { slot, card, b, title, act, lab, track, fill, attn, attnHost, clear: () => clearTimeout(confirmTimer) };
}

function updateCard(c, s) {
  const attn = !!needs(s);
  c.card.className = `card st-${s.status}${attn ? ' attn' : ''}${s.status === 'working' ? ' working' : ''}`;
  setBuddy(c.b, s);
  setText(c.title, s.title);
  setText(c.act, s.activity, true);
  setProgress(c, s);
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
function openDetail(id) {
  if (S.folded) send({ type: 'fold', on: false });
  const dir = 'enter-right';
  showHistory = false;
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
  const term = el('div', 'term');
  const tt = el('span', 'tt'); tt.innerHTML = ICON.terminal; tt.append(document.createTextNode('Terminal'));
  const cmd = el('pre'); const out = el('pre', 'out');
  term.append(tt, cmd, out);
  const msgHead = el('div', 'sect', 'Last message'); const msg = el('div', 'none');
  const pastHead = el('div', 'sect', 'Earlier in this session'); const past = el('div', 'past');
  const meta = el('div', 'meta');
  body.append(attn, planHead, plan, stepHead, steps, none, term, msgHead, msg, pastHead, past, meta);
  host.append(hero, body);
  return { id: s.id, hero, b, title, act, lab, track, fill, attn, attnHost, planHead, plan, planMap: new Map(), stepHead, steps, stepMap: new Map(), none, term, cmd, out, msgHead, msg, pastHead, past, pastKey: null, meta, first: true };
}

function renderDetail(s) {
  if (!detail || detail.id !== s.id) detail = buildDetail(s);
  const d = detail;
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

  const tags = [s.project, s.subagents ? `${s.subagents} subagent${s.subagents > 1 ? 's' : ''} running` : '', s.demo ? 'demo' : ''].filter(Boolean);
  if (d.meta.dataset.v !== tags.join('|')) { d.meta.dataset.v = tags.join('|'); d.meta.textContent = ''; tags.forEach((x) => d.meta.append(el('span', 'tag', x))); }
  d.first = false;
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
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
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
  if (e.failed) chips.append(el('span', 'hchip bad', e.failed + ' failed'));
  if (e.demo) chips.append(el('span', 'hchip', 'demo'));
  it.append(chips);
  return it;
}
function renderHistory() {
  const host = $('viewHistory');
  host.textContent = '';
  $('hcount').textContent = H.length || '';
  if (!H.length) {
    const e = el('div', 'hempty'); e.append(el('b', null, 'Nothing finished yet'), document.createTextNode('When an agent finishes a task, its result is listed here. Kept on this computer for 7 days.'));
    host.append(e);
  } else {
    let last = '';
    H.forEach((e, i) => {
      const lab = dayLabel(e.endedAt);
      if (lab !== last) { last = lab; host.append(el('div', 'hday', lab)); }
      host.append(historyItem(e, i, false));
    });
    const foot = el('div', 'hfoot');
    const clear = el('button', 'btn', 'Clear history');
    clear.onclick = () => {
      if (clear.classList.contains('confirm')) { send({ type: 'clear-history' }); return; }
      clear.classList.add('confirm'); clear.textContent = 'Click again to clear';
      setTimeout(() => { clear.classList.remove('confirm'); clear.textContent = 'Clear history'; }, 2600);
    };
    foot.append(clear); host.append(foot);
  }
  hSeen = new Set(H.map((e) => e.id));
}
function loadHistory() {
  fetch('/history').then((r) => r.json()).then((list) => { H = Array.isArray(list) ? list : []; if (detail) detail.pastKey = null; renderHistory(); render(); }).catch(() => {});
}
function toggleHistory(on) {
  showHistory = on;
  if (on && S.folded) send({ type: 'fold', on: false });
  render();
  replay(on ? $('viewHistory') : (detailId ? $('viewDetail') : $('viewList')), on ? 'enter-right' : 'enter-left');
  $('views').scrollTop = 0;
}

/* ───────── frame ───────── */
function render() {
  if (!S) return;
  const cur = detailId && S.sessions.find((s) => s.id === detailId);
  if (detailId && !cur) { detailId = null; detail = null; replay($('viewList'), 'enter-left'); }
  const anyAttn = S.sessions.some((s) => needs(s) || s.status === 'permission');
  const anyWork = S.sessions.some((s) => s.status === 'working');
  const panel = $('panel');
  if (S.historyRev !== undefined && S.historyRev !== hRev) { hRev = S.historyRev; loadHistory(); }
  panel.classList.toggle('in-history', showHistory && !S.folded);
  panel.classList.toggle('in-detail', !!detailId && !S.folded && !showHistory);
  panel.classList.toggle('folded', !!S.folded);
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
  const want = S.folded || detailId ? S.sessions : [];
  const sig = want.map((s) => s.id + s.status + (s.id === detailId)).join(',');
  if (minis.dataset.sig !== sig) {
    const had = new Set((minis.dataset.ids || '').split(',').filter(Boolean));
    minis.dataset.sig = sig; minis.dataset.ids = want.map((s) => s.id).join(',');
    minis.textContent = '';
    want.forEach((s) => {
      const m = el('button', 'mini' + (s.id === detailId && !S.folded ? ' cur' : '') + (needs(s) ? ' attn' : '') + (s.status === 'working' ? ' working' : ''));
      m.style.setProperty('--c', COLORS[s.color % COLORS.length]);
      if (had.has(s.id)) m.style.animationName = 'none';
      m.title = s.title + ' — ' + s.activity;
      m.onclick = () => openDetail(s.id);
      minis.append(m);
    });
  }

  renderList();
  if (cur) renderDetail(cur);

  // sounds on real status changes only
  for (const s of S.sessions) {
    const was = prev.get(s.id);
    if (was !== undefined && was !== s.status && SOUND[s.status]) SOUND[s.status]();
    prev.set(s.id, s.status);
  }
  for (const id of [...prev.keys()]) if (!S.sessions.some((s) => s.id === id)) prev.delete(id);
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
$('btnHist').onclick = () => toggleHistory(!showHistory);
$('btnBack').onclick = () => (showHistory ? toggleHistory(false) : closeDetail());
$('btnJump').onclick = () => detailId && send({ type: 'focus', id: detailId });
$('btnSound').onclick = () => send({ type: 'sound', on: !S.sound });
$('btnFold').onclick = () => send({ type: 'fold', on: !S.folded });
$('btnHide').onclick = () => { if (inElectron) window.huddle.hide(); else send({ type: 'fold', on: true }); };
if (!inElectron) $('btnHide').style.display = 'none';
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (showHistory) toggleHistory(false); else closeDetail(); } });

if (inElectron) {
  // The window is a tall transparent strip; only the panel itself should catch the mouse.
  let over = null;
  let dragging = false;
  const set = (v) => { if (dragging) return; if (v !== over) { over = v; window.huddle.interactive(v); } };
  document.addEventListener('mousemove', (e) => set(!!(e.target.closest && e.target.closest('.panel'))));
  document.addEventListener('mouseleave', () => set(false));
  set(false);

  // Drag the header (anywhere that is not a button) to move the widget; the spot is remembered.
  const bar = $('bar');
  bar.classList.add('grab');
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    dragging = true;
    bar.setPointerCapture(e.pointerId);
    bar.classList.add('grabbing');
    window.huddle.drag('start');
  });
  bar.addEventListener('pointermove', () => { if (dragging) window.huddle.drag('move'); });
  const drop = (e) => {
    if (!dragging) return;
    dragging = false;
    bar.classList.remove('grabbing');
    try { bar.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    window.huddle.drag('end');
  };
  bar.addEventListener('pointerup', drop);
  bar.addEventListener('pointercancel', drop);
}

function connect() {
  const es = new EventSource('/events');
  es.onmessage = (e) => { S = JSON.parse(e.data); render(); };
  es.onerror = () => { es.close(); setTimeout(connect, 1000); };
}
connect();
