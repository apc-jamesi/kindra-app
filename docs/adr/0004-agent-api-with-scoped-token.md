# ADR 0004: A scoped agent API for the Hermes follow-up agent

- Status: Accepted for the prototype (2026-11-30). Plan: `fde-discovery/kindra/PLAN.md`
- Context: An adviser wants to check and close their follow-ups from Telegram through a Hermes agent (the Session 3 lab pattern applied to Kindra). Every Kindra page and API route requires a Microsoft Entra browser sign-in, which an agent cannot complete. The agent must not get the database URL, Kindra's `.env`, or any route that returns student records, and it must never see student names, because its model provider, its local session history and Telegram are all outside Kindra.
- Decision:
  - A separate, versioned API: `GET /api/agent/v1/followups` and `PATCH /api/agent/v1/followups/{id}` (`docs/openapi/agent-v1.yaml`). The middleware skips `/api/agent/`, as it already skips `/api/alerts/escalate` for `CRON_SECRET`. Each route checks its own token.
  - Access is `Authorization: Bearer <KINDRA_AGENT_TOKEN>` (32+ characters, constant-time compare). The token acts as exactly one adviser, `KINDRA_AGENT_USER`, with that adviser's normal access rules. Counselor and guidance-head accounts are refused, because they can open every student. Not configured = 503.
  - The rules are shared, not copied: `lib/actionItems.ts` `setItemStatus` is used by both the browser route and the agent route (own advisees only, 403 otherwise, audit entry, sheet sync).
  - The agent may set only `Done` or `In progress` (plan decision D5). It cannot create, delete or re-date items, and it cannot reach alerts, cases, students or contacts (ADR 0003 stays: AI never raises or sends an alert).
  - Responses are purpose-built and redacted in Kindra: item ID, case reference, section, action and owner text with student names, aliases, surnames, student IDs, guardian names and phone numbers replaced (`[student]`, `[guardian]`, `[student ID]`, `[phone]`), due date, status, bucket and a link. No `studentId` and no `updatedBy`.
  - Agent writes are audited with the actor `Hermes agent for <adviser name>`.
- Alternatives considered:
  - Give the agent the Postgres MCP server: rejected. It bypasses the access rules and returns raw student data.
  - Have the agent sign in through Entra (device code or a service principal): the right long-term shape for several advisers, but a larger change. A token tied to one adviser is enough for a one-adviser demo.
  - Redact in the agent's instructions instead of the server: rejected. A prompt is not a privacy control.
- Consequences:
  - One token is one adviser. Several advisers would need one token each or a real identity mapping (Entra) first.
  - Anyone holding the token can do what the adviser could do to their own open follow-ups' status, and nothing else. Revoke by changing `KINDRA_AGENT_TOKEN`.
  - Redaction covers roster names and phone patterns. A name that is not on the roster (for example a teacher's) can still pass through. The DPO review items in the README still apply. No compliance claim.
  - Status changes from the agent trigger the same Google Sheet sync as the website. Automated tests must run against `npm run dev:test` (Sheets and Gmail off), because local and live share the section sheets.

## Addendum (2026-12-02): today's date in the agent API

- The Hermes agent has no clock. Asked for a summary, it wrote "as of now (Tue, Dec 1)". That was right when it was sent, but nothing stopped it from guessing a date.
- `GET /api/agent/v1/followups` now also returns:
  - `today` (Manila date);
  - `todayLabel` (e.g. "Wednesday, December 2, 2026");
  - `timezone`;
  - a `dueLabel` per item (e.g. "Fri, Nov 27, 2026 · overdue by 5 days").
- `docs/hermes/SOUL.md` rule 6 tells the agent to use these and never to work out dates or weekdays itself; the digest prompt opens with the `todayLabel`.
- Contract: `docs/openapi/agent-v1.yaml`. Test: `npm run test:agent` (10/10).

## Addendum (2026-12-02): follow-up IDs from approved case reports

- The agent API and the MCP tool accepted only `A-<digits>`, the sample-data format.
- Case reports approved in Kindra number their items `<case ID>-A<n>` (`app/api/cases/route.ts`), e.g. `C-4F980B-A1`. The bot could list these but not mark them Done.
- Both now use the same pattern, `^(A-\d{1,10}|C-[0-9A-Z]{1,12}-A\d{1,3})$` (`ITEM_ID_PATTERN` in `lib/actionItems.ts`). The MCP tool upper-cases typed IDs first.
- Tests:
  - `test:agent` 11/11: other malformed IDs still give 400, an unknown case-report ID gives 404, and `C-101-A9` is set to Done;
  - `test:mcp` 11/11: lower-case `c-101-a9` is accepted.

## Addendum (2026-12-02): each Telegram user acts as their own Kindra user

- **Problem:** the bot acted for one adviser (D1), so every Telegram user saw Adviser A's follow-ups, and changes would have been logged as Adviser A. The owner asked for each person to act as themselves: the owner as `adviser-a`, one groupmate as `adviser-b`, the other as `counselor`.
- **Decision:**
  - `KINDRA_TELEGRAM_USERS` (`"<telegram id>=<kindra user id>,…"`, on Vercel only, never committed) maps Telegram accounts to Kindra users.
  - With the agent key and `X-Kindra-Telegram-User: <id>`, `agentAccess` acts as the mapped user with that user's normal rules. The counselor can see and update every section, as in the app.
  - An unmapped or malformed ID gets 403. Without the header, behaviour is unchanged: `KINDRA_AGENT_USER`, advisers only.
- **Where the ID comes from:** a Hermes plugin (`docs/hermes/plugin/kindra`) replaces the `kindra-followups` MCP server for the bot.
  - An MCP server never learns who sent a message. The plugin runs inside Hermes and reads the sender's Telegram ID that Hermes bound for the turn (`HERMES_SESSION_USER_ID`), or a scheduled job's private delivery chat (`HERMES_CRON_AUTO_DELIVER_CHAT_ID`).
  - So the model can't choose or fake whose data it sees.
  - The plugin asks for approval on every change (Once or Deny; no "Always") and provides the instant `/due`, `/week`, `/overdue` and `/open` commands per sender. These replace the global quick commands.
- **Trust:** the agent key is shared by all bot users, so whoever holds it can claim any mapped Telegram ID. The key exists only on Vercel and in the bot's Hermes profile. Rotating it revokes the bot entirely; removing an ID from the mapping revokes one person.
- **Tests:** `test:agent` 17/17, run against the test-only fake IDs in local `.env`:
  - Adviser B sees only 12-ABM; Adviser A only 11-STEM A; the counselor sees all three sections;
  - Adviser B is refused Adviser A's item (403) but can change their own, audited as "Hermes agent for Mr. Carlo Tan";
  - the counselor can change any item;
  - unlinked, malformed or comma-joined IDs get 403; a wrong key with a linked ID still gets 401.
