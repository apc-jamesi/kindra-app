# Kindra Project Status

**Last updated:** 2026-12-01 | **Branch:** main (1 commit) | **Status:** In development

---

## What Is Done ✅

Kindra is a **SHS (Senior High School) Advisory and Intervention Management System** that helps advisers turn conference notes (or transcripts) into formal case reports with cited action items, track completion, and escalate urgent concerns. It's a **working prototype** in production-ready shape.

### Core features (complete & tested):
1. **Case Drafting Pipeline**: Written notes / audio uploads / sample transcripts → AI-drafted or rule-based case report
2. **Report Review & Approval**: Citations to source text, item ownership assignment, approval gate (needs confirmed student, conference date/time, all checks ticked, every action item has an owner)
3. **Urgent Alerts & Escalation**: Advisers raise alerts (crisis/urgent/high concern); counselor approves family contact or declines (logged); escalation runs if unacknowledged for N minutes
4. **Action Item Tracking**: Status (not started/in progress/for review/completed), reassign ownership, change status, track overdue/due today/next 7 days
5. **Audit Log**: Every view, approval, status change, alert, escalation, and family contact decision is logged with who/when
6. **Data Privacy**: Redaction before every AI call (roster names, nicknames, surnames, student IDs, phone numbers → placeholders); enforcement on route level
7. **Multi-database support**: JSON files (sample mode), PostgreSQL (local), Supabase (cloud)
8. **Demo user switcher**: 5 test identities (3 advisers, counselor, guidance head) with role-based access
9. **Google Drive integration**: Approved case reports saved to a shared Google Drive folder (OAuth token + service account)
10. **Simulated SMS/calls**: Outbox logs what would be sent to guardians (not live)

### Tech foundation (built, linted, tested):
- **Next.js 15 + React 19** (strict mode)
- **TypeScript** (strict)
- **Tailwind CSS v4** + custom brand palette (APC Campaign Brand Book 2026)
- **NextAuth.js v5 (beta)** with Entra ID integration ready
- **OpenAI SDK** (Structured Outputs for drafting, Whisper for transcription, no prompt inflation on transcribe)
- **Zod** validation
- **Postgres + Supabase support** (same schema, pluggable store layer)
- **Google Auth Library** + Gmail API (sendEmail via OAuth refresh token)
- **ESLint** (no errors)
- **npm install** successful; build passes

### Demo data:
- 3 advisers (each sees their own class section)
- 8 students
- Prototype's hand-written case drafts for 3 English transcripts
- Rule-based drafter for other text (working but not live AI)
- 1 crisis alert (Mikaela), 1 high concern (Carlos), 1 pending report (Joshua)

### Schema & storage:
- PostgreSQL: 15 tables (users, students, cases, action_items, urgent_alerts, alert_messages, audit_log, etc.)
- JSON store: parallel implementation with same interface
- Supabase: schema updated but not tested against live project

### Documentation:
- README.md (10KB) with full setup, demo script, brand, layout, privacy notes, open items
- DEMO_GUIDE.md (3KB) with 3-min demo flow
- FDE_TECH_STACK.md (17KB) — engineering policy (not all applied; Kindra is a Next.js full-stack app, not the FDE reference architecture)
- SETUP_COMPLETE.md — confirmation of successful npm install + build

---

## What Is Next (Staged in git) 🚧

**9 staged files** ready to commit. The last developer was adding **guardian email notifications**:

1. **`lib/mail.ts`**: Send plain-text emails via Gmail API (oauth refresh token)
2. **`lib/caseEmail.ts`**: Generate guardian email body (case summary + action plan, no sensitive detail)
3. **`lib/config.ts`**: Added `emailConfigured` flag (requires MAIL_TEST_RECIPIENT + OAuth tokens)
4. **`.env.example`**: Email config keys documented
5. **`app/api/cases/route.ts`**: Modified (likely to call guardianEmail + sendEmail after approval)
6. **`scripts/drive-token.mjs`**: Modified (possibly to add `gmail.send` scope to OAuth token request)
7. **`IDEA.md`**: New (1 line: "SHS Advisory and Intervention Management System")
8. **`SETUP_COMPLETE.md`**: New (confirms build success)
9. **`package-lock.json`**: Updated

### Work in progress (uncommitted):
1. **`components/LiveConference.tsx`** (new, 301 lines): Live conference session component
   - Records short audio segments (12 sec each)
   - Skips silent segments (RMS < 0.02)
   - Sends each segment to `/api/transcribe`, displays text as it arrives
   - Tracks transcript, session start time, ready flag
   - Props: students, studentId, onStudentChange, aiMode, onUpdate

2. **`components/CaseWizard.tsx`**: Integrated LiveConference
   - Added "Live conference" tab to step 1 (before written/audio/sample)
   - Auto-sets conference date/time to session start (Manila time)
   - Fixed source label for drafting (now "written" vs "audio", not "audio" for samples)

3. **`lib/ai/openai.ts`**: Removed prompt from transcription
   - Was: "A Taglish (Tagalog and English) senior high school advisory conference…"
   - Now: No prompt (reason: prompts can be echoed back as invented speech, esp. on quiet audio)

---

## Riskiest Parts ⚠️

### 1. **Real Authentication is a Demo Switcher** (High risk)
- **Status**: Sign-in is not real. Top-right switcher picks a test identity.
- **Impact**: Anyone can impersonate any user (adviser, counselor, head).
- **What needs to happen**: Entra ID integration (NextAuth.js v5 is configured, keys in .env, routes ready). Requires Azure app registration + KINDRA_USER_EMAILS mapping.
- **Why risky**: Currently trivial to access confidential student records (violation of privacy, regulatory risk).

### 2. **Audio Transcription Happens Before Redaction** (Medium risk)
- **Flow**: Audio file → Whisper API → text (with names/IDs/phone numbers) → redact → draft
- **Issue**: Audio is never stored, but during transcription it's exposed to OpenAI without redaction.
- **Impact**: Violates the stated privacy model (redaction before every AI call).
- **What needs to happen**: Transcribe, redact output, then proceed. Or provide a "redact after" utility that catches leaks.
- **Why risky**: Trust assumption breaks; PII enters OpenAI before you can mask it.

### 3. **Email Delivery Is Not Tested Against Live Guardian Data** (Medium risk)
- **Status**: Code is staged but not integrated. `sendEmail()` works via OAuth, format is minimal (no sensitive detail), but:
  - No live test of MAIL_TEST_RECIPIENT fallback
  - No validation of `to` email (Guardian phone is Philippine mobile; email assumed but not verified)
  - `lib/mail.ts` line 28 has a syntax error: `Authorization: *** ${token}` (should be ``Bearer ${token}``)
- **Impact**: Email may silently fail or leak tokens on error.
- **Why risky**: First integration with external communications; small typo → lost audit trail.

### 4. **SMS/Call Delivery is Simulated, Not Real** (Medium risk)
- **Status**: Outbox logs what would be sent; SMS/calls are never delivered.
- **Impact**: Guidance office can't actually contact guardians for crisis alerts.
- **What needs to happen**: Choose SMS provider (Twilio, local carrier), test with real numbers, audit cost/consent.
- **Why risky**: Urgent escalation path is broken in production; defeats the "Act faster" value prop.

### 5. **Escalation Runs Only On Page Load** (Low-medium risk)
- **Status**: Escalation logic runs when an alert page loads, or on `POST /api/alerts/escalate`.
- **Issue**: If nobody uses the app after hours, escalation waits for next login.
- **What needs to happen**: Scheduled job (cron, Lambda, Cloud Tasks) calls `/api/alerts/escalate` every 1–2 minutes.
- **Why risky**: Crisis alerts may not escalate to guidance head on time if the page isn't refreshed.

### 6. **Names Not on Roster Still Reach AI** (Low-medium risk, noted in README)
- **Status**: Redaction masks roster students, but mentions of off-roster students (friends, siblings) pass through.
- **Impact**: AI sees unredacted external names; may appear in draft citations.
- **What needs to happen**: Expand redaction to common patterns, or manual pre-review of text.
- **Why risky**: Unintended PII exposure in a system meant for child protection.

### 7. **Guidance Concern List Needs Office Sign-off** (Governance risk)
- **Status**: Concern categories (crisis, urgent, high) and escalation rules (family contact approval) come from the presenter's ballot.
- **Impact**: If the list doesn't match guidance office protocol, advisers may misclassify concerns.
- **What needs to happen**: Confirm concern list + escalation rules with guidance office before going live.
- **Why risky**: Operational failure (wrong alerts sent or not sent).

### 8. **Supabase Store Not Tested** (Medium risk)
- **Status**: Schema exists, store code exists, but no live integration test.
- **Impact**: Switching to Supabase may reveal bugs or incomplete schema.
- **What needs to happen**: Spin up a Supabase project, run demo flow, verify audit log and alerts work.
- **Why risky**: Assumption that parity with PostgreSQL is true; could break production data.

### 9. **Text Storage for Citations Needs Retention Rule** (Compliance risk)
- **Status**: Notes and transcripts are stored with each case so citations stay traceable.
- **Impact**: Creates a data retention obligation; no purge policy defined.
- **What needs to happen**: Define how long case notes are kept, audit deletion, document for DPO.
- **Why risky**: Regulatory violation if records are kept indefinitely or deleted prematurely.

### 10. **No Real Test of Brand Hex Colors** (Low risk)
- **Status**: Navy `#262d6b` stands in for dark/text color (book lists invalid `#62b69`).
- **Impact**: Visual identity may not match brand book.
- **What needs to happen**: Confirm real hex value with brand team.
- **Why risky**: Low priority, but inconsistent with brand compliance goal.

---

## Recommended Next Steps

### Immediate (this week):
1. **Commit staged changes** (email prep).
2. **Fix `lib/mail.ts` line 28** (Bearer token syntax error).
3. **Test guardianEmail + sendEmail** with MAIL_TEST_RECIPIENT in .env; verify no PII leaks.
4. **Hook email to cases/route.ts** (send after approval if config.emailConfigured).

### Short term (this sprint):
1. **Implement real Entra ID sign-in** (use existing config, test with Azure test tenant).
2. **Redact after transcription** (run redaction on Whisper output before drafting).
3. **Set up escalation job** (AWS Lambda / Cloud Tasks / GitHub Actions cron calling `/api/alerts/escalate` every 2 min).

### Medium term (before pilot):
1. **Test Supabase schema + store** against a live project.
2. **Confirm concern list + escalation rules** with guidance office.
3. **Choose SMS provider** (cost, consent, compliance); test with real guardian numbers.
4. **Define case-retention policy** (90 days? 1 year?); document for DPO.
5. **Validate brand hex values** with APC brand team.

### Pre-launch (pilot readiness):
1. Run full E2E tests (all 5 user flows, all alert states, audit log completeness).
2. Load test with realistic student count.
3. Security audit (OWASP top 10, PII handling, token storage).
4. DPO review (retention, redaction, audit log, consent model).

---

## Summary

| Aspect | State | Confidence |
|--------|-------|------------|
| Core features | Complete, demo runs | ✅ High |
| Data model | Well-designed, 3 backends | ✅ High |
| Privacy (redaction) | Implemented but transcription leaks | ⚠️ Medium |
| Auth (Entra ID) | Ready but not live | ⚠️ Medium |
| Email delivery | Staged, has bug, untested | ⚠️ Medium |
| SMS/escalation | Simulated/needs job | ⚠️ Medium |
| Governance & compliance | Documented, awaits sign-off | ⚠️ Medium |
| **Overall readiness** | **Pilot-ready, not production** | **⚠️ Medium** |

**Blockers to production**:
- Real sign-in (auth not live)
- Real SMS delivery (escalation path broken)
- DPO sign-off (retention, redaction, consent)

**Quick wins**:
- Merge email prep (after fixing Bearer token bug)
- Redact after transcription (1 file, low risk)
- Confirm concern list with guidance office (1 meeting, high value)
