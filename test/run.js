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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-')); const f = path.join(dir, 'settings.json');
    const mine = { theme: 'dark', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo hi' }] }], PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'lint' }] }] } };
    fs.writeFileSync(f, JSON.stringify(mine));
    assert.equal(install.status(47821, f).connected, false);
    assert.equal(install.connect(47821, f).connected, true);
    assert.equal(install.connect(47821, f).connected, true, 'connecting twice does not duplicate');
    const mid = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.equal(mid.hooks.Stop.length, 2); assert.equal(mid.hooks.PermissionRequest[0].hooks[0].type, 'http'); assert.equal(mid.theme, 'dark');
    assert.equal(install.disconnect(47821, f).connected, false);
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), mine);
    assert.deepEqual(JSON.parse(fs.readFileSync(f + '.before-rabei.bak', 'utf8')), mine);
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
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-')); const file = path.join(dir, 'history.json');
    const now = Date.now();
    const a = createHistory({ file, keepDays: 7 });
    a.add({ id: 'old', endedAt: now - 8 * 24 * 3600 * 1000 }); a.add({ id: '1', endedAt: now - 1000 }); a.add({ id: 'd', endedAt: now, demo: true });
    assert.deepEqual(a.list().map((e) => e.id), ['d', '1'], 'newest first, older than 7 days dropped');
    a.flush();
    const b = createHistory({ file }); assert.deepEqual(b.list().map((e) => e.id), ['1']);
    b.clear(); b.flush(); assert.equal(createHistory({ file }).count, 0);
    fs.rmSync(dir, { recursive: true });
  });
  await t('history store: kept 30 days by default; the number of days can be changed and prunes at once', async () => {
    const { createHistory } = require('../src/history');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-')); const file = path.join(dir, 'history.json');
    const day = 24 * 3600 * 1000; const now = Date.now();
    const a = createHistory({ file });
    assert.equal(a.keepDays, 30);
    a.add({ id: 'd31', endedAt: now - 31 * day }); a.add({ id: 'd8', endedAt: now - 8 * day }); a.add({ id: 'd1', endedAt: now - day });
    assert.deepEqual(a.list().map((e) => e.id), ['d1', 'd8']);
    a.setKeepDays(7); assert.equal(a.keepDays, 7);
    assert.deepEqual(a.list().map((e) => e.id), ['d1']);
    a.setKeepDays('nonsense'); assert.equal(a.keepDays, 7, 'a bad value is ignored');
    a.setKeepDays(100000); assert.equal(a.keepDays, 365, 'capped at a year');
    a.flush();
    assert.deepEqual(createHistory({ file, keepDays: 90 }).list().map((e) => e.id), ['d1']);
    fs.rmSync(dir, { recursive: true });
  });
  await t('history search: title, prompt, result, project and file names; every word must match', async () => {
    const { searchHistory } = require('../src/history');
    const list = [
      { id: 'a', title: 'Cart fix', prompt: 'Fix the cart bug', result: 'Fixed rounding in total.js', project: 'shop', files: ['cart.js', 'total.js'] },
      { id: 'b', title: 'Landing page', prompt: 'Make the hero bigger', result: 'Done', project: 'website', files: ['Hero.tsx'] },
    ];
    const ids = (q) => searchHistory(list, q).map((e) => e.id);
    assert.deepEqual(ids(''), ['a', 'b']); assert.deepEqual(ids('   '), ['a', 'b']);
    assert.deepEqual(ids('CART'), ['a'], 'case does not matter');
    assert.deepEqual(ids('rounding'), ['a'], 'result text');
    assert.deepEqual(ids('website'), ['b'], 'project');
    assert.deepEqual(ids('hero.tsx'), ['b'], 'file name');
    assert.deepEqual(ids('cart website'), [], 'all words must match');
    assert.deepEqual(ids('shop total'), ['a'], 'words may match different fields');
    assert.deepEqual(ids('nothing-like-this'), []);
  });
  await t('history search: Arabic matches with or without hamza, diacritics, tatweel, ى/ي and ة/ه', async () => {
    const { searchHistory } = require('../src/history');
    const list = [
      { id: 'ar', title: 'إضافة صفحة الأسعار', prompt: 'أضِفْ صفحةً للأسعار في الموقع', result: 'تمّت إضافة الصفحة إلى المبنى', project: 'موقعي', files: ['pricing.html'] },
      { id: 'en', title: 'Pricing page', prompt: 'add pricing', result: 'ok', project: 'site', files: [] },
    ];
    const ids = (q) => searchHistory(list, q).map((e) => e.id);
    assert.deepEqual(ids('اضافة'), ['ar'], 'plain alef finds hamza forms');
    assert.deepEqual(ids('الاسعار'), ['ar']);
    assert.deepEqual(ids('صفحه'), ['ar'], 'ه finds ة');
    assert.deepEqual(ids('المبني'), ['ar'], 'ي finds ى');
    assert.deepEqual(ids('إضـــافة'), ['ar'], 'tatweel in the query is ignored');
    assert.deepEqual(ids('موقعي pricing'), ['ar'], 'Arabic and English in one search');
    assert.deepEqual(ids('pricing'), ['ar', 'en']);
  });
  await t('server: GET /history?q= returns only the matching finished tasks', async () => {
    const { start } = require('../src/server');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-srv-'));
    const file = (n) => path.join(dir, n);
    fs.writeFileSync(file('history.json'), JSON.stringify([
      { id: 'a', title: 'Cart fix', prompt: 'p', result: 'r', project: 'shop', files: [], endedAt: Date.now() - 1000 },
      { id: 'b', title: 'إضافة صفحة', prompt: 'p', result: 'r', project: 'site', files: [], endedAt: Date.now() },
    ]));
    const srv = start({ port: 47931, historyFile: file('history.json'), inboxFile: file('inbox.json'), remoteFile: file('remote.json'), prefsFile: file('prefs.json') });
    try {
      await srv.ready;
      const get = (q) => new Promise((resolve, reject) => require('http').get({ host: '127.0.0.1', port: 47931, path: '/history' + q }, (r) => { let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => resolve(JSON.parse(b))); }).on('error', reject));
      assert.deepEqual((await get('')).map((e) => e.id), ['b', 'a']);
      assert.deepEqual((await get('?q=CART')).map((e) => e.id), ['a']);
      assert.deepEqual((await get('?q=' + encodeURIComponent('اضافه'))).map((e) => e.id), ['b']);
      assert.deepEqual(await get('?q=nothing'), []);
      assert.equal(srv.state().historyDays, 30);
    } finally { srv.close(); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('history: permissions answered from ربعي are counted per task; ones passed back to the app are not', async () => {
    const log = []; const h = createHub({ onHistory: (e) => log.push(e) });
    await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    for (const decision of ['allow', 'deny', 'pass', 'always']) {
      const p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'x' } })); await tick();
      h.action({ type: 'permission', id: 's1', reqId: h.snapshot()[0].permission.reqId, decision }); await p;
    }
    const p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'y' } })); await tick();
    h.abandon('s1', h.pendingId('s1')); await p; // answered in Claude Code itself
    await h.ingest(ev('Stop', { last_assistant_message: 'ok' }));
    assert.equal(log[0].permissions, 3);
  });
  await t('weekly recap: this week against last week, from history only', async () => {
    const { weeklyRecap } = require('../src/recap');
    const at = (d, h = 12) => new Date(2026, 11, d, h).getTime(); // December 2026: Mon 14th, Sat 12th
    const e = (id, d, project, x = {}) => ({ id, endedAt: at(d), startedAt: at(d) - 60000, project, outcome: 'done', steps: 4, fileCount: 2, added: 10, removed: 3, permissions: 1, ...x });
    const list = [
      e('a', 14, 'shop'), e('b', 15, 'shop'), e('c', 15, 'site', { outcome: 'error', steps: 2, permissions: 0 }), e('d', 15, 'site'), e('x', 16, 'shop', { demo: true }),
      e('l1', 9, 'site'), e('l2', 13, 'site', { permissions: undefined }), // last week (Monday 7th to Sunday 13th)
      e('old', 2, 'shop'),
    ];
    const r = weeklyRecap(list, { now: at(16, 18), weekStart: 1, keepDays: 30 });
    assert.equal(r.thisWeek.from, at(14, 0)); assert.equal(r.lastWeek.from, at(7, 0));
    assert.deepEqual({ ...r.thisWeek, days: undefined, from: 0, to: 0 }, { from: 0, to: 0, days: undefined, tasks: 3, stopped: 1, steps: 14, files: 8, added: 40, removed: 12, permissions: 3, busiest: { day: at(15, 0), tasks: 2 }, topProject: { name: 'shop', tasks: 2 } });
    assert.deepEqual(r.thisWeek.days, [1, 2, 0, 0, 0, 0, 0]);
    assert.equal(r.lastWeek.tasks, 2); assert.equal(r.lastWeek.permissions, 1, 'old entries without the field count nothing');
    assert.deepEqual(r.lastWeek.topProject, { name: 'site', tasks: 2 });
    assert.equal(r.partial, false);
    const sat = weeklyRecap(list, { now: at(16, 18), weekStart: 6, keepDays: 30 });
    assert.equal(sat.thisWeek.from, at(12, 0), 'week can start on Saturday'); assert.equal(sat.thisWeek.tasks, 4);
    assert.equal(weeklyRecap(list, { now: at(16, 18), weekStart: 1, keepDays: 7 }).partial, true, 'history kept too short to cover last week');
    for (const bad of ['zz', null, NaN, 2.5, -1, 9]) {
      const r2 = weeklyRecap(list, { now: at(16, 18), weekStart: bad, keepDays: 30 });
      assert.equal(r2.weekStart, 1, 'a bad week start falls back to Monday: ' + bad); assert.equal(r2.thisWeek.from, at(14, 0));
    }
    const empty = weeklyRecap([], { now: at(16), weekStart: 1, keepDays: 30 });
    assert.equal(empty.thisWeek.tasks, 0); assert.equal(empty.thisWeek.busiest, null); assert.equal(empty.thisWeek.topProject, null);
  });
  await t('shortcuts: defaults, saved changes, and only well-formed key combinations', async () => {
    const sc = require('../src/shortcuts');
    const d = sc.config();
    assert.deepEqual(Object.keys(d), ['toggle', 'expand', 'jump', 'allow', 'newTask']);
    assert.equal(d.allow.on, false, 'Allow from the keyboard is off until switched on');
    assert.ok(['toggle', 'expand', 'jump', 'newTask'].every((k) => d[k].on));
    const c = sc.config({ toggle: { key: 'Ctrl+Alt+K', on: false }, allow: { on: true }, bogus: { key: 'A' }, jump: { key: 'J' } });
    assert.deepEqual(c.toggle, { key: 'Ctrl+Alt+K', on: false });
    assert.equal(c.allow.on, true); assert.equal(c.allow.key, d.allow.key);
    assert.equal(c.jump.key, d.jump.key, 'a key with no modifier is refused');
    assert.equal(c.bogus, undefined);
    for (const ok of ['Ctrl+Alt+R', 'CommandOrControl+Shift+F5', 'Ctrl+Alt+Space', 'Alt+F9', 'Ctrl+Shift+7']) assert.ok(sc.valid(ok), ok);
    for (const bad of ['R', 'Ctrl+Alt', 'Ctrl+Ctrl+R', 'Ctrl+Alt+R+T', 'Shift+R', 'Ctrl+Alt+Ä', '', null, 'Ctrl+Alt+' + 'x'.repeat(40)]) assert.ok(!sc.valid(bad), String(bad));
  });
  await t('shortcuts: registration failures are reported per shortcut, never thrown', async () => {
    const sc = require('../src/shortcuts');
    const taken = new Set(['Ctrl+Alt+E']); const reg = [];
    const gs = { unregisterAll: () => reg.splice(0), register: (k, fn) => { if (k === 'Ctrl+Alt+X') throw new Error('bad'); if (taken.has(k)) return false; reg.push(k); return true; } };
    const cfg = sc.config({ expand: { key: 'Ctrl+Alt+E' }, jump: { key: 'Ctrl+Alt+R' }, newTask: { key: 'Ctrl+Alt+X' } });
    const st = sc.apply(gs, cfg, {});
    assert.equal(st.toggle.ok, true);
    assert.equal(st.expand.error, 'taken');
    assert.equal(st.jump.error, 'duplicate', 'two actions on one key: the second is refused');
    assert.equal(st.newTask.error, 'invalid');
    assert.equal(st.allow.ok, false); assert.equal(st.allow.error, undefined, 'off is not an error');
    assert.deepEqual(reg, [cfg.toggle.key]);
  });
  await t('shortcuts: Allow acts only when exactly one permission request is waiting', async () => {
    const sc = require('../src/shortcuts');
    const s = (id, permission) => ({ id, permission, question: null });
    assert.deepEqual(sc.pickAllow([s('a', null)]), { ok: false, reason: 'none', count: 0 });
    assert.deepEqual(sc.pickAllow([s('a', { reqId: 'r1', tool: 'Bash', detail: 'npm test' }), s('b', null)]), { ok: true, id: 'a', reqId: 'r1', tool: 'Bash', detail: 'npm test' });
    assert.deepEqual(sc.pickAllow([s('a', { reqId: 'r1' }), s('b', { reqId: 'r2' })]), { ok: false, reason: 'many', count: 2 });
    assert.equal(sc.pickAllow([{ id: 'q', permission: null, question: { reqId: 'x' } }]).reason, 'none', 'questions are never answered by a shortcut');
    assert.equal(sc.pickAllow([s('d', { reqId: 'r' })].map((x) => ({ ...x, demo: true }))).ok, true, 'demo agents work the same');
  });
  await t('server: the Allow shortcut allows the single waiting request and says which; with two waiting it allows none', async () => {
    const { start } = require('../src/server');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-srv-')); const file = (n) => path.join(dir, n);
    const srv = start({ port: 47932, historyFile: file('h.json'), inboxFile: file('i.json'), remoteFile: file('r.json'), prefsFile: file('p.json') });
    try {
      await srv.ready;
      assert.equal((await srv.act({ type: 'keyboard-allow' })).error, 'none');
      assert.equal(srv.state().toast.msg, 'No permission request is waiting');
      const p1 = srv.hub.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm test' } })); await tick();
      const r = await srv.act({ type: 'keyboard-allow' });
      assert.equal(r.ok, true); assert.equal(srv.state().toast.msg, 'Allowed from the keyboard: Bash · npm test');
      assert.deepEqual((await p1).hookSpecificOutput.decision, { behavior: 'allow' });
      const p2 = srv.hub.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'a' } }));
      const p3 = srv.hub.ingest(ev('PermissionRequest', { session_id: 's2', tool_name: 'Bash', tool_input: { command: 'b' } })); await tick();
      assert.equal((await srv.act({ type: 'keyboard-allow' })).error, 'many');
      assert.equal(srv.state().sessions.filter((s) => s.permission).length, 2, 'nothing was allowed');
      // shortcut settings: saved, bad keys refused
      assert.equal((await srv.act({ type: 'shortcut', id: 'allow', on: true })).ok, true);
      assert.equal((await srv.act({ type: 'shortcut', id: 'toggle', key: 'R' })).ok, false);
      assert.equal((await srv.act({ type: 'shortcut', id: 'toggle', key: 'Ctrl+Alt+K' })).ok, true);
      const saved = JSON.parse(fs.readFileSync(file('p.json'), 'utf8')).shortcuts;
      assert.equal(saved.allow.on, true); assert.equal(saved.toggle.key, 'Ctrl+Alt+K');
      srv.hub.abandon('s1'); srv.hub.abandon('s2'); await p2; await p3;
    } finally { srv.close(); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('dropped paths: quoted when they hold spaces, de-duplicated, never empty', async () => {
    const P = require('../src/ui/paths');
    assert.equal(P.join(['C:\\work\\a.txt']), 'C:\\work\\a.txt');
    assert.equal(P.join(['C:\\My Files\\b.pdf', 'C:\\work\\a.txt', 'C:\\work\\a.txt', '', null]), '"C:\\My Files\\b.pdf" C:\\work\\a.txt');
    assert.equal(P.join(['C:\\a&b\\c.txt']), '"C:\\a&b\\c.txt"', 'characters a shell treats specially are quoted too');
    assert.equal(P.join([]), '');
  });
  await t('dropped paths: added to the text at the cursor with spaces around them', async () => {
    const P = require('../src/ui/paths');
    assert.deepEqual(P.insert('', 'C:\\a.txt', 0), { text: 'C:\\a.txt', at: 8 });
    assert.deepEqual(P.insert('Review this', 'C:\\a.txt', 11), { text: 'Review this C:\\a.txt', at: 20 });
    assert.deepEqual(P.insert('Compare  please', 'X:\\b', 8), { text: 'Compare X:\\b please', at: 12 });
    assert.deepEqual(P.insert('ab', 'X:\\b', 1), { text: 'a X:\\b b', at: 6 });
    assert.deepEqual(P.insert('ab', 'X:\\b', 99), { text: 'ab X:\\b', at: 7 }, 'a cursor past the end means the end');
  });
  await t('pasted text counts as paths only when every line is an absolute path', async () => {
    const P = require('../src/ui/paths');
    assert.deepEqual(P.parse('C:\\work\\a.txt'), ['C:\\work\\a.txt']);
    assert.deepEqual(P.parse('"C:\\My Files\\b.pdf"\r\n\\\\server\\share\\c.md\n'), ['C:\\My Files\\b.pdf', '\\\\server\\share\\c.md']);
    assert.deepEqual(P.parse('D:/repo/x.js'), ['D:/repo/x.js']);
    for (const no of ['fix the bug', 'C:\\a.txt and more words?', 'https://example.com/a', 'a.txt', 'C:\\a.txt\nnot a path', '', '   ', 'C:\\' + 'x'.repeat(2000), 'C:\\a\u0000b'])
      assert.equal(P.parse(no), null, JSON.stringify(no.slice(0, 40)));
  });
  // A stand-in for an AudioContext: records what a sound schedules so it can be checked without speakers.
  const fakeAudio = () => {
    const log = { osc: [], peaks: [], ends: [] };
    const param = (onSet) => ({ value: 0, setValueAtTime(v) { onSet(v); }, linearRampToValueAtTime(v) { onSet(v); }, exponentialRampToValueAtTime(v, at) { onSet(v); log.ends.push(at); } });
    const node = (x) => ({ connect(d) { return d; }, ...x });
    const ctx = { currentTime: 0, destination: node({}),
      createGain() { const g = node({}); g.gain = param((v) => log.peaks.push(v)); return g; },
      createOscillator() { const o = node({ type: '', frequency: { value: 0 }, start(at) { o.at = at; }, stop(at) { o.end = at; } }); log.osc.push(o); return o; } };
    return { ctx, log };
  };
  await t('sounds: six short events, each under a second, none louder than full', async () => {
    const SND = require('../src/ui/sounds');
    assert.deepEqual(SND.EVENTS, ['start', 'permission', 'question', 'done', 'error', 'phone']);
    for (const name of SND.EVENTS) {
      const len = SND.length(name);
      assert.ok(len > 0.1 && len < 1, name + ' lasts ' + len);
      const { ctx, log } = fakeAudio();
      assert.equal(SND.schedule(ctx, ctx.destination, name, 100, 0), len);
      assert.ok(log.osc.length >= 1, name + ' plays something');
      for (const o of log.osc) { assert.ok(o.frequency.value >= 100 && o.frequency.value <= 5000, name + ' stays in a gentle range'); assert.ok(o.end <= len + 1e-9, name + ' stops in time'); }
      assert.ok(log.peaks.every((p) => p >= 0 && p <= 1), name + ' note levels stay within full');
    }
    assert.equal(SND.length('nope'), 0);
    const { ctx } = fakeAudio(); assert.equal(SND.schedule(ctx, ctx.destination, 'nope', 50, 0), 0, 'an unknown sound plays nothing');
  });
  await t('sounds: volume 0 to 100 maps to a quiet, rising level; bad values fall back to the default', async () => {
    const SND = require('../src/ui/sounds');
    assert.equal(SND.level(0), 0);
    assert.ok(SND.level(100) <= 0.25, 'full volume is still modest');
    assert.ok(SND.level(20) < SND.level(40) && SND.level(40) < SND.level(70) && SND.level(70) < SND.level(100));
    assert.equal(SND.level(250), SND.level(100)); assert.equal(SND.level(-5), 0);
    assert.equal(SND.level('loud'), SND.level(SND.DEFAULT_VOLUME));
    assert.ok(SND.DEFAULT_VOLUME <= 50, 'quiet by default');
  });
  await t('sounds: which change of an agent plays which sound', async () => {
    const { eventFor } = require('../src/ui/sounds');
    assert.equal(eventFor('working', 'permission'), 'permission');
    assert.equal(eventFor('working', 'question'), 'question');
    assert.equal(eventFor('working', 'done'), 'done');
    assert.equal(eventFor('working', 'error'), 'error');
    assert.equal(eventFor('done', 'working'), 'start', 'a new task on an agent that had finished');
    assert.equal(eventFor(undefined, 'working'), 'start', 'a new agent appears');
    assert.equal(eventFor('permission', 'working'), null, 'answering a request is not a new task');
    assert.equal(eventFor('question', 'working'), null);
    assert.equal(eventFor('done', 'done'), null);
    assert.equal(eventFor('done', 'idle'), null);
  });
  await t('sounds: the phone sound plays once for each new arrival, never for what was already there or for demo data', async () => {
    const { phoneArrived } = require('../src/ui/sounds');
    assert.equal(phoneArrived(1000, { at: 2000, url: 'https://a.b', source: 'telegram' }), true);
    assert.equal(phoneArrived(2000, { at: 2000, url: 'https://a.b', source: 'telegram' }), false, 'the same arrival twice');
    assert.equal(phoneArrived(null, { at: 2000, source: 'relay' }), true, 'the first item since the page opened');
    assert.equal(phoneArrived(2000, null), false, 'the inbox was cleared');
    assert.equal(phoneArrived(1000, { at: 2000, source: 'demo' }), false);
    assert.equal(phoneArrived(1000, { source: 'relay' }), false, 'no time, no sound');
  });
  await t('sounds: settings merge over the defaults; the start sound is off until chosen', async () => {
    const { config, DEFAULT_VOLUME } = require('../src/ui/sounds');
    const d = config({});
    assert.equal(d.volume, DEFAULT_VOLUME);
    assert.deepEqual(d.events, { start: false, permission: true, question: true, done: true, error: true, phone: true });
    const c = config({ soundVolume: 75, soundEvents: { start: true, done: false, bogus: true } });
    assert.equal(c.volume, 75); assert.equal(c.events.start, true); assert.equal(c.events.done, false); assert.equal('bogus' in c.events, false);
    assert.equal(config({ soundVolume: 'x' }).volume, DEFAULT_VOLUME); assert.equal(config({ soundVolume: 300 }).volume, 100);
    assert.equal(config({ soundEvents: { done: 'yes' } }).events.done, true, 'only a real false turns a sound off');
  });
  await t('server: sound volume and each sound are saved in the settings', async () => {
    const { start } = require('../src/server');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-srv-')); const file = (n) => path.join(dir, n);
    const srv = start({ port: 47933, historyFile: file('h.json'), inboxFile: file('i.json'), remoteFile: file('r.json'), prefsFile: file('p.json') });
    try {
      await srv.ready;
      assert.equal(srv.state().sounds.volume, 40);
      assert.equal((await srv.act({ type: 'sound-volume', volume: 65 })).ok, true);
      assert.equal((await srv.act({ type: 'sound-volume', volume: 'max' })).ok, false);
      assert.equal((await srv.act({ type: 'sound-event', id: 'start', on: true })).ok, true);
      assert.equal((await srv.act({ type: 'sound-event', id: 'boom', on: true })).ok, false);
      assert.equal(srv.state().sounds.volume, 65); assert.equal(srv.state().sounds.events.start, true);
      const saved = JSON.parse(fs.readFileSync(file('p.json'), 'utf8'));
      assert.equal(saved.soundVolume, 65); assert.equal(saved.soundEvents.start, true);
    } finally { srv.close(); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  // Other agents. Payloads below are copied from each tool's documentation (see docs/agents.md); none was run here.
  const feed = async (h, ad, agent, data) => { let out = null; for (const e of ad.toHub(agent, data)) { const r = await h.ingest(e); if (r) out = r; } return ad.reply(agent, data, out); };
  await t('codex: its hooks drive the same engine, the session is marked as Codex and kept apart from Claude Code', async () => {
    const { createAdapter } = require('../src/agents'); const ad = createAdapter(); const h = createHub();
    const base = { session_id: 's1', transcript_path: null, cwd: 'C:\\work\\shop', model: 'gpt-5' };
    await h.ingest(ev('UserPromptSubmit', { prompt: 'claude task' }));
    assert.equal(await feed(h, ad, 'codex', { ...base, hook_event_name: 'UserPromptSubmit', turn_id: 't1', prompt: 'Fix the cart' }), null);
    await feed(h, ad, 'codex', { ...base, hook_event_name: 'PreToolUse', turn_id: 't1', tool_name: 'Bash', tool_use_id: 'u1', tool_input: { command: 'npm test' } });
    let cx = h.snapshot().find((s) => s.agent === 'codex');
    assert.equal(h.snapshot().length, 2, 'Codex s1 and Claude Code s1 are two sessions');
    assert.equal(h.snapshot().find((s) => s.agent === 'claude').title, 'claude task');
    assert.equal(cx.title, 'Fix the cart'); assert.equal(cx.status, 'working'); assert.equal(cx.terminal.command, 'npm test'); assert.equal(cx.canJump, false);
    await feed(h, ad, 'codex', { ...base, hook_event_name: 'PostToolUse', turn_id: 't1', tool_name: 'Bash', tool_use_id: 'u1', tool_input: { command: 'npm test' }, tool_response: 'ok' });
    await feed(h, ad, 'codex', { ...base, hook_event_name: 'Stop', turn_id: 't1', stop_hook_active: false, last_assistant_message: 'Fixed.' });
    cx = h.snapshot().find((s) => s.agent === 'codex');
    assert.equal(cx.status, 'done'); assert.equal(cx.lastMessage, 'Fixed.'); assert.equal(cx.steps[0].state, 'done');
    await feed(h, ad, 'codex', { ...base, hook_event_name: 'SessionEnd' });
    assert.equal(h.snapshot().some((s) => s.agent === 'codex'), false);
  });
  await t('codex: a permission is answered from ربعي in the shape Codex documents; "answer in the app" leaves it to Codex', async () => {
    const { createAdapter } = require('../src/agents'); const ad = createAdapter(); const h = createHub();
    const req = { session_id: 's9', cwd: 'C:\\w', hook_event_name: 'PermissionRequest', turn_id: 't', tool_name: 'Bash', tool_input: { command: 'rm -rf build', description: 'clean' } };
    let p = feed(h, ad, 'codex', req); await tick();
    let s = h.snapshot()[0]; assert.equal(s.status, 'permission'); assert.equal(s.permission.always, undefined, 'Codex offers no "always" rule');
    h.action({ type: 'permission', id: s.id, reqId: s.permission.reqId, decision: 'allow' });
    assert.deepEqual(await p, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });
    p = feed(h, ad, 'codex', req); await tick(); s = h.snapshot()[0];
    h.action({ type: 'permission', id: s.id, reqId: s.permission.reqId, decision: 'deny' });
    const d = (await p).hookSpecificOutput.decision; assert.equal(d.behavior, 'deny'); assert.ok(d.message);
    p = feed(h, ad, 'codex', req); await tick(); s = h.snapshot()[0];
    h.action({ type: 'permission', id: s.id, reqId: s.permission.reqId, decision: 'app' });
    assert.equal(await p, null, 'no decision: Codex shows its own prompt');
    assert.equal(ad.reply('codex', req, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow', updatedPermissions: [{}] } } }).hookSpecificOutput.decision.updatedPermissions, undefined, 'a field Codex rejects is never sent');
  });
  await t('gemini: prompt, tool steps, a permission it cannot hand over, and the final text; ربعي never blocks it', async () => {
    const { createAdapter } = require('../src/agents'); const ad = createAdapter(); const h = createHub();
    const base = { session_id: 'g1', transcript_path: '/t', cwd: 'C:\\work\\site', timestamp: '2026-12-14T10:00:00Z' };
    const replies = [];
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'SessionStart', source: 'startup' }));
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'BeforeAgent', prompt: 'Add a footer' }));
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'BeforeTool', tool_name: 'run_shell_command', tool_input: { command: 'npm run build' } }));
    let s = h.snapshot()[0];
    assert.equal(s.agent, 'gemini'); assert.equal(s.title, 'Add a footer'); assert.equal(s.terminal.command, 'npm run build'); assert.equal(s.steps[0].state, 'running');
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'Notification', notification_type: 'ToolPermission', message: 'Allow shell?', details: {} }));
    s = h.snapshot()[0]; assert.equal(s.status, 'permission'); assert.equal(s.permission, null, 'no Allow/Deny buttons: Gemini cannot take an answer');
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'AfterTool', tool_name: 'run_shell_command', tool_input: { command: 'npm run build' }, tool_response: { llmContent: 'built', returnDisplay: 'built' } }));
    s = h.snapshot()[0]; assert.equal(s.status, 'working'); assert.equal(s.steps[0].state, 'done');
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'BeforeTool', tool_name: 'replace', tool_input: { file_path: 'C:\\work\\site\\footer.html', old_string: 'a', new_string: 'b' } }));
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'AfterTool', tool_name: 'replace', tool_input: { file_path: 'C:\\work\\site\\footer.html', old_string: 'a', new_string: 'b' }, tool_response: { llmContent: '', error: 'no match' } }));
    s = h.snapshot()[0]; assert.equal(s.steps[1].state, 'failed'); assert.equal(s.steps[1].text, 'Edit footer.html');
    replies.push(await feed(h, ad, 'gemini', { ...base, hook_event_name: 'AfterAgent', prompt: 'Add a footer', prompt_response: 'Footer added.', stop_hook_active: false }));
    s = h.snapshot()[0]; assert.equal(s.status, 'done'); assert.equal(s.lastMessage, 'Footer added.');
    for (const r of replies) assert.deepEqual(r, {}, 'always an empty answer: no decision, no retry');
  });
  await t('cursor: finished steps, a new message starts a new turn, stop gives done or error; ربعي never blocks it', async () => {
    const { createAdapter } = require('../src/agents'); const ad = createAdapter(); const h = createHub();
    const base = { conversation_id: 'c1', generation_id: 'gen1', model: 'm', hook_event_name: '', cursor_version: '2', workspace_roots: ['C:\\work\\app'], user_email: null, transcript_path: null };
    const go = (x) => feed(h, ad, 'cursor', { ...base, ...x });
    assert.deepEqual(await go({ hook_event_name: 'sessionStart', session_id: 'c1', is_background_agent: false, composer_mode: 'agent' }), {});
    assert.deepEqual(await go({ hook_event_name: 'postToolUse', tool_name: 'Shell', tool_input: { command: 'npm test' }, tool_output: '{"exitCode":0,"stdout":"All tests passed"}', tool_use_id: 'a1', cwd: 'C:\\work\\app', duration: 5 }), {});
    let s = h.snapshot()[0];
    assert.equal(s.agent, 'cursor'); assert.equal(s.project, 'app'); assert.equal(s.steps.length, 1); assert.equal(s.steps[0].state, 'done'); assert.equal(s.terminal.command, 'npm test'); assert.equal(s.terminal.running, false);
    await go({ hook_event_name: 'postToolUseFailure', tool_name: 'Shell', tool_input: { command: 'npm run lint' }, tool_use_id: 'a2', cwd: 'C:\\work\\app', error_message: 'Command timed out after 30s', failure_type: 'timeout', duration: 5, is_interrupt: false });
    s = h.snapshot()[0]; assert.equal(s.steps[1].state, 'failed');
    await go({ hook_event_name: 'afterAgentResponse', text: 'Tests pass; lint timed out.' });
    await go({ hook_event_name: 'stop', status: 'completed', loop_count: 0 });
    s = h.snapshot()[0]; assert.equal(s.status, 'done'); assert.equal(s.lastMessage, 'Tests pass; lint timed out.');
    await go({ generation_id: 'gen2', hook_event_name: 'postToolUse', tool_name: 'Read', tool_input: {}, tool_use_id: 'b1', cwd: 'C:\\work\\app' });
    s = h.snapshot()[0]; assert.equal(s.status, 'working'); assert.equal(s.steps.length, 1, 'the next message starts a fresh turn'); assert.equal(s.lastMessage, '');
    await go({ generation_id: 'gen2', hook_event_name: 'stop', status: 'error', loop_count: 0 });
    assert.equal(h.snapshot()[0].status, 'error');
    await go({ hook_event_name: 'sessionEnd', session_id: 'c1', reason: 'completed', duration_ms: 1 });
    assert.equal(h.snapshot().length, 0);
  });
  await t('other agents: unknown events and agents are ignored; sessions with no process are dropped after hours of silence, never while waiting', async () => {
    const { createAdapter, AGENTS } = require('../src/agents'); const ad = createAdapter();
    assert.deepEqual(Object.keys(AGENTS), ['codex', 'gemini', 'cursor']);
    assert.equal(AGENTS.codex.approvals, true); assert.equal(AGENTS.gemini.approvals, false); assert.equal(AGENTS.cursor.approvals, false);
    assert.deepEqual(ad.toHub('codex', { session_id: 'x', hook_event_name: 'PreModelRequest' }), []);
    assert.deepEqual(ad.toHub('nope', { session_id: 'x', hook_event_name: 'Stop' }), []);
    assert.deepEqual(ad.toHub('cursor', { hook_event_name: 'stop' }), [], 'no conversation id, nothing to show');
    let clock = 0; const h = createHub({ now: () => clock, isAlive: () => true });
    await feed(h, ad, 'gemini', { session_id: 'g', cwd: 'C:\\w', hook_event_name: 'BeforeAgent', prompt: 'p' });
    const p = feed(h, ad, 'codex', { session_id: 'k', cwd: 'C:\\w', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'x' } }); await tick();
    clock = 5 * 3600e3; h.reap(); assert.equal(h.snapshot().length, 2, 'five quiet hours: still shown');
    clock = 13 * 3600e3; h.reap();
    assert.deepEqual(h.snapshot().map((s) => s.agent), ['codex'], 'the one waiting for an answer stays');
    h.abandon('codex:k'); await p;
  });
  await t('other agents: connect writes only our own hook entries in each tool\'s format, keeps a backup, and disconnect restores the file', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-agents-'));
    const files = { codex: path.join(dir, 'codex', 'hooks.json'), gemini: path.join(dir, 'gemini', 'settings.json'), cursor: path.join(dir, 'cursor', 'hooks.json') };
    const mine = {
      codex: { description: 'mine', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'python3 notes.py', timeout: 3 }] }] } },
      gemini: { theme: 'Dracula', hooks: { BeforeTool: [{ matcher: 'write_file', hooks: [{ name: 'lint', type: 'command', command: 'lint.sh', timeout: 5000 }] }] } },
      cursor: { version: 1, hooks: { afterFileEdit: [{ command: '.cursor/hooks/format.sh' }] } },
    };
    for (const a of Object.keys(files)) { fs.mkdirSync(path.dirname(files[a]), { recursive: true }); fs.writeFileSync(files[a], JSON.stringify(mine[a])); }
    for (const a of Object.keys(files)) {
      assert.equal(install.agentStatus(a, 47821, files[a]).connected, false, a);
      assert.equal(install.agentConnect(a, 47821, files[a]).connected, true, a);
      assert.equal(install.agentConnect(a, 47821, files[a]).connected, true, a + ': twice does not duplicate');
      assert.equal(install.agentStatus(a, 47999, files[a]).connected, false, a + ': another port is not ours');
    }
    const cx = JSON.parse(fs.readFileSync(files.codex, 'utf8'));
    assert.equal(cx.description, 'mine'); assert.equal(cx.hooks.Stop.length, 2);
    const perm = cx.hooks.PermissionRequest[0].hooks[0];
    assert.equal(perm.type, 'command'); assert.ok(perm.timeout >= 600, 'time to answer'); assert.match(perm.command, /curl(\.exe)? .*127\.0\.0\.1:47821\/hook\?app=rabei&agent=codex/);
    assert.deepEqual(Object.keys(cx.hooks).sort(), ['PermissionRequest', 'PostToolUse', 'PreToolUse', 'SessionEnd', 'SessionStart', 'Stop', 'UserPromptSubmit']);
    const gm = JSON.parse(fs.readFileSync(files.gemini, 'utf8'));
    assert.equal(gm.theme, 'Dracula'); assert.equal(gm.hooks.BeforeTool.length, 2);
    assert.ok(gm.hooks.BeforeTool[1].hooks[0].timeout >= 1000, 'Gemini timeouts are in milliseconds'); assert.match(gm.hooks.AfterAgent[0].hooks[0].command, /agent=gemini/);
    assert.deepEqual(Object.keys(gm.hooks).sort(), ['AfterAgent', 'AfterTool', 'BeforeAgent', 'BeforeTool', 'Notification', 'SessionEnd', 'SessionStart']);
    const cu = JSON.parse(fs.readFileSync(files.cursor, 'utf8'));
    assert.equal(cu.version, 1); assert.equal(cu.hooks.afterFileEdit.length, 1); assert.match(cu.hooks.stop[0].command, /agent=cursor/);
    assert.deepEqual(Object.keys(cu.hooks).sort(), ['afterAgentResponse', 'afterFileEdit', 'postToolUse', 'postToolUseFailure', 'sessionEnd', 'sessionStart', 'stop']);
    assert.equal(cu.hooks.beforeShellExecution, undefined, 'never a hook that can hold or block a command');
    for (const a of Object.keys(files)) {
      assert.equal(install.agentDisconnect(a, 47821, files[a]).connected, false, a);
      assert.deepEqual(JSON.parse(fs.readFileSync(files[a], 'utf8')), mine[a], a + ': back to exactly what it was');
      assert.deepEqual(JSON.parse(fs.readFileSync(files[a] + '.before-rabei.bak', 'utf8')), mine[a], a + ': backup');
    }
    // A missing file is created; a broken one is reported and never overwritten; an unknown Cursor format is refused.
    const fresh = path.join(dir, 'new', 'hooks.json');
    assert.equal(install.agentConnect('cursor', 47821, fresh).connected, true); assert.equal(JSON.parse(fs.readFileSync(fresh, 'utf8')).version, 1);
    fs.writeFileSync(files.gemini, '{ broken'); assert.ok(install.agentStatus('gemini', 47821, files.gemini).error);
    assert.throws(() => install.agentConnect('gemini', 47821, files.gemini)); assert.equal(fs.readFileSync(files.gemini, 'utf8'), '{ broken');
    fs.writeFileSync(files.cursor, JSON.stringify({ version: 2, hooks: {} })); assert.throws(() => install.agentConnect('cursor', 47821, files.cursor));
    assert.throws(() => install.agentConnect('nope', 47821, fresh));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('server: /hook?agent=codex waits for an answer from ربعي; connecting an agent is a separate action on its own file', async () => {
    const { start } = require('../src/server');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-srv-')); const file = (n) => path.join(dir, n);
    const agentFiles = { codex: file('codex-hooks.json'), gemini: file('gemini-settings.json'), cursor: file('cursor-hooks.json') };
    const srv = start({ port: 47934, historyFile: file('h.json'), inboxFile: file('i.json'), remoteFile: file('r.json'), prefsFile: file('p.json'), agentFiles });
    const post = (q, body) => fetch('http://127.0.0.1:47934/hook' + q, { method: 'POST', headers: { 'x-rabei': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    try {
      await srv.ready;
      assert.deepEqual(Object.keys(srv.state().agents), ['codex', 'gemini', 'cursor']);
      assert.equal(srv.state().agents.codex.connected, false); assert.equal(fs.existsSync(agentFiles.codex), false, 'nothing is connected by default');
      const r = post('?app=rabei&agent=codex', { session_id: 'k1', cwd: 'C:\\w', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm publish' } });
      let s; for (let i = 0; i < 50 && !(s = srv.state().sessions.find((x) => x.permission)); i++) await new Promise((ok) => setTimeout(ok, 20));
      assert.equal(s.agent, 'codex');
      await srv.act({ type: 'permission', id: s.id, reqId: s.permission.reqId, decision: 'allow' });
      assert.equal(await (await r).text(), '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}}', 'exactly the documented allow');
      // Codex reads "exit 0 with no output" as success: every answer without a decision has an empty body, not "null".
      const ask = async (decision) => {
        const p = post('?agent=codex', { session_id: 'k1', cwd: 'C:\\w', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm publish' } });
        let w; for (let i = 0; i < 50 && !(w = srv.state().sessions.find((x) => x.permission)); i++) await new Promise((ok) => setTimeout(ok, 20));
        await srv.act({ type: 'permission', id: w.id, reqId: w.permission.reqId, decision }); return (await p).text();
      };
      assert.equal(await ask('deny'), '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"deny","message":"Denied from the Rabei widget"}}}', 'exactly the documented deny');
      assert.equal(await ask('app'), '', 'no decision: empty body, Codex asks in its own window');
      for (const e of [{ hook_event_name: 'UserPromptSubmit', prompt: 'p' }, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 'u', tool_input: { command: 'ls' } }, { hook_event_name: 'Stop', last_assistant_message: 'ok' }, { hook_event_name: 'SessionEnd' }]) {
        const res = await post('?agent=codex', { session_id: 'k2', cwd: 'C:\\w', ...e });
        assert.equal(res.status, 200); assert.equal(await res.text(), '', e.hook_event_name + ' gets an empty body');
      }
      const g = await post('?agent=gemini', { session_id: 'g1', cwd: 'C:\\w', hook_event_name: 'BeforeAgent', prompt: 'hi' });
      assert.deepEqual(await g.json(), {});
      assert.equal((await post('?agent=other', { session_id: 'z', hook_event_name: 'Stop' })).status, 400);
      assert.equal((await srv.act({ type: 'agent-connect', name: 'gemini', on: true })).ok, true);
      assert.equal(srv.state().agents.gemini.connected, true); assert.match(fs.readFileSync(agentFiles.gemini, 'utf8'), /agent=gemini/);
      assert.equal(fs.existsSync(agentFiles.codex), false, 'only the chosen agent is touched');
      assert.equal((await srv.act({ type: 'agent-connect', name: 'gemini', on: false })).ok, true);
      assert.equal(srv.state().agents.gemini.connected, false);
      assert.equal((await srv.act({ type: 'agent-connect', name: 'nope', on: true })).ok, false);
    } finally { srv.close(); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await t('file edits: line counts come from the patch the tool reported', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Edit', tool_use_id: 'e1', tool_input: { file_path: 'C:\\work\\shop\\cart.js', old_string: 'x', new_string: 'y' },
      tool_response: { structuredPatch: [{ lines: [' a', '-b', '+c', '+d', ' e'] }] } }));
    const s = h.snapshot()[0];
    assert.deepEqual(s.edits, [{ file: 'cart.js', add: 2, del: 1, n: 1 }]);
    assert.deepEqual(s.lastEdit, { file: 'cart.js', add: 2, del: 1 });
  });
  await t('file edits: without a patch, counts come from the old and new text; same file adds up; failures count nothing', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Edit', tool_use_id: 'e1', tool_input: { file_path: 'a.js', old_string: 'one\ntwo\nthree', new_string: 'one\nTWO\n2b\nthree' } }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Write', tool_use_id: 'e2', tool_input: { file_path: 'b.md', content: 'l1\nl2\nl3\n' } }));
    await h.ingest(ev('PostToolUse', { tool_name: 'MultiEdit', tool_use_id: 'e3', tool_input: { file_path: 'a.js', edits: [{ old_string: 'q', new_string: 'q\nr' }, { old_string: 'z\ny', new_string: '' }] } }));
    await h.ingest(ev('PostToolUseFailure', { tool_name: 'Edit', tool_use_id: 'e4', tool_input: { file_path: 'c.js', old_string: 'a', new_string: 'b' }, error: 'no match' }));
    const s = h.snapshot()[0];
    assert.deepEqual(s.edits, [{ file: 'a.js', add: 3, del: 3, n: 2 }, { file: 'b.md', add: 3, del: 0, n: 1 }]);
    assert.deepEqual(s.lastEdit, { file: 'a.js', add: 1, del: 2 });
  });
  await t('file edits: reset on the next prompt, totals land in history', async () => {
    const got = []; const h = createHub({ onHistory: (e) => got.push(e) });
    await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Write', tool_use_id: 'w', tool_input: { file_path: 'n.txt', content: 'a\nb' } }));
    await h.ingest(ev('Stop', { last_assistant_message: 'ok' }));
    assert.equal(got[0].added, 2); assert.equal(got[0].removed, 0);
    await h.ingest(ev('UserPromptSubmit', { prompt: 'again' }));
    assert.deepEqual(h.snapshot()[0].edits, []); assert.equal(h.snapshot()[0].lastEdit, null);
  });
  await t('always allow: offered only when Claude Code suggests an allow rule, and kept to this session', async () => {
    const h = createHub();
    const sug = [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }, { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'localSettings' }];
    let p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'npm test' }, permission_suggestions: sug })); await tick();
    let s = h.snapshot()[0]; assert.equal(s.permission.always, 'Bash(npm test)');
    assert.equal(h.action({ type: 'permission', id: 's1', reqId: s.permission.reqId, decision: 'always' }).ok, true);
    assert.deepEqual((await p).hookSpecificOutput.decision, { behavior: 'allow', updatedPermissions: [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }], behavior: 'allow', destination: 'session' }] });
    // No suggestion, or only a mode change: no Always button, and asking for it is a plain allow.
    p = h.ingest(ev('PermissionRequest', { tool_name: 'Bash', tool_input: { command: 'ls' }, permission_suggestions: [sug[0]] })); await tick();
    s = h.snapshot()[0]; assert.equal(s.permission.always, undefined);
    h.action({ type: 'permission', id: 's1', reqId: s.permission.reqId, decision: 'always' });
    assert.deepEqual((await p).hookSpecificOutput.decision, { behavior: 'allow' });
  });
  await t('launch: the prompt never reaches a command line, the folder must exist, resume ids are checked', async () => {
    const { launchSpec } = require('../src/platform');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-launch-'));
    const evil = 'fix it"; & calc.exe `whoami` $(x)';
    const a = launchSpec({ cwd: dir, prompt: evil }, 'win32');
    assert.equal(a.ok, true); assert.equal(a.options.cwd, dir); assert.equal(a.options.env.RABEI_PROMPT, evil);
    assert.ok(!JSON.stringify([a.file, a.args]).includes('calc'), 'the prompt is passed through the environment only');
    assert.ok(!a.script.includes('--resume')); assert.ok(/^[\w "./=+-]+$/.test(a.args.join(' ')), 'the command line is plain fixed text');
    const b = launchSpec({ cwd: dir, prompt: 'next', resume: '0f1e2d3c-aaaa-bbbb-cccc-1234567890ab' }, 'win32');
    assert.ok(b.script.includes('--resume $env:RABEI_SESSION')); assert.equal(b.options.env.RABEI_SESSION, '0f1e2d3c-aaaa-bbbb-cccc-1234567890ab');
    assert.equal(launchSpec({ cwd: dir, prompt: 'x', resume: 'abc; calc' }, 'win32').ok, false);
    assert.equal(launchSpec({ cwd: path.join(dir, 'missing'), prompt: 'x' }, 'win32').ok, false);
    assert.equal(launchSpec({ cwd: dir, prompt: '   ' }, 'win32').ok, false);
    assert.equal(launchSpec({ cwd: dir, prompt: 'x' }, 'linux').ok, false, 'only Windows for now');
  });
  await t('history keeps the folder, so a finished task can be continued there', async () => {
    const got = []; const h = createHub({ onHistory: (e) => got.push(e) });
    await h.ingest(ev('UserPromptSubmit', { prompt: 'p' })); await h.ingest(ev('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'ls' }, tool_response: {}, tool_use_id: 'u1' })); await h.ingest(ev('Stop', { last_assistant_message: 'done' }));
    assert.equal(got[0].cwd, 'C:\\work\\shop');
  });

  await t('diff: the changed lines of each file are kept for the diff view, from the patch or from the edit itself', async () => {
    const h = createHub(); await h.ingest(ev('UserPromptSubmit', { prompt: 'p' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: 'C:\\work\\shop\\cart.js', old_string: 'a', new_string: 'b' }, tool_response: { structuredPatch: [{ oldStart: 4, newStart: 4, lines: [' keep', '-const a = 1;', '+const a = 2;'] }] }, tool_use_id: 'u1' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Edit', tool_input: { file_path: 'C:\\work\\shop\\cart.js', old_string: 'x\ny', new_string: 'x\nz' }, tool_response: {}, tool_use_id: 'u2' }));
    await h.ingest(ev('PostToolUse', { tool_name: 'Write', tool_input: { file_path: 'C:\\work\\shop\\new.md', content: 'one\ntwo' }, tool_response: {}, tool_use_id: 'u3' }));
    assert.deepEqual(h.diff('s1', 'cart.js'), ['@@ 4', ' keep', '-const a = 1;', '+const a = 2;', '@@', '-y', '+z']);
    assert.deepEqual(h.diff('s1', 'new.md'), ['@@', '+one', '+two']);
    assert.equal(h.diff('s1', 'nope.js'), null); assert.equal(h.diff('zz', 'cart.js'), null);
    assert.equal(JSON.stringify(h.snapshot()).includes('const a = 2'), false, 'diff text is fetched on demand, not pushed with every update');
    const big = Array.from({ length: 2000 }, (_, k) => 'line ' + k).join('\n');
    await h.ingest(ev('PostToolUse', { tool_name: 'Write', tool_input: { file_path: 'C:\\work\\shop\\big.txt', content: big }, tool_response: {}, tool_use_id: 'u4' }));
    assert.ok(h.diff('s1', 'big.txt').length <= 402, 'long diffs are cut');
  });
  await t('plan usage: read from the status line data, and a window that has reset is not shown as used', async () => {
    const { createUsage } = require('../src/usage');
    let clock = 1000_000; const u = createUsage({ now: () => clock });
    assert.equal(u.view(), null);
    const line = u.ingest({ model: { display_name: 'Opus' }, context_window: { used_percentage: 12.4 }, rate_limits: { five_hour: { used_percentage: 23.5, resets_at: 2000 }, seven_day: { used_percentage: 41.2, resets_at: 9000 } } });
    assert.equal(line, 'Opus · 12% context');
    assert.deepEqual(u.view(), { five: { pct: 24, resetsAt: 2000_000 }, week: { pct: 41, resetsAt: 9000_000 }, at: 1000_000 });
    u.ingest({ model: { display_name: 'Opus' } }); // an update without limits keeps what was known
    assert.equal(u.view().week.pct, 41);
    clock = 2500_000; assert.equal(u.view().five, null); assert.equal(u.view().week.pct, 41);
    assert.equal(createUsage().ingest({}), 'ربعي');
    assert.equal(createUsage().ingest({ rate_limits: { five_hour: { used_percentage: 'x' } } }), 'ربعي');
  });
  await t('plan usage: switching it on adds our status line only when there is none, and off removes only ours', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-')); const f = path.join(dir, 'settings.json');
    fs.writeFileSync(f, JSON.stringify({ theme: 'dark' }));
    assert.equal(install.usageStatus(47821, f).on, false);
    assert.equal(install.usageSet(true, 47821, f).on, true);
    const cmd = JSON.parse(fs.readFileSync(f, 'utf8')).statusLine.command;
    assert.ok(cmd.includes('http://127.0.0.1:47821/status?app=rabei') && cmd.includes('x-rabei: 1'));
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).theme, 'dark');
    assert.equal(install.usageSet(false, 47821, f).on, false);
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).statusLine, undefined);
    fs.writeFileSync(f, JSON.stringify({ statusLine: { type: 'command', command: 'my-own-line.sh' } }));
    const r = install.usageSet(true, 47821, f);
    assert.equal(r.on, false); assert.ok(r.error);
    install.usageSet(false, 47821, f);
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).statusLine.command, 'my-own-line.sh', 'someone else\'s status line is never touched');
  });

  console.log(`\n${n} tests passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
