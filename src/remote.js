'use strict';
// Rabei on the phone. The user picks ONE channel:
//   telegram — share a link to your own bot → it lands in the inbox; permission requests can be answered from the phone.
//   relay    — an iPhone Shortcut posts the link to your own small relay (relay/worker.mjs) → it lands in the inbox.
//   notion   — add a page to a Notion database (from the Notion app or an iPhone Shortcut) → it lands in the inbox.
// Both are polled from this computer, so nothing has to be hosted and no port is opened.
// Keys live in ~/.rabei/remote.json on this computer and are never sent to the widget UI.
const fs = require('fs');
const os = require('os');
const { dataDir } = require('./datadir');
const path = require('path');
const crypto = require('crypto');

const URL_RE = /https?:\/\/[^\s<>"']+/i;
function parseShare(text) {
  text = String(text || '');
  const m = URL_RE.exec(text);
  if (!m) return null;
  const url = m[0].replace(/[).,;!?]+$/, '');
  return { url, note: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim() };
}

const plain = (arr) => (Array.isArray(arr) ? arr.map((x) => (x && x.plain_text) || '').join('') : '');
// Works with any database layout: the link is taken from a URL column, or from the first text that contains one.
function notionItem(page) {
  const props = Object.values((page && page.properties) || {});
  const texts = props.filter((p) => p && (p.type === 'title' || p.type === 'rich_text')).map((p) => plain(p[p.type])).filter(Boolean);
  const direct = props.find((p) => p && p.type === 'url' && p.url);
  if (direct) {
    const notes = props.filter((p) => p && p.type === 'rich_text').map((p) => plain(p.rich_text)).filter(Boolean);
    return { url: direct.url, note: notes[0] || '', extId: 'n:' + page.id };
  }
  for (const tx of texts) { const p = parseShare(tx); if (p) return { ...p, extId: 'n:' + page.id }; }
  return null;
}
function databaseId(input) {
  const m = String(input || '').replace(/-/g, '').match(/[0-9a-f]{32}/i);
  return m ? m[0].toLowerCase() : '';
}

const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

function createRemote({
  file = path.join(dataDir(), 'remote.json'), inbox, hub, onChange = () => {},
  fetchImpl = (...a) => fetch(...a), tgBase = 'https://api.telegram.org', notionBase = 'https://api.notion.com', pollMs = 20000, lang = () => 'en',
} = {}) {
  // What the bot writes on the phone follows the widget's language.
  const AR = {
    'ربعي is connected ✓\nShare any reel or link to this chat and it shows up on your computer.': 'تم ربط ربعي ✓\nشارك أي مقطع أو رابط في هذه المحادثة وسيظهر على حاسوبك.',
    'Send me a link (share a reel here) and I will pass it to your computer.': 'أرسل لي رابطًا (شارك مقطعًا هنا) وسأوصله إلى حاسوبك.',
    'Saved ✓ It is waiting in ربعي on your computer.': 'تم الحفظ ✓ ينتظرك في ربعي على حاسوبك.',
    'Already answered': 'تمت الإجابة مسبقًا', 'Allowed ✓': 'سُمح ✓', 'Denied': 'رُفض', ' needs permission': ' يحتاج إلى إذن',
    'Answered on the computer': 'تمت الإجابة من الحاسوب', 'Allow': 'سماح', 'Deny': 'رفض',
  };
  const T = (en) => (lang() === 'ar' && AR[en]) || en;
  let cfg = { channel: '', telegram: {}, notion: {}, relay: {} };
  try { const raw = JSON.parse(fs.readFileSync(file, 'utf8')); cfg = { channel: raw.channel || '', telegram: raw.telegram || {}, notion: raw.notion || {}, relay: raw.relay || {} }; } catch { /* not set up yet */ }
  const save = () => { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(cfg, null, 2), { mode: 0o600 }); } catch { /* keeps working from memory */ } };

  let gen = 0;            // bumps on every (re)start so an old loop stops itself
  let abort = null;
  let botName = '';
  let pairCode = null;
  let tgError = '';
  let notionOk = false;
  let notionError = '';
  let relayOk = false;
  let relayError = '';
  const sent = new Map(); // reqId → { sid, messageId, title } permission requests shown on the phone

  const wait = (ms, signal) => new Promise((res) => { const t = setTimeout(res, ms); if (t.unref) t.unref(); signal.addEventListener('abort', () => { clearTimeout(t); res(); }); });

  /* ───────── telegram ───────── */
  async function tg(method, body, signal) {
    const r = await fetchImpl(`${tgBase}/bot${cfg.telegram.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal });
    const j = await r.json();
    if (!j.ok) throw new Error(j.description || 'Telegram refused the request');
    return j.result;
  }
  const say = (chat, text) => tg('sendMessage', { chat_id: chat, text }).catch(() => {});
  const mine = (chat) => cfg.telegram.chatId != null && String(chat) === String(cfg.telegram.chatId);

  async function onUpdate(u) {
    if (u.message) {
      const m = u.message; const chat = m.chat && m.chat.id; const text = String(m.text || m.caption || '');
      if (cfg.telegram.chatId == null) {
        // Only the person who can read the code on this computer's screen can claim the bot.
        if (pairCode && text.trim() === pairCode) {
          cfg.telegram.chatId = chat; pairCode = null; save(); onChange();
          await say(chat, T('ربعي is connected ✓\nShare any reel or link to this chat and it shows up on your computer.'));
        }
        return;
      }
      if (!mine(chat)) return;
      const p = parseShare(text);
      if (!p) { if (text.trim() && !text.startsWith('/')) await say(chat, T('Send me a link (share a reel here) and I will pass it to your computer.')); return; }
      const item = inbox.add({ ...p, source: 'telegram', extId: 'tg:' + chat + ':' + m.message_id });
      if (item) { onChange(); await say(chat, T('Saved ✓ It is waiting in ربعي on your computer.')); }
      return;
    }
    if (u.callback_query) {
      const q = u.callback_query; const chat = q.message && q.message.chat && q.message.chat.id;
      if (!mine(chat)) return;
      const [, reqId, decision] = String(q.data || '').split('|');
      const rec = sent.get(reqId);
      let label = T('Already answered');
      if (rec && (decision === 'allow' || decision === 'deny')) {
        const r = hub.action({ type: 'permission', id: rec.sid, reqId, decision });
        if (r.ok) { label = decision === 'allow' ? T('Allowed ✓') : T('Denied'); rec.byPhone = true; }
      }
      tg('answerCallbackQuery', { callback_query_id: q.id, text: label }).catch(() => {});
      if (rec) { tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: rec.text + '\n\n' + label }).catch(() => {}); sent.delete(reqId); }
    }
  }

  async function telegramLoop(my, signal) {
    let offset = 0;
    while (my === gen && !signal.aborted) {
      try {
        if (!botName) { botName = (await tg('getMe', {}, signal)).username || 'bot'; tgError = ''; onChange(); }
        const updates = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, signal);
        if (tgError) { tgError = ''; onChange(); }
        for (const u of updates) { offset = u.update_id + 1; if (my === gen) await onUpdate(u); }
      } catch (e) {
        if (my !== gen || signal.aborted) return;
        tgError = clip(e.message || 'Could not reach Telegram', 140); onChange();
        await wait(5000, signal);
      }
    }
  }

  // Show every waiting permission request on the phone once; mark the ones answered elsewhere.
  function sync() {
    if (cfg.channel !== 'telegram' || !cfg.telegram.token || cfg.telegram.chatId == null || !cfg.telegram.approvals) return;
    const waiting = new Map(hub.snapshot().filter((s) => s.permission).map((s) => [s.permission.reqId, s]));
    for (const [reqId, s] of waiting) {
      if (sent.has(reqId)) continue;
      const text = '🔐 ' + clip(s.title, 80) + T(' needs permission') + '\n\n' + s.permission.tool + (s.permission.detail ? ': ' + clip(s.permission.detail, 600) : '');
      const rec = { sid: s.id, text, messageId: null, byPhone: false };
      sent.set(reqId, rec);
      tg('sendMessage', { chat_id: cfg.telegram.chatId, text, reply_markup: { inline_keyboard: [[{ text: '✅ ' + T('Allow'), callback_data: 'p|' + reqId + '|allow' }, { text: '⛔ ' + T('Deny'), callback_data: 'p|' + reqId + '|deny' }]] } })
        .then((m) => { rec.messageId = m && m.message_id; }, () => { sent.delete(reqId); });
    }
    for (const [reqId, rec] of sent) {
      if (waiting.has(reqId) || rec.byPhone) continue;
      sent.delete(reqId);
      if (rec.messageId) tg('editMessageText', { chat_id: cfg.telegram.chatId, message_id: rec.messageId, text: rec.text + '\n\n' + T('Answered on the computer') }).catch(() => {});
    }
  }

  /* ───────── notion ───────── */
  async function notionLoop(my, signal) {
    while (my === gen && !signal.aborted) {
      try {
        const r = await fetchImpl(`${notionBase}/v1/databases/${cfg.notion.database}/query`, {
          method: 'POST', signal,
          headers: { authorization: 'Bearer ' + cfg.notion.token, 'notion-version': '2022-06-28', 'content-type': 'application/json' },
          body: JSON.stringify({ filter: { timestamp: 'created_time', created_time: { on_or_after: cfg.notion.since } }, sorts: [{ timestamp: 'created_time', direction: 'descending' }], page_size: 25 }),
        });
        const j = await r.json();
        if (r.ok === false || !Array.isArray(j.results)) throw new Error(j.message || 'Notion refused the request');
        let added = 0;
        for (const page of j.results.slice().reverse()) { const it = notionItem(page); if (it && inbox.add({ ...it, source: 'notion' })) added++; }
        if (added || !notionOk || notionError) { notionOk = true; notionError = ''; onChange(); }
      } catch (e) {
        if (my !== gen || signal.aborted) return;
        notionOk = false; notionError = clip(e.message || 'Could not reach Notion', 140); onChange();
      }
      await wait(pollMs, signal);
    }
  }

  /* ───────── relay ───────── */
  async function relayLoop(my, signal) {
    const headers = { authorization: 'Bearer ' + cfg.relay.key, 'content-type': 'application/json' };
    while (my === gen && !signal.aborted) {
      try {
        const r = await fetchImpl(cfg.relay.url + '/pull', { method: 'GET', headers, signal });
        const j = await r.json();
        if (!j.ok || !Array.isArray(j.items)) throw new Error(r.status === 401 ? 'The relay refused the key' : (j.error || 'The relay answered unexpectedly'));
        let added = 0;
        for (const e of j.items) if (inbox.add({ url: e.url, note: e.note, source: 'relay', extId: 'r:' + e.id })) added++;
        // Collected links are removed from the relay, so they do not sit on the internet longer than needed.
        // They are written to disk first: if ربعي stopped right after this, they would otherwise be lost.
        if (j.items.length && inbox.flush) inbox.flush();
        if (j.items.length) await fetchImpl(cfg.relay.url + '/ack', { method: 'POST', headers, body: JSON.stringify({ ids: j.items.map((e) => e.id) }), signal });
        if (added || !relayOk || relayError) { relayOk = true; relayError = ''; onChange(); }
      } catch (e) {
        if (my !== gen || signal.aborted) return;
        relayOk = false; relayError = clip(e.message || 'Could not reach the relay', 140); onChange();
      }
      await wait(pollMs, signal);
    }
  }

  /* ───────── lifecycle ───────── */
  function stop() { gen++; if (abort) abort.abort(); abort = null; }
  function start() {
    stop();
    const my = gen; abort = new AbortController(); const signal = abort.signal;
    botName = ''; tgError = ''; notionOk = false; notionError = ''; relayOk = false; relayError = '';
    if (cfg.channel === 'telegram' && cfg.telegram.token) {
      if (cfg.telegram.chatId == null) pairCode = String(crypto.randomInt(100000, 1000000));
      telegramLoop(my, signal);
    } else if (cfg.channel === 'notion' && cfg.notion.token && cfg.notion.database) {
      notionLoop(my, signal);
    } else if (cfg.channel === 'relay' && cfg.relay.url && cfg.relay.key) {
      relayLoop(my, signal);
    }
  }

  function configure(a) {
    if (a.channel !== undefined) cfg.channel = ['telegram', 'notion', 'relay'].includes(a.channel) ? a.channel : '';
    if (typeof a.telegramToken === 'string' && a.telegramToken.trim()) cfg.telegram = { token: a.telegramToken.trim(), chatId: null, approvals: true };
    if (a.approvals !== undefined) cfg.telegram.approvals = !!a.approvals;
    if (a.forgetTelegram) { cfg.telegram = {}; pairCode = null; sent.clear(); }
    if (typeof a.notionToken === 'string' && a.notionToken.trim()) cfg.notion.token = a.notionToken.trim();
    if (typeof a.notionDatabase === 'string' && a.notionDatabase.trim()) {
      const id = databaseId(a.notionDatabase);
      if (!id) return { ok: false, error: 'That does not look like a Notion database link' };
      cfg.notion.database = id;
    }
    if (a.forgetNotion) cfg.notion = {};
    if (typeof a.relayUrl === 'string' && a.relayUrl.trim()) {
      let u; try { u = new URL(a.relayUrl.trim()); } catch { return { ok: false, error: 'That does not look like a web address' }; }
      const local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
      if (u.protocol !== 'https:' && !local) return { ok: false, error: 'The relay address must start with https://' };
      if (!a.relayKey || String(a.relayKey).trim().length < 16) return { ok: false, error: 'The key must be at least 16 characters' };
      cfg.relay = { url: (u.origin + u.pathname).replace(/\/+$/, ''), key: String(a.relayKey).trim() };
    }
    if (a.forgetRelay) cfg.relay = {};
    if (cfg.notion.token && cfg.notion.database && !cfg.notion.since) cfg.notion.since = new Date().toISOString();
    save(); start(); onChange();
    return { ok: true };
  }

  // What the widget may see: states only, never a key.
  const status = () => ({
    channel: cfg.channel,
    telegram: { ready: !!cfg.telegram.token, paired: cfg.telegram.chatId != null, bot: botName, code: cfg.telegram.token && cfg.telegram.chatId == null ? pairCode : null, approvals: !!cfg.telegram.approvals, error: tgError },
    notion: { ready: !!(cfg.notion.token && cfg.notion.database), ok: notionOk, error: notionError },
    relay: { ready: !!(cfg.relay.url && cfg.relay.key), host: cfg.relay.url ? new URL(cfg.relay.url).host : '', ok: relayOk, error: relayError },
  });

  return { start, stop, sync, configure, status };
}

module.exports = { createRemote, parseShare, notionItem, databaseId };
