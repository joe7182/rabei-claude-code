# Setting up ربعي (instructions for Claude Code)

The user asked you to follow this file. Set up ربعي (Rabei) on their computer: the widget, and if they want it,
sending reels from their iPhone and reading them here with `/reels`.

**Get the code first** if you are not already inside a copy of this repository (there is no ready-made app; ربعي is
installed from the repository only):
- Check Git: `git --version`. If missing: Windows `winget install Git.Git`, Mac `xcode-select --install`.
- `git clone https://github.com/joe7182/rabei-claude-code.git`, then work inside `rabei-claude-code`.
- Ask the user where to put it if they care; otherwise their home folder is fine.

**Files you will use:**
- [`docs/phone-setup.md`](docs/phone-setup.md): the phone channels; Option C is the relay. Includes what happens to
  links while ربعي is closed.
- [`docs/iphone-shortcut.md`](docs/iphone-shortcut.md): the iPhone Shortcut, step by step, with a picture of each
  step (`docs/shortcut-steps/step-1.png` … `step-6.png`) and a troubleshooting table.
- `relay/`: the relay (`worker.mjs`) and its settings template (`wrangler.example.toml`).
- `skills/reels/SKILL.md`: the `/reels` command.

**How to work:**
- Do the steps in order and explain each one in a line before you do it.
- Stop wherever only the user can act (clicking in ربعي, signing in to Cloudflare, tapping on the phone) and wait.
- Never show the relay key in the chat except at the moment the user types it into ربعي and the phone.
- Never commit `relay/wrangler.toml`, and never write keys into files in this folder.
- Speak the user's language. If they write in Arabic, answer in Arabic.

## 0. Ask (one message)

1. **Their computer:** Windows or Mac. (Tell them plainly: ربعي is tested on Windows; macOS has not been tested.)
2. **What they want:**
   - **The widget only**: see and answer their Claude Code agents. Steps 1 and 7.
   - **Reels from the phone too**: share a reel on the iPhone and have it waiting here. Adds steps 3, 4 and 5.
   - **And read them on this computer**: caption, transcript and frames for `/reels`. Adds steps 2 and 6.

## 1. The widget

1. Check Node.js 18 or newer: `node --version`. If it is missing:
   - Windows: `winget install OpenJS.NodeJS.LTS`
   - Mac: `brew install node`
2. In this folder: `npm install`, then start it: `npm start` (Windows can also double-click `Start Rabei.bat`).
   Run `npm start` in the background: it keeps running while the widget is open.
3. Ask the user to click **Connect** in the widget, then to start a **new** Claude Code session and send a prompt.
   Its buddy appears in the widget. Sessions that were already open need a restart.

## 2. The reader's tools (only to read posts on this computer)

ربعي does not include these; they are installed once on the computer.

1. **Python 3.9 or newer:** `python --version` (Mac: `python3 --version`). If it is missing:
   Windows `winget install Python.Python.3.12`, Mac `brew install python`.
2. **ffmpeg:** Windows `winget install Gyan.FFmpeg`, Mac `brew install ffmpeg`.
   A new terminal may be needed before `ffmpeg` is found.
3. **yt-dlp and Whisper:** `python -m pip install -U yt-dlp openai-whisper` (Mac: `python3 -m pip …`).
   Tell the user first: this downloads PyTorch, often 1–2 GB. If no Whisper model is on the computer, ربعي
   downloads the `small` model (about 460 MB) the first time it transcribes.
4. Check: `yt-dlp --version`, `ffmpeg -version` and `whisper --help` each answer.
5. Ask the user to open ربعي's inbox (the tray-shaped button) and switch on **Read posts on this computer**.
   The inbox names any tool it still cannot find.

## 3. The relay (where the phone sends links)

The relay is one small file, `relay/worker.mjs`, deployed to the user's **own** free Cloudflare account. The phone
sends each link there; ربعي collects it and the relay forgets it. Links wait there while ربعي is closed: each
for up to 7 days, at most 100 at a time. Only someone with the key can add or read links.

Run these inside `relay/`:

1. **Sign in:** `npx wrangler login`. A browser page opens; the user signs in to Cloudflare (or creates a free
   account) and approves. **You can't do this for them. Wait.**
2. **Storage:** `npx wrangler kv namespace create INBOX`. Copy `wrangler.example.toml` to `wrangler.toml` and
   put the printed `id` in it.
3. **A key:** `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`. Keep it in a
   shell variable; don't show it.
4. **Store the key on Cloudflare:** pipe it in: PowerShell `$k | npx wrangler secret put KEY`,
   macOS `printf %s "$k" | npx wrangler secret put KEY`.
5. **Deploy:** `npx wrangler deploy`. It prints the address, like `https://rabei-relay.<name>.workers.dev`.
6. **Check it:**
   - `curl -s <address>/` answers `{"ok":true,"service":"rabei-relay"}`.
   - Send a test link: `curl -s -X POST <address>/send -H "authorization: Bearer <key>" -d "https://example.com/test"`,
     read it back with `curl -s <address>/pull -H "authorization: Bearer <key>"`, then remove it with
     `curl -s -X POST <address>/ack -H "authorization: Bearer <key>" -d "{\"ids\":[\"<id>\"]}"`.
     (Use `curl.exe` in Windows PowerShell.)
7. **Connect ربعي:** ask the user to open ربعي's inbox → **Relay**. Give them the address, and only now the key, to
   paste in → **Save**. The inbox then says the relay is connected.

## 4. The iPhone Shortcut

Read [`docs/iphone-shortcut.md`](docs/iphone-shortcut.md) fully, then guide the user through it on their iPhone,
**one step at a time**: say the step, point to its picture (`docs/shortcut-steps/step-N.png`; show it if you can),
and wait until they say it is done before the next one. They need the relay address (with `/send` at the end in the
Shortcut) and the key again (the key goes after `Bearer ` and one space). Remind them the key is like a password.
Tell them step 5 (the "it arrived" check) has not been tried on a phone yet; if it misbehaves, they can delete those
actions and the Shortcut still sends.

## 5. Test from the phone

Ask the user to share one **public** reel: Instagram → Share → Share to… → ربعي. Then check it arrived:
`curl -s http://127.0.0.1:47821/inbox` lists it. If it did not, use the table "If nothing arrives" in
`docs/iphone-shortcut.md`.

## 6. The /reels command

Copy the folder `skills/reels` to the user's Claude Code skills folder:
- Windows: `%USERPROFILE%\.claude\skills\reels\`
- Mac: `~/.claude/skills/reels/`

If a `reels` skill is already there, ask before replacing it. Then, in a new Claude Code session, `/reels` lists what
came from the phone, uses ربعي's reads, and marks them done.

## 7. Finish

Tell the user, briefly:
- **How to use it:** share a reel on the phone, then type `/reels` in Claude Code, optionally with what to do, for
  example `/reels break down the hooks`. Or use **Copy prompt** / **Start agent** in ربعي's inbox.
- **When ربعي is closed:** links sent through the relay wait there, each for up to 7 days, at most 100, and arrive
  when ربعي starts. The computer must be on with ربعي running for a post to be read.
- **Limits:** public posts only (ربعي never logs in to Instagram), and Instagram may refuse at any time.
  Transcripts are Arabic and English only, and contain mistakes, more so in dialect. macOS is not tested.
- To start ربعي with the computer: tray menu → **Start with the computer**.
