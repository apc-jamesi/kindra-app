# Kindra demo guide

The three-minute pitch demo. For a tour of every feature, see [FEATURE_DEMO.md](FEATURE_DEMO.md). For the live run in
the same order as the 60-second pitch video, see [LIVE_DEMO.md](LIVE_DEMO.md).

## Live site (used for the pitch)

Open **https://kindra-app-rho.vercel.app**, typed exactly like this. Starting sign-in on a different Vercel address and
finishing on this one fails with `InvalidCheck: pkceCodeVerifier`.

- **Roles:** each person you show (adviser, counselor, guidance head) is a Microsoft account listed for that role in
  `KINDRA_USER_EMAILS` on Vercel. To "switch", click **Sign out** (top right) and sign in with the next account. A separate
  browser profile per role, already signed in, is faster during the pitch.
- **Data persists** between runs: alerts raised and decisions made while rehearsing stay. Reset before the pitch (below).
- **Rules shown are proposals:** say that the urgent-concern list and the "counselor approves family contact" rule are
  proposed and still need the guidance office's sign-off.
- **Google Sheet is one-way:** Kindra rewrites it on every update, so edits made in the sheet are overwritten. Don't
  present it as two-way.
- **OpenAI fallback:** if live drafting fails, use a sample transcript and the pre-written report demo, or remove
  `OPENAI_API_KEY` in Vercel and redeploy (a few minutes), which returns to sample mode.

### Reset the live demo data before the pitch

In PowerShell, in the project folder. Paste the Neon connection string from the Neon or Vercel dashboard yourself; never
put it in a file you commit or in chat:

```powershell
$env:DATABASE_URL = "<Neon connection string>"
npm.cmd run db:reset
Remove-Item Env:DATABASE_URL
```

Check that the output says `Dropped Kindra tables` and `Schema ready in "neondb"` (not `"kindra"`, which is your local
database). Then open the live site once: the demo data loads on that first visit.

## Local laptop (fallback)

### Prerequisites

- Windows with Node.js 20+ and PostgreSQL 14+ running locally
- `.env.local` (or `.env`) containing `DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/kindra`
- Optional: `ESCALATE_MINUTES=1` to show a live escalation; `OPENAI_API_KEY` for live drafting

### Install and run

```powershell
npm.cmd install
npm.cmd run db:setup
npm.cmd run dev
```

Open http://localhost:3000. The header should show **Data: PostgreSQL** and **SMS: simulated**.

## Test identities

Sign in with the Microsoft account listed for each role in `KINDRA_USER_EMAILS`. "Switch to" in the steps below means
sign out and sign in as that person. Accounts not listed are refused at sign-in.

| User | Role | Sees |
| --- | --- | --- |
| Ms. Ana Reyes | Adviser A | 11-STEM A |
| Mr. Carlo Tan | Adviser B | 12-ABM |
| Ms. Bea Lopez | Adviser C | 12-HUMSS |
| Ms. Liza Cruz, RGC | Guidance counselor | Every student; acts on alerts |
| Dr. Teresa Gomez | Guidance head | Every student; receives escalations |

## Three-minute demo (Act faster)

1. **(0:00–0:40)** As Ms. Ana Reyes, open Jana Dela Cruz and click **Raise urgent alert**. Pick *Family problems at home*, read out what will happen, add a note, then **Send alert**.
2. **(0:40–1:40)** Switch to Ms. Liza Cruz. The dashboard shows open alerts. Open **Alerts**:
   - Point out that Mikaela's alert was **escalated** because nobody acknowledged it.
   - On Jana's alert, click **Don't contact family** and choose the reason *Family may be part of the concern*.
   - On Mikaela's alert, click **Approve family contact**.
3. **(1:40–2:10)** Open **Outbox**. The messages have no concern and no note, only a callback request and a reference.
4. **(2:10–2:40)** Switch to Mr. Carlo Tan and open **Reminders**: overdue items first. Mark one *Done*.
5. **(2:40–3:00)** Switch to Dr. Teresa Gomez and open **Audit log**: every alert, escalation and decision, with who and when.

The original report demo (Jana and Miguel draft) is still in README.md.

## Three-minute demo (homeroom meeting and Telegram)

1. **(0:00–1:00)** As Ms. Ana Reyes, open **Meetings → + New meeting report → Sample transcripts → 11-STEM A homeroom → Generate draft**. Point out the issues with *What to watch* and the students mentioned. Approve.
2. **(1:00–1:30)** Open **Andrea Villanueva**: the meeting notice. **Mark as seen**. Then **Start a case report from this**: the notes are prefilled.
3. **(1:30–2:10)** **Reminders → Homeroom**: the meeting's follow-ups. **Set date** on one; the toast offers Undo.
4. **(2:10–3:00)** Hand a phone to a groupmate: in the Kindra bot, **📋 Due now** shows *their* section only; **✅ Mark one done** → tap an item → **Once**. Back in Kindra, the audit log shows "Hermes agent for <their name>".

Before this demo: the owner's laptop must be on with the Hermes gateway running (docs/hermes-setup.md), and each tester's Telegram account must be in `KINDRA_TELEGRAM_USERS`.

## Reset and stop (local)

- Reset the demo data: stop the server (Ctrl+C), run `npm.cmd run db:reset`, then `npm.cmd run dev`.
- Stop: Ctrl+C in the terminal running `npm.cmd run dev`.

## Integration status

| Part | Status |
| --- | --- |
| PostgreSQL (local) | Connected through `DATABASE_URL`; checked on PostgreSQL 16 |
| Urgent alerts, escalation, reminders | Built; business rules on the server |
| Gmail alert emails | Built; really sent when `GMAIL_ALERTS=on` (counselor on alert, guidance head on escalation). Counselor alert email and guidance-head escalation email both tested against a live Gmail inbox on 2026-11-26 |
| Google Sheets action items | Built; one sheet per section, one-way from Kindra, when `SHEETS_TRACKER=on`. Manual update tested live on 2026-11-26 (sheet created, rows match Kindra) and on the live site on 2026-11-30 (links shown, sheet opened by the presenter); automatic update after a status change and the Restricted filter not yet tested live. Cells carry an edit warning, since sheet edits are overwritten |
| Google Drive report save | Built; **Save to Google Drive** on an approved case, and once automatically on approval. Pressed on the live site on 2026-11-30 (C-101); the saved Doc has not been read back |
| Telegram notification | **Send Telegram notification** on a case: section, case reference and a link only. New message format tested with a sample on 2026-11-30 (delivered, link opened the case) |
| SMS / calls | **Simulated**: written to the Outbox, never sent |
| Homeroom meetings | Built (ADR 0008): summaries, section follow-ups in Reminders, student notices, editable titles. `test:meetings` 24/24 |
| Voice notes, recordings, videos | Built (ADR 0007): browser recording; uploads up to 90 minutes, including MP4/MOV, split in the browser; audio never stored |
| Due dates | Set or change any follow-up's due date, with Undo. `test:due` 5/5 |
| Telegram bot (Hermes) | Per person (ADR 0004 addendum): instant lists, buttons, mark done with approval, 7:00 digest for each person, welcome on /start. Runs on the owner's laptop |
| Sign-in | Microsoft Entra; roles from `KINDRA_USER_EMAILS`. Working on the live site since 2026-11-30 |
| OpenAI drafting | As before: live with a key, sample mode without |
| Supabase | Schema updated; store updated but not tested against a live project |

## Known limitations

- The concern list and family-contact rules come from the presenter's ballot and need the guidance office's sign-off. For the demo they are shown as proposals.
- Escalation runs when an alert page loads or `POST /api/alerts/escalate` is called. With nobody using the app, a scheduler must call that route.
- The JSON-file store moved to data version 3, so existing `.data/kindra-db.json` sample data is reseeded once.
- The Telegram bot answers only while the owner's laptop is on and the Hermes gateway is running. A missed 7:00 digest is not resent later in the day.
- `npm.cmd run db:reset` also drops the meeting tables, so meetings created while rehearsing disappear.

## One-minute demo: Gmail urgent alert

Setup: in `.env` set `GMAIL_ALERTS=on`, `GMAIL_ALERT_TO_COUNSELOR=<a test inbox you can open>` and `ESCALATE_MINUTES=1`
(also set `GMAIL_ALERT_TO_GUIDANCE_HEAD` to the test inbox, or escalations email the real address in `KINDRA_USER_EMAILS`).
Enable the **Gmail API** in the Google Cloud project that owns the OAuth client (APIs & Services → Library → Gmail API → Enable),
otherwise every email fails with "Gmail API has not been used in project … or it is disabled".
Run `npm.cmd run google:token` (approve Drive **and** Gmail), restart `npm.cmd run dev` (stop the old server first: two dev servers
sharing `.next` cause "ENOENT … .next/server/app/page.js"), and open the test inbox in a second window.
The header should show **Gmail: on**. Emails are sent from the Google account that approved `google:token`.

1. **(0:00–0:20)** As Ms. Ana Reyes, open Jana Dela Cruz → **Raise urgent alert** → *Family problems at home* → **Send alert**. The form confirms "Email sent."
2. **(0:20–0:40)** Switch to the inbox: "Kindra URGENT: guidance follow-up needed". Point out what it does **not** say: no name, no concern, no note.
3. **(0:40–1:00)** Click the link: it opens that alert in Kindra. Optionally open the **Audit log** to show `email sent`.
