# Send reels and links from your phone to ربعي

ربعي can receive links from your phone and keep them in an inbox on your computer, ready to hand to an agent.
Pick **one** channel in the widget: open the inbox (the tray-shaped button), then choose **Telegram**, **Notion** or **Relay** under "Send from your phone".

ربعي checks the channel itself every 20 seconds; no port is opened on your computer.
Your bot token, Notion secret or relay key is saved only in `~/.rabei/remote.json` on your computer.

> **Status (18 Dec 2026):**
> - **Relay:** used for real on 14 Dec 2026: a post shared from Instagram on an iPhone reached ربعي (Shortcut steps 1–4 and 6).
>   Step 5 of the Shortcut (the success check) has not been tried on a phone.
> - **Notion:** tested against the real service; a page reached the inbox.
> - **Telegram:** covered by automated tests with a fake Telegram only.

## If ربعي is closed or the computer is off

A share is not lost just because ربعي is closed, but how long it waits depends on the channel:

| Channel | While ربعي is closed | Tested? |
| --- | --- | --- |
| **Relay** (recommended for the iPhone Shortcut) | Each link waits on your relay **for up to 7 days**, and **at most 100** links wait at once (past 100, the oldest waiting link is dropped). When ربعي starts, it collects them all, saves them on your computer, and only then tells the relay to forget them. | Yes, on 18 Dec 2026, with the relay running on this computer, once with ربعي's server and once with the built Windows app (`Rabei.exe` 2.0.0): two links were shared while ربعي was closed, both were waiting on the relay, and **0.34 and 0.26 seconds after ربعي started** both were in the inbox with their notes and the relay was empty. The 7-day and 100-link limits are checked by automated tests; waiting a real week on Cloudflare was not tested. |
| **Telegram** | Telegram keeps messages sent to your bot **for up to 24 hours** (Telegram's Bot API documentation). Shared again after that, or it is lost. | No, not with the real Telegram. |
| **Notion** | Pages stay in your database. When ربعي starts, it takes the pages created since you connected it, the 25 newest at each check. | No, not with ربعي closed. |

The phone's "it arrived" message only means the link reached your relay (or Telegram, or Notion), not your computer.
A post is **read** (transcript and frames) only once ربعي is running on the computer with **Read posts on this computer** on.

## Option A — Telegram (also gives phone approval)

1. In Telegram, open **@BotFather**, send `/newbot`, and follow the two questions. It gives you a token.
2. In ربعي: inbox → **Telegram** → paste the token → **Save**.
3. ربعي shows a 6-digit code. Open your new bot in Telegram and send it that code. Only the chat that sends the code is accepted; everyone else is ignored.
4. From Instagram (or anywhere): **Share → Telegram → your bot**. Add a line about what you liked if you want. The link appears in ربعي, and the pill says "New from your phone".

**Phone approval.** While Telegram is connected, a permission request from an agent is also sent to your bot with **Allow** and **Deny** buttons. Tapping one answers the agent, the same as clicking in the widget.
The command text passes through Telegram. Untick "Send permission requests to my phone" in the widget to keep that off.

## Option B — Notion

1. Have a Notion database for your inbox. Any layout works: ربعي reads the link from a URL column, or from the page title if the title contains a link. The first text column is used as your note.
2. Go to `notion.so/profile/integrations` (it opens **Developer tools → Developer connections**) and click **New connection**. Name it, keep **API token**, and create it.
3. On the connection's page open **Content access → Edit access**, search for your database, select it and **Save**.
4. Back on **Configuration**, copy the **API token**.
5. In ربعي: inbox → **Notion** → paste the token and the database link → **Save**.
6. Any page added to that database from now on shows up in ربعي within about 20 seconds. Pages that were already there are not imported.

### iPhone Shortcut for Notion (no Notion app needed)

This puts "Send to ربعي" in the iPhone share sheet.

1. Shortcuts app → **+** → name it `Send to ربعي`.
2. Tap the **ⓘ** → turn on **Show in Share Sheet** → set it to receive **URLs**.
3. Add the action **Get Contents of URL**:
   - URL: `https://api.notion.com/v1/pages`
   - Method: **POST**
   - Headers:
     - `Authorization` = `Bearer YOUR_NOTION_SECRET`
     - `Notion-Version` = `2022-06-28`
     - `Content-Type` = `application/json`
   - Request Body: **JSON**
     - `parent` (Dictionary) → `database_id` = your database id (the 32 characters in its link)
     - `properties` (Dictionary) → `Name` (Dictionary) → `title` (Array) → item (Dictionary) → `text` (Dictionary) → `content` = **Shortcut Input**
4. In Instagram: **Share → Send to ربعي**.

`Name` must match the title column of your database. The link is stored as the page title, which ربعي reads.

## Option C — Your own relay (only a Shortcut on the phone, no Telegram or Notion)

The relay is one small file, `relay/worker.mjs`. It holds links until ربعي collects them, then forgets them. You deploy your own copy on Cloudflare's free plan, so your links and your key are yours.

**Try it on your computer first (nothing hosted):**

```
node relay/local.mjs <a key of at least 16 characters>
```

**Deploy it (about 5 minutes, needs a free Cloudflare account).** Claude Code can do these steps for you: open
Claude Code in this folder and ask it to follow `SETUP.md`; you only sign in to Cloudflare yourself.

1. `cd relay`
2. `npx wrangler login` — a browser page opens; approve it.
3. `npx wrangler kv namespace create INBOX` — copy the `id` it prints into `wrangler.toml`.
4. `npx wrangler secret put KEY` — type a long random key (at least 16 characters). Keep it private.
5. `npx wrangler deploy` — it prints your address, like `https://rabei-relay.<you>.workers.dev`.
6. In ربعي: inbox → **Relay** → paste the address and the key → **Save**.

**iPhone Shortcut** (pictures of each step: [shortcut-steps/all-steps.png](shortcut-steps/all-steps.png)):

Steps 1 to 4 and step 6 were built and used on a real iPhone on 2026-12-14: a post shared from Instagram reached ربعي. Step 5 (the success check) is written from how the Shortcuts app works and has not been tried yet.

1. Shortcuts app → **+** → tap the title → **Rename** → `ربعي`.
2. Tap **ⓘ** → turn on **Show in Share Sheet**. In the **Receive** block at the top, make sure **URLs** and **Text** are included.
3. Add these two actions **first, in this order**:
   - **Get URLs from Input**, set to **Shortcut Input**
   - **Ask for Input** → **Text**, with a prompt such as `شنو عجبك؟` (your note; you can leave it empty when asked)
4. **Below them**, add **Get Contents of URL** and tap the arrow next to the address to open its options:
   - URL: `https://<your relay address>/send`
   - Method: **POST**
   - Headers → **Add new header**. Each row has two boxes: the name on the left, the value on the right.
     - left: `Authorization`
     - right: `Bearer`, one space, then your key
   - Request Body: **JSON** → **Add new field → Text**, twice. Again: name on the left, value on the right.
     - left `url`, right: **Select Variable → URLs** (a blue chip, not the typed word)
     - left `note`, right: **Select Variable → Provided Input**
5. Tell yourself whether it arrived:
   - Add **Get Dictionary Value**: get the value for `id` in **Contents of URL**.
   - Add **If** → **Dictionary Value** → **has any value** → inside it, **Show Notification** `وصل لربعي`.
   - Under **Otherwise**, **Show Notification** with **Contents of URL**, so you see the relay's reason.
6. Use it from Instagram: open a reel or post → **Share → Share to… → ربعي**. The first time, the iPhone asks whether the shortcut may connect to your relay: tap **Allow**.

**If nothing arrives:**

| What you see | Cause | Fix |
| --- | --- | --- |
| `no link found` | You ran it with the ▶ play button (nothing is being shared), or `url` holds typed text instead of the **URLs** chip, or the chips are in the left boxes | Run it from Instagram's Share; put the chip in the right box |
| `unauthorized` | The header is wrong | Name `Authorization` on the left; `Bearer <key>` on the right, one space, no line break at the end |
| Nothing, or an address error | The URL or method is wrong | The address must end in `/send` and the method must be POST |
| It says it arrived but ربعي shows nothing | ربعي is not set to **Relay**, or is closed | In ربعي: inbox → Relay → address and key → Save. Each link waits on the relay for up to 7 days (at most 100 wait at once) |

The **Get Contents of URL** action must come after the other two: placed first, it runs before there is a link to send.

Anyone holding the key can add links to your inbox and read the ones still waiting, so treat it like a password. They cannot reach your computer or your agents through it.

## Using what arrives

Each item in the inbox has:

- **Copy prompt** — a ready prompt with the link and your note. Paste it into any Claude Code session.
- **Copy link**, **Done**, **Remove**.

Agents on the same computer can also read the inbox directly at `http://127.0.0.1:47821/inbox`.

**`/reels` in Claude Code.** Copy the folder `skills/reels` from this repo to `~/.claude/skills/reels`
(Windows: `%USERPROFILE%\.claude\skills\reels`). Then type `/reels` in Claude Code, optionally with what to do
(`/reels break down the hooks`): it lists what came from the phone, uses ربعي's reads, and marks the items done.
ربعي must be running.

## Reading posts on this computer (off by default)

Without this, ربعي passes only the link and your note along. With it, ربعي reads the post on your computer, so an
agent gets what the video says and shows, not just the link.

**Turn it on:** inbox → **Read posts on this computer** (or the same switch in the tray menu). When it is off, nothing is fetched.
From then on, each new link is read as it arrives; links that were already there get a **Read now** button.

**What it does, for one link:**
1. Reads the post's public details with `yt-dlp`: author, caption, likes, comments, length.
2. Downloads the video to your computer (videos up to 10 minutes and 200 MB; anything longer is skipped).
3. Takes the sound and 6 evenly spaced frames (at most 720 pixels wide) with `ffmpeg`.
4. Writes down what is said, with times, using Whisper on your computer. **Transcripts are made for Arabic and
   English only.** Whisper first checks the first 30 seconds: whichever of Arabic or English is likelier is used.
   If neither is (another language), or there is almost no speech (music), nothing is transcribed and the read says
   "caption and frames only" and why. You can also fix the language: inbox → **Transcript language** → Arabic or English.
   It uses a Whisper model you already have (`small` first) and only downloads `small` if you have no model at all.
5. **Deletes the video and the sound.** What stays, in `~/.rabei/reads/<item>/`: `read.md`, `meta.json`,
   `transcript.txt` and `frames/`.

A **carousel or picture post** has no video: ربعي keeps its caption and its images (`slides/`, as Instagram serves them;
yt-dlp fetches them from the public page without logging in). A video slide inside a carousel is not transcribed;
only its cover image is saved.

Then **Copy prompt** and **Start agent** add the path of `read.md` and tell the agent to read it and look at the frames.
`read.md` always says plainly what could not be read and why. One post is read at a time.

**What it does not read:**
- Video slides inside a carousel (only their cover image is kept).
- **Private posts**, and anything Instagram shows only to logged-in people. ربعي never logs in, never uses
  cookies or your browser, and never asks for your Instagram account.
- Videos longer than 10 minutes (the caption is kept).

**Good to know:**
- The tools are not part of ربعي. Install them once: `pip install yt-dlp`, `winget install Gyan.FFmpeg`,
  `pip install openai-whisper`. The inbox says which one is missing. ربعي never updates them by itself.
- Instagram may block this at any time; when it does, the read says so and keeps the caption if it got that far.
- Transcripts are made by a machine: expect mistakes. **Dialect transcripts (Iraqi, Gulf and others) contain
  mistakes**: in a test on an Iraqi-dialect reel most lines were right, a few words were misheard. Over music or noise
  Whisper can invent words; when its own confidence figures say so, the read is marked **Read in part** and the
  transcript **unreliable**. Transcribing gets at most 4 times the length of the video (at least 2 minutes).
- How long it takes varies: in a test on this computer most reels took 15 to 95 seconds, but hard audio took several minutes.
- Reads are for studying a post and making your own, not for reposting someone else's video.
- Removing an item, or clearing the inbox, deletes its read. Reads older than the history keep-days are deleted too.
