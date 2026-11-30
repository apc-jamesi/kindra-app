# Kindra: workflow status

| Field | Value |
|---|---|
| Current stage | Next-phase build: "Act faster" (urgent alerts + reminders) on local PostgreSQL, built 2026-11-25 at the user's request before the pitch |
| Pitch status | Deck drafted (5 slides): https://claude.ai/artifact/CvT2cmt4zpK7sg3RbFPeJK. Not yet delivered |
| Demo | Existing app with live OpenAI (`OPENAI_API_KEY` set in `.env`; with a key set, sample transcripts also go to OpenAI). Not rehearsed |
| Client feedback | None from advisers yet. Presenter's own ballot: B, C, A, E, D (see SOURCE_NOTES.md). Adviser ranking to be collected at the pitch |
| Repository target | `github.com/apc-jamesi/kindra-app` (personal account, not the `apcdevs-repo` org; move not decided) |
| Open PRs (2026-11-30) | Stacked: #2 Gmail alerts → `main`; #1 MCP servers → #2; #3 Sheets tracker + Drive save → #1. Merge order #2, #1, #3. Separate: #4 remove bundled fde-intake skill → `main`. None merged |
| Checked commit | `d1dcc6b` on `feature/sheets-action-tracker` (records reviewed 2026-11-30; checks not rerun on it) |
| Hosting | Live 2026-11-30: https://kindra-app-rho.vercel.app (Vercel project `kindra-app`, team "apc-jamesi's projects", Neon free database `neondb`). Production deployment `dpl_7JAQKmNDfbis269ccRT4s3EmVsBZ` from `feature/sheets-action-tracker` @ `1e0f9d1`. Build passed; schema applied on Neon; `/` redirects to `/signin` (200); Entra provider served. Sign-in not yet verified: redirect URI pending in Entra. Vercel production branch is `main` |
| Validation evidence | 2026-11-25, in a Linux cloud copy with Node 22 and PostgreSQL 16: `tsc --noEmit` passed, `eslint` passed, `next build` passed. API checks covered raise, deny for another adviser (403), deny for an adviser acknowledging (403), withhold without a reason (400), approve, approve twice (409), and escalation once under 6 concurrent calls. Browser flow checked for adviser, counselor and guidance head, with no console errors. Existing report save, case update, item status and contact change were rechecked on PostgreSQL, and local-file mode was rechecked. Not yet run on the user's Windows laptop. The OpenAI key was not tested |
| Engineering standard used | Project-root `FDE_TECH_STACK.md` (copy of the v1 package snapshot) |

## Done

- FDE Intake v1 skill installed at `.claude/skills/fde-intake/` (installer checksums verified).
- `FDE_TECH_STACK.md` copied to the project root.
- Five-slide deck built from DECK_OUTLINE.md.

## Open before the pitch

- Rehearse the demo on the venue network. Fallback for an OpenAI failure: remove `OPENAI_API_KEY` from the environment and restart the dev server, which returns to sample mode.
- Print the ranking ballot: https://claude.ai/artifact/JBUXLaoSrsEvY78fwkxZ3L (it currently holds the presenter's answers; clear them or duplicate the doc before printing blank copies).

## Next-phase build (2026-11-25)

- Ranking used: the presenter's ballot (B Act faster first). Advisers' own ranking is still to be collected.
- Added: local PostgreSQL store (`DATABASE_URL`, `npm run db:setup`), urgent alerts with counselor approval for family contact, escalation to the guidance head, a simulated SMS outbox, and a Reminders page. See DEMO_GUIDE.md and docs/adr/0001–0003.
- Simulated: SMS and calls. Demo: sign-in switcher.

## Integrations added after 2026-11-25 (on branches, see PRs)

- Gmail emails for urgent alerts and escalations (live test to test inboxes recorded in `.env` notes, 2026-11-26).
- MCP servers for GitHub, Postgres, Telegram and Vercel (`.mcp.json`).
- Google Sheet per section for action items; save an approved case report to Google Drive.
- Entra sign-in keys are set locally.

### Google integration evidence (checked 2026-11-30)

| Integration | Status | Evidence |
|---|---|---|
| Gmail alerts | Verified locally and hosted | First send on 2026-11-26 failed (Gmail API disabled in the Cloud project), then fixed. Hosted, 2026-11-30: read back with the Gmail connector (signed in as the test inbox): ESCALATION `U-0001` at 13:34:57 UTC and URGENT `U-73CAA35E` at 13:39:23 UTC, both linking to `https://kindra-app-rho.vercel.app/alerts#…`, no student name or concern in the body |
| Sheets tracker | Written, not read back | Audit log: 2 `Google Sheet updated` (3 items each) on 2026-11-26 to spreadsheet `1VwrTpgg…`. The claude.ai Sheets connector is a different Google account and got "permission denied", so the contents are unconfirmed. Not yet triggered on the hosted site |
| Drive report save | Never run | No `saved to Google Drive` or `Google Drive save failed` entry in the local audit log |
| Entra sign-in (hosted) | Working | Vercel logs 2026-11-30 13:34–13:39 UTC: one callback failed with `InvalidCheck: pkceCodeVerifier` (sign-in started and finished on different hosts), then signed-in requests to `/reminders` and `/api/draft` |

## Resume log

- 2026-11-30 `resume`: records refreshed. User asked to host on Vercel. Decided: personal course project, so hosted on the user's own Vercel team (not an IT handoff); public repo confirmed; Neon free tier; all app keys move except `GITHUB_PERSONAL_ACCESS_TOKEN` (tool-only) and the localhost `DATABASE_URL`. Pushed `1e0f9d1` (`vercel-build` applies the schema when `DATABASE_URL` is set). `create_git_project` failed: the Vercel GitHub app is not installed on the account. Waiting on the user: install it, add Neon, import env keys. Then done by the user; project created, `KINDRA_APP_URL` and `AUTH_URL` set for production, deployed and smoke-checked (see Hosting). Next: user adds the Entra redirect URI, then sign in and check demo data seeds on Neon.
- 2026-11-30 `resume` (2): Entra redirect added by the user; hosted sign-in works. Checked Google integrations (table above): Gmail verified locally, Sheets written but unconfirmed, Drive save never run, none yet exercised on the hosted site.

## Next action

On the demo laptop: install PostgreSQL, add `DATABASE_URL`, run `npm.cmd run db:setup` and `npm.cmd run dev`, then rehearse DEMO_GUIDE.md twice. Ask the guidance office to confirm the urgent-concern list and the family-contact rule.
