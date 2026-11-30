# Kindra: workflow status

| Field | Value |
|---|---|
| Current stage | Built and hosted; preparing the pitch demo on the live site (2026-11-30). Next-phase "Act faster" build from 2026-11-25 plus Gmail, Sheets, Drive, Telegram and Entra sign-in |
| Pitch status | Deck drafted (5 slides): https://claude.ai/artifact/CvT2cmt4zpK7sg3RbFPeJK. Not yet delivered |
| Demo | On the live site (user's decision, 2026-11-30): https://kindra-app-rho.vercel.app, steps in DEMO_GUIDE.md "Live site". Live OpenAI (`OPENAI_API_KEY` set on Vercel). Not rehearsed |
| Client feedback | None from advisers yet. Presenter's own ballot: B, C, A, E, D (see SOURCE_NOTES.md). Adviser ranking to be collected at the pitch |
| Repository target | `github.com/apc-jamesi/kindra-app` (personal account, not the `apcdevs-repo` org; move not decided) |
| Pull requests | All merged 2026-11-30: #5 Telegram link, #3 Sheets + Drive, #1 MCP servers, #2 Gmail (into `main` as `4785a84`), #4 remove bundled skill (`main` = `96a0a76`). None open |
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
6. Hermes follow-ups (PLAN.md): decisions D1, D2, D4, D5 made (D3 bot reuse open). Slice 1 (agent API) built on `feature/hermes-followups`, local only, not pushed. Evidence 2026-11-30: `tsc --noEmit`, `eslint .`, `next build` passed; `npm run test:agent` 10/10 against `npm run dev:test` with local PostgreSQL (401 without/with wrong token, browser route still 401 without sign-in, only adviser A's items, no identifiers in any bucket incl. a planted item full of them, 403 + unchanged for A-1021, 400 for other statuses/bad id, 404 unknown, Done audited as "Hermes agent for Ms. Ana Reyes"). Not checked: the browser status change on /reminders after the refactor (needs an Entra sign-in). **Side effect:** the first test run used `npm run dev` with `SHEETS_TRACKER=on`, so the shared "Kindra action items – 11-STEM A" sheet likely holds local test data (A-1011 Done, a test row A-9901). Fix: press **Update Google Sheet** on the live site's Reminders as adviser A. Next: slice 2 (MCP server).
