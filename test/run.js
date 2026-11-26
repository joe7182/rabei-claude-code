// Engine tests. Payload shapes are copied from real Claude Code session records.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createHub } = require('../src/core');
const install = require('../src/install');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const tick = () => new Promise((r) => setImmediate(r));
const ev = (name, x = {}) => ({ session_id: 's1', hook_event_name: name, cwd: 'C:\\work\\shop', ...x });

(async () => {
  await t('session appears on first prompt, titled by its prompt, project from cwd', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'Fix the cart bug' }));
    const [s] = h.snapshot(); assert.equal(s.title, 'Fix the cart bug'); assert.equal(s.project, 'shop'); assert.equal(s.status, 'working');
  });
  await t('session_title wins over the prompt', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'x', session_title: 'Cart fix' })); assert.equal(h.snapshot()[0].title, 'Cart fix');
  });
  await t('plan and progress follow TaskCreate / TaskUpdate', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    for (const [i, subject] of ['Migration', 'Controller', 'Tests'].entries())
      await h.ingest(ev('PostToolUse', { tool_name: 'TaskCreate', tool_input: { subject, description: 'd', activeForm: 'Doing ' + subject }, tool_response: { task: { id: String(i + 1), subject } }, tool_use_id: 'c' + i }));
    await h.ingest(ev('PostToolUse', { tool_name: 'TaskUpdate', tool_input: { taskId: '1', status: 'completed' }, tool_response: { success: true }, tool_use_id: 'u1' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'TaskUpdate', tool_input: { taskId: '2', status: 'in_progress' }, tool_response: { success: true }, tool_use_id: 'u2' }));
    const s = h.snapshot()[0];
    assert.deepEqual(s.progress, { done: 1, total: 3, label: 'Doing Controller' });
    assert.deepEqual(s.plan.map((p) => p.state), ['done', 'running', 'pending']);
    assert.equal(s.steps.length, 0, 'plan bookkeeping is not a step');
  });
  await t('TodoWrite list is supported too', async () => {
    const h = createHub();
    await h.ingest(ev('PostToolUse', { tool_name: 'TodoWrite', tool_input: { todos: [{ content: 'A', status: 'completed', activeForm: 'Doing A' }, { content: 'B', status: 'in_progress', activeForm: 'Doing B' }] }, tool_use_id: 't' }));
    assert.deepEqual(h.snapshot()[0].progress, { done: 1, total: 2, label: 'Doing B' });
  });
  await t('no plan means no invented progress', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' })); assert.equal(h.snapshot()[0].progress, null);
  });
  await t('tool steps: running then done, terminal shows the real command and output', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    const input = { command: 'npm test', description: 'Run the tests' };
    await h.ingest(ev('PreToolUse', { tool_name: 'Bash', tool_input: input, tool_use_id: 'b1' }));
    let s = h.snapshot()[0]; assert.equal(s.activity, 'Run the tests'); assert.equal(s.steps[0].state, 'running'); assert.equal(s.terminal.running, true);
    await h.ingest(ev('PostToolUse', { tool_name: 'Bash', tool_input: input, tool_use_id: 'b1', tool_response: { stdout: '12 passing\n', stderr: '', interrupted: false } }));
    s = h.snapshot()[0]; assert.equal(s.steps[0].state, 'done'); assert.equal(s.terminal.output, '12 passing'); assert.equal(s.terminal.running, false);
  });
  await t('failed tool is shown as failed', async () => {
    const h = createHub(); const input = { command: 'bad' };
    await h.ingest(ev('PreToolUse', { tool_name: 'Bash', tool_input: input, tool_use_id: 'b' }));
    await h.ingest(ev('PostToolUseFailure', { tool_name: 'Bash', tool_input: input, tool_use_id: 'b', error: 'exit 1' }));
    const s = h.snapshot()[0]; assert.equal(s.steps[0].state, 'failed'); assert.equal(s.terminal.failed, true); assert.equal(s.terminal.output, 'exit 1');
  });
  await t('permission: Allow returns the documented decision', async () => {
    const h = createHub(); const p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }));
    const s = h.snapshot()[0]; assert.equal(s.status, 'permission'); assert.equal(s.permission.detail, 'rm -rf build');
    assert.deepEqual(h.action({ type: 'permission', id: 's1', reqId: s.permission.reqId, decision: 'allow' }), { ok: true });
    assert.deepEqual(await p, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });
    assert.equal(h.snapshot()[0].permission, null);
  });
  await t('permission: Deny, and "Answer in app" returns no decision', async () => {
    const h = createHub(); let p = h.ingest(ev('PermissionRequest', { tool_name: 'Write', tool_input: { file_path: 'a.txt' } }));
    h.action({ type: 'permission', id: 's1', reqId: h.snapshot()[0].permission.reqId, decision: 'deny' });
    assert.equal((await p).hookSpecificOutput.decision.behavior, 'deny');
    p = h.ingest(ev('PermissionRequest', { tool_name: 'Write', tool_input: { file_path: 'a.txt' } }));
    h.action({ type: 'permission', id: 's1', reqId: h.snapshot()[0].permission.reqId, decision: 'pass' });
    assert.equal(await p, null);
  });
  await t('a stale or wrong request id can never approve anything', async () => {
    const h = createHub(); const p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } }));
    assert.equal(h.action({ type: 'permission', id: 's1', reqId: 'nope', decision: 'allow' }).ok, false);
    assert.equal(h.snapshot()[0].status, 'permission');
    await h.ingest(ev('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'x' }, tool_use_id: 'z' })); // answered in the app
    assert.equal(await p, null); assert.equal(h.snapshot()[0].permission, null);
  });
  await t('hook connection dropped means the request is withdrawn', async () => {
    const h = createHub(); const p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } }));
    h.abandon('s1', h.pendingId('s1')); assert.equal(await p, null); assert.equal(h.snapshot()[0].permission, null);
  });
  await t('question: single-select answer goes back as updatedInput.answers', async () => {
    const h = createHub();
    const input = { questions: [{ question: 'Where should it live?', header: 'Place', multiSelect: false, options: [{ label: 'New page', description: 'd' }, { label: 'Existing page' }] }] };
    const p = h.ingest(ev('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: input, tool_use_id: 'q' }));
    const s = h.snapshot()[0]; assert.equal(s.status, 'question'); assert.equal(s.question.questions[0].options.length, 2);
    assert.equal(h.action({ type: 'answer', id: 's1', reqId: s.question.reqId, answers: {} }).ok, false, 'empty answer refused');
    h.action({ type: 'answer', id: 's1', reqId: s.question.reqId, answers: { 'Where should it live?': ['New page'] } });
    const out = await p;
    assert.equal(out.hookSpecificOutput.permissionDecision, 'allow');
    assert.deepEqual(out.hookSpecificOutput.updatedInput, { ...input, answers: { 'Where should it live?': 'New page' } });
  });
  await t('question: multi-select keeps every pick; "Answer in app" passes through', async () => {
    const h = createHub();
    const input = { questions: [{ question: 'Change what?', header: 'Change', multiSelect: true, options: [{ label: 'A' }, { label: 'B' }, { label: 'C' }] }] };
    let p = h.ingest(ev('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: input, tool_use_id: 'q' }));
    h.action({ type: 'answer', id: 's1', reqId: h.snapshot()[0].question.reqId, answers: { 'Change what?': ['A', 'C'] } });
    assert.deepEqual((await p).hookSpecificOutput.updatedInput.answers, { 'Change what?': ['A', 'C'] });
    p = h.ingest(ev('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: input, tool_use_id: 'q2' }));
    h.action({ type: 'answer', id: 's1', reqId: h.snapshot()[0].question.reqId, answers: null });
    assert.equal(await p, null);
  });
  await t('Stop means done; cross off hides it until the next prompt; SessionEnd removes it', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    await h.ingest(ev('Stop', { last_assistant_message: 'All done.' }));
    assert.equal(h.snapshot()[0].status, 'done'); assert.equal(h.snapshot()[0].lastMessage, 'All done.');
    h.action({ type: 'dismiss', id: 's1' }); assert.equal(h.snapshot().length, 0);
    await h.ingest(ev('UserPromptSubmit', { prompt: 'again' })); assert.equal(h.snapshot().length, 1);
    await h.ingest(ev('SessionEnd', { reason: 'other' })); assert.equal(h.snapshot().length, 0);
  });
  await t('a session whose process is gone is dropped', async () => {
    const h = createHub({ isAlive: () => false }); await h.ingest(ev('UserPromptSubmit', { prompt: 'p', _pid: 4242 })); h.reap(); await tick(); assert.equal(h.snapshot().length, 0);
  });
  await t('connect/disconnect only touches our own hooks and keeps a backup', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huddle-')); const f = path.join(dir, 'settings.json');
    const mine = { theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo hi' }] }], PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'lint' }] }] } };
    fs.writeFileSync(f, JSON.stringify(mine));
    assert.equal(install.status(47821, f).connected, false);
    assert.equal(install.connect(47821, f).connected, true);
    assert.equal(install.connect(47821, f).connected, true, 'connecting twice does not duplicate');
    const mid = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(mid.hooks.Stop.length, 2); assert.equal(mid.hooks.PermissionRequest[0].hooks[0].type, 'http'); assert.equal(mid.theme, 'dark');
    assert.equal(install.disconnect(47821, f).connected, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), mine);
    assert.deepEqual(JSON.parse(fs.readFileSync(f + '.before-agent-huddle.bak', 'utf8')), mine);
    fs.writeFileSync(f, '{ broken'); assert.ok(install.status(47821, f).error); assert.throws(() => install.connect(47821, f)); assert.equal(fs.readFileSync(f, 'utf8'), '{ broken');
    fs.rmSync(dir, { recursive: true });
  });
  await t('history: a finished turn is recorded with only reported facts', async () => {
    const log = []; let clock = 1000;
    const h = createHub({ onHistory: (e) => log.push(e), now: () => clock });
    await h.ingest(ev('UserPromptSubmit', { prompt: 'Fix the cart bug', session_title: 'Cart fix' }));
    for (const [i, f] of ['C:\\work\\shop\\cart.js', 'C:\\work\\shop\\cart.js', 'C:\\work\\shop\\total.js'].entries()) {
      await h.ingest(ev('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: f }, tool_use_id: 'e' + i }));
      await h.ingest(ev('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: f }, tool_use_id: 'e' + i }));
    }
    await h.ingest(ev('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: 'b' }));
    await h.ingest(ev('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'npm test' }, tool_use_id: 'b', error: 'exit 1' }));
    clock = 61000;
    await h.ingest(ev('Stop', { last_assistant_message: 'Fixed the rounding bug in cart.js.' }));
    assert.equal(log.length, 1);
    const e = log[0];
    assert.equal(e.title, 'Cart fix'); assert.equal(e.prompt, 'Fix the cart bug'); assert.equal(e.result, 'Fixed the rounding bug in cart.js.');
    assert.equal(e.outcome, 'done'); assert.equal(e.steps, 4); assert.equal(e.failed, 1);
    assert.deepEqual(e.files, ['cart.js', 'total.js']); assert.equal(e.fileCount, 2);
    assert.equal(e.endedAt - e.startedAt, 60000);
    await h.ingest(ev('Stop', { last_assistant_message: 'again' })); assert.equal(log.length, 1, 'no turn open, nothing recorded twice');
  });
  await t('history: errors and early stops are labelled, empty turns are skipped', async () => {
    const log = []; const h = createHub({ onHistory: (e) => log.push(e) });
    await h.ingest(ev('UserPromptSubmit', { prompt: 'one' }));
    await h.ingest(ev('StopFailure', { error: 'rate_limit' }));
    assert.equal(log[0].outcome, 'error'); assert.equal(log[0].result, 'rate_limit');
    await h.ingest(ev('UserPromptSubmit', { prompt: 'two' }));
    await h.ingest(ev('PreToolUse', { tool_name: 'Read', tool_input: { file_path: 'a.md' }, tool_use_id: 'r' }));
    await h.ingest(ev('UserPromptSubmit', { prompt: '<task-notification>background job done</task-notification>' })); // arrives mid-turn
    assert.equal(log.length, 1, 'a mid-turn message does not end the turn');
    assert.equal(h.snapshot()[0].steps.length, 1, 'and does not wipe its steps');
    await h.ingest(ev('SessionEnd', {})); // session closed with no Stop reported
    assert.equal(log[1].outcome, 'unfinished'); assert.equal(log[1].prompt, 'two'); assert.equal(log[1].result, '');
    await h.ingest(ev('UserPromptSubmit', { session_id: 's2', prompt: '<task-notification>x</task-notification>' }));
    assert.equal(h.snapshot()[0].title, 'shop', 'a system notice is never used as the title');
    await h.ingest(ev('SessionEnd', { session_id: 's2' })); assert.equal(log.length, 2, 'a prompt with no activity leaves no entry');
  });
  await t('history store: saves to disk, hides nothing, never saves demo entries, clears', async () => {
    const { createHistory } = require('../src/history');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huddle-')); const file = path.join(dir, 'history.json');
    const now = Date.now();
    const a = createHistory({ file });
    a.add({ id: 'old', endedAt: now - 8 * 24 * 3600 * 1000 }); a.add({ id: '1', endedAt: now - 1000 }); a.add({ id: 'd', endedAt: now, demo: true });
    assert.deepEqual(a.list().map((e) => e.id), ['d', '1'], 'newest first, older than 7 days dropped');
    a.flush();
    const b = createHistory({ file }); assert.deepEqual(b.list().map((e) => e.id), ['1']);
    b.clear(); b.flush(); assert.equal(createHistory({ file }).count, 0);
    fs.rmSync(dir, { recursive: true });
  });
  console.log(`\n${n} tests passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
