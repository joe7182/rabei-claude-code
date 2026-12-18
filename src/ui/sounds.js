// ربعي's sounds: short notes made with WebAudio, no audio files. Each is under a second and quiet by default.
// Works in the widget page (window.RabeiSounds) and in Node for tests and the server's settings (module.exports).
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.RabeiSounds = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const EVENTS = ['start', 'permission', 'question', 'done', 'error', 'phone'];
  const DEFAULT_VOLUME = 40;
  const MAX_GAIN = 0.22; // the loudest the volume setting goes
  const TAIL = 0.05;     // oscillators stop a little after their note has faded
  // Each note: [frequency Hz, starts at s, lasts s, level 0..1]. `bell` adds a soft octave above each note.
  const DEFS = {
    start: { wave: 'sine', notes: [[784, 0, 0.11, 0.45], [1175, 0.06, 0.16, 0.35]] },             // a light tick: work begins
    permission: { wave: 'triangle', bell: 0.25, notes: [[622, 0, 0.2, 1], [932, 0.15, 0.38, 0.9]] }, // two notes up: you are needed
    question: { wave: 'sine', bell: 0.2, notes: [[554, 0, 0.16, 0.8], [698, 0.11, 0.16, 0.8], [932, 0.22, 0.36, 0.9]] }, // rising, like a question
    done: { wave: 'sine', bell: 0.3, notes: [[523, 0, 0.45, 0.7], [784, 0.08, 0.45, 0.7], [1047, 0.16, 0.62, 0.6]] },   // an open fifth settling
    error: { wave: 'triangle', notes: [[392, 0, 0.22, 0.9], [294, 0.16, 0.44, 0.9]] },              // two notes down
    phone: { wave: 'sine', bell: 0.3, notes: [[1047, 0, 0.08, 0.6], [1047, 0.11, 0.22, 0.7]] },      // a quick double tap: something arrived
  };

  const vol = (v, fallback = DEFAULT_VOLUME) => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : fallback;
  };
  // A curve, so the low end of the slider stays usable and 40 is quiet.
  const level = (v) => MAX_GAIN * Math.pow(vol(v) / 100, 1.6);
  const length = (name) => {
    const d = DEFS[name]; if (!d) return 0;
    return Math.round((Math.max(...d.notes.map(([, at, dur]) => at + dur)) + TAIL) * 1000) / 1000;
  };

  // Builds the sound into any audio context (live or offline) from time t0; returns how long it lasts.
  function schedule(ctx, dest, name, volume, t0) {
    const d = DEFS[name]; if (!d) return 0;
    const len = length(name);
    const master = ctx.createGain(); master.gain.value = level(volume); master.connect(dest);
    const voice = (f, at, dur, peak, wave) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = wave; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(peak, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(master);
      o.start(t0 + at); o.stop(Math.min(t0 + at + dur + TAIL, t0 + len));
    };
    for (const [f, at, dur, lv] of d.notes) {
      voice(f, at, dur, lv, d.wave);
      if (d.bell) voice(f * 2, at, dur * 0.6, lv * d.bell, 'sine');
    }
    return len;
  }

  // Which sound a change of an agent's state plays, if any.
  function eventFor(was, now) {
    if (was === now) return null;
    if (now === 'permission' || now === 'question' || now === 'done' || now === 'error') return now;
    // a new task: a new agent, or one that had finished. Not when it carries on after you answered it.
    if (now === 'working' && (was === undefined || was === 'done' || was === 'error' || was === 'idle')) return 'start';
    return null;
  }

  // The phone inbox's latest arrival changed since the last look (and is not demo data).
  function phoneArrived(prevAt, last) {
    return !!last && typeof last.at === 'number' && last.at !== prevAt && last.source !== 'demo';
  }

  // Saved settings over the defaults. The start sound is off at first: it plays every time you give a task.
  function config(saved) {
    const s = saved || {}; const ev = s.soundEvents && typeof s.soundEvents === 'object' ? s.soundEvents : {};
    const events = {};
    for (const e of EVENTS) events[e] = e === 'start' ? ev[e] === true : ev[e] !== false;
    return { volume: vol(s.soundVolume), events };
  }

  return { EVENTS, DEFAULT_VOLUME, level, length, schedule, eventFor, phoneArrived, config, volume: vol };
});
