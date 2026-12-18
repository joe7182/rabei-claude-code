'use strict';
// Other coding agents. Each one's documented hook payload (docs/agents.md) is turned into the Claude Code
// shaped events the engine already understands, and the engine's answer is turned back into what that
// agent documents. Built from the docs and sample payloads only; none of these tools was run here.

const AGENTS = {
  codex: { label: 'Codex', approvals: true },       // PermissionRequest can allow or deny
  gemini: { label: 'Gemini CLI', approvals: false }, // its permission alert is observe-only
  cursor: { label: 'Cursor', approvals: false },     // its permission hooks run before every command, so unused
};

const CODEX_EVENTS = new Set(['SessionStart', 'SessionEnd', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PermissionRequest', 'Stop']);

// Gemini CLI tool names and arguments (docs/tools/shell.md, docs/tools/file-system.md) → the engine's names.
const GEMINI_TOOLS = {
  run_shell_command: (i) => ['Bash', { command: i.command }],
  read_file: (i) => ['Read', { file_path: i.file_path }],
  write_file: (i) => ['Write', { file_path: i.file_path, content: i.content }],
  replace: (i) => ['Edit', { file_path: i.file_path, old_string: i.old_string, new_string: i.new_string }],
  glob: (i) => ['Glob', { pattern: i.pattern }],
  grep_search: (i) => ['Grep', { pattern: i.pattern }],
};
const CURSOR_TOOLS = { Shell: 'Bash' }; // the only tool name Cursor's docs show; others are shown as they come

const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const str = (x) => (x == null ? '' : String(x));
// Fields starting with "_" are set by ربعي itself (process id, demo); an agent's payload never supplies them.
const clean = (data) => { const o = {}; for (const [k, v] of Object.entries(data)) if (k[0] !== '_') o[k] = v; return o; };
const parsed = (s) => { if (typeof s !== 'string') return s; try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : s; } catch { return s; } };

function createAdapter() {
  const state = new Map(); // per session: what the next payload needs from earlier ones
  const mem = (id) => {
    let m = state.get(id);
    if (!m) {
      m = { tools: [], seq: 0, gen: null, text: '' };
      state.set(id, m);
      if (state.size > 300) state.delete(state.keys().next().value);
    }
    return m;
  };

  function toHub(agent, data) {
    if (!AGENTS[agent] || !data || typeof data !== 'object') return [];
    const d = clean(data);
    const name = str(d.hook_event_name);
    const rawId = agent === 'cursor' ? (d.conversation_id || d.session_id) : d.session_id;
    if (!rawId) return [];
    const session_id = agent + ':' + str(rawId);
    const cwd = str(d.cwd || (Array.isArray(d.workspace_roots) && d.workspace_roots[0]) || '');
    const ev = (hook_event_name, x = {}) => ({ session_id, cwd, hook_event_name, _agent: agent, ...x });
    if (/^(SessionEnd|sessionEnd)$/.test(name)) state.delete(session_id);

    if (agent === 'codex') {
      if (!CODEX_EVENTS.has(name)) return [];
      const { permission_suggestions, ...rest } = d; // Codex documents no "always" rules
      return [{ ...rest, session_id, cwd, _agent: agent }];
    }

    if (agent === 'gemini') {
      const m = mem(session_id);
      const tool = () => { const f = GEMINI_TOOLS[d.tool_name]; return f ? f(obj(d.tool_input)) : [str(d.tool_name) || 'Tool', obj(d.tool_input)]; };
      switch (name) {
        case 'SessionStart': return [ev('SessionStart', { source: d.source })];
        case 'SessionEnd': return [ev('SessionEnd')];
        case 'BeforeAgent': return [ev('UserPromptSubmit', { prompt: str(d.prompt) })];
        case 'BeforeTool': { // Gemini gives tools no id, so one is made here and matched on AfterTool
          const [tool_name, tool_input] = tool(); const id = 'g' + ++m.seq;
          m.tools.push({ name: d.tool_name, id }); if (m.tools.length > 50) m.tools.shift();
          return [ev('PreToolUse', { tool_name, tool_input, tool_use_id: id })];
        }
        case 'AfterTool': {
          const [tool_name, tool_input] = tool();
          const i = m.tools.findIndex((t) => t.name === d.tool_name);
          const id = i >= 0 ? m.tools.splice(i, 1)[0].id : 'g' + ++m.seq;
          const r = obj(d.tool_response);
          return r.error ? [ev('PostToolUseFailure', { tool_name, tool_input, tool_use_id: id, error: str(r.error) })]
            : [ev('PostToolUse', { tool_name, tool_input, tool_use_id: id, tool_response: str(r.returnDisplay || r.llmContent) })];
        }
        case 'Notification': return d.notification_type === 'ToolPermission' ? [ev('Notification', { notification_type: 'permission_prompt' })] : [];
        case 'AfterAgent': return [ev('Stop', { last_assistant_message: str(d.prompt_response) })];
        default: return [];
      }
    }

    // cursor
    const m = mem(session_id);
    const out = [];
    // generation_id "changes with every user message": a new one is a new turn (Cursor's prompt itself is not read).
    if (/^(postToolUse|postToolUseFailure|afterAgentResponse)$/.test(name) && d.generation_id && d.generation_id !== m.gen) {
      m.gen = d.generation_id; m.text = '';
      out.push(ev('UserPromptSubmit', { prompt: '' }));
    }
    const tool_name = CURSOR_TOOLS[d.tool_name] || str(d.tool_name) || 'Tool';
    const tool_input = obj(d.tool_input);
    switch (name) {
      case 'sessionStart': return [ev('SessionStart')];
      case 'sessionEnd': return [ev('SessionEnd')];
      case 'postToolUse': // only reported once done: the step is shown starting and finishing together
        return out.concat(ev('PreToolUse', { tool_name, tool_input, tool_use_id: d.tool_use_id }),
          ev('PostToolUse', { tool_name, tool_input, tool_use_id: d.tool_use_id, tool_response: parsed(d.tool_output) }));
      case 'postToolUseFailure':
        return out.concat(ev('PreToolUse', { tool_name, tool_input, tool_use_id: d.tool_use_id }),
          ev('PostToolUseFailure', { tool_name, tool_input, tool_use_id: d.tool_use_id, error: str(d.error_message) || str(d.failure_type) }));
      case 'afterAgentResponse': m.text = str(d.text); return out;
      case 'stop': {
        const text = m.text; m.text = '';
        return [d.status === 'error' ? ev('StopFailure', { error: 'error', last_assistant_message: text }) : ev('Stop', { last_assistant_message: text })];
      }
      default: return out;
    }
  }

  // What to print back to the agent. Codex: only a permission decision, in the documented shape (null = no
  // decision, so Codex asks in its own window). Gemini and Cursor: always an empty object: never a block,
  // a denial or a retry.
  function reply(agent, data, out) {
    if (agent !== 'codex') return {};
    const dec = out && out.hookSpecificOutput && out.hookSpecificOutput.hookEventName === 'PermissionRequest' && out.hookSpecificOutput.decision;
    if (!dec || (dec.behavior !== 'allow' && dec.behavior !== 'deny')) return null;
    return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: dec.behavior === 'deny' ? { behavior: 'deny', message: str(dec.message) || 'Denied in ربعي' } : { behavior: 'allow' } } };
  }

  return { toHub, reply };
}

module.exports = { AGENTS, createAdapter };
