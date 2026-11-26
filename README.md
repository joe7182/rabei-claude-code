<div align="center">

<img src="docs/banner.jpg" alt="Rabei: every Claude Code agent in one corner of your screen" width="100%">

# ربعي · Rabei

**A tiny always-on-top widget that shows what every Claude Code agent is doing, right in the corner of your screen.**

Approve permissions, answer questions, and jump to any session without opening the app.

[![License: MIT](https://img.shields.io/badge/License-MIT-c6ff3d.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-1f1f1f)
![Built with](https://img.shields.io/badge/built%20with-Claude%20Code-d97757)
![Electron](https://img.shields.io/badge/Electron-45-47848f)

[English](#what-it-does) · [العربية](#بالعربية) · [▶ Watch the video](docs/rabei-reel.mp4) · [Website](https://yousifaljbouri.com/tutorials/rabei-claude-code)

<br>

<img src="docs/demo.gif" alt="Rabei demo: opening an agent, approving a permission, answering a question, history" width="320">

</div>

---

## Why

Run more than one agent in Claude Code, minimise the window, and you lose the picture: which one is still working? Which one finished? Which one has been stuck for ten minutes waiting for your approval?

Rabei puts all of them in one corner. Each session gets its own little buddy.

## What it does

| | |
|---|---|
| <img src="docs/screenshots/agents.png" width="300"> | **See every agent at a glance**<br>What each one is doing right now, and how far along its plan it is. |
| <img src="docs/screenshots/details.png" width="300"> | **Click a buddy for details**<br>Its plan, its latest steps, and the last terminal command with its output. |
| <img src="docs/screenshots/permission.png" width="300"> | **Needs permission?**<br>Click **Allow** or **Deny** right in the widget. Or hand it back to Claude Code with **Answer in app**. |
| <img src="docs/screenshots/question.png" width="300"> | **Asks a question?**<br>Pick an option, or type your own, and send it without opening the app. |
| <img src="docs/screenshots/history.png" width="300"> | **History**<br>Every finished task: what you asked, the agent's own closing message, how long it took, how many steps, and which files it edited. Kept on your computer for 7 days. |

Also: the **arrow** brings that agent's window to the front, **✕** removes a session from the list, and you can drag the widget anywhere (it remembers where).

Works with Claude Code in the **terminal**, in **VS Code**, and in the **Claude desktop app**.

## Install

### From source (Windows, macOS, Linux)

Needs [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/joe7182/rabei-claude-code.git
cd rabei-claude-code
npm install
npm start
```

Or double-click **`Start Rabei.bat`** (Windows) / **`Start Rabei.command`** (macOS): it installs on the first run, then starts the widget.

> macOS and Linux are not fully tested yet. Reports and fixes are very welcome.

### Ready-made Windows app

A portable `Rabei.exe` (no install) is available from the [website post](https://yousifaljbouri.com/tutorials/rabei-claude-code). It is not code-signed, so Windows may show "Windows protected your PC": click **More info → Run anyway**. You can always build it yourself with `npm run dist`.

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

- **Everything stays on your computer.** The widget listens on `127.0.0.1` only and makes no network requests.
- **Connect** changes one file, `~/.claude/settings.json`. It only adds its own entries, never edits yours, and saves a backup next to it (`settings.json.before-agent-huddle.bak`) the first time.
- If the widget is closed, Claude Code behaves exactly as before: permissions and questions show up in the app as usual.
- A permission is only granted by **your click** on **Allow**.

## Tray menu

Right-click the tray icon: show/hide, move back to the corner, connect/disconnect, **Demo mode** (staged agents, useful for trying it or filming it), sound, start with the computer, quit.

## Limits

- The arrow brings the right *window* to the front (Windows and macOS). It does not switch tabs inside that window.
- Port `47821` must be free. To use another one, set the `AGENT_HUDDLE_PORT` environment variable before starting and connect again.
- Needs a recent Claude Code version with HTTP hooks (built and tested with 2.1.318).

## Development

```bash
npm test          # engine tests
npm run demo      # server only, staged agents: open http://127.0.0.1:47821
npm run dist      # build the Windows portable app into dist/
```

Project layout: `src/core.js` (event engine), `src/server.js` (hook receiver on 127.0.0.1), `src/install.js` (Connect / Disconnect), `src/main.js` (Electron window and tray), `src/ui/` (the widget).

## Contributing

Issues and pull requests are welcome, especially macOS/Linux testing, translations, and new buddy designs. If Rabei helps you, a ⭐ helps other people find it.

---

<div dir="rtl">

## بالعربية

**ربعي** نافذة صغيرة تبقى فوق كل النوافذ في زاوية الشاشة، وتعرض كل جلسة Claude Code على شكل شخصية صغيرة ملوّنة، مع ما تفعله الآن ومقدار تقدّمها.

### ماذا تفعل؟

- **نظرة واحدة تكفي:** ترى كل Agent وما يفعله الآن، ونسبة تقدّمه في خطته.
- **التفاصيل بضغطة:** اضغط على أي شخصية لترى خطتها، وآخر خطواتها، وآخر أمر نفّذته مع نتيجته.
- **الموافقة على الصلاحيات:** إذا احتاج Agent إلى إذن، يظهر زر **Allow** و**Deny** في الأداة نفسها.
- **الإجابة عن الأسئلة:** إذا سألك Agent سؤالاً، تختار الإجابة أو تكتبها وترسلها دون فتح البرنامج.
- **الانتقال إلى النافذة:** زر السهم يُحضر نافذة ذلك الـ Agent إلى الأمام.
- **السجل:** كل مهمة انتهت: ما طلبته، وخلاصة ما فعله الـ Agent، والمدة، وعدد الخطوات، والملفات التي عدّلها.

### التشغيل من الملفات المصدرية

ثبّت [Node.js](https://nodejs.org) (الإصدار 18 أو أحدث)، ثم:

```bash
git clone https://github.com/joe7182/rabei-claude-code.git
cd rabei-claude-code
npm install
npm start
```

أو اضغط مرتين على **Start Rabei.bat** في ويندوز. بعدها اضغط **Connect** مرة واحدة، وافتح جلسة Claude Code جديدة.

نسخة ويندوز الجاهزة (Rabei.exe) والشرح الكامل خطوة بخطوة في [المقال على موقعي](https://yousifaljbouri.com/tutorials/rabei-claude-code).

### الخصوصية

كل شيء يبقى على حاسوبك، والأداة لا ترسل أي بيانات إلى الإنترنت. لا تُمنح أي صلاحية إلا بضغطتك أنت على **Allow**.

</div>

---

<div align="center">

Built with Claude Code by **Yousif Al Jbouri** · [yousifaljbouri.com](https://yousifaljbouri.com) · Instagram [@yousif_aljbouri](https://www.instagram.com/yousif_aljbouri)

MIT licence

</div>
