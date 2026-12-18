'use strict';
// Reads a post sent from the phone, on this computer, so an agent gets its content and not only its link.
// Off until the user turns it on. For one inbox item it writes ~/.rabei/reads/<item id>/:
//   read.md (what was read, and plainly what was not), meta.json, transcript.txt, frames/frame-NN.jpg.
// Steps: post details (yt-dlp) → video (yt-dlp, capped) → sound and frames (ffmpeg) → transcript (whisper).
// A carousel or picture post: its details, then its images (yt-dlp writes them as thumbnails; no login needed).
// Each step is optional and reported; the video and sound are deleted at the end. The tools are not bundled:
// they are found on PATH. Programs are started with an argument array (never a shell), the link comes last
// after "--", and no cookies, browser profile or login are ever used. One read at a time.
const fs = require('fs');
const os = require('os');
const { dataDir } = require('./datadir');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const LIMITS = {
  maxSeconds: 600, // longer videos are not downloaded
  maxBytes: 200 * 1024 * 1024,
  frames: 6, width: 720,
  totalMs: 20 * 60 * 1000,
  stepMs: { meta: 60000, slides: 90000, detect: 120000, download: 180000, audio: 120000, frames: 120000, transcript: 15 * 60 * 1000 },
};
const YT = ['--ignore-config', '--no-cookies', '--no-cache-dir', '--socket-timeout', '20'];
const UTF8 = { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }; // yt-dlp and whisper are Python: keep Arabic text intact
// Run with the Python that has the whisper package. "detect" reports how likely Arabic and English are (and how likely
// there is no speech) on the first 30 seconds; "transcribe" writes the segments in the language ربعي chose.
const WHISPER_PY = [
  'import argparse, json',
  'p = argparse.ArgumentParser()',
  "for a in ('--mode', '--audio', '--model', '--model_dir', '--language', '--out'): p.add_argument(a)",
  'a = p.parse_args()',
  'import whisper',
  'from whisper.tokenizer import LANGUAGES',
  'm = whisper.load_model(a.model, download_root=a.model_dir)',
  "if a.mode == 'detect':",
  '    mel = whisper.log_mel_spectrogram(whisper.pad_or_trim(whisper.load_audio(a.audio)), n_mels=m.dims.n_mels).to(m.device)',
  '    _, probs = m.detect_language(mel)',
  '    top = max(probs, key=probs.get)',
  "    best = 'ar' if probs.get('ar', 0) >= probs.get('en', 0) else 'en'",
  '    r = whisper.decode(m, mel, whisper.DecodingOptions(language=best, without_timestamps=True, fp16=False))',
  "    out = {'ar': probs.get('ar', 0.0), 'en': probs.get('en', 0.0), 'top': top, 'topName': LANGUAGES.get(top, top), 'topP': probs[top], 'noSpeech': r.no_speech_prob, 'logprob': r.avg_logprob}",
  'else:',
  '    r = m.transcribe(a.audio, language=a.language, fp16=False, verbose=None)',
  "    out = {'language': r.get('language'), 'segments': [{'start': s['start'], 'end': s['end'], 'text': s['text'], 'no_speech_prob': s.get('no_speech_prob'), 'avg_logprob': s.get('avg_logprob')} for s in r['segments']]}",
  "json.dump(out, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False)",
].join('\n') + '\n';
const MIN_LANG = 0.2;   // below this for both Arabic and English, the speech is in another language
const MAX_NO_SPEECH = 0.6;
const MIN_TRIAL_LOGPROB = -1.5; // the trial decode of a tone or music scores far lower than speech (-5.9 against -0.16 in a test)
const MODELS = ['small', 'large-v3-turbo', 'turbo', 'medium', 'base', 'large-v3', 'large-v2', 'large', 'tiny']; // multilingual, "small" first
// A format is video when its codec says so, or when the codec is unknown and the file type is a video one.
const isVideo = (e) => !!e && Array.isArray(e.formats) && e.formats.some((f) => f && (f.vcodec ? f.vcodec !== 'none' : f.vcodec === null || f.vcodec === undefined ? /^(mp4|webm|mov|mkv|m4v)$/i.test(String(f.ext || '')) : false));
const okId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
const DAY = 24 * 3600 * 1000;

function checkUrl(u) {
  try { const x = new URL(String(u || '').trim()); return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : null; } catch { return null; }
}

// Starts one program and collects its output. No shell; on time-out the program and its children are stopped.
function realRun(cmd, args, { timeoutMs = 60000, env = {}, signal } = {}) {
  return new Promise((resolve) => {
    let out = []; let outLen = 0; let err = ''; let timedOut = false; let done = false;
    let p;
    try { p = spawn(cmd, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } }); } catch (e) { resolve({ code: null, stdout: '', stderr: '', error: e.message }); return; }
    const stop = () => {
      if (done || !p.pid) return;
      if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* already gone */ } } else { try { p.kill('SIGKILL'); } catch { /* gone */ } }
    };
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    const onAbort = () => stop();
    if (signal) { if (signal.aborted) stop(); else signal.addEventListener('abort', onAbort, { once: true }); }
    p.stdout.on('data', (d) => { if (outLen < 64 * 1024 * 1024) { out.push(d); outLen += d.length; } });
    p.stderr.on('data', (d) => { err = (err + d.toString('utf8')).slice(-64 * 1024); });
    const finish = (code, error) => {
      if (done) return; done = true; clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort);
      resolve({ code: timedOut ? null : code, stdout: Buffer.concat(out).toString('utf8'), stderr: err, timedOut, ...(error ? { error } : {}) });
    };
    p.on('error', (e) => finish(null, e.message));
    p.on('close', (code) => finish(code));
  });
}

// Where a program lives on PATH. On Windows only real programs (.exe/.com): those start without a shell.
function which(name, env = process.env) {
  const exts = process.platform === 'win32' ? ['.exe', '.com'] : [''];
  for (const dir of String(env.PATH || env.Path || '').split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) { const p = path.join(dir.replace(/^"|"$/g, ''), name + ext); try { if (fs.statSync(p).isFile()) return p; } catch { /* not here */ } }
  }
  return null;
}
// whisper is the Python that can import the whisper package: next to the whisper program first, then python on PATH.
function findTools() {
  let whisper = null;
  const w = which('whisper');
  const near = w && process.platform === 'win32' ? path.join(path.dirname(path.dirname(w)), 'python.exe') : null;
  for (const py of [near, which('python'), which('python3')]) {
    if (!py || !fs.existsSync(py)) continue;
    try { execFileSync(py, ['-c', 'import whisper'], { windowsHide: true, stdio: 'ignore', timeout: 30000 }); whisper = { cmd: py, pre: [] }; break; } catch { /* not this one */ }
  }
  return { ytdlp: which('yt-dlp'), ffmpeg: which('ffmpeg'), whisper };
}
const defaultModelDir = () => path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'whisper');
// A model that is already on this computer, "small" first; only when none is there does whisper download "small".
function pickModel(dir) {
  let files = []; try { files = fs.readdirSync(dir); } catch { /* no cache yet */ }
  const name = MODELS.find((m) => files.includes(m + '.pt'));
  return name ? { name, cached: true } : { name: 'small', cached: false };
}

const two = (n) => String(n).padStart(2, '0');
const clock = (s) => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return (h ? h + ':' + two(m) : String(m)) + ':' + two(s % 60); };
const stamp = (s) => { s = Math.max(0, Math.floor(Number(s) || 0)); return two(Math.floor(s / 60)) + ':' + two(s % 60); };
const count = (v) => (Number.isFinite(v) ? Number(v).toLocaleString('en-US') : null);
const errLine = (stderr) => {
  const lines = String(stderr || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const e = [...lines].reverse().find((l) => /^ERROR:/.test(l)) || lines[lines.length - 1] || 'no details';
  const msg = e.replace(/^ERROR:\s*/, '').replace(/\s*(Check if this post|If it is not|Use --cookies|See\s+https?:).*$/, '').slice(0, 300); // ربعي never uses cookies, so that advice is dropped
  return /empty media response|login required|rate-limit|HTTP Error 429|Too Many Requests/i.test(msg) ? 'Instagram refused without a login or is limiting requests (' + msg + ')' : msg;
};

function createReader({ dir = path.join(dataDir(), 'reads'), modelDir = defaultModelDir(), run = realRun, findTools: find = findTools, now = () => Date.now(), limits = {}, onChange = () => {}, language = () => 'auto' } = {}) {
  const L = { ...LIMITS, ...limits, stepMs: { ...LIMITS.stepMs, ...(limits.stepMs || {}) } };
  const views = new Map();
  const queue = [];
  let current = null;
  let found = null;
  const tools = () => found || (found = find());
  const folderOf = (id) => path.join(dir, id);
  const rm = (p) => { try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* best effort */ } };

  const viewOf = (m) => ({
    status: m.status, step: null, reason: m.reason || '', kind: m.kind || null, at: m.endedAt || m.startedAt || null,
    author: m.author || '', handle: m.handle || '', caption: String(m.caption || '').slice(0, 280), transcript: m.transcriptHead || '',
    path: path.join(folderOf(m.id), 'read.md'), images: (m.images || []).length,
  });
  // Reads already on disk come back after a restart. A read cut off by a crash says so.
  try {
    for (const id of fs.readdirSync(dir)) {
      if (!okId(id)) continue;
      try {
        const m = JSON.parse(fs.readFileSync(path.join(folderOf(id), 'meta.json'), 'utf8'));
        if (m.id !== id) continue;
        if (!['read', 'partial', 'caption', 'failed'].includes(m.status)) { m.status = 'failed'; m.reason = 'Stopped before it finished'; }
        views.set(id, viewOf(m));
      } catch { /* not a read */ }
    }
  } catch { /* nothing read yet */ }

  function readMd(m) {
    const label = { read: 'Read in full', partial: 'Read in part — what is missing is listed under "Not read"', caption: 'Caption only', failed: 'Could not read' }[m.status];
    const L1 = ['# ربعي read this post', '', '- Link: ' + m.url];
    if (m.author || m.handle) L1.push('- Author: ' + [m.author, m.handle ? '(@' + m.handle + ')' : ''].filter(Boolean).join(' '));
    if (m.posted) L1.push('- Posted: ' + m.posted);
    const c = [['Likes', m.likes], ['Comments', m.comments], ['Views', m.views]].filter(([, v]) => count(v)).map(([k, v]) => k + ': ' + count(v));
    if (c.length) L1.push('- ' + c.join(' · '));
    if (m.duration) L1.push('- Length: ' + clock(m.duration));
    L1.push('- Result: **' + label + '**' + (m.reason && m.status !== 'partial' ? ' — ' + m.reason : ''));
    const d = new Date(m.endedAt || now());
    L1.push('- Read on this computer on ' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ', from the public page, without logging in.');
    L1.push('- Folder: ' + folderOf(m.id));
    if (m.caption) L1.push('', '## Caption', '', m.caption);
    if (m.images && m.images.length) {
      L1.push('', '## Images', '', m.images.length + ' image' + (m.images.length > 1 ? 's' : '') + ' from the post, as Instagram serves them, in the slides folder next to this file:');
      for (const x of m.images) L1.push('- ' + x);
    }
    if (m.transcriptLines) {
      L1.push('', '## Transcript', '', 'Made on this computer by Whisper (model "' + m.model + '")' + (m.language ? ', language: ' + ({ ar: 'Arabic', en: 'English' }[m.language] || m.language) + (m.languageChosenBy === 'setting' ? ' (chosen in the settings)' : ' (the likelier of Arabic and English)') : '') + '. Transcripts are made for Arabic and English only. Machine transcripts contain mistakes, more so for dialects, names and slang. Times are minutes:seconds from the start.');
      if (m.speech && !m.speech.reliable) L1.push('**Unreliable:** little clear speech was found; these words may be wrong or made up.');
      if (m.modelDownloaded) L1.push('Whisper downloaded the "' + m.model + '" model for this read, because no model was on this computer yet.');
      L1.push('');
      L1.push(...(m.transcriptLines.length ? m.transcriptLines : ['(No speech was found.)']));
    }
    if (m.frames && m.frames.length) {
      L1.push('', '## Frames', '', m.frames.length + (m.evenFrames ? ' frames taken at even intervals' : ' frames, one frame per second from the start (the length of the video was not known)') + ', at most ' + L.width + ' pixels wide, in the frames folder next to this file:');
      for (const f of m.frames) L1.push('- ' + f.file + ' (about ' + clock(f.at) + ')');
    }
    if (m.notRead.length) { L1.push('', '## Not read', ''); for (const x of m.notRead) L1.push('- ' + x); }
    L1.push('', 'This read is for studying the post, not for reposting it.' + (m.downloaded ? ' The video and its sound were deleted after the frames and transcript were made.' : ''));
    return L1.join('\n') + '\n';
  }

  async function readOne(job) {
    const { id, url } = job;
    const folder = folderOf(id); const work = path.join(folder, 'work');
    fs.mkdirSync(work, { recursive: true });
    const m = { id, url, startedAt: now(), status: 'failed', reason: '', kind: null, notRead: [], steps: {} };
    const T = tools();
    const deadline = Date.now() + L.totalMs;
    const step = (s) => { if (!job.removed) { views.set(id, { ...(views.get(id) || {}), status: 'reading', step: s }); onChange(); } };
    const exec = async (name, cmd, args, ms = L.stepMs[name]) => {
      const left = deadline - Date.now();
      if (left <= 0 || job.removed) return { code: null, stdout: '', stderr: '', timedOut: left <= 0, step: name, limitMs: ms };
      const t0 = Date.now();
      const limitMs = Math.min(ms, left);
      const r = await run(cmd, args, { timeoutMs: limitMs, env: UTF8, signal: job.ctl.signal });
      m.steps[name] = { ok: r.code === 0 && !r.timedOut, ms: Date.now() - t0 };
      return { ...r, step: name, limitMs };
    };
    const why = (r, what) => (r.timedOut ? what + ' took longer than ' + clock((r.limitMs || L.stepMs[r.step || 'meta']) / 1000) + ' and was stopped' : r.error ? what + ' failed: ' + r.error : what + ' failed: ' + errLine(r.stderr));
    const captionOnly = (reason) => { m.status = 'caption'; m.reason = reason; };
    try {
      if (!T.ytdlp) { m.reason = 'yt-dlp is not available on this computer: install it with "pip install yt-dlp"'; return; }
      step('meta');
      const r1 = await exec('meta', T.ytdlp, [...YT, '--ignore-no-formats-error', '--skip-download', '--dump-single-json', '--', url]);
      let info = null; try { info = JSON.parse(r1.stdout); } catch { /* nothing printed */ } // over picture slides yt-dlp may exit with an error and still print the post
      if (!info || typeof info !== 'object') { m.reason = r1.timedOut ? why(r1, 'Reading the post') : r1.code !== 0 ? 'Could not read the post: ' + (r1.error || errLine(r1.stderr)) : 'Could not read the post: yt-dlp returned something unreadable'; return; }
      Object.assign(m, {
        author: info.uploader || info.channel || '', handle: info.channel || info.uploader_id || '', caption: String(info.description || '').trim(),
        likes: info.like_count, comments: info.comment_count, views: info.view_count, duration: Number(info.duration) || null,
        posted: /^\d{8}$/.test(String(info.upload_date || '')) ? String(info.upload_date).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') : null,
      });
      const entries = Array.isArray(info.entries) ? info.entries : null;
      const hasVideo = isVideo(info);
      if (info._type === 'playlist' || entries || !hasVideo) { // a carousel or a picture: keep the caption and the images
        const n = entries ? entries.length : 1; const vids = entries ? entries.filter(isVideo).length : 0;
        m.kind = entries || info._type === 'playlist' ? 'carousel' : 'image';
        const what = m.kind === 'carousel' ? 'A post of ' + n + ' images' : 'A picture post';
        step('slides');
        const slidesDir = path.join(folder, 'slides'); fs.mkdirSync(slidesDir, { recursive: true });
        const rs = await exec('slides', T.ytdlp, [...YT, '--ignore-no-formats-error', '--skip-download', '--write-thumbnail', ...(T.ffmpeg ? ['--convert-thumbnails', 'jpg'] : []), '--no-progress', '-o', path.join(slidesDir, 'slide-%(playlist_index|1)s.%(ext)s'), '--', url]);
        const imgs = fs.readdirSync(slidesDir).filter((x) => /^slide-\d+\.(jpe?g|png|webp)$/i.test(x)).sort((a, b) => parseInt(a.slice(6), 10) - parseInt(b.slice(6), 10));
        m.images = imgs.map((x) => 'slides/' + x);
        if (!imgs.length) { rm(slidesDir); return captionOnly(what + ': only its caption is read; the images could not be fetched: ' + (rs.timedOut ? why(rs, 'Fetching the images') : rs.error || errLine(rs.stderr))); }
        if (imgs.length < n) m.notRead.push('Images: only ' + imgs.length + ' of the ' + n + ' images could be fetched.');
        if (vids) m.notRead.push(vids + ' video slide' + (vids > 1 ? 's' : '') + ': not transcribed; only ' + (vids > 1 ? 'their cover images are' : 'its cover image is') + ' saved.');
        m.status = m.notRead.length ? 'partial' : 'read'; m.reason = m.notRead.join('\n');
        return;
      }
      m.kind = 'video';
      if (m.duration && m.duration > L.maxSeconds) return captionOnly('The video is ' + clock(m.duration) + ' long; ربعي reads videos up to ' + Math.round(L.maxSeconds / 60) + ' minutes');
      if (!T.ffmpeg) return captionOnly('ffmpeg is not available on this computer, so the video was not downloaded: install it with "winget install Gyan.FFmpeg"');

      step('download');
      const r2 = await exec('download', T.ytdlp, [...YT, '--no-playlist', '--no-part', '--no-mtime', '--no-progress', '--max-filesize', String(L.maxBytes), '--match-filters', 'duration<=?' + L.maxSeconds,
        '-f', 'bv*[height<=720]+ba/b[height<=720]/bv*+ba/b', '-o', path.join(work, 'video.%(ext)s'), '--', url]);
      const vid = (fs.readdirSync(work).find((f) => /^video\.(mp4|mkv|webm|mov|m4v)$/i.test(f)));
      if (r2.code !== 0 || !vid) { return captionOnly(r2.timedOut ? why(r2, 'Downloading the video') : r2.code === 0 ? 'The video was skipped: it is longer than ' + Math.round(L.maxSeconds / 60) + ' minutes or larger than ' + Math.round(L.maxBytes / 1048576) + ' MB' : 'The video could not be downloaded: ' + (r2.error || errLine(r2.stderr))); }
      const video = path.join(work, vid);
      if (fs.statSync(video).size > L.maxBytes) return captionOnly('The video is larger than ' + Math.round(L.maxBytes / 1048576) + ' MB');
      m.downloaded = true;
      if (!m.duration) { // the post did not say how long it is: ask the file, so frames can be spread over all of it
        const rp = await exec('audio', T.ffmpeg, ['-nostdin', '-hide_banner', '-i', video]);
        const d = /Duration:\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(rp.stderr || '');
        if (d) m.duration = Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]);
        if (m.duration && m.duration > L.maxSeconds) return captionOnly('The video is ' + clock(m.duration) + ' long; ربعي reads videos up to ' + Math.round(L.maxSeconds / 60) + ' minutes');
      }

      step('frames');
      const wav = path.join(work, 'audio.wav');
      const ra = await exec('audio', T.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-vn', '-ac', '1', '-ar', '16000', wav]);
      const hasSound = ra.code === 0 && fs.existsSync(wav);
      if (!hasSound) { m.notRead.push(/does not contain any stream|matches no streams|no audio/i.test(ra.stderr || '') ? 'Transcript: the video has no sound.' : 'Sound: ' + why(ra, 'Taking the sound')); }
      const framesDir = path.join(folder, 'frames'); fs.mkdirSync(framesDir, { recursive: true });
      const N = L.frames;
      const rate = m.duration ? N + '/' + m.duration : '1';
      const rf = await exec('frames', T.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-vf', 'fps=' + rate + ",scale='min(" + L.width + ",iw)':-2", '-frames:v', String(N), '-q:v', '4', path.join(framesDir, 'frame-%02d.jpg')]);
      const frames = fs.readdirSync(framesDir).filter((f) => /^frame-\d\d\.jpg$/.test(f)).sort();
      m.evenFrames = !!m.duration;
      m.frames = frames.map((f, i) => ({ file: 'frames/' + f, at: m.duration ? (i * m.duration) / N : i }));
      if (rf.code !== 0 || !frames.length) { m.notRead.push('Frames: ' + why(rf, 'Taking frames')); if (!frames.length) rm(framesDir); }

      if (hasSound) {
        if (!T.whisper) m.notRead.push('Transcript: whisper is not available on this computer: install it with "pip install openai-whisper"');
        else {
          step('transcript');
          const model = pickModel(modelDir);
          const py = path.join(work, 'rabei_whisper.py'); fs.writeFileSync(py, WHISPER_PY);
          const base = [...T.whisper.pre, py, '--audio', wav, '--model', model.name, '--model_dir', modelDir];
          const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
          // Arabic and English only: a chosen language is used as is; Auto asks Whisper which of the two it hears.
          const chosen = ['ar', 'en'].includes(language()) ? language() : null;
          let lang = chosen; let skip = null;
          if (!chosen) {
            const rd = await exec('detect', T.whisper.cmd, [...base, '--mode', 'detect', '--out', path.join(work, 'detect.json')]);
            const dj = rd.code === 0 ? readJson(path.join(work, 'detect.json')) : null;
            if (!dj) skip = 'Transcript: ' + why(rd, 'Checking the language');
            else {
              m.detected = dj; lang = (dj.ar || 0) >= (dj.en || 0) ? 'ar' : 'en';
              const name = String(dj.topName || dj.top || 'another language').replace(/^\w/, (c) => c.toUpperCase());
              if (dj.noSpeech > MAX_NO_SPEECH || (Number.isFinite(dj.logprob) && dj.logprob < MIN_TRIAL_LOGPROB)) skip = 'Caption and frames only: almost no speech was found (the video may be music)';
              else if (Math.max(dj.ar || 0, dj.en || 0) < MIN_LANG) skip = 'Caption and frames only: no Arabic or English speech found (Whisper heard mostly ' + name + ')';
            }
          }
          let rw = null; let tj = null;
          if (!skip) {
            rw = await exec('transcript', T.whisper.cmd, [...base, '--mode', 'transcribe', '--language', lang, '--out', path.join(work, 'transcript.json')],
              Math.min(L.stepMs.transcript, Math.max(120000, Math.round((m.duration || 120) * 4000)))); // 4x the video, at least 2 minutes: hard audio cannot hold the queue for long
            tj = rw.code === 0 ? readJson(path.join(work, 'transcript.json')) : null;
          }
          if (skip) m.notRead.push(skip);
          else if (!tj) { m.notRead.push('Transcript: ' + why(rw, 'Transcribing')); }
          else {
            const segs = Array.isArray(tj.segments) ? tj.segments : [];
            m.transcriptLines = segs.map((s) => '[' + stamp(s.start) + '] ' + String(s.text || '').trim()).filter((l) => !/\]\s*$/.test(l));
            m.transcriptHead = segs.slice(0, 3).map((s) => String(s.text || '').trim()).join(' ').slice(0, 300);
            m.language = tj.language || lang; m.languageChosenBy = chosen ? 'setting' : 'check'; m.model = model.name; m.modelDownloaded = !model.cached;
            // Whisper invents words over music and noise. Its own figures say when that is likely.
            const avg = (k) => { const v = segs.map((x) => Number(x[k])).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
            const chars = segs.reduce((nn, x) => nn + String(x.text || '').trim().length, 0);
            const noSpeech = avg('no_speech_prob'); const logprob = avg('avg_logprob'); const perSecond = m.duration ? chars / m.duration : null;
            const reliable = !segs.length || !((noSpeech !== null && noSpeech > 0.6) || (logprob !== null && logprob < -1) || (perSecond !== null && m.duration > 15 && perSecond < 1.5));
            m.speech = { reliable, noSpeech, logprob, charsPerSecond: perSecond };
            if (!reliable) m.notRead.push('Transcript: unreliable — little clear speech was found (the video may be mostly music or noise), so the words below may be wrong or made up.');
            fs.writeFileSync(path.join(folder, 'transcript.txt'), m.transcriptLines.join('\n') + '\n');
          }
        }
      }
      m.status = m.notRead.length ? 'partial' : 'read';
      m.reason = m.notRead.join('\n'); // one line per part that could not be read
    } catch (e) {
      m.status = m.status === 'failed' ? 'failed' : m.status; m.reason = m.reason || 'Stopped by an error: ' + e.message;
    } finally {
      rm(work);
      m.endedAt = now();
      if (job.ctl.signal.aborted && !job.removed) { m.status = 'failed'; m.reason = 'Stopped before it finished'; } // ربعي was closed mid-read: not the post's fault
      if (!job.removed) {
        try { fs.writeFileSync(path.join(folder, 'meta.json'), JSON.stringify(m, null, 1)); fs.writeFileSync(path.join(folder, 'read.md'), readMd(m)); } catch { /* folder gone */ }
        views.set(id, viewOf(m));
      }
    }
  }

  function pump() {
    if (current || !queue.length) return;
    const job = queue.shift();
    current = { ...job, ctl: new AbortController(), removed: false };
    const j = current;
    readOne(j).catch(() => {}).finally(() => { if (j.removed) rm(folderOf(j.id)); current = null; onChange(); pump(); });
  }

  return {
    // Queue one inbox item; reading it again replaces the earlier read.
    enqueue(item) {
      const id = item && item.id;
      if (!okId(id)) return { ok: false, error: 'bad id' };
      const url = checkUrl(item.url);
      if (!url) { views.set(id, { status: 'failed', step: null, reason: 'Only http and https links can be read', at: now(), author: '', handle: '', caption: '', transcript: '', path: null }); onChange(); return { ok: false, error: 'Only http and https links can be read' }; }
      if ((current && current.id === id) || queue.some((q) => q.id === id)) return { ok: true };
      rm(folderOf(id));
      views.set(id, { status: 'waiting', step: null, reason: '', at: now(), author: '', handle: '', caption: '', transcript: '', path: null });
      queue.push({ id, url }); onChange(); pump();
      return { ok: true };
    },
    remove(id) {
      if (!okId(id)) return false;
      let had = views.delete(id);
      const qi = queue.findIndex((q) => q.id === id); if (qi >= 0) { queue.splice(qi, 1); had = true; }
      if (current && current.id === id) { current.removed = true; current.ctl.abort(); had = true; }
      else if (fs.existsSync(folderOf(id))) { rm(folderOf(id)); had = true; }
      if (had) onChange();
      return had;
    },
    clear() {
      queue.length = 0;
      if (current) { current.removed = true; current.ctl.abort(); }
      try { for (const id of fs.readdirSync(dir)) if (okId(id) && !(current && current.id === id)) rm(folderOf(id)); } catch { /* none */ }
      views.clear(); onChange();
    },
    // Drop reads of items no longer in the inbox, and reads older than the history keep-days.
    prune({ keepDays = 30, keep = [] } = {}) {
      const ids = new Set([...views.keys()]); try { for (const id of fs.readdirSync(dir)) if (okId(id)) ids.add(id); } catch { /* none */ }
      for (const id of ids) {
        const v = views.get(id);
        if (!keep.includes(id) || (v && v.at && !['waiting', 'reading'].includes(v.status) && now() - v.at > keepDays * DAY)) this.remove(id);
      }
    },
    view: (id) => views.get(id) || null,
    views: () => Object.fromEntries(views),
    tools() { const t = tools(); return { ytdlp: !!t.ytdlp, ffmpeg: !!t.ffmpeg, whisper: !!t.whisper, model: pickModel(modelDir).name }; },
    refreshTools() { found = null; return this.tools(); },
    get busy() { return !!current || queue.length > 0; },
    stop() { queue.length = 0; if (current) current.ctl.abort(); },
  };
}

module.exports = { createReader, realRun, findTools, pickModel, checkUrl, LIMITS };
