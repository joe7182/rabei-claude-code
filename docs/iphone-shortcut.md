# The iPhone Shortcut (Instagram → ربعي)

This is the Shortcut that puts **ربعي** in the iPhone's Share menu, so a reel shared from Instagram goes to your
own relay and from there to ربعي on your computer. It is the same Shortcut that was built and used on a real iPhone
on 14 Dec 2026: steps 1 to 4 and step 6 were used, and a post shared from Instagram reached ربعي. **Step 5 (the
"it arrived" check) has not been tried on a phone yet.**

**Before you start you need two things from your relay** (see [phone-setup.md](phone-setup.md), Option C, or let
Claude Code set it up with [SETUP.md](../SETUP.md)):
- its address, like `https://rabei-relay.<your-name>.workers.dev`
- its key

**Why there is no ready Shortcut file to download:** the Shortcut holds *your* relay address and *your* key, so each
person builds their own. It takes about five minutes. If Claude Code is helping you, it can read this page and guide
you one step at a time.

All the steps on one picture: [shortcut-steps/all-steps.png](shortcut-steps/all-steps.png). The pictures are drawn
for this guide; your iPhone screens will look slightly different.

## Steps

1. Shortcuts app → **+** → tap the title → **Rename** → `ربعي`.

   <img src="shortcut-steps/step-1.png" alt="Step 1" width="300">

2. Tap **ⓘ** → turn on **Show in Share Sheet**. In the **Receive** block at the top, make sure **URLs** and **Text** are included.

   <img src="shortcut-steps/step-2.png" alt="Step 2" width="300">

3. Add these two actions **first, in this order**:
   - **Get URLs from Input**, set to **Shortcut Input**
   - **Ask for Input** → **Text**, with a prompt such as `شنو عجبك بيه؟` (your note; you can leave it empty when asked)

   <img src="shortcut-steps/step-3.png" alt="Step 3" width="300">

4. **Below them**, add **Get Contents of URL** and tap the arrow next to the address to open its options:
   - URL: `https://<your relay address>/send`
   - Method: **POST**
   - Headers → **Add new header**. Each row has two boxes: the name on the left, the value on the right.
     - left: `Authorization`
     - right: `Bearer`, one space, then your key
   - Request Body: **JSON** → **Add new field → Text**, twice. Again: name on the left, value on the right.
     - left `url`, right: **Select Variable → URLs** (a blue chip, not the typed word)
     - left `note`, right: **Select Variable → Provided Input**

   <img src="shortcut-steps/step-4.png" alt="Step 4" width="300">

5. Tell yourself whether it arrived:
   - Add **Get Dictionary Value**: get the value for `id` in **Contents of URL**.
   - Add **If** → **Dictionary Value** → **has any value** → inside it, **Show Notification** `وصل لربعي`.
   - Under **Otherwise**, **Show Notification** with **Contents of URL**, so you see the relay's reason.

   <img src="shortcut-steps/step-5.png" alt="Step 5" width="300">

6. Use it from Instagram: open a reel or post → **Share → Share to… → ربعي**. The first time, the iPhone asks whether the shortcut may connect to your relay: tap **Allow**.

   <img src="shortcut-steps/step-6.png" alt="Step 6" width="300">

## If nothing arrives

| What you see | Cause | Fix |
| --- | --- | --- |
| `no link found` | You ran it with the ▶ play button (nothing is being shared), or `url` holds typed text instead of the **URLs** chip, or the chips are in the left boxes | Run it from Instagram's Share; put the chip in the right box |
| `unauthorized` | The header is wrong | Name `Authorization` on the left; `Bearer <key>` on the right, one space, no line break at the end |
| Nothing, or an address error | The URL or method is wrong | The address must end in `/send` and the method must be POST |
| It says it arrived but ربعي shows nothing | ربعي is not set to **Relay**, or is closed | In ربعي: inbox → Relay → address and key → Save. Each link waits on the relay for up to 7 days (at most 100 wait at once) |

The **Get Contents of URL** action must come after the other two: placed first, it runs before there is a link to send.

Anyone holding the key can add links to your inbox and read the ones still waiting, so treat it like a password. They cannot reach your computer or your agents through it.
