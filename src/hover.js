'use strict';
// The widget's window is a tall transparent strip that lets the mouse through, so the windows under it
// stay usable. The page turns the mouse back on when a mousemove reaches the panel, but a file dragged
// from another app sends no mousemove: Windows skips windows that let the mouse through, so the drop
// never lands. This poll turns the mouse on whenever the cursor is over the panel's rectangle, which
// the page reports (in window coordinates, the same units as the cursor).

const MAX = 20000; // no real panel is larger than this, in either direction

// A rectangle from the page, or null when it is not one.
function cleanRect(r) {
  if (!r || typeof r !== 'object') return null;
  const v = [r.x, r.y, r.width, r.height];
  if (!v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX)) return null;
  if (r.width <= 0 || r.height <= 0) return null;
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}

// Is the cursor (screen point) over the rectangle (relative to the window's content at win)?
function inside(pt, win, rect) {
  if (!pt || !win || !rect) return false;
  const x = pt.x - win.x; const y = pt.y - win.y;
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

// Checks every `every` ms; calls set(on) only when the answer changes. busy() true (the header being
// dragged) leaves things as they are. seen(on) records a change made elsewhere (by the page itself).
function hoverPoll({ cursor, bounds, rect, set, busy = () => false, every = 80 }) {
  let last = null;
  const tick = () => {
    try {
      if (busy()) return;
      const on = inside(cursor(), bounds(), rect());
      if (on !== last) { last = on; set(on); }
    } catch { /* the window or the screen went away: try again on the next tick */ }
  };
  const timer = setInterval(tick, every);
  if (timer.unref) timer.unref();
  return { tick, seen: (on) => { last = !!on; }, stop: () => clearInterval(timer) };
}

module.exports = { cleanRect, inside, hoverPoll };
