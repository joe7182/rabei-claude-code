# Changelog

## 2.0.0 — 18 December 2026

The first release since 1.0. The app is now called **ربعي (Rabei)**; it was published before under another name.

### Reels from your iPhone
- **Phone inbox:** send a reel or any link from your phone to ربعي through your own relay (an iPhone Shortcut,
  see `docs/phone-setup.md` with pictures of each step), Telegram or Notion. With Telegram, permission requests can
  also be answered from the phone.
- **Links wait while ربعي is closed:** on the relay, each link waits up to 7 days, at most 100 at once. ربعي now
  saves collected links on the computer before it tells the relay to forget them. Each waiting link now gets its
  own 7 days (before, the whole waiting list expired 7 days after the last change).
- **Read posts on this computer** (off by default): caption, 6 frames and a Whisper transcript (Arabic and English
  only) in a `read.md` for an agent; the video is deleted afterwards. Needs yt-dlp, ffmpeg and Whisper, which ربعي
  does not include. Never logs in to Instagram.
- **`/reels` for Claude Code** (`skills/reels`): lists what came from the phone, uses ربعي's reads, marks them done.
- **`SETUP.md`:** instructions Claude Code follows to install the tools, deploy your relay and walk you through the
  iPhone Shortcut.

### The widget
- Top-of-screen pill, eight original characters with five moods.
- Live file edits with line counts and a click-to-open diff view.
- "Always allow" for the session; start a new task or give a stopped agent its next instruction (Windows).
- Arabic right-to-left interface (the default) with an English switch.
- History search, keep-days setting, weekly recap with image export.
- Global keyboard shortcuts, drop or paste a file path, six synthesized sounds.
- Optional plan usage row fed by a Claude Code status line.
- Codex (with approvals), Gemini CLI and Cursor (watch only), built from their documentation and not run against
  the real tools; see `docs/agents.md`.

### Under the hood
- Data folder is `~/.rabei`; a folder from the earlier version is moved there on first start, and its Claude Code
  hooks are recognised and replaced.
- Local server hardening: request size limit, clear errors for bad requests, type checks, damaged data files kept
  aside instead of overwritten.
- Fixes: sheets no longer block History, Inbox and the cards; dates follow a language switch; missing Arabic text;
  two characters drawn partly blank; a file dragged from another app can land on the widget.

### Tested
Windows 11 only. **Not tested on macOS or Linux.** What was and was not tested is listed in the README.
