'use strict';
// Plan usage (the 5-hour and 7-day limits), read from the data Claude Code hands to a status line command.
// Nothing is estimated: if Claude Code does not report a window, it is not shown.
function createUsage({ now = () => Date.now() } = {}) {
  let data = null;
  const win = (w) => {
    if (!w || typeof w.used_percentage !== 'number' || !Number.isFinite(w.used_percentage)) return null;
    const r = Number(w.resets_at);
    return { pct: Math.max(0, Math.round(w.used_percentage)), resetsAt: Number.isFinite(r) && r > 0 ? r * 1000 : null };
  };
  return {
    // Takes one status line payload; returns the short line shown in the terminal.
    ingest(body) {
      body = body && typeof body === 'object' ? body : {};
      const rl = body.rate_limits && typeof body.rate_limits === 'object' ? body.rate_limits : null;
      const five = rl && win(rl.five_hour); const week = rl && win(rl.seven_day);
      if (five || week) data = { five: five || (data && data.five) || null, week: week || (data && data.week) || null, at: now() };
      const model = body.model && typeof body.model.display_name === 'string' ? body.model.display_name.slice(0, 40) : '';
      const ctx = body.context_window && typeof body.context_window.used_percentage === 'number' ? Math.round(body.context_window.used_percentage) + '% context' : '';
      return [model, ctx].filter(Boolean).join(' · ') || 'ربعي';
    },
    view() {
      if (!data) return null;
      const live = (w) => (w && (!w.resetsAt || w.resetsAt > now()) ? w : null); // a window that has reset is unknown until reported again
      return { five: live(data.five), week: live(data.week), at: data.at };
    },
  };
}
module.exports = { createUsage };
