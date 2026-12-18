'use strict';
// LEGACY: the names this app used before it was called ربعي. This file and test/rename.js are the only places
// they may appear, and none of them is ever shown to the user. They exist so a computer set up by an older
// version keeps working:
//   - its data folder is moved to the new one on first start (src/datadir.js);
//   - hook entries, the status line and other agents' commands carrying the old mark are still recognised as
//     ours, so Connect replaces them and Disconnect removes them, while status counts only the new mark
//     (src/install.js);
//   - the server still accepts the old request header, so a Claude Code session opened before the hooks were
//     rewritten keeps reporting (src/server.js);
//   - the old port variable is still read when the new one is not set.
module.exports = Object.freeze({
  DIR: '.agent-huddle',
  APP: 'agent-huddle', // as in /hook?app=agent-huddle and /status?app=agent-huddle
  HEADER: 'x-huddle',
  PORT_ENV: 'AGENT_HUDDLE_PORT',
});
