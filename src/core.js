'use strict';
// Rabei (ربعي) — state engine.
// Everything shown in the widget is derived from real Claude Code hook events.
// Nothing here is inferred from timers or guessed: no event → no change. The one exception: sessions of
// other agents (Codex, Gemini CLI, Cursor) have no process to watch, so 12 silent hours end them (STALE).

const path = require('path');
const crypto = require('crypto');

const MAX_STEPS = 40;
const PLAN_TOOLS = /^(TodoWrite|TaskCreate|TaskUpdate|TaskList|TaskGet)$/;
const PENDING_TTL_MS = 3500 * 1000; // hooks are installed with a 3600 s timeout
const STALE = 12 * 3600 * 1000;
const { AGENTS } = require('./agents');
const label = (s) => (AGENTS[s.agent] ? AGENTS[s.agent].label : 'Claude Code');

const base = (p) => (p ? path.basename(String(p).replace(/[\\/]+$/, '')) : '');
const clip = (s, n) => {
  s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};
const firstLine = (s) => String(s || '').split(/\r?\n/).find((l) => l.trim()) || '';

function hostOf(url) {
  try { return new URL(url).host; } catch { return clip(url, 40); }
}

// Turn a tool call into { icon, text (imperative, for the step list), doing (for the status line) }.
function describe(tool, input) {
  input = input || {};
  const f = base(input.file_path || input.notebook_path || input.path);
  switch (tool) {
    case 'Bash':
    case 'PowerShell': {
      const cmd = firstLine(input.command);
      const d = input.description ? clip(input.description, 70) : '';
      return { icon: 'terminal', text: d || clip(cmd, 70), doing: d || 'Running ' + clip(cmd, 60) };
    }
    case 'Read': return { icon: 'read', text: 'Read ' + f, doing: 'Reading ' + f };
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit': return { icon: 'edit', text: 'Edit ' + f, doing: 'Editing ' + f };
    case 'Write': return { icon: 'edit', text: 'Write ' + f, doing: 'Writing ' + f };
    case 'Grep': return { icon: 'search', text: 'Search “' + clip(input.pattern, 40) + '”', doing: 'Searching “' + clip(input.pattern, 40) + '”' };
    case 'Glob': return { icon: 'search', text: 'Find ' + clip(input.pattern, 50), doing: 'Finding ' + clip(input.pattern, 50) };
    case 'WebFetch': return { icon: 'web', text: 'Fetch ' + hostOf(input.url), doing: 'Fetching ' + hostOf(input.url) };
    case 'WebSearch': return { icon: 'web', text: 'Web search “' + clip(input.query, 40) + '”', doing: 'Searching the web' };
    case 'Agent':
    case 'Task': {
      const d = clip(input.description || input.subagent_type || 'subagent', 50);
      return { icon: 'agent', text: 'Agent · ' + d, doing: 'Running agent · ' + d };
    }
    case 'TaskCreate': return { icon: 'todo', text: 'Plan · ' + clip(input.subject, 50), doing: 'Planning' };
    case 'TaskUpdate':
    case 'TaskList':
    case 'TaskGet':
    case 'TodoWrite': return { icon: 'todo', text: 'Update plan', doing: 'Updating the plan' };
    case 'AskUserQuestion': return { icon: 'ask', text: 'Ask a question', doing: 'asks a question' };
    case 'Skill': return { icon: 'agent', text: 'Skill · ' + clip(input.skill, 40), doing: 'Loading skill ' + clip(input.skill, 40) };
    default: {
      const m = /^mcp__(.+?)__(.+)$/.exec(tool || '');
      if (m) return { icon: 'plug', text: m[2].replace(/[_-]+/g, ' ') + ' · ' + m[1].slice(0, 18), doing: 'Using ' + m[2].replace(/[_-]+/g, ' ') };
      return { icon: 'dot', text: tool || 'Tool', doing: 'Using ' + (tool || 'a tool') };
    }
  }
}

function permissionSummary(tool, input) {
  input = input || {};
  const d = input.command || input.file_path || input.url || input.query || input.pattern || input.path;
  if (d) return clip(d, 260);
  const j = JSON.stringify(input);
  return j && j !== '{}' ? clip(j, 260) : '';
}

function outputText(resp) {
  if (resp == null) return '';
  if (typeof resp === 'string') return resp;
  if (Array.isArray(resp)) return resp.map((b) => (b && b.text) || '').join('\n');
  const parts = [];
  if (typeof resp.stdout === 'string') parts.push(resp.stdout);
  if (typeof resp.stderr === 'string' && resp.stderr.trim()) parts.push(resp.stderr);
  if (!parts.length && typeof resp.output === 'string') parts.push(resp.output);
  if (!parts.length && typeof resp.content === 'string') parts.push(resp.content);
  return parts.join('\n');
}
const tail = (s, lines = 8, chars = 700) => {
  s = String(s || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '').trimEnd();
  const a = s.split('\n');
  s = a.slice(-lines).join('\n');
  return s.length > chars ? '…' + s.slice(-chars) : s;
};

// Lines added / removed by one file edit. Uses the patch the tool itself reported when there is one;
// otherwise compares the old and new text that was sent. Nothing is estimated beyond that.
const EDIT_TOOLS = /^(Edit|MultiEdit|Write|NotebookEdit)$/;
const splitLines = (s) => { s = String(s == null ? '' : s).replace(/\r?\n$/, ''); return s ? s.split(/\r?\n/) : []; };
function diffCount(oldText, newText) {
  const a = splitLines(oldText); const b = splitLines(newText);
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return { add: b.length - i - j, del: a.length - i - j };
}
// The changed lines of one edit, for the diff view: '+' added, '-' removed, ' ' unchanged, '@@' starts a block.
const DIFF_MAX = 400;
const dl = (sign, text) => sign + String(text).slice(0, 300);
function changed(oldText, newText) {
  const a = splitLines(oldText); const b = splitLines(newText);
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return ['@@', ...a.slice(i, a.length - j).map((l) => dl('-', l)), ...b.slice(i, b.length - j).map((l) => dl('+', l))];
}
function editLines(tool, input, resp) {
  const patch = resp && Array.isArray(resp.structuredPatch) ? resp.structuredPatch : null;
  if (patch && patch.length) {
    const out = [];
    for (const h of patch) { out.push('@@' + (h && h.newStart ? ' ' + h.newStart : '')); for (const l of (h && h.lines) || []) out.push(String(l).slice(0, 301)); }
    return out;
  }
  if (tool === 'Write') return ['@@', ...splitLines(input.content).map((l) => dl('+', l))];
  if (tool === 'MultiEdit' && Array.isArray(input.edits)) return input.edits.flatMap((e) => changed(e && e.old_string, e && e.new_string));
  if (tool === 'Edit') return changed(input.old_string, input.new_string);
  if (tool === 'NotebookEdit') return ['@@', ...splitLines(input.new_source).map((l) => dl('+', l))];
  return null;
}
function editCount(tool, input, resp) {
  const patch = resp && Array.isArray(resp.structuredPatch) ? resp.structuredPatch : null;
  if (patch && patch.length) {
    let add = 0; let del = 0;
    for (const h of patch) for (const l of (h && h.lines) || []) { if (l[0] === '+') add++; else if (l[0] === '-') del++; }
    return { add, del };
  }
  if (tool === 'Write') return { add: splitLines(input.content).length, del: 0 };
  if (tool === 'MultiEdit' && Array.isArray(input.edits)) {
    return input.edits.reduce((t, e) => { const c = diffCount(e && e.old_string, e && e.new_string); return { add: t.add + c.add, del: t.del + c.del }; }, { add: 0, del: 0 });
  }
  if (tool === 'Edit') return diffCount(input.old_string, input.new_string);
  if (tool === 'NotebookEdit') return diffCount('', input.new_source);
  return null;
}

function createHub({ onChange = () => {}, onHistory = () => {}, isAlive = null, now = () => Date.now() } = {}) {
  const sessions = new Map();
  let colorSeq = 0;
  let dirty = false;

  const touch = () => {
    if (dirty) return;
    dirty = true;
    setImmediate(() => { dirty = false; onChange(); });
  };

  function ensure(ev) {
    let s = sessions.get(ev.session_id);
    if (!s) {
      s = {
        id: ev.session_id, cwd: ev.cwd || '', project: base(ev.cwd), title: '', firstPrompt: '',
        color: colorSeq++ % 8, status: 'idle', activity: 'Ready', pid: null, demo: !!ev._demo, agent: AGENTS[ev._agent] ? ev._agent : 'claude',
        steps: [], tasks: [], tasksLegacy: null, terminal: null, toolCount: 0, subagents: 0, edits: [], lastEdit: null, diffs: new Map(),
        permission: null, question: null, lastMessage: '', dismissed: false,
        startedAt: now(), updatedAt: now(), pending: null, turn: null,
      };
      sessions.set(s.id, s);
    }
    if (ev.cwd && !s.cwd) { s.cwd = ev.cwd; s.project = base(ev.cwd); }
    if (ev.session_title) s.title = clip(ev.session_title, 60);
    if (ev._pid && !s.pid) s.pid = ev._pid;
    s.updatedAt = now();
    return s;
  }

  // A pending permission/question is released (hook gets no decision → Claude Code's own prompt
  // takes over) whenever it is answered elsewhere, goes stale, or the hook process goes away.
  function settle(s, response, note) {
    const p = s.pending;
    if (!p) return;
    s.pending = null; s.permission = null; s.question = null;
    clearTimeout(p.timer);
    if (note) s.activity = note;
    if (s.status === 'permission' || s.status === 'question') s.status = 'working';
    p.resolve(response);
    touch();
  }

  function wait(s, kind, payload) {
    settle(s, null);
    return new Promise((resolve) => {
      const reqId = crypto.randomUUID();
      const timer = setTimeout(() => settle(s, null, 'Waiting in the app'), PENDING_TTL_MS);
      if (timer.unref) timer.unref();
      s.pending = { reqId, kind, resolve, timer, payload };
      if (kind === 'permission') { s.permission = { reqId, ...payload.view }; s.status = 'permission'; s.activity = 'needs permission'; }
      else { s.question = { reqId, questions: payload.view }; s.status = 'question'; s.activity = 'asks a question'; }
      touch();
    });
  }

  function stepFor(s, ev, d) {
    const id = ev.tool_use_id || crypto.randomUUID();
    let st = s.steps.find((x) => x.id === id);
    if (!st) {
      st = { id, tool: ev.tool_name, icon: d.icon, text: d.text, state: 'running', sub: !!ev.agent_id };
      s.steps.push(st);
      if (s.steps.length > MAX_STEPS) s.steps.splice(0, s.steps.length - MAX_STEPS);
      s.toolCount++;
    }
    return st;
  }

  function applyTasks(s, ev) {
    const i = ev.tool_input || {};
    const r = ev.tool_response || {};
    if (ev.tool_name === 'TodoWrite' && Array.isArray(i.todos)) {
      s.tasks = i.todos.map((t, k) => ({ id: String(t.id || k), text: clip(t.content, 80), active: clip(t.activeForm || t.content, 40), state: t.status === 'completed' ? 'done' : t.status === 'in_progress' ? 'running' : 'pending' }));
    } else if (ev.tool_name === 'TaskCreate') {
      const t = r.task || r;
      const id = String((t && (t.id || t.taskId)) || 'n' + (s.tasks.length + 1));
      if (!s.tasks.some((x) => x.id === id)) s.tasks.push({ id, text: clip(i.subject || (t && t.subject), 80), active: clip(i.activeForm || i.subject, 40), state: 'pending' });
    } else if (ev.tool_name === 'TaskUpdate') {
      const id = String(i.taskId || i.id || i.task_id || '');
      const t = s.tasks.find((x) => x.id === id);
      if (i.status === 'deleted') s.tasks = s.tasks.filter((x) => x.id !== id);
      else if (t) {
        if (i.status) t.state = i.status === 'completed' ? 'done' : i.status === 'in_progress' ? 'running' : 'pending';
        if (i.subject) t.text = clip(i.subject, 80);
        if (i.activeForm) t.active = clip(i.activeForm, 40);
      }
    }
  }

  // A "turn" is one prompt and everything the agent did for it. When it ends it becomes a history entry
  // made only of reported facts: the prompt, the agent's own closing message, counts, files, times.
  function openTurn(s, prompt) {
    s.turn = { prompt: clip(prompt, 200), startedAt: now(), files: new Set(), failed: 0, permissions: 0 };
  }
  function closeTurn(s, outcome, result) {
    const t = s.turn;
    if (!t) return;
    s.turn = null;
    if (outcome === 'unfinished' && !s.toolCount) return; // nothing happened, nothing to record
    const files = [...t.files];
    onHistory({
      id: crypto.randomUUID(), sessionId: s.id, title: s.title || s.firstPrompt || s.project || label(s), project: s.project, cwd: s.cwd,
      color: s.color, demo: s.demo, agent: s.agent, prompt: t.prompt, result: clip(result, 600), outcome,
      steps: s.toolCount, failed: t.failed, permissions: t.permissions, files: files.slice(0, 12), fileCount: files.length,
      added: s.edits.reduce((n, e) => n + e.add, 0), removed: s.edits.reduce((n, e) => n + e.del, 0), startedAt: t.startedAt, endedAt: now(),
    });
  }
  function drop(s) { settle(s, null); closeTurn(s, 'unfinished', ''); sessions.delete(s.id); touch(); }

  async function ingest(ev) {
    if (!ev || !ev.session_id || !ev.hook_event_name) return null;
    const name = ev.hook_event_name;
    if (name === 'SessionEnd') {
      const s = sessions.get(ev.session_id);
      if (s) drop(s);
      return null;
    }
    const s = ensure(ev);
    const input = ev.tool_input || {};
    touch();

    switch (name) {
      case 'SessionStart':
        if (s.status !== 'working') { s.status = 'idle'; s.activity = ev.source === 'resume' ? 'Resumed' : 'Ready'; }
        return null;

      case 'UserPromptSubmit':
        settle(s, null);
        s.dismissed = false;
        s.status = 'working'; s.activity = 'Thinking…';
        // Claude Code also reports this event for messages that arrive in the middle of a turn
        // (background-task notices, a message typed while it works). Until a Stop is reported the
        // turn is still the same one, so it is neither reset nor recorded as ended.
        if (s.turn) return null;
        {
          const typed = /^\s*<[a-z-]+[\s>]/.test(String(ev.prompt || '')) ? '' : ev.prompt; // system notices are not the user's words
          if (!s.firstPrompt && typed) s.firstPrompt = clip(typed, 60);
          s.steps = []; s.toolCount = 0; s.terminal = null; s.lastMessage = ''; s.edits = []; s.lastEdit = null; s.diffs = new Map();
          openTurn(s, typed);
        }
        return null;

      case 'PreToolUse': {
        const d = describe(ev.tool_name, input);
        if (!s.turn) openTurn(s, ''); // connected in the middle of a turn: the prompt was not seen
        if (!PLAN_TOOLS.test(ev.tool_name)) stepFor(s, ev, d);
        s.status = 'working'; s.activity = d.doing;
        if (ev.tool_name === 'Bash' || ev.tool_name === 'PowerShell') {
          s.terminal = { id: ev.tool_use_id, command: clip(input.command, 400), output: '', running: true, failed: false };
        }
        if (ev.tool_name === 'AskUserQuestion' && Array.isArray(input.questions) && input.questions.length) {
          const view = input.questions.map((q) => ({
            header: clip(q.header, 24), question: String(q.question || ''), multiSelect: !!q.multiSelect,
            options: (q.options || []).map((o) => ({ label: String(o.label || ''), description: clip(o.description, 120) })),
          }));
          const answers = await wait(s, 'question', { view, input });
          if (!answers) return null; // "Answer in the app" / released
          return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'Answered in the Rabei widget', updatedInput: { ...input, answers } } };
        }
        return null;
      }

      case 'PermissionRequest': {
        const view = { tool: ev.tool_name || 'Tool', detail: permissionSummary(ev.tool_name, input) };
        // "Always" is offered only when Claude Code itself suggests an allow rule for this request, and it is
        // kept to the running session: nothing is written to a settings file from the widget.
        const sug = (Array.isArray(ev.permission_suggestions) ? ev.permission_suggestions : []).find((x) => x && x.type === 'addRules' && x.behavior === 'allow' && Array.isArray(x.rules) && x.rules.length && x.rules.every((r) => r && typeof r.toolName === 'string'));
        const always = sug ? { type: 'addRules', rules: sug.rules, behavior: 'allow', destination: 'session' } : null;
        if (always) view.always = clip(always.rules.map((r) => r.toolName + (r.ruleContent ? '(' + r.ruleContent + ')' : '')).join(', '), 120);
        const decision = await wait(s, 'permission', { view, always });
        if (!decision) return null; // falls through to Claude Code's own prompt
        return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision } };
      }

      case 'PostToolUse':
      case 'PostToolUseFailure':
      case 'PermissionDenied': {
        // The tool moved on, so anything we were still asking about was answered elsewhere.
        settle(s, null);
        const failed = name !== 'PostToolUse';
        if (PLAN_TOOLS.test(ev.tool_name)) { if (!failed) applyTasks(s, ev); }
        else stepFor(s, ev, describe(ev.tool_name, input)).state = failed ? 'failed' : 'done';
        if (s.turn) {
          if (failed) s.turn.failed++;
          else if (EDIT_TOOLS.test(ev.tool_name)) { const f = base(input.file_path || input.notebook_path); if (f) s.turn.files.add(f); }
        }
        if (!failed && EDIT_TOOLS.test(ev.tool_name)) {
          const f = base(input.file_path || input.notebook_path);
          const c = f && editCount(ev.tool_name, input, ev.tool_response);
          if (c) {
            let e = s.edits.find((x) => x.file === f);
            if (!e) { e = { file: f, add: 0, del: 0, n: 0 }; s.edits.push(e); }
            e.add += c.add; e.del += c.del; e.n++;
            s.lastEdit = { file: f, add: c.add, del: c.del };
            const have = s.diffs.get(f) || [];
            if (have.length <= DIFF_MAX) { // long diffs are cut once, then left alone
              const all = have.concat(editLines(ev.tool_name, input, ev.tool_response) || []);
              s.diffs.set(f, all.length > DIFF_MAX ? all.slice(0, DIFF_MAX).concat(['…']) : all);
            }
          }
        }
        if (s.terminal && (ev.tool_name === 'Bash' || ev.tool_name === 'PowerShell') && (!ev.tool_use_id || s.terminal.id === ev.tool_use_id)) {
          s.terminal.running = false; s.terminal.failed = failed;
          s.terminal.output = tail(failed ? (ev.error || ev.reason || 'failed') : outputText(ev.tool_response));
        }
        if (s.status !== 'done') {
          s.status = 'working';
          s.activity = name === 'PermissionDenied' ? 'Permission denied' : s.steps.some((x) => x.state === 'running') ? s.activity : 'Thinking…';
        }
        return null;
      }

      case 'SubagentStart': s.subagents++; return null;
      case 'SubagentStop': s.subagents = Math.max(0, s.subagents - 1); return null;
      case 'PreCompact': s.activity = 'Compacting context…'; return null;

      case 'Notification':
        if (ev.notification_type === 'idle_prompt' && s.status !== 'working') { s.status = 'idle'; s.activity = 'Waiting for you'; }
        else if (ev.notification_type === 'permission_prompt' && !s.pending) { s.status = 'permission'; s.activity = 'needs permission — answer in the app'; }
        return null;

      case 'Stop':
      case 'StopFailure':
        settle(s, null);
        for (const st of s.steps) if (st.state === 'running') st.state = name === 'Stop' ? 'done' : 'failed';
        if (s.terminal) s.terminal.running = false;
        s.lastMessage = clip(ev.last_assistant_message, 240);
        if (name === 'Stop') { s.status = 'done'; s.activity = 'Done — waiting for you'; }
        else { s.status = 'error'; s.activity = clip('Stopped: ' + (ev.error || 'error'), 60); }
        closeTurn(s, name === 'Stop' ? 'done' : 'error', name === 'Stop' ? ev.last_assistant_message : (ev.error || ev.last_assistant_message || ''));
        return null;

      default:
        return null;
    }
  }

  // The hook process that was waiting on us disappeared (answered in the app, cancelled, timed out).
  function abandon(sessionId, reqId) {
    const s = sessions.get(sessionId);
    if (s && s.pending && (!reqId || s.pending.reqId === reqId)) settle(s, null);
  }
  function pendingId(sessionId) {
    const s = sessions.get(sessionId);
    return s && s.pending ? s.pending.reqId : null;
  }

  function action(a) {
    const s = sessions.get(a.id);
    if (!s) return { ok: false, error: 'unknown session' };
    switch (a.type) {
      case 'permission': {
        if (!s.pending || s.pending.kind !== 'permission' || s.pending.reqId !== a.reqId) return { ok: false, error: 'stale' };
        const always = a.decision === 'always' ? s.pending.payload.always : null;
        if (s.turn && /^(allow|always|deny)$/.test(a.decision)) s.turn.permissions++; // answered from ربعي (widget or phone)
        if (always) settle(s, { behavior: 'allow', updatedPermissions: [always] }, 'Always allowed for this session ✓');
        else if (a.decision === 'allow' || a.decision === 'always') settle(s, { behavior: 'allow' }, 'Allowed ✓');
        else if (a.decision === 'deny') settle(s, { behavior: 'deny', message: 'Denied from the Rabei widget' }, 'Denied');
        else settle(s, null, 'Waiting in the app');
        return { ok: true };
      }
      case 'answer': {
        if (!s.pending || s.pending.kind !== 'question' || s.pending.reqId !== a.reqId) return { ok: false, error: 'stale' };
        if (!a.answers) { settle(s, null, 'Waiting in the app'); return { ok: true }; }
        const qs = s.pending.payload.view;
        const out = {};
        for (const q of qs) {
          const v = a.answers[q.question];
          const list = (Array.isArray(v) ? v : [v]).map((x) => String(x || '').trim()).filter(Boolean);
          if (!list.length) return { ok: false, error: 'unanswered' };
          out[q.question] = q.multiSelect ? list : list[0]; // same shapes Claude Code itself records
        }
        settle(s, out, 'Answered ✓');
        return { ok: true };
      }
      case 'dismiss':
        s.dismissed = true; touch();
        return { ok: true };
      default:
        return { ok: false, error: 'unknown action' };
    }
  }

  // Drop sessions whose Claude Code process no longer exists (closed without a SessionEnd).
  function reap() {
    for (const s of sessions.values()) {
      if (isAlive && s.pid && !s.demo && !isAlive(s.pid)) drop(s);
      // Other agents report through a short-lived command, so there is no process to watch: a session that has
      // said nothing for 12 hours (and is not waiting for an answer) is taken as closed.
      else if (!s.pid && s.agent !== 'claude' && !s.pending && now() - s.updatedAt > STALE) drop(s);
    }
  }

  function view(s) {
    const done = s.tasks.filter((t) => t.state === 'done').length;
    const cur = s.tasks.find((t) => t.state === 'running');
    return {
      id: s.id, color: s.color, status: s.status, activity: s.activity,
      title: s.title || s.firstPrompt || s.project || label(s), project: s.project, cwd: s.cwd, agent: s.agent,
      progress: s.tasks.length ? { done, total: s.tasks.length, label: cur ? cur.active : (done === s.tasks.length ? 'Complete' : 'Planned') } : null,
      toolCount: s.toolCount, subagents: s.subagents,
      plan: s.tasks.map((t) => ({ id: t.id, text: t.text, state: t.state })),
      steps: s.steps.slice(-7).map((t) => ({ id: t.id, icon: t.icon, text: t.text, state: t.state })),
      terminal: s.terminal, permission: s.permission, question: s.question,
      edits: s.edits.slice(-10).map((e) => ({ ...e })), lastEdit: s.lastEdit,
      lastMessage: s.lastMessage, canJump: !!s.pid, demo: s.demo, startedAt: s.startedAt, updatedAt: s.updatedAt,
    };
  }

  return {
    ingest, action, abandon, pendingId, reap,
    get: (id) => sessions.get(id),
    diff: (id, file) => { const s = sessions.get(id); return (s && s.diffs.get(file)) || null; },
    remove: (id) => { const s = sessions.get(id); if (s) { settle(s, null); sessions.delete(id); touch(); } },
    clearDemo: () => { for (const s of [...sessions.values()]) if (s.demo) { settle(s, null); sessions.delete(s.id); } touch(); },
    snapshot: () => [...sessions.values()].filter((s) => !s.dismissed).sort((a, b) => a.startedAt - b.startedAt).map(view),
  };
}

module.exports = { createHub, describe, clip };
