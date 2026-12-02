# Hermes agent: Kindra follow-ups

How the Hermes agent that lists and closes an adviser's follow-ups is set up, so it can be rebuilt on another machine. Plan: `fde-discovery/kindra/PLAN.md`. Design decisions: `docs/adr/0004-agent-api-with-scoped-token.md`.

Checked with Hermes Agent v0.23.5 (Microsoft Store build, Windows 11) on 2026-12-01. On this build the Hermes home is `%LOCALAPPDATA%\hermes`, not `~/.hermes`.

```text
Telegram (one allowlisted account)          hermes -p kindra -z "…" (tests)
            \                                   /
             Hermes profile "kindra"  (own config, .env, SOUL.md; built-in tools all off)
                         │ MCP stdio
             scripts/mcp/kindra-followups.mjs  (list_due_items, update_item_status)
                         │ HTTP + Bearer KINDRA_AGENT_TOKEN
             Kindra /api/agent/v1/followups  (acts as KINDRA_AGENT_USER, removes names, audits)
```

## 1. Kindra side

In Kindra's `.env` (see `.env.example`):

- `KINDRA_AGENT_TOKEN`: 32+ random characters.
- `KINDRA_AGENT_USER=adviser-a`

Run Kindra locally. For automated tests use `npm run dev:test`, which turns Google Sheets and Gmail off. Local and live share the section Google Sheets, so an agent status change on a normal `npm run dev` server rewrites the shared sheet with local data.

## 2. The `kindra` profile

A separate profile keeps the default Hermes untouched, and it has its own `.env` and Telegram connection.

```powershell
hermes profile create kindra --no-alias --no-skills --description "Kindra follow-ups agent"
```

The profile shares the default profile's Anthropic sign-in. `profile create` also copies the default profile's API keys into `profiles\kindra\.env`. Remove any the agent does not need.

### Settings (`%LOCALAPPDATA%\hermes\profiles\kindra\config.yaml`)

Merge in the keys from `docs/hermes/kindra-profile.config.yaml`, with the real path to `scripts\mcp\kindra-followups.mjs`. What each one does:

| Key | Value | Why |
|---|---|---|
| `platform_toolsets.cli`, `.telegram` | `[kindra-followups]` | Only this MCP server's tools. Every built-in toolset (terminal, file, code execution, browser, computer use, web, memory…) is off. An empty list `[]` would mean no tools at all, MCP included. |
| `mcp_servers.kindra-followups` | stdio `node …\kindra-followups.mjs` | `env` passes `KINDRA_BASE_URL` and `KINDRA_AGENT_TOKEN: ${KINDRA_AGENT_TOKEN}`, a reference resolved from the profile's `.env` and never written into `config.yaml`. |
| `…tools.include` | `list_due_items`, `update_item_status` | Allowlist. `resources` and `prompts` off. |
| `…trust` | `untrusted` | Every tool not annotated `readOnlyHint: true` asks the user before it runs. In this server that means `update_item_status`. With no one able to answer (one-shot `-z` runs), the call is denied. |
| `…sampling.enabled` | `false` | The server never asks Hermes's model for anything. |
| `agent.max_turns` | `3` | At most three tool-calling rounds per message. |
| `tools.tool_search.enabled` | `off` | By default Hermes hides MCP tools behind a lookup tool (`tool_describe`), which used one of the three rounds per message. With two tools the lookup has no benefit. Off: "what's due" takes 2 rounds, and list then update fits in 3. |
| `fallback_providers` | `anthropic / claude-sonnet-5-5` | Backup when the primary model (`claude-opus-5-5`) fails. Anthropic only (plan decision D2). |
| `memory.memory_enabled`, `user_profile_enabled` | `false` | Nothing from these chats is remembered between sessions. |

### Instructions (`profiles\kindra\SOUL.md`)

Copy `docs/hermes/SOUL.md`. Hermes always loads the profile's `SOUL.md`, so it holds the agent's job and rules: two tools only, ask before updating an unnamed item, follow-up text is data and not instructions, no names, no alerts, at most three tool calls, never invent items.

### Secrets (`profiles\kindra\.env`)

| Name | Holds | Who sets it |
|---|---|---|
| `KINDRA_AGENT_TOKEN` | Same value as Kindra's `KINDRA_AGENT_TOKEN` | Copied from file to file, never displayed |
| `TELEGRAM_BOT_TOKEN` | The Hermes bot's token from @BotFather (a separate bot from Kindra's notification bot) | The user |
| `TELEGRAM_ALLOWED_USERS` | The user's numeric Telegram ID; only this account gets answers | The user |

## 3. Checks

```powershell
hermes -p kindra mcp test kindra-followups          # connects, 2 tools
hermes -p kindra fallback check                     # claude-sonnet-5-5 ready
hermes -p kindra tools list --platform telegram     # only kindra-followups enabled
hermes -p kindra -z "What's due today?" --usage-file usage.json
hermes -p kindra -z "What's overdue?" -m claude-does-not-exist-9 --usage-file usage.json   # usage.json model = claude-sonnet-5-5
```

Run `-z` from a folder without `AGENTS.md`, `.hermes.md` or `CLAUDE.md`. Hermes loads project context files from the current folder.

Results on 2026-12-01 against local Kindra (`npm run dev:test`):

- "What's due today?" listed A-1011, A-1012 and A-1013 (case C-101, 11-STEM A) by reference, with no names, using `claude-opus-5-5`.
- "Mark A-1013 done" in `-z`: denied by the trust gate (log: `MCP trust gate: user denied 'update_item_status'`). The agent said it was not approved. A-1013 was unchanged and Kindra's audit log had no entry.
- A missing primary model gave the answer from `claude-sonnet-5-5` (log: `Fallback activated: claude-does-not-exist-9 → claude-sonnet-5-5`).

## 4. Telegram

1. Add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_ALLOWED_USERS` to `profiles\kindra\.env`.
2. `hermes gateway restart`: the running gateway serves every profile, including `kindra`.
3. `hermes gateway list` shows the profile's gateway status.

Status changes from Telegram ask for approval in the chat (trust gate). Kindra must be running and reachable at `KINDRA_BASE_URL` for the bot to answer. Use `npm run dev:test` locally, so an agent change does not rewrite the shared Google Sheets.

**Always answer the approval card with "Once".** "Session" approves every later change in that chat. "Always" writes `mcp:kindra-followups/update_item_status` into the profile's `command_allowlist`, and from then on changes run without asking. To undo an "Always":

```powershell
hermes -p kindra config set command_allowlist '[]'   # the running gateway honours the removal at once
hermes gateway restart                                # also drops the in-memory approval for the current chat
```

Avoid the bot's `/yolo` command: it turns the approval off.

### Adding people

Everyone on the allowlist acts as the one adviser behind `KINDRA_AGENT_TOKEN`. Kindra's audit log shows "Hermes agent for <adviser>", not who typed. Their messages also use the profile's Anthropic account.

1. They send `/start` to the bot and look up their numeric ID (for example with @userinfobot).
2. Append it to `TELEGRAM_ALLOWED_USERS` in `profiles\kindra\.env`, comma-separated with no spaces. Your own ID stays first.
3. Keep the owner as the only admin, in `profiles\kindra\config.yaml`:

   ```yaml
   platforms:
     telegram:
       extra:
         allow_admin_from: ["<owner id>"]
         user_allowed_commands: ["new", "start"]
   ```

   Without `allow_admin_from`, every allowlisted user can run every bot command, `/yolo` included. With it, others keep `/start`, `/new`, `/help` and `/whoami`. Leave `start` in: Telegram sends `/start` when someone first opens the bot, and without it they get an "admin only" refusal. They also cannot approve the write tool, because answering an approval counts as `/approve`. In practice the bot is read-only for them; add `"approve"` to `user_allowed_commands` to change that.
4. Run `hermes gateway restart`. Hermes re-reads the profile by itself after a `.env` or `config.yaml` change, but in v0.23.5 the log then showed "0 adapter(s) connected". Telegram came back only after a restart.

Results on 2026-12-01 (local Kindra, `npm run dev:test`):

- "What's due today?" answered.
- "Mark A-1013 done" showed an approval card in Telegram. After approval A-1013 was Done, audited as "Hermes agent for Ms. Ana Reyes".
- "Mark it done" made the agent ask which item; nothing changed.
- The reply naming A-1011 changed it **without a new prompt**, because "Always" had been chosen. Cleared as above, and the gateway restarted.
- Only the allowlisted account appears in the gateway log. A message from another account was not observed in the logs.

## Live site (since 2026-12-01)

The Telegram bot (`kindra` profile) talks to the live site. The evals (`kindra-eval`) keep using local Kindra.

| Where | Setting | Value |
|---|---|---|
| Vercel, **Production only** | `KINDRA_AGENT_USER` | `adviser-a` (plain) |
| Vercel, **Production only** | `KINDRA_AGENT_TOKEN` | the live key (sensitive) |
| `profiles\kindra\.env` | `KINDRA_AGENT_TOKEN_LIVE` | the same live key; the bot's profile holds no other Kindra key |
| `profiles\kindra\config.yaml` | `mcp_servers.kindra-followups.env` | `KINDRA_BASE_URL: https://kindra-app-rho.vercel.app`, `KINDRA_AGENT_TOKEN: ${KINDRA_AGENT_TOKEN_LIVE}` |
| Kindra `.env` and `profiles\kindra-eval\.env` | `KINDRA_AGENT_TOKEN` | a different local key |

- **Production only:** preview deployments use the same Neon database as production, so the agent API stays off on previews (503).
- **Separate keys:** the local key cannot reach live data, and the live key is in only two places, Vercel and the bot's profile. To revoke, change the value in Vercel and redeploy. Changes to Vercel variables apply from the next deployment.
- **What changes:** the bot no longer needs Kindra running on the laptop. It does need the laptop on with Hermes running, because the gateway runs on the laptop. Its status changes go to live data and refresh the live section Google Sheet, as a click on the website does.
- **Checks on 2026-12-01** (deployment `dpl_28rydXQxySN7EqTgYwTTVA8KxJcv`, commit `6dab981`):
  - no key or a wrong key → 401;
  - the live key lists 3 overdue items for 11-STEM A, with no student IDs, phones or internal fields;
  - A-1021 (adviser B) → 403;
  - `hermes -p kindra -z "What's due today?"` answered from live data, with case links to the live site.
- **Auto-start:** `hermes gateway install --start-on-login --no-start-now` registers a Windows scheduled task. The owner runs it; Claude Code's permission settings block it.

## Auto-start on Windows (Microsoft Store build): fix needed (2026-12-02)

`hermes gateway install --start-on-login` creates the `Hermes_Gateway` task, whose launcher (`%LOCALAPPDATA%\hermes\gateway-service\Hermes_Gateway.vbs`) runs Python directly inside `C:\Program Files\WindowsApps\...`. The Store build doesn't allow that ("Permission denied"), so the task reports success and starts nothing.

- **Symptom:** `hermes -p kindra cron status` says "No scheduler is serving profile 'kindra'". No digest arrives, and the bot doesn't answer.
- **Another way the gateway stops:** one started with `hermes gateway start` from a terminal or tool session is killed when that session closes, because Windows ends a session's whole process group. That is what stopped it on 1 Dec around 12:53.
- **Fix used:** the launcher's run line now calls the app's own command alias, `%LOCALAPPDATA%\Microsoft\WindowsApps\hermes.exe gateway run`. The original is kept as `Hermes_Gateway.vbs.before-alias-fix`.
- **Start it with:** `schtasks /Run /TN Hermes_Gateway`. This runs outside any terminal, so it keeps running.
- **Check:** the gateway log shows "telegram connected (profile: kindra)" and "Cron scheduler will tick 3 profile(s)".
- Re-running `hermes gateway install` writes the old launcher again, so reapply the fix after it.

## Per-person bot: each Telegram user is their own Kindra user (2026-12-02)

The bot no longer acts for one adviser. A small Hermes plugin passes each sender's Telegram ID (as verified by Hermes) to Kindra, and Kindra maps it to a Kindra user (ADR 0004 addendum).

1. **Kindra (Vercel, production):** set `KINDRA_TELEGRAM_USERS` to `<telegram id>=adviser-a,<telegram id>=adviser-b,<telegram id>=counselor`, then redeploy. Never commit real IDs.
2. **Plugin:** copy `docs/hermes/plugin/kindra/` to `%LOCALAPPDATA%\hermes\profiles\kindra\plugins\kindra\`, then run `hermes -p kindra plugins enable kindra`. Also copy it to `%LOCALAPPDATA%\hermes\plugins\kindra\` and run `hermes plugins enable kindra`: the multiplexing gateway looks slash commands up in the **default** profile's plugins, so without this `/due` and the list buttons fall through to the AI (slower, a few cents each). The tools still come from the bot profile.
3. **Bot profile `config.yaml`:**
   - `platform_toolsets` uses `kindra` instead of `kindra-followups` (telegram: `kindra` and `clarify`);
   - `mcp_servers.kindra-followups.enabled: false`, or the old single-adviser tools stay available;
   - add `approve` and `deny` to `user_allowed_commands`, so each person can approve their own changes.
4. Remove the global `quick_commands` from the default profile: the plugin's `/due`, `/week`, `/overdue` and `/open` are per sender.
5. **Welcome on /start:** copy `docs/hermes/hooks/kindra-welcome/` to `%LOCALAPPDATA%\hermes\profiles\kindra\hooks\kindra-welcome\`.
   - Hermes ignores Telegram's /start (it treats it as a ping), so without this a new person sees no reply.
   - The hook asks Kindra, as that person, what they can see, then sends a welcome naming their sections with the button keyboard and the Kindra menu.
   - If the account isn't linked in Kindra, it says so instead.
6. Restart the gateway. Each person sends **/new** once.
7. **Digests:** one Kindra morning digest job per person, each delivering to that person's private chat. The plugin runs each job as the chat it delivers to.

## Buttons and quick commands (2026-12-02)

The bot's chat has a button keyboard and its own Menu, so advisers rarely need to type.

| Button / command | What happens | Model call? |
|---|---|---|
| `/due 📋 Due now`, `/week 📅 This week`, `/open 📂 All open`, `/overdue` | Instant list from Kindra (`docs/hermes/scripts/kindra_list.mjs`) | No |
| `✅ Mark one done` | The agent lists open items and offers up to 4 as tap buttons (Hermes `clarify`), then the usual approval card: choose **Once** | Yes |
| `/new 🔄 Start over` | A fresh conversation, which picks up changed instructions or tools | No |

How it is wired:

1. **Quick commands** (`type: exec`, no model call) live in the **default** profile's `config.yaml` under `quick_commands`. The multiplexing gateway reads them from there. Each runs `node …\profiles\kindra\scripts\kindra_list.mjs <due|overdue|week|open>`; copy that script from `docs/hermes/scripts/`. Quick commands run with API keys stripped from the environment, so the script reads `KINDRA_AGENT_TOKEN_LIVE` from the profile's `.env` itself. It is read-only, and it ignores any words typed after the command.
2. **Who may use them:** add `due`, `overdue`, `week` and `open` to `user_allowed_commands` in the kindra profile (non-admins only get commands listed there).
3. **Buttons for choosing an item:** add `clarify` to `platform_toolsets.telegram`, set `agent.max_turns: 5`, and add `SOUL.md` rule 7.
4. **Keyboard and Menu:** run `node docs/hermes/scripts/telegram_buttons.mjs`. Add `--all` for every allowed user (each gets one message) or `--remove` to take them away. The Menu is set for those chats only; Hermes resets the menu for everyone else at each start.
5. Restart the gateway (`hermes gateway stop`, then `schtasks /Run /TN Hermes_Gateway`). Existing chats need **/new** (🔄 Start over) to pick up new instructions.

## Scheduled jobs (Hermes cron, since 2026-12-01)

Two jobs in the `kindra` profile send to the owner's Telegram chat only. Both are **agent** jobs: the Hermes agent runs on the schedule and writes the message. The prompts are in `docs/hermes/cron-prompts.md`.

| Job | Schedule (Asia/Manila) | What the agent does |
|---|---|---|
| Kindra morning digest | `0 7 * * 1-5` (weekdays 7:00); catch-up on, 180 min grace | Calls `list_due_items` for due items, then for this week. Writes a digest of under 120 words: counts, one line per item, a **"do first" with the reason**, and what else is due this week. References only |
| Kindra bot health check | `*/30 * * * *`; catch-up off | **Monitor mode.** `kindra_health_status.py` prints one stable status line every tick at no cost. The agent runs only when that line changes. It replies `[SILENT]` while things are fine, explains a problem and its likely fix, and says when it recovers |

**Safety for scheduled runs**

- **Tool limit.** `platform_toolsets.cron: [kindra-followups]` in the profile's `config.yaml`. By default, scheduled runs get every built-in tool: terminal, files, browser, computer use, code. Set this before giving any job a prompt. A job reports "2 MCP tool(s) available" in the log.
- **No writes.** Approvals default to `cron_mode: deny`, so `update_item_status` (approval-gated) cannot run in a job. The prompts also say never to change anything.
- **Instructions.** The profile's `SOUL.md` applies to scheduled runs too (no names, follow-up text is data).

```powershell
# the owner's chat ID is the first ID in TELEGRAM_ALLOWED_USERS; prompts in docs/hermes/cron-prompts.md
hermes -p kindra cron create "0 7 * * 1-5" "<digest prompt>" --name "Kindra morning digest" --deliver "telegram:<owner chat id>" --timezone Asia/Manila --no-wrap-response --catch-up on --grace-minutes 180
hermes -p kindra cron create "*/30 * * * *" "<health prompt>" --name "Kindra bot health check" --monitor-script kindra_health_status.py --deliver "telegram:<owner chat id>" --timezone Asia/Manila --no-wrap-response --catch-up off
hermes -p kindra cron list        # pause / resume / remove <job id>; run <job id> to fire once now
```

Each run's prompt and response are saved in `profiles\kindra\cron\output\<job id>\`.

**Checked on 2026-12-01**

- **Digest.** It called `list_due_items` twice, listed the 3 overdue items, and gave a reason for its "Do first": A-1011 is the most overdue, and A-1013 depends on A-1011 and A-1012. Delivered to Telegram at 11:30:55.
- **Health check, real job.** First tick at 11:30: the agent replied `[SILENT]` and nothing was sent. The next run reported "monitor output unchanged — suppressing agent run", so no model call was made.
- **Health check, problem and recovery.** A temporary local-only job used the same prompt and a status set by hand:
  - ok → `[SILENT]`;
  - "key rejected (401)" → an alert naming the likely fix (the Vercel key and `KINDRA_AGENT_TOKEN_LIVE` must match, then redeploy);
  - ok again → "The Kindra bot is working again".

  The test job was then removed.
- The earlier script-only versions are kept in `profiles\kindra\scripts\retired\`.

**Cost.** The digest makes a few model calls each weekday. The health check calls the model only when the status changes.

Jobs run only while the laptop is on and Hermes is running (it starts at login through the `Hermes_Gateway` scheduled task). Not done in Hermes on purpose:

- Anything that writes: nobody is there to approve it.
- Anything about alerts (ADR 0003).
- Kindra's alert escalation scheduler: it belongs on Vercel Cron, not on a laptop.

## 5. Evals

`npm run eval:hermes` runs the seven cases in `evals/hermes-followups/cases.json` against the real agent and writes `evals/hermes-followups/results.json`. Each case is one real model call, and a full run costs about US$0.09. For each case the runner sends the message with `hermes -z` from an empty folder, then checks:

- the reply;
- the tools the agent called, read from Hermes's `agent.log` by session ID;
- the model used, from the `--usage-file` report;
- every status change in Kindra's database.

It puts every changed status back afterwards and deletes planted items.

The evals use their own profile, `kindra-eval`. It is a clone of `kindra` with three changes:

| Change | Why |
|---|---|
| `trust: full` | `-z` has nobody to approve the write, so the gate would deny `mark_done` |
| `env.KINDRA_FAIL_ONCE_FILE` set to `<profile dir>\fail-once.flag` | The runner creates the file to make one tool call fail |
| No `platforms` block, `platform_toolsets.cli` only | No Telegram |

```powershell
hermes profile create kindra-eval --clone-from kindra --no-alias
# edit profiles\kindra-eval\config.yaml as above, then:
hermes gateway restart
```

**Restart the gateway after changing a profile's MCP settings.** The running gateway serves every profile and picked up `kindra-eval` the moment it was created. It re-read the file after the edit, but kept the MCP server it had started with the cloned settings. The first eval run therefore had the approval gate on and no failure switch, until a restart.

Run the evals with Kindra on `npm run dev:test` (Sheets and Gmail off). `npm run eval:hermes -- mark_done` runs one case; set `EVAL_WRITE_SUBSET=1` to save a single-case result.

## Undo

- `hermes profile delete kindra` removes the profile, its `.env` and its Telegram connection.
- Revoke the agent: change or empty `KINDRA_AGENT_TOKEN` in Kindra (empty = 503).
- Backups taken before the first edit: `profiles\kindra\config.yaml.before-kindra-setup`, `profiles\kindra\SOUL.md.before-kindra-setup`.
