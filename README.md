# Vismaya & Krishnendu — Engagement Invitation (Cloudflare Pages)

The invitation, with saved RSVPs, a blessings wall and a password-protected host panel.

```
index.html                  the invitation (envelope opening, RSVP, blessings, host panel)
functions/api/[[path]].js   the backend (runs on Cloudflare, stores data in D1)
```

Keep this folder structure exactly, including the file name `[[path]].js` with its double square brackets.

---

## 1. Put the files on GitHub
1. Create a repository on github.com (it can be **Private**), e.g. `vk-engagement`.
2. Click **Add file → Upload files** and drag in **both** `index.html` and the `functions` folder. Check that `functions/api/[[path]].js` appears in the repository.
3. Click **Commit changes**.

Uploading the folder by drag-and-drop in the Cloudflare dashboard won't work, because that kind of upload can't run the backend.

## 2. Create the database
1. Log in at dash.cloudflare.com.
2. Go to **Storage & Databases → D1 SQL Database → Create**.
3. Name it `vk-invite` and click **Create**. The tables are created automatically on the first visit.

## 3. Create the Pages project
1. Go to **Workers & Pages → Create application → Pages → Connect to Git**.
2. Pick your repository.
3. Build settings:
   - Framework preset: **None**
   - Build command: *(leave empty)*
   - Build output directory: `/`
4. Click **Save and Deploy**. You get a link like `https://vk-engagement.pages.dev`.

## 4. Connect the database and set the host password
In the Pages project, open **Settings**:
1. **Bindings → Add → D1 database**
   - Variable name: `DB` (in capitals, exactly)
   - D1 database: `vk-invite`
2. **Variables and Secrets → Add**
   - Type: **Secret** (encrypted)
   - Variable name: `ADMIN_PASSWORD`
   - Value: a long password only the hosts know, e.g. three random words
3. **Redeploy** so the changes take effect: open **Deployments**, then on the latest deployment open the **⋯** menu and choose **Retry deployment**.

## 5. Open the host panel
1. Go to `https://YOUR-PROJECT.pages.dev/#host`.
2. Enter your password.
3. In **Event details**, change **RSVP deadline** to a date before the engagement, add the hosts' WhatsApp number, then click **Save changes**.

## 6. Share
- Main link: `https://YOUR-PROJECT.pages.dev`
- Personal envelopes: in the host panel, open **Personal links**, type a guest's name and copy their link. It looks like `…pages.dev/#for-Anjali-Menon`.

---

## What the host panel does
- **Overview:** guests coming, accepted and declined replies, blessings, the latest replies, CSV export, and replay of the opening.
- **Replies:** search, see each guest's note, and remove a reply.
- **Blessings:** read and remove blessings.
- **Event details:** names, date and time, venue, maps link, RSVP line, WhatsApp number, welcome message and programme. Changes are live for all guests as soon as you save.
- **Personal links:** a ready-made link for each guest.

## How replies work
- Each guest's browser gets a private random ID, so when they come back they see their reply and can change it without making a duplicate.
- If a guest replies from a different phone, they appear as a second entry. Remove the duplicate under **Replies**.
- The host panel refreshes every 20 seconds while it's open.
- After 8 wrong password attempts in a minute, sign-in is paused briefly.

## Updating the invitation's look
Edit `index.html` on GitHub (the pencil icon) and commit. Cloudflare redeploys automatically within a minute. Saved replies and event details stay in the database.

## Free-tier limits
Cloudflare's free plan easily covers an invitation: D1 allows millions of reads a day, and Pages Functions allow 100,000 requests a day.
