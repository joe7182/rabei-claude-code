'use strict';
// Weekly recap: this week against last week, counted only from the finished tasks in history.
// Weeks run in local time from `weekStart` (0 = Sunday … 6 = Saturday). Demo entries never count.

const DAY = 24 * 3600 * 1000;
const dayStart = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const addDays = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

function week(list, from) {
  const to = addDays(from, 7);
  const days = [0, 0, 0, 0, 0, 0, 0];
  const projects = new Map();
  const w = { from, to, tasks: 0, stopped: 0, steps: 0, files: 0, added: 0, removed: 0, permissions: 0 };
  for (const e of list) {
    if (!e || e.demo || !(e.endedAt >= from && e.endedAt < to)) continue;
    w.steps += num(e.steps); w.files += num(e.fileCount); w.added += num(e.added); w.removed += num(e.removed); w.permissions += num(e.permissions);
    if (e.outcome !== 'done') { w.stopped++; continue; }
    w.tasks++;
    for (let i = 0; i < 7; i++) if (e.endedAt < addDays(from, i + 1)) { days[i]++; break; }
    const name = e.project || '';
    if (name) { const p = projects.get(name) || { name, tasks: 0, steps: 0 }; p.tasks++; p.steps += num(e.steps); projects.set(name, p); }
  }
  const top = Math.max(...days);
  w.busiest = top ? { day: addDays(from, days.indexOf(top)), tasks: top } : null;
  const best = [...projects.values()].sort((a, b) => b.tasks - a.tasks || b.steps - a.steps || a.name.localeCompare(b.name))[0];
  w.topProject = best ? { name: best.name, tasks: best.tasks } : null;
  w.days = days;
  return w;
}

function weeklyRecap(list, { now = Date.now(), weekStart = 1, keepDays = 30 } = {}) {
  const today = dayStart(now);
  const ws = Number.isInteger(weekStart) && weekStart >= 0 && weekStart <= 6 ? weekStart : 1; // anything else: Monday
  const from = addDays(today, -((new Date(today).getDay() - ws + 7) % 7));
  const last = addDays(from, -7);
  const items = Array.isArray(list) ? list : [];
  return { weekStart: ws, thisWeek: week(items, from), lastWeek: week(items, last), partial: now - keepDays * DAY > last };
}

module.exports = { weeklyRecap };
