'use strict';
// Demo mode: plays staged hook events through the exact same engine as real sessions,
// so you can film or try the widget without any agent running. Turn it on from the tray menu.

function runDemo(hub) {
  const timers = [];
  let stopped = false;
  const at = (ms, fn) => timers.push(setTimeout(() => { if (!stopped) fn(); }, ms));
  let n = 0;
  const send = (sid, name, extra = {}) => hub.ingest({ session_id: 'demo-' + sid, hook_event_name: name, cwd: '/demo/' + sid, _demo: true, ...extra });
  const pre = (sid, tool, input) => { const id = 'd' + ++n; send(sid, 'PreToolUse', { tool_name: tool, tool_input: input, tool_use_id: id }); return id; };
  const post = (sid, tool, input, id, response = {}) => send(sid, 'PostToolUse', { tool_name: tool, tool_input: input, tool_use_id: id, tool_response: response });
  const tool = (sid, t0, dur, name, input, response) => { let id; at(t0, () => { id = pre(sid, name, input); }); at(t0 + dur, () => post(sid, name, input, id, response)); };
  const plan = (sid, items, doneCount) => {
    items.forEach((subject, i) => post(sid, 'TaskCreate', { subject, activeForm: subject }, 'p' + ++n, { task: { id: String(i + 1), subject } }));
    for (let i = 0; i < doneCount; i++) post(sid, 'TaskUpdate', { taskId: String(i + 1), status: 'completed' }, 'p' + ++n);
    post(sid, 'TaskUpdate', { taskId: String(doneCount + 1), status: 'in_progress' }, 'p' + ++n);
  };
  const next = (sid, k) => { post(sid, 'TaskUpdate', { taskId: String(k), status: 'completed' }, 'p' + ++n); post(sid, 'TaskUpdate', { taskId: String(k + 1), status: 'in_progress' }, 'p' + ++n); };

  // four agents arrive one after another
  at(300, () => { send('polish', 'UserPromptSubmit', { prompt: 'Polish the video', session_title: 'Polish · Watch Videos' }); plan('polish', ['Transcript', 'Style sheet', 'Hook render', 'Problem render', 'Team render', 'Captions', 'CapCut'], 2); });
  at(900, () => { send('breakdown', 'UserPromptSubmit', { prompt: 'Break down the reel', session_title: 'Breakdown reel' }); plan('breakdown', ['Download', 'Watching', 'Hooks', 'Structure', 'Report'], 1); });
  at(1500, () => { send('scout', 'UserPromptSubmit', { prompt: 'Find ideas', session_title: 'Idea Scout' }); plan('scout', ['Collect', 'Clean', 'Tag', 'Scoring', 'Rank', 'Report'], 3); });
  at(2100, () => { send('cheat', 'UserPromptSubmit', { prompt: 'Write the cheat sheet', session_title: 'Cheat sheet · Tokens' }); plan('cheat', ['Outline', 'Research', 'Drafting', 'Design', 'Export'], 2); });

  // polish: a visible run of steps with terminal output
  tool('polish', 2600, 1400, 'Read', { file_path: 'final-cut-transcript.md' });
  tool('polish', 4200, 1600, 'Write', { file_path: 'style-sheet.md', content: Array.from({ length: 42 }, (_, i) => 'rule ' + i).join('\n') });
  tool('polish', 6000, 5200, 'Bash', { command: 'npx hyperframes render . -o 01-hook.mp4', description: 'Render 01-hook.mp4' }, { stdout: 'rendering frame 139/139 ✓\nwrote 01-hook.mp4 (4.6s)' });
  at(11300, () => next('polish', 3));
  tool('polish', 11500, 5200, 'Bash', { command: 'npx hyperframes render . -o 02-problem.mp4', description: 'Render 02-problem.mp4' }, { stdout: 'rendering frame 212/212 ✓\nwrote 02-problem.mp4 (7.0s)' });
  at(16800, () => next('polish', 4));
  tool('polish', 17000, 9000, 'Bash', { command: 'npx hyperframes render . -o 03-team.mp4', description: 'Render 03-team.mp4' }, { stdout: 'rendering frame 139/139 ✓\nwrote 03-team.mp4 (4.6s)' });

  // breakdown: reads, then asks a question
  tool('breakdown', 2800, 3000, 'Read', { file_path: 'transcript.txt' });
  tool('breakdown', 6200, 3200, 'Grep', { pattern: 'hook' });
  at(13500, () => {
    const input = { questions: [{ header: 'Hook', question: 'Which hook should I use?', multiSelect: false, options: [{ label: 'The pain one' }, { label: 'The number one' }, { label: 'The question one' }] }] };
    const id = 'd' + ++n;
    send('breakdown', 'PreToolUse', { tool_name: 'AskUserQuestion', tool_input: input, tool_use_id: id }).then((out) => {
      if (stopped) return;
      const a = out && out.hookSpecificOutput.updatedInput.answers;
      post('breakdown', 'AskUserQuestion', input, id);
      if (a) at(0, () => { const s = hub.get('demo-breakdown'); if (s) { s.activity = 'Using “' + Object.values(a)[0] + '”'; } next('breakdown', 2); });
      tool('breakdown', 1500, 4000, 'Write', { file_path: 'breakdown.md', content: Array.from({ length: 68 }, (_, i) => 'line ' + i).join('\n') });
    });
  });

  // scout: works, then needs permission
  tool('scout', 3000, 2600, 'WebSearch', { query: 'claude code reels' });
  tool('scout', 4200, 1200, 'Edit', { file_path: 'score.py', old_string: 'top = 50\nweights = None', new_string: 'top = 140\nweights = load()\nprint(top)' });
  at(5800, () => pre('scout', 'Bash', { command: 'python score.py --top 140', description: 'Scoring 140 videos' }));
  at(8500, () => {
    const input = { command: 'npx hyperframes render . -o out.mp4', description: 'Render preview' };
    send('scout', 'PermissionRequest', { tool_name: 'Bash', tool_input: input }).then((out) => {
      if (stopped || !out) return;
      if (out.hookSpecificOutput.decision.behavior === 'allow') tool('scout', 900, 4200, 'Bash', input, { stdout: 'wrote out.mp4' });
    });
  });

  // cheat sheet: finishes
  tool('cheat', 3200, 2800, 'WebFetch', { url: 'https://docs.claude.com/tokens' });
  tool('cheat', 6400, 6000, 'Write', { file_path: 'cheat-sheet.md', content: Array.from({ length: 120 }, (_, i) => 'tip ' + i).join('\n') });
  at(13000, () => next('cheat', 3));
  tool('cheat', 13200, 7000, 'Edit', { file_path: 'cheat-sheet.html', old_string: 'h1\nold intro\nold table\nfooter', new_string: 'h1\nnew intro\ntoken table\nexamples\ncosts\nfooter' });
  at(21000, () => { next('cheat', 4); post('cheat', 'TaskUpdate', { taskId: '5', status: 'completed' }, 'p' + ++n); send('cheat', 'Stop', { last_assistant_message: 'The cheat sheet is ready in cheat-sheet.html.' }); });

  return () => { stopped = true; timers.forEach(clearTimeout); };
}

module.exports = { runDemo };
