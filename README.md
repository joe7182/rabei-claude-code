<div align="center">

<img src="docs/banner-v2.jpg" alt="Rabei: every Claude Code agent and what it is doing, at the top of your screen" width="100%">

# ربعي · Rabei 2.0

**A tiny always-on-top pill at the top of your screen that shows what every Claude Code agent is doing.**

Approve permissions, answer questions, and jump to any session without opening the app.
And share a reel from your iPhone straight to your computer, where Claude Code can read it.

[![License: MIT](https://img.shields.io/badge/License-MIT-c6ff3d.svg)](LICENSE)
![Platform](https://img.shields.io/badge/tested%20on-Windows-1f1f1f)
![Version](https://img.shields.io/badge/version-2.0.0-c6ff3d)
![Built with](https://img.shields.io/badge/built%20with-Claude%20Code-d97757)
![Electron](https://img.shields.io/badge/Electron-45-47848f)

[English](#what-it-does) · [العربية](#بالعربية) · [What's new](CHANGELOG.md) · [▶ Watch the video](docs/rabei-reel.mp4) · [Website](https://yousifaljbouri.com/tutorials/rabei-claude-code)

<br>

<img src="docs/rabei-on-screen.gif" alt="Rabei on a desktop: the pill at the top centre shows the current agent, drops down for a permission request and a question, then opens into the full list" width="100%">

<sub>The real widget in demo mode, on a sample desktop. Recorded at real speed.</sub>

</div>

---

## Why

Run more than one agent in Claude Code, minimise the window, and you lose the picture: which one is still working? Which one finished? Which one has been stuck for ten minutes waiting for your approval?

Rabei puts all of them in one small pill at the top of your screen. Each session gets its own little buddy.

## On your screen

By default ربعي hangs from the **top centre of your screen**, above every window, like a notch. It stays small until
something needs you.

- **Folded, it shows one agent:** the one waiting for you first; otherwise one that has just finished; otherwise the
  one that worked most recently. You see its buddy, its name, what it is doing this second ("Writing
  style-sheet.md"), and how many lines it has added and removed. Every other session is a coloured dot next to it,
  pulsing while it works.
- **It opens by itself when an agent needs you.** A permission request or a question drops down under the pill,
  showing only that card. Answer it, and the pill folds back up.
- **Click the pill to see everyone:** the full list opens. **⌃** folds it again, or press **Ctrl+Alt+E**.
- **Something arrived from your phone?** The pill says **New from your phone** for a few seconds; click it to open the
  inbox.
- **Prefer a panel in a corner?** Tray → untick **Pill at the top of the screen**. Then drag it anywhere; it
  remembers where.

## Meet the buddies

<div align="center">
<img src="docs/characters.gif" alt="The eight characters, Tamra, Falcon, Dallah, Sand cat, Camel, Istikan, Ayn and Robot, going through their five moods" width="100%">
</div>

Every session gets a buddy, and its face tells you the state before you read a word:

| Mood | When | What you see |
|---|---|---|
| **Sleeping** | the session is idle | eyes closed, a small *z* |
| **Working** | a tool is running or the agent is thinking | eyes open, busy |
| **Needs you** | it asks for permission (**!**) or asks a question (**?**) | wide eyes and a waving arm |
| **Done** | it finished its turn | a big smile and sparkles |
| **Error** | it stopped with an error | crossed-out eyes and a frown |

**Eight characters**, all drawn for ربعي: **Tamra** the date (the default), **Falcon**, **Dallah** (the coffee pot),
**Sand cat**, **Camel**, **Istikan** (the tea glass), **Ayn** (the letter ع) and **Robot**. Each has its own touches:
the falcon's hood covers its eyes while it sleeps, the sand cat's ears droop when idle and prick up when it needs
you, the istikan fills with tea as its mood rises, the dallah and istikan steam, and the robot's antenna pulses while
it is awake. Each session also gets its own colour (Tamra's leaf, Ayn's whole letter), so you can tell them apart
at a glance. Pick one in the tray → **Character**.

## What it does

| | |
|---|---|
| <img src="docs/features/agents.gif" width="300"> | **See every agent at a glance**<br>One card per Claude Code session: its name, what it is doing right now ("Reading transcript.txt", "Editing score.py"), where it is in its own plan ("3/6 Scoring", with a bar), and how many lines it has added and removed so far. The **arrow** brings that session's window to the front; **✕** removes it from the list; **+ New task** starts a new session (Windows). |
| <img src="docs/features/details.gif" width="300"> | **Click a buddy for details**<br>The agent's whole plan, ticked off step by step; its latest steps (files read and written, commands run); every file it changed, with lines added and removed; and the last terminal command with its real output. The coloured tabs at the top switch between agents. |
| <img src="docs/features/permission.gif" width="300"> | **Needs permission?**<br>The card turns lime and shows exactly what the agent wants to run, for example `Bash: npx hyperframes render . -o out.mp4`. Click **Allow** or **Deny** right there, or **Answer in app** to hand it back to Claude Code. Nothing is allowed unless you click **Allow**; if ربعي is closed, Claude Code asks you as usual. With Telegram set up, you can answer from your phone too. |
| <img src="docs/features/question.gif" width="300"> | **Asks a question?**<br>When an agent asks you to choose (Claude Code's `AskUserQuestion`), its question and options appear in the card. Pick one, or type your own answer, then **Send**: the agent carries on without you opening the app. |
| <img src="docs/screenshots/inbox.png" width="300"> | **Reels from your phone**<br>Share a reel on your iPhone to ربعي. It waits in this inbox, ready for an agent, and ربعي can read it on your computer (caption, transcript, frames). See [Reels from your iPhone](#reels-from-your-iphone). |
| <img src="docs/screenshots/history.png" width="300"> | **History**<br>Every finished task: what you asked, the agent's own closing message, how long it took, how many steps, and which files it edited. Search it, and choose how long it is kept (7, 30, 90 or 365 days; 30 by default). Kept on your computer only. |

Also: the **arrow** brings that agent's window to the front, **✕** removes a session from the list, and you can drag the widget anywhere (it remembers where).

Works with Claude Code in the **terminal**, in **VS Code**, and in the **Claude desktop app**.

### More

- **Arabic or English.** The interface is Arabic (right to left) by default; switch it in the tray menu.
- **New task and Next instruction** (Windows). Start a Claude Code session in a folder with a prompt, or give a stopped agent its next instruction. ربعي opens a terminal for it.
- **History search.** Search finished tasks by what you asked, the agent's last message, the project, and file names (the first 12 file names of each task are kept).
- **Weekly recap.** In History: this week against last week (tasks, steps, files, permissions answered), counted only from your history. Save it as a 1080×1920 image. The image is drawn on your computer.
- **Keyboard shortcuts** (tray → Keyboard shortcuts…). Ctrl+Alt+R show/hide, Ctrl+Alt+E open the pill, Ctrl+Alt+J go to the agent that needs you, Ctrl+Alt+N new task. Ctrl+Alt+Y (allow the one waiting request) is off until you switch it on. Each can be changed or turned off.
- **Drop a file on the widget.** Its *path* goes into New task or Next instruction, quoted if it has spaces. The file is not opened or read.
- **Sounds** (tray → Sounds…). Six short sounds made on your computer from simple notes: an agent starts a task (off at first), asks for permission, asks a question, finishes, stops with an error, and something new arrives from your phone. One volume slider, a switch and a Play button for each.
- **Character** and **Pill at the top of the screen** in the tray menu.
- **Plan usage** (tray, off by default). Adds a status line to Claude Code so ربعي can show the 5-hour and 7-day usage that Claude Code itself reports. If you already have your own status line, ربعي leaves it alone.
- **From your phone.** Send links (for example an Instagram reel) to an inbox in ربعي through your own small relay (an iPhone Shortcut), Telegram or Notion. With Telegram, permission requests can also be answered from the phone. See [Reels from your iPhone](#reels-from-your-iphone).
- **Read posts on this computer** (off by default) and **`/reels` in Claude Code.** See [Reels from your iPhone](#reels-from-your-iphone).

## Reels from your iPhone

Save a reel in Instagram and it sits in your saved posts, where Claude Code can't see it. With ربعي you share it
instead: **Instagram → Share → Share to… → ربعي**. It lands in ربعي's inbox on your computer, and Claude Code can
work on it (break down the hook, rewrite it as your own script, turn it into a carousel).

**How it travels.** An iPhone Shortcut sends the link to **your own** small relay (`relay/worker.mjs`, free on
Cloudflare). ربعي on your computer collects it every 20 seconds. Each person deploys their own relay with their own
key: nobody else's server sees your links, and only someone with your key can add or read them. Telegram and Notion
also work as channels: [docs/phone-setup.md](docs/phone-setup.md).

**If ربعي is closed or the computer is off when you share:** the link waits on your relay, **each link for up to
7 days, at most 100 at once** (past 100, the oldest waiting one is dropped). When ربعي starts, it collects them,
saves them on your computer, and only then clears them from the relay. Tested on this computer with the relay running
locally, once with ربعي's server and once with a Windows build of 2.0.0 made with `npm run dist`: two links shared while
ربعي was closed were in the inbox 0.34 and 0.26 seconds after it started, and the relay was empty. Waiting a real week on Cloudflare was not tested; the limits are checked by automated tests. (Telegram keeps
messages for 24 hours; details per channel in [docs/phone-setup.md](docs/phone-setup.md#if-ربعي-is-closed-or-the-computer-is-off).)

**Reading the reel on your computer** (off by default; inbox → *Read posts on this computer*):
- ربعي reads the post's public caption and details with **yt-dlp**, downloads the video, takes the sound and
  **6 frames** with **ffmpeg**, and writes down what is said with **Whisper**, all on your computer. Then it
  **deletes the video and the sound** and keeps `read.md`, the transcript and the frames in `~/.rabei/reads/`.
- **You install the three tools once** (ربعي does not include them): `pip install yt-dlp openai-whisper` and
  `winget install Gyan.FFmpeg` (Mac: `brew install ffmpeg`). Or let Claude Code do it with `SETUP.md`. Whisper
  downloads its `small` model (about 460 MB) the first time if you have no model.
- **It never uses your Instagram login**: no cookies, no browser, no account.
- **Transcripts are Arabic and English only, and contain mistakes**, more so in dialect: in a test on an
  Iraqi-dialect reel most lines were right and a few words were misheard. Over music Whisper can invent words; the read
  then says the transcript is unreliable.
- **What fails:** private posts and anything Instagram shows only to logged-in people; videos over 10 minutes or
  200 MB (the caption is kept); video slides inside a carousel (only their cover image is kept). Instagram may refuse
  at any time; the read says so.
- In tests on this computer most reels took 15 to 95 seconds to read; hard audio took several minutes.
- Reads are for studying a post and making your own, not for reposting someone else's video.

**`/reels` in Claude Code.** Copy `skills/reels` to `~/.claude/skills/reels`, then type `/reels` (optionally
`/reels break down the hooks`). It lists what came from your phone, uses ربعي's reads, and marks them done.

**Set it up:** the relay in [docs/phone-setup.md](docs/phone-setup.md) (Option C), and the iPhone Shortcut in
[docs/iphone-shortcut.md](docs/iphone-shortcut.md), with a picture of each step. Steps 1–4 and 6 were used on a real
iPhone; step 5 (the "it arrived" check) has not been tried on a phone yet. Or open Claude Code in this folder and ask
it to **follow `SETUP.md`**: it installs the tools, deploys your relay and walks you through the Shortcut; you only
sign in to Cloudflare and tap on the phone yourself.

## Other agents: Codex, Gemini CLI, Cursor

Off by default. Tray → **Other agents** → tick one. That changes only that agent's own hooks file, adds only ربعي's entries, and keeps a backup the first time. Untick to remove them.

**Everything here was built from each tool's official documentation and tested with sample payloads from those docs, not with the real tools.** Sources, quotes and dates: [docs/agents.md](docs/agents.md).

| Agent | What works | What does not | Hooks file |
|---|---|---|---|
| Codex CLI | Prompt, tool steps, terminal command, last message, done. **Allow / Deny from ربعي** | No "always allow"; no plan; no jump to window. You must trust ربعي's hooks inside Codex with `/hooks` first | `~/.codex/hooks.json` |
| Gemini CLI | Prompt, tool steps, "needs permission" state, final text, done | **Watch only:** answer permissions in the terminal; no jump to window | `~/.gemini/settings.json` |
| Cursor | Tool steps after they finish (with shell output), last message, done or error | **Watch only:** no approvals, no "waiting for you" state, prompt text not shown; no jump to window | `~/.cursor/hooks.json` |

> **Codex approvals: built from the docs, untested with the real Codex.** What Codex does when ربعي's
> permission hook fails or times out (for example when ربعي is closed) is not documented. ربعي never
> answers "allow" unless you press **Allow**: when it is closed or nobody answers, it sends nothing.

## Install

ربعي is installed from this repository only (there is no ready-made app to download).

### With Claude Code (recommended)

Open Claude Code in any folder and send it this:

> Clone https://github.com/joe7182/rabei-claude-code and follow its SETUP.md

[`SETUP.md`](SETUP.md) is written for Claude Code. It asks what you want, then installs ربعي; and if you want reels
from your iPhone, it installs the reader's tools, deploys **your own** relay on Cloudflare's free plan, walks you
through the iPhone Shortcut step by step, and adds `/reels`. You only click **Connect** in ربعي, sign in to
Cloudflare, and tap on your phone yourself.

### By hand (Windows, macOS, Linux)

Needs [Node.js](https://nodejs.org) 18 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/joe7182/rabei-claude-code.git
cd rabei-claude-code
npm install
npm start
```

Or double-click **`Start Rabei.bat`** (Windows) / **`Start Rabei.command`** (macOS): it installs on the first run, then starts the widget.

For reels from the iPhone, follow [docs/phone-setup.md](docs/phone-setup.md) (the relay) and
[docs/iphone-shortcut.md](docs/iphone-shortcut.md) (the Shortcut).

> **Tested on Windows 11 only. Not tested on macOS or Linux.** The code has macOS and Linux paths, but they have never
> been run on a real Mac or Linux machine. Reports and fixes are very welcome.

## Connect it (once)

1. Start Rabei. The widget shows **Connect Claude Code**.
2. Click **Connect**.
3. Start a new Claude Code session (sessions that were already open need a restart) and send a prompt. Its buddy appears.

To undo it: right-click the tray icon → **Disconnect from Claude Code**.

The connection follows the app: quitting Rabei from the tray removes its hooks, and starting it again puts them back. So start Rabei *before* your Claude Code sessions, or tick **Start with the computer** in the tray menu.

## How it knows: no guessing

Rabei uses Claude Code's official [hooks](https://code.claude.com/docs/en/hooks). **Connect** adds HTTP hooks to `~/.claude/settings.json` that report each event (prompt sent, tool started, tool finished, permission requested, question asked, stopped) to the widget on `127.0.0.1:47821`. What you see is exactly what Claude Code reported:

| On screen | Comes from |
|---|---|
| Status line ("Editing cart.js") | the tool call Claude Code is running right now |
| Progress "3/5" and the plan | the agent's own task list. No task list → no percentage is invented, only a step count |
| Terminal box | the real command and the real output of the last shell call |
| Allow / Deny | Claude Code's `PermissionRequest` hook, answered with your click |
| Question card | the agent's `AskUserQuestion` call, answered with your choice |
| Session disappears | Claude Code reported the session ended, or its process no longer exists |
| History entry | written when Claude Code reports the turn stopped. The "brief" is the agent's own last message, not a summary invented by the widget |

What it cannot show: an agent's thinking between tool calls (it shows "Thinking…"), and live output while a command is still running (the output appears when the command finishes). Hooks do not provide those.

## Privacy and safety

- **Everything stays on your computer.** The widget listens on `127.0.0.1` only. It makes no network requests unless you set up a phone channel; then it talks only to the service you chose (Telegram, Notion or your own relay). With **Read posts on this computer** on, yt-dlp also fetches each shared post from its site, without logging in. Tokens are kept in `~/.rabei/remote.json` on your computer.
- **Connect** changes one file, `~/.claude/settings.json`. It only adds its own entries, never edits yours, and saves a backup next to it (`settings.json.before-rabei.bak`) the first time. The same rule applies to Plan usage and to each of the other agents' files.
- If the widget is closed, Claude Code behaves exactly as before: permissions and questions show up in the app as usual.
- A permission is only granted by **your click** on **Allow**.

## Tray menu

Right-click the tray icon: show/hide, move back to the corner, connect/disconnect, **Other agents**, **Plan usage**, **Demo mode** (staged agents, useful for trying it or filming it), Arabic interface, character, pill at the top of the screen, sound, sound volume, **Sounds…**, **Keyboard shortcuts…**, start with the computer, quit. The menu follows the interface language.

## What has been tested, and what has not

Tested: `npm test` (the engine, history, recap, shortcuts, sounds, file paths, installers against temporary files, the other agents' payload mapping, the phone channels with fake services), and each feature checked by hand in a test copy of the widget.

Also tested for 2.0.0 (18 Dec 2026): sharing to the relay while ربعي is closed, then starting ربعي (see above); the `/reels` commands against a running ربعي; the relay's 7-day and 100-link limits (automated). Used for real: the iPhone Shortcut with a relay on Cloudflare (14 Dec 2026, steps 1–4 and 6).

Not tested yet, please try and report:
- Step 5 of the iPhone Shortcut (the "it arrived" check) on a real phone.
- A link waiting a real week on Cloudflare, and `SETUP.md` followed from start to finish by Claude Code on a fresh computer.
- Dragging a file from File Explorer onto the widget, and pasting copied files. (The widget now takes the mouse whenever the cursor is over it, which a drag from another app needs; that part is tested. A real drag from File Explorer is not.)
- Codex, Gemini CLI and Cursor with the real tools.
- Telegram with the real service.
- **macOS and Linux: not tested at all.**

## Limits

- The arrow brings the right *window* to the front (Windows and macOS). It does not switch tabs inside that window.
- Port `47821` must be free. To use another one, set the `RABEI_PORT` environment variable before starting and connect again.
- Needs a recent Claude Code version with HTTP hooks (built and tested with 2.1.318).

## Development

```bash
npm test          # engine tests
npm run demo      # server only, staged agents: open http://127.0.0.1:47821
npm run dist      # build the Windows portable app into dist/
```

Project layout: `src/core.js` (event engine), `src/server.js` (hook receiver on 127.0.0.1), `src/install.js` (Connect / Disconnect, for Claude Code and the other agents), `src/agents.js` (Codex, Gemini CLI and Cursor payloads), `src/history.js` and `src/recap.js` (history and weekly recap), `src/shortcuts.js`, `src/remote.js` and `src/inbox.js` (phone channels), `src/main.js` (Electron window and tray), `src/ui/` (the widget), `relay/` (the optional phone relay; copy `wrangler.example.toml` to `wrangler.toml`, which git ignores).

## Contributing

Issues and pull requests are welcome, especially macOS/Linux testing, translations, and new buddy designs. If Rabei helps you, a ⭐ helps other people find it.

---

<div dir="rtl">

## بالعربية

**ربعي** شريط صغير يتدلّى من أعلى منتصف الشاشة فوق كل النوافذ، ويعرض كل جلسة Claude Code على شكل شخصية صغيرة ملوّنة، مع ما تفعله الآن ومقدار تقدّمها.

### ماذا تفعل؟

- **شريط أعلى الشاشة:** وهو مطويّ يعرض Agent واحدًا: الذي ينتظرك أولًا، وإلا الذي انتهى للتو، وإلا الأحدث عملًا. ترى شخصيته واسمه وما يفعله الآن وعدد الأسطر المضافة والمحذوفة، وبجانبه نقطة ملوّنة لكل جلسة أخرى تنبض وهي تعمل.
- **ينفتح وحده حين يحتاجك Agent:** طلب إذن أو سؤال ينزل تحت الشريط وحده، وبعد أن تجيب يُطوى الشريط من جديد. اضغط على الشريط لترى القائمة كاملة. وإن فضّلت نافذة في الزاوية: من قائمة الأيقونة ألغِ **شريط أعلى الشاشة**، ثم اسحبها أينما شئت.
- **ثماني شخصيات:** تمرة (الافتراضية)، وصقّور، ودلّة، وقطّ الرمال، وجمل، واستكان، وعين، وربعي بوت. وجه الشخصية يخبرك بالحالة قبل أن تقرأ: نائمة، تعمل، تحتاجك (**!** للإذن و**?** للسؤال)، انتهت، أو توقفت بخطأ. ولكل جلسة لونها. اخترها من قائمة الأيقونة ← **الشخصية**.
- **نظرة واحدة تكفي:** ترى كل Agent وما يفعله الآن، ونسبة تقدّمه في خطته.
- **التفاصيل بضغطة:** اضغط على أي شخصية لترى خطتها، وآخر خطواتها، وآخر أمر نفّذته مع نتيجته.
- **الموافقة على الصلاحيات:** إذا احتاج Agent إلى إذن، يظهر زر **Allow** و**Deny** في الأداة نفسها.
- **الإجابة عن الأسئلة:** إذا سألك Agent سؤالاً، تختار الإجابة أو تكتبها وترسلها دون فتح البرنامج.
- **الانتقال إلى النافذة:** زر السهم يُحضر نافذة ذلك الـ Agent إلى الأمام.
- **السجل:** كل مهمة انتهت: ما طلبته، وخلاصة ما فعله الـ Agent، والمدة، وعدد الخطوات، والملفات التي عدّلها. يمكنك البحث فيه، واختيار مدة الاحتفاظ به (7 أو 30 أو 90 أو 365 يومًا).
- **ملخص الأسبوع:** هذا الأسبوع مقارنةً بالأسبوع الماضي، محسوبًا من السجل فقط، ويمكن حفظه صورةً بمقاس 1080×1920.
- **مهمة جديدة وتعليمات تالية** (ويندوز): ابدأ جلسة Claude Code في مجلد مع طلبك، أو أعطِ وكيلًا متوقفًا تعليمته التالية.
- **اختصارات لوحة المفاتيح:** مثل Ctrl+Alt+R لإظهار الأداة وإخفائها. يمكن تغيير كل اختصار أو إيقافه.
- **إفلات ملف على الأداة:** يُكتب مسار الملف في الطلب، ولا يُفتح الملف ولا يُقرأ.
- **الأصوات:** ستة أصوات قصيرة تُصنع على حاسوبك، لكلٍّ منها مفتاح تشغيل وزر استماع، مع مستوى صوت واحد.
- **من هاتفك:** شارك ريل من إنستغرام على الآيفون ← Share ← ربعي، فيصل إلى صندوق في ربعي على حاسوبك عبر خادم وسيط خاص بك (اختصار آيفون)، أو عبر Telegram أو Notion. التفاصيل في [docs/phone-setup.md](docs/phone-setup.md).
- **إذا كان ربعي مغلقًا أو الحاسوب مطفأً:** ينتظر الرابط في خادمك الوسيط، كل رابط حتى 7 أيام، و100 رابط كحد أقصى، ثم يصل حين يعمل ربعي. جُرّب هذا على هذا الحاسوب: رابطان أُرسلا وربعي مغلق وصلا بعد تشغيله بأقل من ثانية. (Telegram يحتفظ بالرسائل 24 ساعة فقط.)
- **الأمر ‎/reels في Claude Code:** يعرض ما وصل من هاتفك ويعمل عليه مع قراءات ربعي.
- **قراءة المنشورات على هذا الحاسوب** (متوقفة في البداية): عند تفعيلها يقرأ ربعي الرابط على حاسوبك: الوصف والتفاصيل، وست لقطات، ونصًّا مكتوبًا لما يُقال يصنعه Whisper (بالعربية والإنجليزية فقط، وفي نصوص اللهجات أخطاء)، ولمنشورات الشرائح والصور: الوصف والصور نفسها. ينزّل الفيديو لذلك ثم يحذفه، ويحصل الوكيل على مسار ملف `read.md`. لا تُقرأ المنشورات الخاصة، لأن ربعي لا يسجّل الدخول أبدًا، وقد يكون النص المكتوب غير موثوق فوق الموسيقى، وعندها تذكر القراءة ذلك. قد يمنع Instagram ذلك في أي وقت. تحتاج إلى برامج `yt-dlp` و`ffmpeg` و`whisper`، وهي غير مضمّنة في ربعي. القراءة لدراسة المنشور، لا لإعادة نشره.
- **الواجهة بالعربية أو الإنجليزية**، والعربية هي الافتراضية.

### وكلاء آخرون: Codex وGemini CLI وCursor

هذا الخيار متوقف في البداية. فعّله من قائمة أيقونة ربعي ← **وكلاء آخرون**. لا يغيّر إلا ملف الخطافات الخاص بذلك الوكيل، ويحتفظ بنسخة احتياطية في المرة الأولى.

**بُني هذا الدعم من التوثيق الرسمي لكل أداة، وجُرّب بأمثلة من ذلك التوثيق، لا بالأدوات الحقيقية.**

- **Codex:** المتابعة، والموافقة أو الرفض من ربعي. يجب أن توافق على خطافات ربعي داخل Codex عبر الأمر ‎/hooks أولًا. لم تُجرَّب الموافقات مع Codex الحقيقي، ولا يذكر التوثيق ما يفعله Codex إذا كان ربعي مغلقًا. ربعي لا يرسل «سماح» إلا إذا ضغطت أنت **Allow**.
- **Gemini CLI:** للمتابعة فقط. أجب عن طلبات الإذن في الطرفية.
- **Cursor:** للمتابعة فقط. لا موافقات، ولا يظهر نص طلبك.

### ما لم يُجرَّب بعد

الخطوة 5 من اختصار الآيفون (رسالة «وصل»)، وسحب ملف من مستكشف الملفات إلى الأداة، والأدوات الثلاث الحقيقية، وTelegram الحقيقي. **لم يُجرَّب ربعي على macOS ولا Linux أبدًا**، جُرّب على ويندوز 11 فقط.

### التشغيل من الملفات المصدرية

ثبّت [Node.js](https://nodejs.org) (الإصدار 18 أو أحدث)، ثم:

```bash
git clone https://github.com/joe7182/rabei-claude-code.git
cd rabei-claude-code
npm install
npm start
```

أو اضغط مرتين على **Start Rabei.bat** في ويندوز. بعدها اضغط **Connect** مرة واحدة، وافتح جلسة Claude Code جديدة.

**الطريقة الأسهل:** افتح Claude Code في أي مجلد وأرسل له:

> Clone https://github.com/joe7182/rabei-claude-code and follow its SETUP.md

فينصّب ربعي، وإذا أردت إرسال الريلز من الآيفون: ينصّب أدوات القراءة، وينشر خادمك الوسيط الخاص على Cloudflare مجانًا، ويشرح لك اختصار الآيفون خطوة بخطوة، ويضيف الأمر ‎/reels. أنت فقط تضغط **Connect** في ربعي، وتسجّل الدخول إلى Cloudflare، وتنفّذ الخطوات على هاتفك.

يُنصَّب ربعي من هذا المستودع فقط، ولا توجد نسخة جاهزة للتنزيل. شرح الاختصار بالصور: [docs/iphone-shortcut.md](docs/iphone-shortcut.md).

### الخصوصية

كل شيء يبقى على حاسوبك. لا تتصل الأداة بالإنترنت إلا إذا أعددت قناة للهاتف، وعندها تتصل بالخدمة التي اخترتها فقط. لا تُمنح أي صلاحية إلا بضغطتك أنت على **Allow**.

</div>

---

<div align="center">

Built with Claude Code by **Yousif Al Jbouri** · [yousifaljbouri.com](https://yousifaljbouri.com) · Instagram [@yousif_aljbouri](https://www.instagram.com/yousif_aljbouri)

MIT licence

</div>
