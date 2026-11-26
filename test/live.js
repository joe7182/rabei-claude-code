// Live check against real Claude Code sessions: runs the server, logs every state change,
// and (with --auto) clicks Allow / picks the first option the way a user would in the widget.
const { start } = require('../src/server');
const auto = process.argv.includes('--auto');
const s = start({ logFile: process.env.AGENT_HUDDLE_LOG });
let last = '';
s.ready.then(() => console.log('ready ' + s.port));
s.onChange((st) => {
  for (const x of st.sessions) {
    const line = `[${x.title}] ${x.status} | ${x.activity} | prog=${x.progress ? x.progress.done + '/' + x.progress.total + ' ' + x.progress.label : '-'} | steps=${x.steps.map((t) => t.text + ':' + t.state).join('; ')} | term=${x.terminal ? JSON.stringify(x.terminal.output).slice(0, 80) : '-'} | jump=${x.canJump}`;
    if (line !== last) { console.log(line); last = line; }
    if (auto && x.permission) { console.log('  -> PERMISSION', JSON.stringify(x.permission)); setTimeout(() => s.act({ type: 'permission', id: x.id, reqId: x.permission.reqId, decision: 'allow' }).then((r) => console.log('  -> allow', JSON.stringify(r))), 800); }
    if (auto && x.question) { console.log('  -> QUESTION', JSON.stringify(x.question)); const a = {}; x.question.questions.forEach((q) => { a[q.question] = [q.options[1].label]; }); setTimeout(() => s.act({ type: 'answer', id: x.id, reqId: x.question.reqId, answers: a }).then((r) => console.log('  -> answer', JSON.stringify(r))), 800); }
  }
  if (!st.sessions.length && last !== 'none') { console.log('(no sessions)'); last = 'none'; }
});
