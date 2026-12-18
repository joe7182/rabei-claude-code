# Other agents: what ربعي can and cannot see

ربعي was built for Claude Code. This page records what the official documentation of three other coding
agents says about reporting their activity to another program, and what ربعي does with it. Every claim
below cites the official page it comes from; anything the docs do not say is marked **not documented**.
All pages were read on **2026-12-14**.

**How this was tested:** none of these tools was run on this computer. The mapping was built and tested
with sample payloads copied from the docs below — *mapped from the documented payload, not run against
the real tool*. If a tool's real output differs from its docs, ربعي may show less than described here.

## Summary

| Agent | What ربعي shows | Approvals from ربعي | Config file ربعي edits (only its own entries, after a backup) |
| --- | --- | --- | --- |
| Claude Code | Everything (prompts, steps, plan, files, questions, permissions) | Yes, and questions | `~/.claude/settings.json` |
| Codex CLI | Prompt, each tool step, last message, done | **Yes: allow / deny** (no "always") | `%USERPROFILE%\.codex\hooks.json` (or `$CODEX_HOME\hooks.json`) |
| Gemini CLI | Prompt, each tool step, "waiting for your OK", last message, done | **No — watch only.** Answer in the terminal | `%USERPROFILE%\.gemini\settings.json` |
| Cursor | Tool steps after they finish, last message, done/stopped | **No — watch only** | `%USERPROFILE%\.cursor\hooks.json` |

What none of the three gives ربعي: jumping to the agent's window (ربعي cannot tell which window it is),
the plan/to-do list, and per-file line counts beyond what the edit tools report.

Connecting is always your choice, from the tray menu (**Other agents**); nothing is connected by default.
Disconnecting removes only ربعي's entries. The first time ربعي writes to one of these files it keeps a copy
next to it, named `<file>.before-rabei.bak`.

All three only run *commands* for hooks (no web address), so ربعي registers a short `curl.exe` command
(built into Windows 10 and 11) that passes the event to ربعي on `127.0.0.1`. When ربعي is not running, that
command fails at once and the agent carries on (see each section for what the docs say happens on failure);
it may show a hook warning. Disconnect the agent if you stop using ربعي.

---

## Codex CLI (OpenAI)

Sources (developers.openai.com/codex/… now answers with HTTP 308 to learn.chatgpt.com/docs/…; both are OpenAI's):
- [H] https://developers.openai.com/codex/hooks → https://learn.chatgpt.com/docs/hooks
- [A] https://developers.openai.com/codex/config-advanced → https://learn.chatgpt.com/docs/config-file/config-advanced

| Question | Answer | Source |
| --- | --- | --- |
| Mechanism | Hooks; "Hooks are enabled by default." (`notify` exists too but reports only `agent-turn-complete`.) | [H], [A] |
| Events | SessionStart, SessionEnd, PreToolUse, PermissionRequest, PostToolUse, PreModelRequest, PostModelRequest, PreCompact, PostCompact, UserPromptSubmit, SubagentStart, SubagentStop, Stop, Interrupt | [H] |
| How it is called | "Every command hook receives one JSON object on `stdin`." Handlers: "`command` and `mcp_tool` handlers are supported." No web-address hook: not documented | [H] |
| Payload | Common: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `model`; PermissionRequest adds `turn_id`, `tool_name`, `tool_input` (`tool_input.command` for `Bash` and `apply_patch`); Stop adds `last_assistant_message`; UserPromptSubmit adds `prompt` | [H] |
| Answer a permission from outside | Yes. PermissionRequest "can allow the request, deny the request, or decline to decide and let the normal approval prompt continue." Allow = `{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}` | [H] |
| When it fires | PermissionRequest "doesn't run for commands that don't need approval." | [H] |
| Config file | User: `$CODEX_HOME/hooks.json`; "If `CODEX_HOME` is unset, the user file is … `%USERPROFILE%\.codex\hooks.json` on Windows." | [H] |
| Trust | "Non-managed hooks must be reviewed and trusted before they run." Done with `/hooks` in the CLI; changed hooks are skipped until trusted again | [H] |
| Timeout | "`timeout` is in seconds." Default 600 for most hooks | [H] |
| On failure | "A `PreToolUse` error, timeout, or malformed response can let the tool run." "Exit `0` with no output is treated as success." | [H] |
| A PermissionRequest hook that fails or times out (for example when ربعي is closed and `curl.exe` cannot connect) | **Not documented.** The closest statement: "If no matching hook decides, Codex uses the normal approval flow." Whether a failed hook counts as "no decision" is not said | [H] |
| Windows shell | Which shell runs `command`: not documented (`commandWindows` exists as a Windows-only override) | [H] |

**What ربعي does:** registers SessionStart, SessionEnd, UserPromptSubmit, PreToolUse, PostToolUse,
PermissionRequest and Stop. Codex's payloads use the same field names as Claude Code's, so they go through
the same engine. A PermissionRequest shows Allow / Deny in ربعي; choosing "answer in the app" returns no
decision (an empty answer), so Codex shows its own prompt. **After connecting, open Codex and trust ربعي's
hooks with `/hooks`** — until then Codex skips them.

> **Warning.** Approvals through ربعي are built from Codex's documentation and have not been tried with the
> real Codex. What Codex does when ربعي's PermissionRequest hook fails or times out is not documented.

What ربعي itself guarantees: an *allow* is only ever printed after someone presses Allow (in the widget or
on the phone). Every other path prints nothing: when ربعي is closed, `curl.exe` cannot connect, exits with
code 7 and prints nothing; when nobody answers, ربعي gives up after 3,500 seconds and answers with an empty
body, and `curl.exe` itself stops after 3,600; "answer in the app" also answers with an empty body. A closed
or silent ربعي can therefore never produce an allow; what Codex makes of the missing answer is up to Codex.

## Gemini CLI (Google)

Sources (the GitHub files are the source of geminicli.com/docs):
- [G1] https://geminicli.com/docs/hooks/ — https://github.com/google-gemini/gemini-cli/blob/main/docs/hooks/index.md
- [G2] https://geminicli.com/docs/hooks/reference/ — https://github.com/google-gemini/gemini-cli/blob/main/docs/hooks/reference.md
- [G3] https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md
- [G4] https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md and …/docs/tools/file-system.md
- Release notes: https://github.com/google-gemini/gemini-cli/releases/tag/v0.27.0 ("enable hooks system by default")

| Question | Answer | Source |
| --- | --- | --- |
| Mechanism | Hooks, on by default since v0.27 (`hooksConfig.enabled`, default `true`) | [G3], release notes |
| Events | SessionStart, SessionEnd, BeforeAgent, AfterAgent, BeforeModel, AfterModel, BeforeToolSelection, BeforeTool, AfterTool, PreCompress, Notification | [G2] |
| How it is called | "`stdin` for Input (JSON), `stdout` for Output (JSON)". `type`: "Currently only `"command"` is supported." | [G2] |
| Payload | Common: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp`; BeforeTool: `tool_name`, `tool_input`; AfterTool adds `tool_response`; BeforeAgent: `prompt`; AfterAgent: `prompt`, `prompt_response`, `stop_hook_active`; Notification: `notification_type` (`"ToolPermission"`), `message`, `details` | [G2] |
| Answer a permission from outside | **No.** Notification "**cannot** block alerts or grant permissions automatically." BeforeTool can only *deny* ("Set to `"deny"` … to prevent the tool from executing"); that it can approve in place of the prompt: not documented | [G2] |
| Config file | `hooks` in `settings.json`: project `.gemini/settings.json`, user `~/.gemini/settings.json`, system | [G1], [G2] |
| Timeout | "Execution timeout in milliseconds (default: 60000)." | [G2] |
| On failure | Exit 0 = parse stdout; 2 = block; "Other: Warning. A non-fatal failure occurred; the CLI continues" | [G2] |
| Windows shell | Which shell runs `command`: not documented | [G2] |
| Tool names | `run_shell_command` (`command`), `read_file`, `write_file`, `replace` (`file_path`), `glob`, `grep_search` (`pattern`) | [G4] |

**What ربعي does:** registers SessionStart, SessionEnd, BeforeAgent (the prompt), BeforeTool, AfterTool,
Notification and AfterAgent (done, with the final text). ربعي always answers `{}` so it never blocks, denies
or retries anything. When Gemini asks for permission, ربعي shows "Waiting for your OK in Gemini CLI" with no
buttons: you answer in the terminal.

## Cursor

Sources — https://cursor.com/docs/agent/hooks now answers with HTTP 308 to
https://docs.grok.com/build/agents-window/hooks, and https://cursor.com/changelog says "Cursor is now Grok
Build". ربعي treats that page as Cursor's official documentation because cursor.com sends you there.
- [C1] https://docs.grok.com/build/agents-window/hooks (the desktop app: "This page covers the Agents Window.")

| Question | Answer | Source |
| --- | --- | --- |
| Mechanism | Hooks: "spawned processes that communicate over stdio using JSON in both directions." Types: `command` and `prompt`; a web-address hook for the desktop app: not documented | [C1] |
| Events | sessionStart, sessionEnd, preToolUse, postToolUse, postToolUseFailure, subagentStart, subagentStop, beforeShellExecution, afterShellExecution, beforeMCPExecution, afterMCPExecution, beforeReadFile, afterFileEdit, beforeSubmitPrompt, preCompact, stop, afterAgentResponse, afterAgentThought (+ Tab and workspace hooks) | [C1] |
| Payload | Common: `conversation_id` ("Stable ID of the conversation across many turns"), `generation_id`, `hook_event_name`, `workspace_roots`, …; postToolUse: `tool_name` (e.g. `"Shell"`), `tool_input`, `tool_output`, `tool_use_id`, `cwd`; postToolUseFailure: `error_message`, `failure_type`; afterAgentResponse: `text`; stop: `status` ("completed" \| "aborted" \| "error") | [C1] |
| Answer a permission from outside | The docs offer `permission: allow/deny/ask` on beforeShellExecution / beforeMCPExecution, but those run **before every** shell or MCP call, not only when Cursor would ask you, and "invalid JSON or a response that doesn't match the hook's schema blocks the action". Answering there would hold every command until you answer in ربعي, so ربعي does not use them. An event for "Cursor is waiting for your approval": not documented | [C1] |
| Config file | One `hooks.json` with `"version": 1` at `.cursor/hooks.json` or `~/.cursor/hooks.json` | [C1] |
| Windows | "On Windows, the desktop app runs hook commands through PowerShell and pipes the JSON into the command" | [C1] |
| Timeout | `timeout` in seconds; default: "Platform default" | [C1] |
| On failure | "Other exit codes - Hook failed, action proceeds (fail-open by default)" | [C1] |

**What ربعي does:** registers only hooks that report what already happened and cannot block anything:
sessionStart, sessionEnd, postToolUse, postToolUseFailure, afterAgentResponse and stop. A step therefore
appears once it has finished. The prompt is not shown (the prompt hook, beforeSubmitPrompt, "Can prevent
submission", so ربعي leaves it alone).

Checked on this computer without Cursor: starting Windows PowerShell 5.1 with ربعي's command and writing a
documented payload to its standard input reaches ربعي, Arabic text included. (In PowerShell a bare `@` is an
operator, so the command quotes `"@-"`.) Exactly how Cursor starts PowerShell is not documented, so this is
the closest check possible, not a run of Cursor itself. The same command was also checked through `cmd.exe`
for Codex and Gemini payloads, since their docs do not say which Windows shell runs hooks.

---

## What was not used

- Codex `notify` (one event only) and OpenTelemetry export (needs a collector).
- Cursor's Terminal UI hooks (`~/.grok/hooks/*.json`, documented at https://docs.grok.com/build/features/hooks):
  not connected by ربعي.
- No other project's code or documents were used as a source for this page.
