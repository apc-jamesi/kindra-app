# Kindra: workflow status

| Field | Value |
|---|---|
| Current stage | Built and hosted; preparing the pitch demo on the live site (2026-11-30). Next-phase "Act faster" build from 2026-11-25 plus Gmail, Sheets, Drive, Telegram and Entra sign-in |
| Pitch status | Adviser deck (5 slides, 2026-11-25): https://claude.ai/artifact/CvT2cmt4zpK7sg3RbFPeJK. Not yet delivered, and slides 3–5 are out of date (they predate alerts, reminders, sign-in and the integrations). Developer pitch for the FDE training cohort (2026-12-01, current features only): deck https://claude.ai/artifact/D8L5SJ4rL98qGJNoRpbYYR (12 slides), handout `REPORT-2026-12-01.md`/`.pdf`. Not yet delivered |
| Demo | On the live site (user's decision, 2026-11-30): https://kindra-app-rho.vercel.app, steps in DEMO_GUIDE.md "Live site". Live OpenAI (`OPENAI_API_KEY` set on Vercel). Not rehearsed |
| Client feedback | None from advisers yet. Presenter's own ballot: B, C, A, E, D (see SOURCE_NOTES.md). Adviser ranking to be collected at the pitch |
| Repository target | `github.com/apc-jamesi/kindra-app` (personal account, not the `apcdevs-repo` org; move not decided) |
| Pull requests | #8 Hermes follow-ups agent merged 2026-12-01 (`6dab981`). Earlier, all merged 2026-11-30: #5 Telegram link, #3 Sheets + Drive, #1 MCP servers, #2 Gmail (into `main` as `4785a84`), #4 remove bundled skill (`main` = `96a0a76`). None open |
| Checked commit | `500b9fc` (tree identical to `main` before #4): `tsc`, `eslint .` and `next build` passed on Windows; Vercel preview build passed |
| Hosting | Live 2026-11-30: https://kindra-app-rho.vercel.app (Vercel project `kindra-app`, team "apc-jamesi's projects", Neon free database `neondb`). Production now deploys from `main` automatically: `dpl_Gc55ajbMyGQmsXERAgwwBLTzq8dT` @ `96a0a76`, READY, aliased to kindra-app-rho; `/` → `/signin` (307), `/signin` 200, provider `microsoft-entra-id`. Earlier: `dpl_7JAQKmNDfbis269ccRT4s3EmVsBZ` from `feature/sheets-action-tracker` @ `1e0f9d1`. Build passed; schema applied on Neon; `/` redirects to `/signin` (200); Entra provider served. Sign-in verified on the live site (see the integration table). Vercel production branch is `main` |
| Validation evidence | 2026-11-25, in a Linux cloud copy with Node 22 and PostgreSQL 16: `tsc --noEmit` passed, `eslint` passed, `next build` passed. API checks covered raise, deny for another adviser (403), deny for an adviser acknowledging (403), withhold without a reason (400), approve, approve twice (409), and escalation once under 6 concurrent calls. Browser flow checked for adviser, counselor and guidance head, with no console errors. Existing report save, case update, item status and contact change were rechecked on PostgreSQL, and local-file mode was rechecked. The OpenAI key was not tested. 2026-11-30 on the user's Windows laptop (Node 26), branch `feature/telegram-case-link`: `tsc --noEmit` passed, `eslint .` passed, `next build` passed. API and browser checks not rerun |
| Engineering standard used | Project-root `FDE_TECH_STACK.md` (copy of the v1 package snapshot) |

## Done

- FDE Intake v1 skill installed at `.claude/skills/fde-intake/` (installer checksums verified). Removed from the repo by #4 on 2026-11-30; the skill is now installed per user.
- `FDE_TECH_STACK.md` copied to the project root.
- Five-slide deck built from DECK_OUTLINE.md.

## Open before the pitch

- Rehearse the demo on the venue network. Fallback for an OpenAI failure: remove `OPENAI_API_KEY` from the environment and restart the dev server, which returns to sample mode.
- Print the ranking ballot: https://claude.ai/artifact/JBUXLaoSrsEvY78fwkxZ3L (it currently holds the presenter's answers; clear them or duplicate the doc before printing blank copies).

## Next-phase build (2026-11-25)

- Ranking used: the presenter's ballot (B Act faster first). Advisers' own ranking is still to be collected.
- Added: local PostgreSQL store (`DATABASE_URL`, `npm run db:setup`), urgent alerts with counselor approval for family contact, escalation to the guidance head, a simulated SMS outbox, and a Reminders page. See DEMO_GUIDE.md and docs/adr/0001–0003.
- Simulated: SMS and calls. Demo: sign-in switcher (later replaced by Microsoft Entra sign-in; roles from `KINDRA_USER_EMAILS`).

## Integrations added after 2026-11-25 (on branches, see PRs)

- Gmail emails for urgent alerts and escalations (live test to test inboxes recorded in `.env` notes, 2026-11-26).
- MCP servers for GitHub, Postgres, Telegram and Vercel (`.mcp.json`).
- Google Sheet per section for action items; save an approved case report to Google Drive.
- Entra sign-in keys are set locally.

### Google integration evidence (checked 2026-11-30)

| Integration | Status | Evidence |
|---|---|---|
| Gmail alerts | Verified locally and hosted | First send on 2026-11-26 failed (Gmail API disabled in the Cloud project), then fixed. Hosted, 2026-11-30: read back with the Gmail connector (signed in as the test inbox): ESCALATION `U-0001` at 13:34:57 UTC and URGENT `U-73CAA35E` at 13:39:23 UTC, both linking to `https://kindra-app-rho.vercel.app/alerts#…`, no student name or concern in the body |
| Sheets tracker | Verified hosted (by the presenter) | Local: 2 `Google Sheet updated` (3 items each) on 2026-11-26. Hosted: **Update Google Sheet** pressed 13:58 UTC on 2026-11-30; the user reports the panel showed the sheet links and the sheet opened. The claude.ai Sheets connector is a different Google account, so it was not read back from here. The user also edited values in the sheet: those edits are overwritten on the next update (one-way by design) |
| Drive report save | Pressed on hosted, not read back | The user reports pressing **Save to Google Drive** on C-101 on 2026-11-30. The resulting Doc and the audit entry have not been seen |
| Telegram notification | Verified hosted (by the presenter) | New message (section, reference, link): sample sent 2026-11-30 to the test chat, and the user confirmed it arrived and the link opened the case. After the deploy from `main`, the user pressed **Send Telegram notification** on the live site and reported that it works |
| Entra sign-in (hosted) | Working | Vercel logs 2026-11-30 13:34–13:39 UTC: one callback failed with `InvalidCheck: pkceCodeVerifier` (sign-in started and finished on different hosts), then signed-in requests to `/reminders` and `/api/draft` |

## Resume log

- 2026-11-30 `resume`: records refreshed. User asked to host on Vercel. Decided: personal course project, so hosted on the user's own Vercel team (not an IT handoff); public repo confirmed; Neon free tier; all app keys move except `GITHUB_PERSONAL_ACCESS_TOKEN` (tool-only) and the localhost `DATABASE_URL`. Pushed `1e0f9d1` (`vercel-build` applies the schema when `DATABASE_URL` is set). `create_git_project` failed: the Vercel GitHub app is not installed on the account. Waiting on the user: install it, add Neon, import env keys. Then done by the user; project created, `KINDRA_APP_URL` and `AUTH_URL` set for production, deployed and smoke-checked (see Hosting). Next: user adds the Entra redirect URI, then sign in and check demo data seeds on Neon.
- 2026-11-30 `resume` (2): Entra redirect added by the user; hosted sign-in works. Checked Google integrations (table above): Gmail verified locally, Sheets written but unconfirmed, Drive save never run, none yet exercised on the hosted site.
- 2026-11-30 `resume` (3): records match GitHub (PRs #1–#4 open, none merged; branch clean at `79384f5`, in sync with origin). Hosted env (names only): `SHEETS_TRACKER`, `GOOGLE_DRIVE_FOLDER_ID` and `GOOGLE_OAUTH_*` set for production. Hosted runtime logs, last 30 min: no `/api/sheets` or `/api/cases/*/drive` calls. The `postgres` MCP server reads the local database, not Neon, so hosted results are read from the app's audit trail or the destination itself. Waiting on the user to trigger both on the hosted site.

- 2026-11-30 `feature` (Telegram link): the user asked, in their words, "maybe there needs to be a link here and more info so its easier to follow for me when i receive a tg message", about the old text "A new advisory report was saved. Open the advisory app to review it." Built on `feature/telegram-case-link` (from `79384f5`): the message now carries the section, the case reference and a link to `/cases/<id>`, plus a privacy line, with Telegram's link preview turned off. Same content rule as the alert emails. It still keeps out what the PDF bans (student names, case details, guardian contacts), but it is no longer a fully generic message, because the section is named. Not yet confirmed with the client. Checks: `tsc --noEmit` passed; `eslint` on the changed files passed. The message builder (`lib/telegram.ts`) was run directly with C-101 / 11-STEM A, the privacy check found no student name, alias or phone, and a sample went to the test chat (Telegram `ok`, message 5, private chat, stored text identical, link recognised). The app's own route was not run: local sign-in needs Entra in a browser. Not committed or deployed.
- 2026-11-30 `resume` (4): hosted runtime logs 13:38–14:08 UTC show `POST /api/sheets` at 13:58:46 (no application error logged, only the `pg` sslmode deprecation warning; the result is in the Neon audit log, which is not readable from here) and `/cases/C-101` opened at 13:59 and 14:07, but no `/api/cases/C-101/drive` and no `/api/notify` call. Sheets: triggered on hosted, outcome unread. Drive and Telegram: not yet pressed on hosted. **Correction:** the user did press Save to Google Drive. Vercel runtime logs only list requests that write output, so a missing path there is not evidence that a call was not made.
- 2026-11-30 decisions (user): Telegram sample and link work; Sheets links shown and sheet opened; Save to Google Drive pressed. Demo on the live site. Merge all of the user's open work. For the guidance-office questions, the user asked Claude to decide: keep the urgent-concern list, the "counselor approves family contact" rule and the Telegram content (section, reference, link) as built, and present them as proposals pending the guidance office's sign-off. No code change. DEMO_GUIDE.md now has a "Live site" section (exact address, role switching by signing out, reset, one-way sheet, OpenAI fallback).
- 2026-11-30 `resume` (5) and `plan`: user asked to connect Kindra to a Hermes agent, related to their Session 3 lab (support triage agent on the course's `hermes_shim`, `Documents/FDE/labs/session-3`, 5/5 evals re-run and identical). Recommended feature: due and overdue follow-ups on Telegram (read-only list + mark done), not alert triage (ADR 0003). Hermes Agent v0.23.5 (Microsoft Store) is installed; config is in `%LOCALAPPDATA%\hermes` (Anthropic `claude-fable-5-2`, gateway running, no platforms, no MCP servers, no fallback). Plan written: `PLAN.md` on branch `feature/hermes-followups` from `main` @ `32b10aa`. Nothing built.
- Merge plan (top-down, so `main` gets one production deploy of the complete app): #5 Telegram → `feature/sheets-action-tracker`; #3 → `feature/mcp-servers`; #1 → `feature/gmail-alert-emails`; #2 → `main`; then #4 → `main`. All merge commits. The stack is linear (`main` ⊂ gmail ⊂ mcp ⊂ sheets ⊂ telegram), and #4 touches only `.claude/skills/`, which no other branch changes. The schema uses `if not exists` throughout, and `vercel-build` never resets data.

## Next action

1. ~~Merge the PRs and confirm the production deploy from `main`~~ Done 2026-11-30: merged top-down as planned (each merge used the expected head SHA; the Gmail branch was diffed against the tested `500b9fc` before #2 went to `main`: identical). Two production deploys from `main` (`4785a84`, then `96a0a76`), both READY. The Drive Doc was not visible to the claude.ai Drive connector (different Google account).
2. ~~Press **Send Telegram notification** on the live site~~ Done (user: "telegram works"). Still open: check that the Drive Doc for C-101 exists (Drive folder or the case's audit trail).
3. Rehearse DEMO_GUIDE.md "Live site" twice, with one Microsoft account per role shown; then reset the live data before the pitch. Roles (2026-11-30): the user supplied six real APC test accounts. `KINDRA_USER_EMAILS` on Vercel (production and preview) now maps one account each to `adviser-a`, `adviser-b`, `adviser-c` and `counselor`, and two to `guidance-head`. The presenter holds `adviser-a` and `counselor`, so the alert flow can be shown alone. The addresses are kept only in Vercel, never in this public repo. This replaced the previous list, and it applies from the next deploy.
3a. FEATURE_DEMO.md (added 2026-11-30 at the user's request: "create a comprehensive read me demo that shows all the features of this project"): a 12-part tour of the live site, about 35 minutes, linked from README and DEMO_GUIDE. Written from the code; not yet run end to end as written.
4. Print the ranking ballot (clear the presenter's answers first).
5. After the pitch: record adviser feedback and ranking; ask the guidance office to confirm the proposed rules.
6. Hermes follow-ups (PLAN.md): decisions D1, D2, D4, D5 made (D3 bot reuse open). Slice 1 (agent API) built on `feature/hermes-followups`, local only, not pushed. Evidence 2026-11-30: `tsc --noEmit`, `eslint .`, `next build` passed; `npm run test:agent` 10/10 against `npm run dev:test` with local PostgreSQL (401 without/with wrong token, browser route still 401 without sign-in, only adviser A's items, no identifiers in any bucket incl. a planted item full of them, 403 + unchanged for A-1021, 400 for other statuses/bad id, 404 unknown, Done audited as "Hermes agent for Ms. Ana Reyes"). Not checked: the browser status change on /reminders after the refactor (needs an Entra sign-in). **Side effect:** the first test run used `npm run dev` with `SHEETS_TRACKER=on`, so the shared "Kindra action items – 11-STEM A" sheet likely holds local test data (A-1011 Done, a test row A-9901). Fix: press **Update Google Sheet** on the live site's Reminders as adviser A. D3 decided: two bots, the user creates the Hermes bot. Slice 2 (MCP server `scripts/mcp/kindra-followups.mjs`) built: `npm run test:mcp` 9/9 over stdio against `npm run dev:test` (two tools with read-only/write annotations; another adviser's item gives a clear "Not allowed" tool error; bad ID/status rejected before calling Kindra; own item changed then "nothing changed" on repeat; simulated first-call failure then success; wrong token reported without echoing it; Kindra down reported; refuses to start without settings). `npm run test:agent` 10/10 again; the existing `postgres` MCP server still lists its tools after the `lib.mjs` change. A test clean-up bug left A-1011 as Done once; fixed and restored to the user's last state (In progress, 2026-11-26). Next: slice 3 (Hermes config). The Telegram bot token must not go into the running gateway until Hermes's built-in tools are limited for Telegram.
   - 2026-12-01 slice 3 done: Hermes profile `kindra` with only the `kindra-followups` MCP tools on cli and telegram, all built-in tools off, `trust: untrusted`, `max_turns: 3`, fallback `claude-sonnet-5-5`, memory off, Kindra instructions in `SOUL.md`; the copied `OPENCODE_ZEN_API_KEY` was removed from the profile. Verified with live runs (see PLAN.md change notes and `docs/hermes-setup.md` section 3). The user created the Hermes Telegram bot (token kept by the user). Next: the user adds `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ALLOWED_USERS` to the profile's `.env`, then gateway restart and slice 5 checks; slice 4 evals after.
   - 2026-12-01: the user added the bot settings (checked by format only; a different bot from Kindra's). The bot `getMe` worked with group joining off. Gateway restarted; Telegram connected in polling mode for profile `kindra`. Waiting on the user's four Telegram checks. `resume`: branch pushed (scanned first: no secrets, emails or personal names) and **draft PR #8** opened against `main`; the Vercel preview build passed. Not to be merged until slices 4–5 pass.
   - 2026-12-01 slice 5 (local Telegram) done. The user reports that the checks and the live **Update Google Sheet** cleanup all worked. Logs and the database confirm: due list, approval card, A-1013 Done (audited), clarify on "Mark it done". The user picked "Always" on the card, so A-1011 changed without a prompt. Grant cleared (`command_allowlist: []`), gateway restarted, Telegram reconnected; the guide now says "Once". A-1011 and A-1013 restored. AC9 (other account ignored) not evidenced. Next: slice 4 evals.
   - 2026-12-01 `advise` → `report` + `pitch`: the user asked whether the pitch needs updating. Advice: a current-state report rather than a new pitch. The user chose a pitch for the other developers in their FDE training, current features only. Made: `REPORT-2026-12-01.md` and `.pdf` (5 pages, read back) and a 12-slide deck (link in the Pitch status row). No slide preview was possible (no Playwright on the laptop); slides were sized by hand.
   - 2026-12-01 quick checks before merging PR #8:
     - **#3, browser status change after the refactor: PASS** (9/9 on a local production build with Sheets and Gmail off). With a locally minted adviser A session (Auth.js JWT signed with the local `AUTH_SECRET`, not a browser click), checked:
       - the Reminders page renders adviser A's items and not adviser B's;
       - `PATCH /api/action-items/A-1012` → Done, audited as the session user;
       - Blocked is still allowed on the browser route;
       - A-1021 (adviser B) → 403 and unchanged;
       - an unknown status → 400; no session → 401;
       - A-1012 restored. Audit rows from the test session stay in the local database.

       **Finding (pre-existing, dev only):** under `next dev`, the page's React stream sometimes carried the raw rows of every action item, all advisers included. They are debug info for the awaited `listActionItems()` inside `navCounts` (`lib/alertViews.ts`), which the layout calls. Seen once in about 6 dev loads. A production build showed it in 0 of 20 loads (`/reminders` and `/`). The live site is a production build. Do not demo from `npm run dev` with browser devtools open.
     - **#2, other Telegram accounts ignored: code and config only.** Hermes v0.23.5 `gateway/authz_mixin.py`: with `TELEGRAM_ALLOWED_USERS` set, only listed IDs are authorised, unless allow-all, global or group allowlists or an approved pairing widen it; none is set (both Hermes `.env` files, user environment, config), there are no approved pairings, and unknown DMs default to "ignore". The live test from a second account is still to be done by the user.
   - 2026-12-01 two more people added to the bot, read-only: one admin (the owner), and `start` allowed after a classmate's `/start` was refused. Tool search was turned off in the `kindra` profile: it spent one of three rounds per message on a lookup. The classmate's test worked at 10:32 (5.6 s and 6.3 s).
   - 2026-12-01 **slice 4 evals: 7/7, twice** (`npm run eval:hermes`, about US$0.09 a run, results in `evals/hermes-followups/results.json`). The results file holds no identifiers, emails or paths. Data was restored after each run. `docs/agent-pattern.md` recommends a single agent. Next: mark PR #8 ready and merge (user's decision); optional slice 6 (live site).
   - 2026-12-01 the user said "do the optional and merge what you think is needed":
     - **PR #8 merged** (`6dab981`). Production `dpl_28rydXQxySN7EqTgYwTTVA8KxJcv` READY on kindra-app-rho.vercel.app.
     - **Agent on the live site** (slice 6). Vercel: `KINDRA_AGENT_USER` (plain) and `KINDRA_AGENT_TOKEN` (sensitive), both production only. The bot profile → live with its own key. Local and eval use a different key, after a laptop-side swap: the user had pasted the laptop key into Vercel.
     - **Live checks:** 401 without a key or with a wrong one; 3 overdue items for 11-STEM A, with no IDs or phones; A-1021 → 403; the `-z` answer came from live data.
     - Auto-start is not done: the permission classifier blocked creating a scheduled task, so the user can run `hermes gateway install --start-on-login --no-start-now`.
     - **Eval wording fix** on `fix/hermes-due-wording`. An unrequested 10:48 run went 6/7: "what's due today" was read as today-only and missed the overdue items. After the fix, 7/7 twice.
     - Later the same day:
       - The user ran `hermes gateway install --start-on-login --no-start-now`; the `Hermes_Gateway` task is Ready, with a logon trigger.
       - Deck trimmed to Kindra and Hermes/Telegram slides only (lessons and lab-map removed) and updated for the live agent.
       - **Hermes cron jobs** (no-agent scripts, owner's chat only): morning digest on weekdays at 7:00 Manila, delivered on a triggered test run at 11:19:35; health check every 30 minutes, silent while healthy. The alert and recovery paths were tested on a copy. Setup: `docs/hermes-setup.md`, "Scheduled jobs".
     - **Cron jobs switched to the agent** at the user's request ("make them think"):
       - Scheduled runs limited first to `platform_toolsets.cron: [kindra-followups]`; by default they had every built-in tool, terminal included.
       - The digest agent calls `list_due_items` and writes the digest with a reasoned "do first". Delivered at 11:30:55.
       - The health check is agent plus monitor script. It was `[SILENT]` on its first ok run, and later runs were suppressed with no model call. Problem and recovery replies were checked with a temporary local job, then removed.
     - Claude stopped the user's own local `npm run dev:test`, wrongly believing it needed a restart for the new key. It had already reloaded `.env`. A new local test server runs from Claude's session.
   - 2026-12-01 `ui` (fde-ui-ux): shadcn/ui adopted for one flow, status-change toasts with Undo in `ActionItemsTable`, on branch `feature/shadcn-status-toast` (ADR 0005). The init changes that would alter the look were removed (Geist font, radius scale, global base layer, neutral and dark palettes); the shadcn tokens are mapped to APC colours. Checked in headless Edge: Reminders, student and phone-width screenshots pixel-identical before and after; keyboard change and Undo; simulated 403; two quick changes; reduced motion. Pre-existing, not fixed: at phone width the header nav and the follow-up table overflow horizontally.
   - 2026-12-01 `ui` (fde-ui-ux): "the adviser's ledger" look and motion system on `feature/ui-refresh` (ADR 0006). It builds on ADR 0005 (shadcn), with the status Select and flag Badges in the follow-up table. Verified in headless Edge, keyboard only: menu, Escape, change, Undo, error toast, row flash, drafting panel (request held, no AI call), alert form unfold, loading skeleton, reduced motion, phone width. No local `next build` (shared `.next` with the owner's dev server); the Vercel preview build covers it.
   - 2026-12-01 `ui` (fde-ui-ux): minimal revision of the ADR 0006 look on `feature/ui-refresh`, at the owner's request ("more minimalistic and professional… not typical AI-generated"). Same colours, fonts and motion. Sections replace boxed cards, status is dot plus text, the header is white with a blue band, the KPI row is a ledger line, and the services line moved to the footer. The phone-width header no longer wraps (the menu scrolls sideways). Checked with screenshots of all eight pages plus phone width in headless Edge; tsc and eslint pass. Pre-existing, not fixed: the follow-up table is cramped at phone width.
   - 2026-12-02 `ui` (fde-ui-ux): at phone width (under 640 px) the follow-up table in `ActionItemsTable` is now a list. Each item shows the action at full width, the flag, then case, owner and due date, and the status menu, so the table no longer squeezes into a narrow column. Wider screens keep the table; both use the same status menu and flag. Checked in headless Edge: phone screenshot of Reminders, desktop student page unchanged, and the keyboard flow (open, Escape, change, Undo, simulated 403, phone menu with reduced motion) passes. All test changes restored.
   - 2026-12-02 `feature` (fde-ui-ux): long recordings (ADR 0007) on `feature/long-recordings`. Before this, uploads over about 4.5 MB failed on the live site: Vercel rejected them (`FUNCTION_PAYLOAD_TOO_LARGE`, confirmed with a 5.1 MB file), although the screen said 25 MB. Now the browser decodes the recording to 16 kHz mono, cuts it at pauses into parts of at most 2 minutes (3.8 MB WAV each), and sends three at a time to the unchanged `/api/transcribe`, with progress, Cancel and resume after a failure; the audio is still never stored. Drafting now accepts 150,000 characters (was 40,000) and a report keeps up to 1,000 paragraphs (was 400). Verified: `npm run test:audio` 10/10; headless Edge against local Kindra with a fictional 60-minute, 151 MB WAV: 31 parts, largest 3,839,244 bytes, all HTTP 200, about 70 s; transcript 41,665 characters in 248 paragraphs; OpenAI draft generated in 15 s (not saved). tsc and eslint pass.
   - 2026-12-02 `feature`: video uploads (ADR 0007 addendum) on `feature/video-recordings`. MP4, MOV and M4A are read in pieces: the new `lib/audio/mp4.ts` finds the AAC sound track (ordinary or fragmented files), reads only the audio frames in windows, and WebCodecs decodes them to 16 kHz mono, with no size limit (90-minute limit kept). Other formats keep whole-file decoding up to 500 MB. Transcripts keep the transcriber's turn breaks. Verified:
     - `npm run test:audio`: 20/20.
     - Frames identical to ffmpeg's packet MD5s for six files, including a 1-hour 1.75 GB video (155,041 frames).
     - Headless Edge on a test page serving the same modules: the 1-hour video's sound read in 13.8 s, 31 parts under 3.9 MB; the decoded MP4 part transcribed word for word via local `/api/transcribe`.
     - After the owner restarted the dev server: the Kindra wizard with the 1-hour 1.75 GB MP4 (placeholder transcription) took the sound out in about 11 s with WebCodecs (no fallback), and sent 31 parts (largest 3,839,244 bytes, all HTTP 200) in 28 s in total. Merged at the owner's request.
   - 2026-12-02 `feature`: homeroom meetings (ADR 0008) on `feature/homeroom-meetings`, planned with the owner's answers.
     - "New report" is now **Meetings**: a section meeting summary with announcements, issues (reach and what to watch), agreed section follow-ups (Reminders, "Homeroom") and students mentioned.
     - Each mention becomes a notice on the student's profile (staff only), with Mark as seen and "Start a case report from this". Nothing is created automatically.
     - The one-student case report moved to the profile (`/students/[id]/report/new`), and old links redirect.
     - Three additive tables. Advisers may use the sections of their advisees; the counselor and guidance head may use all sections.
     - Verified: `test:meetings` 19/19; `test:agent`, `test:mcp` and `test:audio` unchanged; headless Edge walkthrough of draft, approve, notices, mark seen, Reminders and phone width.
     - One fictional meeting, M-B0F090 (11-STEM A), was left in the local database for the owner to look at.
   - 2026-12-02 `feature`: voice notes (ADR 0007 addendum), added to PR #16 because they live in the shared input step. **Record your voice** in "Record or upload" records in the browser, then transcribes automatically with a dictation hint. Further notes are appended, and the last one can be played back. Verified in headless Edge with a fake microphone: record, pause and resume, stop and transcribe (16 s in about 3 s), append, and the blocked and missing microphone messages. tsc and eslint pass.
   - 2026-12-02 `feature`: edit a meeting's title and description from the Meetings list or the meeting page (ADR 0008 addendum), on `feature/edit-meetings`. Audited; citations kept; section access rules as for meetings. `test:meetings` 23/23; checked in Edge with the keyboard (Escape, Enter), the toast, the updated list and a row click.
   - 2026-12-02 `status` then `feature` on `fix/agent-today-date`:
     - **Due dates can be set or changed** on any follow-up (Set date / Change, toast with Undo), for items agreed as "this week" or with no deadline.
     - **The agent API returns today's date (Manila) and a due label per item**, so the bot stops guessing dates. The owner's example "Tue, Dec 1" was from 1 Dec 12:30, so it was right at the time.
     - Tests: `test:due` 5/5, `test:meetings` 24/24, `test:agent` 10/10, `test:mcp` 10/10; Edge checks pass.
     - Found: **the Hermes gateway has been down since about 1 Dec 13:00**: no scheduler, so no digest on 2 Dec and no health checks. The `Hermes_Gateway` task is Ready, not running.
     - The live `SOUL.md` and the digest prompt are to be updated after the deploy.
   - 2026-12-02 PR #18 merged at the owner's request; production READY.
     - The live agent API returns "Wednesday, December 2, 2026" and a due label per item.
     - Live `SOUL.md` updated (backup `SOUL.md.before-today-date`); digest prompt edited.
     - CLI check: the bot opened with "Today is Wednesday, December 2, 2026 (Manila time)".
   - 2026-12-02 **Hermes gateway restored** at the owner's request.
     - **Cause:** the `Hermes_Gateway` task could never start it, because the Store build's Python is "Permission denied" outside the app. The gateway Claude started by hand on 1 Dec was killed when Claude's session ended, around 12:53. So there was no digest on 2 Dec and no health checks.
     - **Fix:** the launcher now calls the `hermes.exe` app alias (original kept as `.before-alias-fix`), and the gateway was started with `schtasks /Run`. Telegram connected at 16:15; the scheduler ticks 3 profiles. Next digest: 3 Dec, 07:00.
     - Documented in `docs/hermes-setup.md`.
   - **Found, not fixed (owner's decision):** follow-ups from cases approved in the app have IDs like `C-4F980B-A1`, but the MCP tool and the agent API accept only `A-<digits>`. The bot can list those items but not mark them Done.
   - 2026-12-02 `feature`: **Telegram buttons** for the Kindra bot, at the owner's request ("buttons so that it will not be super hard to control it").
     - Instant quick commands `/due`, `/week`, `/overdue` and `/open`: exec, no model call, list script in the kindra profile, defined in the default profile's config.
     - "✅ Mark one done": `clarify` buttons for choosing the item, then approval. `max_turns` is now 5; `SOUL.md` rule 7.
     - A persistent keyboard and a chat-only Menu, installed for the owner's chat only (`telegram_buttons.mjs`).
     - Configs backed up (`config.yaml.before-quick-commands`, `profiles\kindra\config.yaml.before-buttons`); gateway restarted 16:49 with no config warnings.
     - Checked: the list script against live Kindra (`due`, `open`). The taps in Telegram are the owner's to try.
   - 2026-12-02 `feature`: **per-person Telegram bot**, at the owner's request. Mapping: owner = adviser-a, groupmate who chatted on 1 Dec = adviser-b, the other groupmate = counselor; digests for everyone.
     - Kindra: `KINDRA_TELEGRAM_USERS` plus the `X-Kindra-Telegram-User` header in `agentAccess`; `test:agent` 17/17, `test:mcp` 11/11.
     - Hermes:
       - the `kindra` plugin is installed and enabled;
       - the MCP server is off for the bot;
       - the toolsets use `kindra`;
       - approve and deny are allowed for groupmates;
       - the global quick commands were removed;
       - SOUL updated;
       - gateway restarted 17:12.
       Backups: `config.yaml.before-per-user` in both homes.
     - CLI check: the plugin's `list_due_items` answered from live Kindra.
     - Pending: deploy, the real `KINDRA_TELEGRAM_USERS` on Vercel, digest jobs for the groupmates, and the counselor's first `/start` (then their buttons).
   - 2026-12-02 PR #22 merged.
     - `KINDRA_TELEGRAM_USERS` set on Vercel (production, encrypted) by Claude at the owner's request; the value file was deleted.
     - Live check with the bot key: owner → 7 open (11-STEM A); groupmate #2 → 4 (12-ABM); groupmate #3 → 13 (all sections); an unknown ID → 403.
     - Digest jobs added for Adviser B and the counselor.
     - Groupmate #2 confirmed it works (17:38, plugin `list_due_items`). Groupmate #3 has not pressed Start yet.
     - **Instant buttons fixed:** the gateway resolves plugin slash commands from the default profile, so the plugin is now installed and enabled there too, with the key-path fallback in the plugin. `hermes -z "/due"` returned the instant list. Gateway restarted.
   - 2026-12-02 PR #23 merged.
     - Groupmate #3's /start reached the bot at 18:00, but Hermes ignores /start (it treats it as a ping), so she saw nothing. Her buttons were then installed by script.
     - Added the `kindra-welcome` gateway hook (`command:start`): a welcome with her sections and counts, plus buttons and menu, for linked users; a "not linked" note otherwise.
     - Installed in the kindra profile; gateway restarted 18:07.
     - Direct run for the owner: Kindra lookup, `setMyCommands` and `sendMessage` all succeeded.
     - The full /start path through Hermes is not yet seen.
   - 2026-12-02 `status`, then docs: PR #24 merged (owner checked the welcome). README, DEMO_GUIDE and FEATURE_DEMO updated for:
     - homeroom meetings, voice notes, videos up to 90 minutes and editable due dates;
     - case reports now starting from the student's record;
     - the per-person Telegram bot (FEATURE_DEMO Parts 13 and 14, a new three-minute meeting and Telegram demo, a Tests section, troubleshooting).
     The pitch deck is not yet updated.
