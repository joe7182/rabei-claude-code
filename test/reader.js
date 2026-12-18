// Reader tests: reading a post sent from the phone, with yt-dlp, ffmpeg and whisper replaced by fakes.
// The one real process started here is `node` (to check that a step that runs too long is stopped).
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createReader, realRun, pickModel, checkUrl } = require('../src/reader');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rabei-read-'));
const REEL = 'https://www.instagram.com/reel/ABC123/';
const META = { _type: 'video', title: 'Video by maker', uploader: 'The Maker', channel: 'themaker', description: 'How I edit a reel in 3 steps #tips', like_count: 1200, comment_count: 45, view_count: 30000, duration: 42.5, upload_date: '20261201', formats: [{ format_id: 'a', vcodec: 'none', acodec: 'aac' }, { format_id: 'v', vcodec: 'h264', acodec: 'aac', height: 720 }] };
const CAROUSEL = { _type: 'playlist', title: 'Post by maker', uploader: 'The Maker', channel: 'themaker', description: 'Six tips in pictures', like_count: 10, comment_count: 2, entries: [1, 2, 3, 4, 5, 6].map((i) => ({ title: 'slide ' + i })) };
const WHISPER = { text: ' Hello. Today three steps.', language: 'en', segments: [{ start: 0, end: 2.4, text: ' Hello. This is how I cut my reels.', no_speech_prob: 0.02, avg_logprob: -0.25 }, { start: 2.4, end: 40.2, text: ' Today three steps: hook, cut on the beat, and a clear ending that asks for a save so people come back to it later.', no_speech_prob: 0.05, avg_logprob: -0.3 }] };
const tools = { ytdlp: 'C:\\t\\yt-dlp.exe', ffmpeg: 'C:\\t\\ffmpeg.exe', whisper: { cmd: 'C:\\t\\python.exe', pre: [] } };
// What the language check reports: Arabic and English probabilities, the most likely language, and how likely there is no speech.
const DETECT = (o = {}) => ({ ar: 0.01, en: 0.95, top: 'en', topName: 'english', topP: 0.95, noSpeech: 0.03, ...o });

// A fake for the three tools. `over` replaces one step's behaviour: (args, opts) => result.
function fakeRun(over = {}) {
  const calls = []; let running = 0; let most = 0;
  const step = (cmd, args) => (cmd === tools.ytdlp ? (args.includes('--dump-single-json') ? 'meta' : args.includes('--write-thumbnail') ? 'slides' : 'download') : cmd === tools.ffmpeg ? (args.includes('-vn') ? 'audio' : args.includes('-frames:v') ? 'frames' : 'probe') : args.includes('detect') ? 'detect' : 'whisper');
  const run = async (cmd, args, opts = {}) => {
    const s = step(cmd, args); calls.push({ cmd, args, opts, step: s });
    running++; most = Math.max(most, running);
    await new Promise((r) => setTimeout(r, 5));
    try {
      if (typeof over[s] === 'function') return await over[s](args, opts);
      if (s === 'meta') return { code: 0, stdout: JSON.stringify(META), stderr: '' };
      if (s === 'download') { const o = args[args.indexOf('-o') + 1]; fs.writeFileSync(o.replace('%(ext)s', 'mp4'), Buffer.alloc(2048)); return { code: 0, stdout: '', stderr: '' }; }
      if (s === 'slides') { const o = args[args.indexOf('-o') + 1]; const n = Number(over.slideCount || 6); for (let i = 1; i <= n; i++) fs.writeFileSync(o.replace('%(playlist_index|1)s', String(i)).replace('%(ext)s', 'jpg'), 'jpg'); return { code: 0, stdout: '', stderr: 'WARNING: No video formats found!' }; }
      if (s === 'probe') return { code: 1, stdout: '', stderr: 'Input #0, mov,mp4\n  Duration: 00:01:05.20, start: 0.000000, bitrate: 900 kb/s\nAt least one output file must be specified\n' };
      if (s === 'audio') { fs.writeFileSync(args[args.length - 1], 'RIFF'); return { code: 0, stdout: '', stderr: '' }; }
      if (s === 'frames') { const pat = args[args.length - 1]; const want = Number(args[args.indexOf('-frames:v') + 1]); for (let i = 1; i <= want; i++) fs.writeFileSync(pat.replace('%02d', String(i).padStart(2, '0')), 'jpg'); return { code: 0, stdout: '', stderr: '' }; }
      if (s === 'detect') { fs.writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(over.detectOut || DETECT())); return { code: 0, stdout: '', stderr: '' }; }
      if (s === 'whisper') { fs.writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(over.whisperOut || WHISPER)); return { code: 0, stdout: '', stderr: '' }; }
    } finally { running--; }
  };
  return { run, calls, get most() { return most; } };
}
const make = (o = {}) => { const dir = tmp(); const modelDir = tmp(); fs.writeFileSync(path.join(modelDir, 'small.pt'), 'x'); const f = o.fake || fakeRun(); const r = createReader({ dir, modelDir, run: f.run, findTools: () => (o.tools || tools), ...o.opts }); return { r, dir, f }; };
const done = async (r, id) => { for (let i = 0; i < 400; i++) { const v = r.view(id); if (v && !['waiting', 'reading'].includes(v.status)) return v; await new Promise((ok) => setTimeout(ok, 5)); } throw new Error('read did not finish'); };

(async () => {
  await t('reader: a full read keeps read.md, meta.json, a transcript and frames, and deletes the video and sound', async () => {
    const { r, dir } = make(); r.enqueue({ id: 'i1', url: REEL });
    const v = await done(r, 'i1');
    assert.equal(v.status, 'read', JSON.stringify(v)); assert.equal(v.author, 'The Maker'); assert.match(v.caption, /How I edit/); assert.match(v.transcript, /Hello/);
    const f = path.join(dir, 'i1');
    assert.equal(v.path, path.join(f, 'read.md'));
    assert.deepEqual(fs.readdirSync(f).sort(), ['frames', 'meta.json', 'read.md', 'transcript.txt']);
    assert.equal(fs.readdirSync(path.join(f, 'frames')).length, 6);
    const md = fs.readFileSync(v.path, 'utf8');
    for (const x of [REEL, 'The Maker', '@themaker', 'How I edit a reel', '1,200', '0:42', '[00:00] Hello.', '[00:02] Today three steps', 'frames/frame-01.jpg', 'small', 'mistakes', 'Read in full']) assert.ok(md.includes(x), 'read.md has ' + x);
    const meta = JSON.parse(fs.readFileSync(path.join(f, 'meta.json'), 'utf8'));
    assert.equal(meta.status, 'read'); assert.equal(meta.language, 'en'); assert.equal(meta.model, 'small'); assert.equal(meta.frames.length, 6);
    assert.match(fs.readFileSync(path.join(f, 'transcript.txt'), 'utf8'), /^\[00:00\] Hello\. This is how I cut my reels\.\n\[00:02\] Today three steps/);
  });
  await t('reader: every tool gets an argument array, the link comes last after "--", and no cookies or logins are ever used', async () => {
    const { r, f } = make(); r.enqueue({ id: 'i1', url: REEL }); await done(r, 'i1');
    assert.deepEqual(f.calls.map((c) => c.step), ['meta', 'download', 'audio', 'frames', 'detect', 'whisper']);
    for (const c of f.calls) {
      assert.ok(Array.isArray(c.args) && c.args.every((a) => typeof a === 'string'));
      assert.ok(c.opts.timeoutMs > 0, c.step + ' has a time limit');
      assert.ok(!c.args.some((a) => /cookies-from-browser|^--cookies$|--username|--password|--netrc|update/.test(a)), c.step + ': ' + c.args.join(' '));
    }
    for (const c of f.calls.filter((x) => x.cmd === tools.ytdlp)) {
      assert.deepEqual(c.args.slice(-2), ['--', REEL]);
      for (const a of ['--ignore-config', '--no-cookies', '--no-cache-dir']) assert.ok(c.args.includes(a), c.step + ' passes ' + a);
    }
    const dl = f.calls.find((c) => c.step === 'download').args;
    assert.ok(dl.includes('--max-filesize') && dl.includes('--no-playlist') && dl.includes('--match-filters'));
    assert.equal(f.calls.find((c) => c.step === 'whisper').opts.env.PYTHONIOENCODING, 'utf-8');
    const fr = f.calls.find((c) => c.step === 'frames').args.join(' ');
    assert.match(fr, /min\(720,iw\)/);
    assert.equal(dl[dl.indexOf('-f') + 1].split('/')[0], 'bv*[height<=720]+ba', 'the sharper separate video and sound first');
  });
  await t('reader: only http and https links are read; anything else is refused before any program starts', async () => {
    const { r, f } = make();
    for (const [id, url] of [['a', 'file:///C:/secret.txt'], ['b', 'javascript:alert(1)'], ['c', '--exec=calc'], ['d', 'ftp://x.com/v'], ['e', '']]) {
      assert.equal(r.enqueue({ id, url }).ok, false); assert.equal(r.view(id).status, 'failed'); assert.match(r.view(id).reason, /http/);
    }
    assert.equal(f.calls.length, 0);
    assert.equal(checkUrl('https://www.instagram.com/reel/x/'), 'https://www.instagram.com/reel/x/'); assert.equal(checkUrl('HTTP://a.b/c'), 'http://a.b/c'); assert.equal(checkUrl('mailto:a@b'), null);
  });
  await t('reader: a carousel keeps its caption and its slide images (no login), and no video is downloaded', async () => {
    // yt-dlp exits with an error on picture slides, yet prints the post: that output is used.
    const f = fakeRun({ meta: async (args) => { assert.ok(args.includes('--ignore-no-formats-error')); return { code: 1, stdout: JSON.stringify(CAROUSEL), stderr: 'ERROR: [Instagram] x: No video formats found!' }; } });
    const { r, dir } = make({ fake: f }); r.enqueue({ id: 'c1', url: 'https://www.instagram.com/p/XYZ/' });
    const v = await done(r, 'c1');
    assert.equal(v.status, 'read', JSON.stringify(v)); assert.match(v.caption, /Six tips/); assert.equal(v.images, 6);
    assert.deepEqual(f.calls.map((c) => c.step), ['meta', 'slides']);
    const sl = f.calls[1].args; assert.deepEqual(sl.slice(-2), ['--', 'https://www.instagram.com/p/XYZ/']); assert.ok(sl.includes('--skip-download') && sl.includes('--no-cookies'));
    assert.deepEqual(fs.readdirSync(path.join(dir, 'c1', 'slides')).length, 6);
    const md = fs.readFileSync(path.join(dir, 'c1', 'read.md'), 'utf8');
    assert.ok(md.includes('Read in full') && md.includes('## Images') && md.includes('slides/slide-1.jpg') && md.includes('Six tips in pictures'));
    assert.ok(!md.includes('## Transcript'), 'no empty transcript section pretends there was one');
  });
  await t('reader: a carousel whose images cannot be fetched is caption only; video slides are named as not transcribed', async () => {
    const f = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify(CAROUSEL), stderr: '' }), slides: async () => ({ code: 1, stdout: '', stderr: 'ERROR: [Instagram] XYZ: Requested content is not available, rate-limit reached or login required' }) });
    const { r } = make({ fake: f }); r.enqueue({ id: 'c2', url: 'https://www.instagram.com/p/XYZ/' });
    const v = await done(r, 'c2'); assert.equal(v.status, 'caption'); assert.match(v.reason, /6 images.*could not be fetched.*rate-limit/);
    const mixed = { ...CAROUSEL, entries: [...CAROUSEL.entries.slice(0, 5), { title: 'clip', formats: [{ vcodec: 'h264', acodec: 'aac' }] }] };
    const f2 = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify(mixed), stderr: '' }) }); const m2 = make({ fake: f2 }); m2.r.enqueue({ id: 'c3', url: 'https://www.instagram.com/p/XYZ/' });
    const v2 = await done(m2.r, 'c3'); assert.equal(v2.status, 'partial'); assert.match(v2.reason, /1 video slide.*not transcribed/);
    const f3 = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify(CAROUSEL), stderr: '' }), slideCount: 4 }); const m3 = make({ fake: f3 }); m3.r.enqueue({ id: 'c4', url: 'https://www.instagram.com/p/XYZ/' });
    const v3 = await done(m3.r, 'c4'); assert.equal(v3.status, 'partial'); assert.match(v3.reason, /4 of the 6 images/);
    const img = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, formats: [{ vcodec: 'none', acodec: 'none' }], duration: null }), stderr: '' }), slideCount: 1 });
    const m4 = make({ fake: img }); m4.r.enqueue({ id: 'p1', url: REEL });
    const v4 = await done(m4.r, 'p1'); assert.equal(v4.status, 'read'); assert.equal(v4.images, 1); assert.deepEqual(img.calls.map((c) => c.step), ['meta', 'slides']);
  });
  await t('reader: when the post gives no length, it is read from the video, so frames are spread over the whole video', async () => {
    const f = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, duration: null }), stderr: '' }) });
    const { r } = make({ fake: f }); r.enqueue({ id: 'd1', url: REEL });
    const v = await done(r, 'd1');
    assert.equal(v.status, 'read'); assert.deepEqual(f.calls.map((c) => c.step), ['meta', 'download', 'probe', 'audio', 'frames', 'detect', 'whisper']);
    assert.match(f.calls.find((c) => c.step === 'frames').args.join(' '), /fps=6\/65\.2,/);
    const md = fs.readFileSync(v.path, 'utf8'); assert.ok(md.includes('Length: 1:05') && md.includes('frame-06.jpg (about 0:54)') && md.includes('even intervals'));
    const f2 = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, duration: null }), stderr: '' }), probe: async () => ({ code: 1, stdout: '', stderr: 'garbage' }) });
    const m2 = make({ fake: f2 }); m2.r.enqueue({ id: 'd2', url: REEL });
    const md2 = fs.readFileSync((await done(m2.r, 'd2')).path, 'utf8');
    assert.ok(!md2.includes('even intervals') && md2.includes('one frame per second from the start'), 'never claims even spacing it did not do');
    const f3 = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, duration: null }), stderr: '' }), probe: async () => ({ code: 1, stdout: '', stderr: '  Duration: 00:25:00.00, start: 0' }) });
    const m3 = make({ fake: f3 }); m3.r.enqueue({ id: 'd3', url: REEL });
    const v3 = await done(m3.r, 'd3'); assert.equal(v3.status, 'caption'); assert.match(v3.reason, /25:00/); assert.deepEqual(f3.calls.map((c) => c.step), ['meta', 'download', 'probe']);
  });
  await t('reader: a direct video link (codec unknown to yt-dlp) is read as a video, not as a picture', async () => {
    const f = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ _type: 'video', title: 'en', formats: [{ ext: 'mp4', vcodec: null, url: 'http://x/en.mp4' }] }), stderr: '' }) });
    const { r } = make({ fake: f }); r.enqueue({ id: 'v1', url: 'http://127.0.0.1:1/en.mp4' });
    assert.equal((await done(r, 'v1')).status, 'read'); assert.ok(f.calls.some((c) => c.step === 'download'));
  });
  await t('reader: a video over the length limit is not downloaded; the caption is kept and the reason given', async () => {
    const f = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, duration: 900 }), stderr: '' }) });
    const { r } = make({ fake: f }); r.enqueue({ id: 'l1', url: REEL });
    const v = await done(r, 'l1');
    assert.equal(v.status, 'caption'); assert.match(v.reason, /15:00.*10 minutes/); assert.deepEqual(f.calls.map((c) => c.step), ['meta']);
  });
  await t('reader: when Instagram blocks the download, the caption is kept and the read says so', async () => {
    const f = fakeRun({ download: async () => ({ code: 1, stdout: '', stderr: 'WARNING: x\nERROR: [Instagram] ABC123: Requested content is not available, rate-limit reached or login required. Use --cookies\n' }) });
    const { r, dir } = make({ fake: f }); r.enqueue({ id: 'b1', url: REEL });
    const v = await done(r, 'b1');
    assert.equal(v.status, 'caption'); assert.match(v.reason, /Instagram/); assert.match(v.reason, /login|limit/);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'b1')).sort(), ['meta.json', 'read.md'], 'nothing half-downloaded is left');
    const blockedMeta = fakeRun({ meta: async () => ({ code: 1, stdout: '', stderr: 'ERROR: [Instagram] ABC123: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in.\n' }) });
    const m2 = make({ fake: blockedMeta }); m2.r.enqueue({ id: 'b2', url: REEL });
    const v2 = await done(m2.r, 'b2'); assert.equal(v2.status, 'failed'); assert.match(v2.reason, /empty media response/);
    // The block Instagram gave in the real check: the reason says so plainly, and never suggests cookies.
    const real = 'ERROR: [Instagram] DGyFM8jq-va: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in. If it is not, then use --cookies-from-browser or --cookies for the authentication. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp';
    const m3 = make({ fake: fakeRun({ download: async () => ({ code: 1, stdout: '', stderr: real }) }) }); m3.r.enqueue({ id: 'b3', url: REEL });
    const v3 = await done(m3.r, 'b3'); assert.equal(v3.status, 'caption');
    assert.match(v3.reason, /^The video could not be downloaded: Instagram refused without a login or is limiting requests \(\[Instagram\] DGyFM8jq-va: Instagram sent an empty media response\.\)$/);
    assert.ok(!/cookies|browser/i.test(v3.reason));
  });
  await t('reader: a missing tool is named, what could be done is kept, and nothing pretends to be a full read', async () => {
    const f = fakeRun(); const { r } = make({ fake: f, tools: { ...tools, whisper: null } }); r.enqueue({ id: 'w1', url: REEL });
    const v = await done(r, 'w1');
    assert.equal(v.status, 'partial'); assert.match(v.reason, /whisper.*not available/i); assert.equal(v.transcript, '');
    assert.deepEqual(f.calls.map((c) => c.step), ['meta', 'download', 'audio', 'frames']);
    assert.ok(fs.readFileSync(v.path, 'utf8').includes('Read in part'));
    const f2 = fakeRun(); const m2 = make({ fake: f2, tools: { ...tools, ytdlp: null } }); m2.r.enqueue({ id: 'y1', url: REEL });
    const v2 = await done(m2.r, 'y1'); assert.equal(v2.status, 'failed'); assert.match(v2.reason, /yt-dlp/); assert.equal(f2.calls.length, 0);
    const f3 = fakeRun(); const m3 = make({ fake: f3, tools: { ...tools, ffmpeg: null } }); m3.r.enqueue({ id: 'g1', url: REEL });
    const v3 = await done(m3.r, 'g1'); assert.equal(v3.status, 'caption'); assert.match(v3.reason, /ffmpeg/); assert.deepEqual(f3.calls.map((c) => c.step), ['meta']);
  });
  await t('reader: a transcript with little clear speech (music, noise) is marked unreliable, so the read is not called full', async () => {
    const music = { language: 'jw', segments: [{ start: 60, end: 62, text: ' pesticide', no_speech_prob: 0.4, avg_logprob: -1.3 }] };
    const f = fakeRun({ whisperOut: music });
    const { r } = make({ fake: f }); r.enqueue({ id: 'u1', url: REEL });
    const v = await done(r, 'u1');
    assert.equal(v.status, 'partial'); assert.match(v.reason, /^Transcript: unreliable/m);
    const md = fs.readFileSync(v.path, 'utf8'); assert.ok(md.includes('Read in part') && md.includes('**Unreliable:**') && md.includes('[01:00] pesticide'));
    assert.equal(JSON.parse(fs.readFileSync(path.join(path.dirname(v.path), 'meta.json'), 'utf8')).speech.reliable, false);
  });
  await t('reader: transcribing gets time in proportion to the video (4x its length, at least 2 minutes)', async () => {
    const f = fakeRun(); const { r } = make({ fake: f }); r.enqueue({ id: 'p1', url: REEL }); await done(r, 'p1');
    assert.equal(f.calls.find((c) => c.step === 'whisper').opts.timeoutMs, 170000);
    const f2 = fakeRun({ meta: async () => ({ code: 0, stdout: JSON.stringify({ ...META, duration: 8 }), stderr: '' }) }); const m2 = make({ fake: f2 }); m2.r.enqueue({ id: 'p2', url: REEL }); await done(m2.r, 'p2');
    assert.equal(f2.calls.find((c) => c.step === 'whisper').opts.timeoutMs, 120000);
  });
  await t('reader: transcripts are Arabic or English only: the likelier of the two is chosen and passed to Whisper', async () => {
    for (const [o, want] of [[{ ar: 0.81, en: 0.05, top: 'ar', topName: 'arabic', topP: 0.81 }, 'ar'], [{ ar: 0.3, en: 0.25, top: 'fa', topName: 'persian', topP: 0.35 }, 'ar'], [{ ar: 0.02, en: 0.9 }, 'en']]) {
      const f = fakeRun({ detectOut: DETECT(o) }); const { r } = make({ fake: f }); r.enqueue({ id: 'l' + want, url: REEL });
      const v = await done(r, 'l' + want); assert.equal(v.status, 'read');
      const wa = f.calls.find((c) => c.step === 'whisper').args; assert.equal(wa[wa.indexOf('--language') + 1], want, JSON.stringify(o));
    }
  });
  await t('reader: no Arabic or English speech, or almost no speech, means no transcript and says so', async () => {
    const f = fakeRun({ detectOut: DETECT({ ar: 0.01, en: 0.04, top: 'hi', topName: 'hindi', topP: 0.92 }) }); const { r } = make({ fake: f }); r.enqueue({ id: 'n1', url: REEL });
    const v = await done(r, 'n1');
    assert.equal(v.status, 'partial'); assert.match(v.reason, /^Caption and frames only: no Arabic or English speech found \(Whisper heard mostly Hindi\)/m); assert.equal(v.transcript, '');
    assert.ok(!f.calls.some((c) => c.step === 'whisper'), 'nothing is transcribed'); assert.ok(!fs.readFileSync(v.path, 'utf8').includes('## Transcript'));
    const f2 = fakeRun({ detectOut: DETECT({ noSpeech: 0.85 }) }); const m2 = make({ fake: f2 }); m2.r.enqueue({ id: 'n2', url: REEL });
    const v2 = await done(m2.r, 'n2'); assert.equal(v2.status, 'partial'); assert.match(v2.reason, /^Caption and frames only: almost no speech was found/m); assert.ok(!f2.calls.some((c) => c.step === 'whisper'));
    // A steady tone in the real check: Whisper gave English 0.73 and no-speech 0.14, but its trial decode scored -5.9.
    const f4 = fakeRun({ detectOut: DETECT({ en: 0.73, topP: 0.73, noSpeech: 0.14, logprob: -5.9 }) }); const m4 = make({ fake: f4 }); m4.r.enqueue({ id: 'n4', url: REEL });
    assert.match((await done(m4.r, 'n4')).reason, /almost no speech/); assert.ok(!f4.calls.some((c) => c.step === 'whisper'));
    const f3 = fakeRun({ detect: async () => ({ code: 1, stdout: '', stderr: 'Traceback\nRuntimeError: boom' }) }); const m3 = make({ fake: f3 }); m3.r.enqueue({ id: 'n3', url: REEL });
    const v3 = await done(m3.r, 'n3'); assert.equal(v3.status, 'partial'); assert.match(v3.reason, /Transcript: .*boom/);
  });
  await t('reader: a chosen transcript language (Arabic or English) is used as is, without the check', async () => {
    let lang = 'ar'; const f = fakeRun({ detectOut: DETECT({ ar: 0.01, en: 0.01, top: 'hi', topName: 'hindi' }) });
    const { r } = make({ fake: f, opts: { language: () => lang } }); r.enqueue({ id: 'f1', url: REEL }); await done(r, 'f1');
    assert.ok(!f.calls.some((c) => c.step === 'detect')); let wa = f.calls.find((c) => c.step === 'whisper').args; assert.equal(wa[wa.indexOf('--language') + 1], 'ar');
    lang = 'en'; r.enqueue({ id: 'f2', url: REEL }); await done(r, 'f2'); wa = f.calls.filter((c) => c.step === 'whisper')[1].args; assert.equal(wa[wa.indexOf('--language') + 1], 'en');
    lang = 'fr'; r.enqueue({ id: 'f3', url: REEL }); await done(r, 'f3'); assert.equal(f.calls.filter((c) => c.step === 'detect').length, 1, 'anything else means Auto');
  });
  await t('reader: a step that runs out of time is reported as such, and the rest is kept', async () => {
    const f = fakeRun({ whisper: async () => ({ code: null, stdout: '', stderr: '', timedOut: true }) });
    const { r, dir } = make({ fake: f }); r.enqueue({ id: 't1', url: REEL });
    const v = await done(r, 't1');
    assert.equal(v.status, 'partial'); assert.match(v.reason, /transcript.*took longer than/i);
    assert.deepEqual(fs.readdirSync(path.join(dir, 't1')).sort(), ['frames', 'meta.json', 'read.md']);
  });
  await t('reader: the real runner stops a program that runs past its time limit', async () => {
    const t0 = Date.now(); const res = await realRun(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { timeoutMs: 400 });
    assert.equal(res.timedOut, true); assert.ok(Date.now() - t0 < 5000);
    const ok = await realRun(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', '--', 'a b"c'], { timeoutMs: 5000 });
    assert.equal(ok.code, 0); assert.equal(ok.stdout, 'a b"c', 'arguments arrive as given, no shell in between');
  });
  await t('reader: one read at a time, in the order asked', async () => {
    const f = fakeRun(); const { r } = make({ fake: f });
    r.enqueue({ id: 'q1', url: REEL }); r.enqueue({ id: 'q2', url: REEL + '?2' });
    assert.equal(r.view('q2').status, 'waiting');
    await done(r, 'q1'); await done(r, 'q2');
    assert.equal(f.most, 1); assert.deepEqual(f.calls.filter((c) => c.step === 'meta').map((c) => c.args[c.args.length - 1]), [REEL, REEL + '?2']);
    assert.equal(r.enqueue({ id: 'q1', url: REEL }).ok, true, 'read again');
    await done(r, 'q1'); assert.equal(f.calls.filter((c) => c.step === 'meta').length, 3);
  });
  await t('reader: removing an item or clearing the inbox deletes its read folder; old reads are pruned', async () => {
    let clock = Date.parse('2026-12-14T10:00:00Z');
    const { r, dir } = make({ opts: { now: () => clock } });
    r.enqueue({ id: 'x1', url: REEL }); await done(r, 'x1');
    r.enqueue({ id: 'x2', url: REEL }); await done(r, 'x2');
    assert.equal(r.remove('x1'), true); assert.equal(fs.existsSync(path.join(dir, 'x1')), false); assert.equal(r.view('x1'), null);
    r.clear(); assert.deepEqual(fs.readdirSync(dir), []); assert.equal(r.view('x2'), null);
    r.enqueue({ id: 'o1', url: REEL }); await done(r, 'o1');
    clock += 3 * 86400000; r.enqueue({ id: 'o2', url: REEL }); await done(r, 'o2');
    clock += 1 * 86400000;
    r.prune({ keepDays: 2, keep: ['o1', 'o2'] });
    assert.deepEqual(fs.readdirSync(dir), ['o2'], 'older than keep-days');
    r.prune({ keepDays: 30, keep: [] });
    assert.deepEqual(fs.readdirSync(dir), [], 'items no longer in the inbox');
  });
  await t('reader: reads survive a restart (state is read back from each folder)', async () => {
    const { r, dir } = make(); r.enqueue({ id: 'k1', url: REEL }); await done(r, 'k1');
    fs.mkdirSync(path.join(dir, 'not-ours')); fs.mkdirSync(path.join(dir, '..bad'), { recursive: true });
    const again = createReader({ dir, run: () => { throw new Error('nothing runs on start'); }, findTools: () => tools });
    assert.equal(again.view('k1').status, 'read'); assert.match(again.view('k1').transcript, /Hello/);
    assert.equal(again.view('not-ours'), null);
  });
  await t('reader: the whisper model is a cached multilingual one, "small" first; nothing new is downloaded when one is cached', async () => {
    const d = tmp(); assert.deepEqual(pickModel(d), { name: 'small', cached: false });
    fs.writeFileSync(path.join(d, 'tiny.en.pt'), 'x'); assert.deepEqual(pickModel(d), { name: 'small', cached: false }, 'English-only models are not used');
    fs.writeFileSync(path.join(d, 'base.pt'), 'x'); assert.deepEqual(pickModel(d), { name: 'base', cached: true });
    fs.writeFileSync(path.join(d, 'large-v3-turbo.pt'), 'x'); assert.deepEqual(pickModel(d), { name: 'large-v3-turbo', cached: true });
    fs.writeFileSync(path.join(d, 'small.pt'), 'x'); assert.deepEqual(pickModel(d), { name: 'small', cached: true });
    const f = fakeRun(); const dir = tmp(); const empty = tmp();
    const r = createReader({ dir, modelDir: empty, run: f.run, findTools: () => tools }); r.enqueue({ id: 'm1', url: REEL }); const v = await done(r, 'm1');
    assert.ok(fs.readFileSync(v.path, 'utf8').includes('downloaded'), 'read.md says the model had to be downloaded');
    const wa = f.calls.find((c) => c.step === 'whisper').args; assert.equal(wa[wa.indexOf('--model') + 1], 'small'); assert.equal(wa[wa.indexOf('--language') + 1], 'en', 'the language found by the check is passed on');
    const da = f.calls.find((c) => c.step === 'detect').args; assert.equal(da[da.indexOf('--model') + 1], 'small'); assert.ok(!da.includes('--language'));
  });
  await t('reader: tools() says which programs exist, so the widget can name what is missing', async () => {
    const { r } = make({ tools: { ytdlp: 'y', ffmpeg: null, whisper: null } });
    assert.deepEqual(r.tools(), { ytdlp: true, ffmpeg: false, whisper: false, model: 'small' });
  });

  // The server: reading is off until the user turns it on, and then follows the inbox.
  const { start } = require('../src/server');
  await t('server: with reading off nothing is fetched; turned on, a link from the phone is read, and removing it deletes the read', async () => {
    const home = tmp(); const f = fakeRun();
    const srv = start({ port: 47935, historyFile: path.join(home, 'h.json'), inboxFile: path.join(home, 'i.json'), remoteFile: path.join(home, 'r.json'), prefsFile: path.join(home, 'p.json'), reader: { dir: path.join(home, 'reads'), modelDir: home, run: f.run, findTools: () => tools } });
    try {
      await srv.ready;
      assert.equal(srv.state().reader.on, false); assert.equal(srv.state().reader.tools, null, 'off: no tool is even looked up');
      const it = srv.inbox.add({ url: REEL, note: 'nice cuts', source: 'relay' });
      assert.equal((await srv.act({ type: 'read-item', id: it.id })).ok, false);
      await new Promise((ok) => setTimeout(ok, 50)); assert.equal(f.calls.length, 0, 'off: no program started');
      assert.equal((await srv.act({ type: 'reader', on: true })).ok, true); assert.equal(srv.state().reader.on, true);
      assert.equal(JSON.parse(fs.readFileSync(path.join(home, 'p.json'), 'utf8')).readPosts, true);
      assert.deepEqual(srv.state().reader.tools, { ytdlp: true, ffmpeg: true, whisper: true, model: 'small' });
      assert.equal(srv.state().reader.lang, 'auto');
      assert.equal((await srv.act({ type: 'reader-lang', lang: 'ar' })).ok, true); assert.equal(srv.state().reader.lang, 'ar');
      assert.equal((await srv.act({ type: 'reader-lang', lang: 'de' })).ok, false); assert.equal(srv.state().reader.lang, 'ar');
      await srv.act({ type: 'reader-lang', lang: 'auto' });
      const it2 = srv.inbox.add({ url: REEL + '?b', source: 'relay' });
      for (let i = 0; i < 400 && !(srv.state().reader.items[it2.id] && srv.state().reader.items[it2.id].status === 'read'); i++) await new Promise((ok) => setTimeout(ok, 5));
      assert.equal(srv.state().reader.items[it2.id].status, 'read', 'new links are read when reading is on');
      assert.equal(srv.state().reader.items[it.id], undefined, 'items that were already there wait for "Read now"');
      assert.equal((await srv.act({ type: 'read-item', id: it.id })).ok, true);
      const list = await (await fetch('http://127.0.0.1:47935/inbox')).json();
      assert.equal(list.find((e) => e.id === it2.id).read.path, path.join(home, 'reads', it2.id, 'read.md'), 'agents reading /inbox get the path');
      await srv.act({ type: 'inbox-remove', id: it2.id });
      assert.equal(fs.existsSync(path.join(home, 'reads', it2.id)), false);
      for (let i = 0; i < 400 && srv.state().reader.items[it.id].status !== 'read'; i++) await new Promise((ok) => setTimeout(ok, 5));
      await srv.act({ type: 'inbox-clear' }); assert.deepEqual(fs.readdirSync(path.join(home, 'reads')), []);
      assert.equal((await srv.act({ type: 'read-item', id: 'nope' })).ok, false);
      await srv.act({ type: 'reader', on: false }); const before = f.calls.length;
      srv.inbox.add({ url: REEL + '?c', source: 'relay' }); await new Promise((ok) => setTimeout(ok, 50));
      assert.equal(f.calls.length, before, 'off again: nothing more is fetched');
    } finally { srv.close(); }
  });

  console.log(`\n${n} tests passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
