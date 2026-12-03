# Kindra: APC SHS Advisory and Intervention prototype

Advisers turn conference notes or a corrected transcript, including Taglish, into a cited, formal case
report. The adviser reviews and approves it, then tracks every action item to completion. Urgent
concerns go straight to the guidance counselor (**Act faster**), and due and overdue action items show
up as reminders. **Homeroom meetings** get their own summary (announcements, issues, section follow-ups),
and students named in a meeting get a notice on their record. Advisers can type, **speak a voice note**,
or upload a recording or video of up to 90 minutes. A **Telegram bot** (Hermes) lets each adviser and the
counselor check and update their own follow-ups with buttons. Fictional sample data only.

**See every feature:** [FEATURE_DEMO.md](FEATURE_DEMO.md) is a step-by-step tour of the live site,
https://kindra-app-rho.vercel.app. The three-minute pitch demo is in [DEMO_GUIDE.md](DEMO_GUIDE.md).

This app merges three sources:
- the session-1 plan: redaction, student mentions, verified guardian contact and Telegram
- the `kindra-prototype` mockups: formal case report, citations, items to check, action-item status, student index and record, audit log
- the 2026 APC Campaign Brand Book

## Run it

```powershell
npm.cmd install
npm.cmd run dev        # http://localhost:3000
```

Use `npm.cmd` in Windows PowerShell, or allow scripts once with
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

With no `.env.local` the app runs in **sample mode**:
- Data lives in `.data/kindra-db.json`, seeded with 3 advisers, 8 students and the prototype's cases. Delete the folder to reset.
- The three English sample transcripts return the prototype's hand-written drafts. Other text goes through an offline rule-based drafter. Neither is a live AI, and the review screen says which one produced the draft.
- Transcription and Telegram show a clear "not configured" message.

### Run it on local PostgreSQL

1. Install PostgreSQL 14 or later (Windows installer from postgresql.org) and note the `postgres` password.
2. Add this line to `.env.local` (or `.env`), with your password:
   `DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/kindra`
3. Create the database and tables:
   ```powershell
   npm.cmd install
   npm.cmd run db:setup
   npm.cmd run dev
   ```
4. The header shows **Data: PostgreSQL**. Demo data loads the first time a page opens.

To reset the demo data, run `npm.cmd run db:reset`, then restart `npm.cmd run dev`.

Copy `.env.example` to `.env.local` and add keys to switch each part to the real service:

| Service | Variables | Notes |
| --- | --- | --- |
| PostgreSQL (local) | `DATABASE_URL` | Run `npm run db:setup` once. Takes priority over Supabase. |
| OpenAI | `OPENAI_API_KEY` | Drafting via Responses API + Structured Outputs (`lib/ai/schema.ts`), transcription via Audio Transcriptions. |
| Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Run `supabase/schema.sql` once. The app seeds demo data into an empty project. |
| Telegram | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `KINDRA_APP_URL` | **Send Telegram notification** on a case: the section, the case reference and a link to the case only. No student names or case details. |
| Hermes Telegram bot (agent API) | `KINDRA_AGENT_TOKEN`, `KINDRA_AGENT_USER`, `KINDRA_TELEGRAM_USERS` | The bot's key, the default adviser for command-line use, and which Telegram account is which Kindra user (`<telegram id>=<kindra user id>,…`, on Vercel only). Bot setup: [docs/hermes-setup.md](docs/hermes-setup.md). |
| Guest demo sign-in | `KINDRA_GUEST_PASSCODE` (8+ characters) | Adds a **Guest demo** box to the sign-in page: the passcode, then Adviser A, Adviser B, Guidance counselor or Guidance head. Guests act under a "Guest · …" name, switch roles from the header, and can use every button, but never send Gmail, Google Drive, Google Sheets or Telegram. Live AI stays on. Empty turns it off. [ADR 0009](docs/adr/0009-guest-demo-sign-in.md). |
| Urgent alerts | `ESCALATE_MINUTES` (default 15) | Minutes before an unacknowledged alert goes to the guidance head. SMS is always simulated for now. |
| Gmail (alert emails) | `GMAIL_ALERTS=on`, `GOOGLE_OAUTH_*`, optional `GMAIL_ALERT_TO_COUNSELOR`, `GMAIL_ALERT_TO_GUIDANCE_HEAD`, `KINDRA_APP_URL` | Really emails the counselor when an alert is raised and the guidance head on escalation. Run `npm run google:token` after turning it on. Recipients default to `KINDRA_USER_EMAILS`. Emails carry only the section, a reference and a link. Results go to the audit log (`email sent` / `email failed`). |
| Google Sheets (action items) | `SHEETS_TRACKER=on`, `GOOGLE_OAUTH_*`, optional `GOOGLE_DRIVE_FOLDER_ID` | One spreadsheet per section, rewritten from Kindra (one-way) when a status changes or a report is approved, or with **Update Google Sheet** on Reminders. Overdue rows are red. Restricted records are never copied. Needs the Google Sheets API and Google Drive API enabled. Sharing each sheet with its adviser is done by hand in Drive. |

## Demo script

A short version. The full tour, with every feature and what to point out, is [FEATURE_DEMO.md](FEATURE_DEMO.md).
"Switch to" means sign out and sign in with the Microsoft account listed for that role in `KINDRA_USER_EMAILS`.

1. **Ms. Ana Reyes (Adviser A)** sees only 11-STEM A on the dashboard, along with the 24-hour on-time rate, pending reports, overdue items and items with no owner.
2. Open **Jana Dela Cruz → + New report → Sample transcripts → Taglish notes: Jana and Miguel → Generate draft**. Case reports start from the student's record.
   - The draft shows Jana and Miguel as mentions with their source phrases, a guardian contact concern, a vague deadline, and items to check.
   - Open **What the AI saw** to show the placeholders.
   - Assign owners, tick the checks, and click **Approve**. Jana's history gains the case and Miguel's stays empty.
3. On Jana's record, change an action item's status, then do the **verified guardian phone update**. Both appear in the **Audit log**.
4. Choose a **career guidance** sample transcript. Click a P-number on any section to highlight its source paragraph. Speaker roles are marked `?` because they're inferred.
5. Switch to **Mr. Carlo Tan (Adviser B)**. Jana's record is now blocked. Carlos Bautista is a **Restricted** record with overdue items.
6. Switch to **Ms. Bea Lopez (Adviser C)**. Joshua Garcia has a **pending report**. Write it, and it's flagged **Late** against the 24-hour target, because the original conference time is kept.

### Act faster: urgent alerts and reminders (about 2 minutes)

7. As **Ms. Ana Reyes**, open **Jana Dela Cruz → Raise urgent alert**. Pick **Family problems at home**; the box lists what will happen. Add a short note and click **Send alert**.
8. Switch to **Ms. Liza Cruz, RGC (Guidance counselor)**. The dashboard shows the open alerts. Under **Alerts**:
   - Mikaela Santos's depression alert is already **Escalated to guidance head**, because it went unacknowledged for 40 minutes.
   - On Jana's alert, choose **Don't contact family** and pick the reason *Family may be part of the concern*.
   - On Mikaela's alert, click **Approve family contact**.
   - With Gmail on, the counselor's inbox has the alert email within seconds; its link opens this alert.
9. Open **Outbox (simulated SMS)**. The guardian SMS and call script ask for a callback and give a reference. They carry no concern and no note.
10. Switch to **Mr. Carlo Tan** and open **Reminders**: overdue, due today and the next 7 days. Change a status there.
11. Open the **Audit log** as the guidance head: every alert, escalation and family-contact decision is there.

### Homeroom meetings, voice notes and the Telegram bot (about 3 minutes)

12. As **Ms. Ana Reyes**, open **Meetings → + New meeting report → Sample transcripts → 11-STEM A homeroom → Generate draft**. Show the summary, announcements, issues with *What to watch*, agreed actions and the students mentioned. Approve it.
13. Open **Andrea Villanueva**: **Mentioned in homeroom meetings** → **Mark as seen**. Then **Reminders → Homeroom**: set a due date with **Set date**.
14. On any student, **+ New report → Record or upload → Record your voice**: speak for a few seconds, **Stop and transcribe**, then **Generate draft**.
15. On a phone, open the Kindra bot: **📋 Due now** lists that person's own follow-ups; **✅ Mark one done** → tap an item → **Once**. The bot runs on the owner's laptop, which must be on.

## Urgent alerts: rules

| Concern | Level | Family contact | Escalates if not acknowledged |
| --- | --- | --- | --- |
| Self-harm or suicidal thoughts | Crisis | After counselor approval | Yes |
| Signs of depression | Urgent | After counselor approval | Yes |
| Other mental health concern | Urgent | After counselor approval | Yes |
| Family problems at home | Urgent | After counselor approval | Yes |
| Lost interest in studying | High | Automatic SMS | No |

- Only a person raises an alert: the adviser, from the student's record. AI never raises or sends one.
- The counselor is alerted in Kindra and by SMS. Family messages are SMS plus a call script for crisis/urgent, SMS only for high.
- Messages carry only a callback request, the student's first name (family only) and a reference such as `U-1A2B3C4D`.
- The counselor can decline family contact, with a logged reason (for example, the family may be part of the concern).
- Escalation runs whenever an alert page loads, and on `POST /api/alerts/escalate` (call it every minute from a scheduler when nobody has the app open).
- Concerns come from the presenter's ballot. **Confirm them against the guidance office's protocol before real use.**

## Privacy and access

- `lib/redact.ts` replaces roster names, nicknames, surnames, student IDs/LRNs and phone numbers with placeholders before every AI call. The route refuses to call the AI if anything identifying survives.
- Advisers can open, save and update only their own advisees' records. This is enforced in every route.
- The guidance counselor and guidance head (demo users) can open every record, because they serve the whole SHS. Only they can acknowledge alerts or decide on family contact.
- Views, drafts, approvals, status changes, due-date changes, contact updates and notifications are logged, without case content.
- A student named in a homeroom meeting gets only a notice on their record, visible to staff who can open that record. Nothing is created automatically.
- On Telegram, each person acts as their own Kindra user. The bot passes the sender's Telegram ID as Telegram reports it, Kindra maps it (`KINDRA_TELEGRAM_USERS`), and every change needs an approval (Once or Deny). Unlinked accounts are refused.
- Approval requires a confirmed student, conference date and time, prepared/reviewed by, every check ticked, ambiguous names resolved, and a named owner on every action item.

**Open items for the DPO:**
- Names not on the roster still reach the AI.
- Audio, including voice notes and the sound of uploaded videos, is transcribed before redaction. It is never stored, but each part goes to OpenAI.
- The text of notes and transcripts is stored with each case so citations stay traceable, which needs a retention rule.
- Sign-in uses Microsoft Entra, but roles are assigned in an environment variable (`KINDRA_USER_EMAILS`), so changing them needs a redeploy.
- **Record access** on a student's page lets the guidance counselor or guidance head mark the record Restricted or remove it, with a reason from a fixed list (no free text, so no case details reach the audit log). Restricted adds the 🔒 label and banner, marks Drive reports RESTRICTED RECORD and keeps the student out of the Google Sheet; who can open the record doesn't change. Advisers see the label but can't change it.
- The optional guest login (`KINDRA_GUEST_PASSCODE`) is one shared passcode. Use it only with fictional data, choose a new one per event, and remove it after the demo. Guests change the same data as everyone else.
- SMS and calls are simulated (Outbox). Choosing a provider needs a decision on cost, sender name and consent.
- The urgent-concern list and the "counselor approves family contact" rule need the guidance office's sign-off.
- Meeting notices show what was said about a student, and the counselor can update any follow-up from Telegram. Both need the guidance office's sign-off.

## Tests

Start the app with `npm.cmd run dev:test` (Google Sheets and Gmail off), then run:

| Command | Covers |
| --- | --- |
| `npm.cmd run test:agent` | Agent API: keys, per-Telegram-user access, redaction, status changes |
| `npm.cmd run test:mcp` | The `kindra-followups` MCP server |
| `npm.cmd run test:meetings` | Homeroom meetings: drafting, approval rules, section access, follow-ups, notices, editing |
| `npm.cmd run test:due` | Changing follow-up due dates |
| `npm.cmd run test:audio` | Long recordings and videos: splitting, MP4/MOV reading (no server needed) |
| `npm.cmd run eval:hermes` | The Hermes agent end to end (costs a few cents; see docs/hermes-setup.md) |

## Brand

The palette comes from the APC Campaign Brand Book 2026:
- Real World blue `#35428c`
- Humanity Gold `#deac4b`
- Future Takes Shape `#f4f5f7`
- Accents: charcoal, terracotta and light gray

The book lists the dark/text color as `#62b69`, which isn't a valid hex code. The app uses navy `#262d6b` to match the swatch. Confirm the real value with the brand team.

Gotham is licensed, so **Montserrat** stands in for headlines. **Raleway** is the body font, and Georgia italic is used for accents, as the book specifies. The seal (`public/apc-seal.png`) is shown at icon size in the header, and with the slogan in the footer.

## Layout

```
app/                      pages: dashboard, students/[id], students/[id]/report/new, cases/[id], meetings, audit
app/api/                  draft, transcribe, cases, cases/[id], action-items/[id], students/[id]/contact, notify, session, alerts, alerts/[id], alerts/escalate
components/CaseWizard     notes → redact → draft → review (citations, checks, action plan) → approve
components/MeetingWizard  homeroom meeting: notes → redact → draft summary → review (issues, actions, notices) → approve
components/SourceInput    shared input step: written notes, Record your voice, upload a recording or video, samples
lib/meetings.ts           meeting rules: sections per user, follow-up status and due dates, notices
lib/audio/                browser-side recording prep: MP4/MOV sound-track reader, 2-minute parts, WAV
lib/redact.ts             placeholders in, names back out
lib/ai/                   prompt, Zod schema, OpenAI calls, rule-based sample drafter
lib/samples/              prototype transcripts + hand-written drafts, Taglish sample
app/alerts, app/outbox    urgent alerts (counselor actions) and the simulated SMS outbox
app/reminders             overdue / due today / next 7 days action items
lib/alerts.ts             alert rules: concern levels, family-contact policy, escalation
lib/store/                local JSON, PostgreSQL and Supabase stores (same interface)
db/schema.sql, db/setup.mjs  PostgreSQL schema and `npm run db:setup` / `db:reset`
lib/session.ts            Entra sign-in → Kindra user (KINDRA_USER_EMAILS) and assignment-based access
lib/drive.ts              copies approved case reports to Google Drive as Google Docs
lib/gmail.ts              emails urgent alerts and escalations to staff through Gmail
lib/sheets.ts             copies action items one-way to a Google Sheet per section (Restricted records left out)
supabase/schema.sql       same tables for Supabase (incl. urgent_alerts, alert_messages, meetings)
docs/hermes/              Telegram bot: SOUL.md, kindra plugin (per-person tools and /due /week /open), welcome hook, scripts
tests/                    API, MCP, meetings, due-date and audio tests (see Tests)
```
