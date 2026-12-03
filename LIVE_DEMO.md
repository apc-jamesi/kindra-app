# Kindra live demo

The live run on https://kindra-app-rho.vercel.app, in the same order as the 60-second pitch video. About 6–8 minutes.
For the shorter three-minute demos and resetting the live data, see [DEMO_GUIDE.md](DEMO_GUIDE.md). For every feature,
see [FEATURE_DEMO.md](FEATURE_DEMO.md).

## Before you start

- **Two browser profiles, both signed in:** Profile 1 as Adviser A, Profile 2 as the guidance counselor. In Microsoft
  Edge, first turn off **Automatic profile switching** (`edge://settings/profiles/multiProfileSettings`), or the
  counselor's Microsoft sign-in opens in Profile 1. A different browser for the counselor also works.
- **Extra tabs in Profile 1:** the counselor's test Gmail inbox, the 11-STEM A Google Sheet, and the Drive folder
  **Kindra case reports**.
- **Microphone:** allow it once in Profile 1 (**+ New report → Record or upload → Record your voice**, then **Discard**),
  so the permission pop-up doesn't appear on stage.
- **Telegram:** the phone open on the Kindra bot, with the owner's laptop on and the Hermes gateway running.
- **Backup draft:** in a spare tab, generate the meeting draft from step 5 and leave it unapproved, in case the live AI
  is slow.
- **Leftovers from rehearsal:** check **Alerts** (resolve old ones) and Telegram's **📋 Due now** (set a due date to today
  on one item if it's empty). A full reset is optional; see [DEMO_GUIDE.md](DEMO_GUIDE.md).

## The run

### 1. The problem

**Say:** advisers write up conferences after hours; notes are scattered across notebooks, Excel and Word; follow-ups
rely on memory; urgent concerns reach the counselor late.

**Do:** no clicks, or show the deck's problem slide.

### 2. Meet Kindra

**Say:** "Every advisee and every follow-up in one place."

**Do:** in Profile 1, open **Students**. Point out the tiles and that you see only 11-STEM A.

### 3. Case report

**Say:** "Notes become a cited case report, and names never reach the AI."

**Do:**

1. Open **Jana Dela Cruz → + New report → Sample transcripts → Taglish notes: Jana and Miguel → Generate draft →**.
2. While it drafts, say what's in the notes: Taglish, "Migs", a new phone number.
3. Open **What the AI saw (redacted)** to show `[STUDENT_1]` and `[PHONE]`.
4. Click a **P-number** chip to highlight its source paragraph.

### 4. Voice notes

**Say:** "Or just speak. Recordings and videos up to 90 minutes work too."

**Do:** **← Back to notes → Record or upload → Record your voice**. Say one sentence, then **Stop and transcribe**.

### 5. Homeroom meeting

**Say:** "Homeroom meetings: summary, issues and agreed actions."

**Do:**

1. Go to **Meetings → + New meeting report → Sample transcripts → 11-STEM A homeroom → Generate draft**.
2. Scroll to **Issues raised**, **Agreed actions** and **Students mentioned**.
3. Tick **Items to check** and set any missing owners.
4. Click **Approve meeting summary**. The banner reads "N follow-ups added to Reminders…".

### 6. Student notice

**Say:** "Students named in a meeting get a notice, for staff only."

**Do:** open **Andrea Villanueva → Mentioned in homeroom meetings → Mark as seen**.

### 7. Reminders

**Say:** "Every follow-up has an owner, a due date and a status."

**Do:** go to **Reminders → Homeroom**, click **Set date** on one item, pick a date and **Save**. Point out the Undo
toast.

### 8. Google Sheets

**Say:** "Each section's tracker stays updated in Google Sheets."

**Do:** click **Update Google Sheet**, then switch to the Sheet tab and refresh. Point out overdue rows in red and the
**About** tab. Say it's one-way: edits made in the sheet are overwritten.

### 9. Telegram

**Say:** "And on Telegram, each person sees only their own items."

**Do:** on the phone, tap **📋 Due now**, then **✅ Mark one done**, tap an item and tap **Once**. The bot replies
"… is now Done."

### 10. Urgent alert

**Say:** "Urgent alerts reach the counselor at once."

**Do:**

1. In Profile 1, open **Miguel Santos → Urgent concern? → Raise urgent alert**.
2. Pick *Family problems at home*, read the box aloud, and add a note such as "Quiet and withdrawn in class all week."
3. Click **Send alert**. It confirms "… Email sent."

### 11. The counselor decides

**Say:** "The counselor decides on family contact."

**Do:** in Profile 2, open **Alerts**. On Miguel's alert, click **Acknowledge**, then **Approve family contact**. It now
reads "Family contacted (simulated SMS)".

### 12. Gmail

**Say:** "The email never includes the student's name."

**Do:** switch to the Gmail tab and refresh. Open **Kindra URGENT: guidance follow-up needed**. Point out that it shows
no name, no concern and no note, only the link.

### 13. Google Drive

**Say:** "Approved reports are saved to Google Drive."

**Do:** in Profile 1, open **Andrea Villanueva → case C-101 → Save to Google Drive**. Switch to the Drive tab, refresh,
and open the new Doc.

### 14. Audit log

**Say:** "Every view and change is in the audit log."

**Do:** in Profile 2, go to **Audit log**. Point out the alert, the email sent, the family-contact decision, the Drive
save, and "Hermes agent for …" from the Telegram step.

### 15. The ask

**Say:** "Let's pilot Kindra with homeroom advisers this term."

**Do:** show the closing slide, or say the live link.

## Let the audience try it

1. Before the event, in Vercel → the Kindra project → Settings → Environment Variables, add `KINDRA_GUEST_PASSCODE`
   (8+ characters, a new one per event) and redeploy.
2. At the end, show the live link and the passcode. On the sign-in page, under **Guest demo**, visitors type the passcode
   and pick **Adviser A**, **Adviser B**, **Guidance counselor** or **Guidance head**. They can switch roles from the header.
3. Guests can use every button, but nothing is emailed, saved to Google or sent to Telegram. Live AI drafting still works
   and uses OpenAI credits. Their changes land in the same live data, under names like "Guest · Adviser A".
4. After the event, delete `KINDRA_GUEST_PASSCODE` in Vercel and redeploy. Guests already signed in lose access too.

## Things to remember on stage

- **Acknowledge the alert quickly** (step 11). If it sits too long, it escalates and the guidance head gets an email
  too.
- **Real names show on the live site** in the header and the audit log. The pitch video used a display name only for
  the recording.
- **Say the alert rules are proposals.** The concern list and the "counselor approves family contact" rule still need
  the guidance office's sign-off.
- **SMS is simulated.** Nothing reaches a real phone. If asked, show **Outbox (simulated SMS)**.
- **If the AI is slow or fails:** use the backup tab for the meeting. For the case report, show C-101 instead of a new
  draft.
- **If the Telegram bot doesn't answer:** the owner's laptop or the Hermes gateway is off. Skip that step and describe
  it, or play the video's Telegram part.
