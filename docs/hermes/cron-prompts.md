# Hermes cron prompts for the Kindra profile

Copied from the live jobs on 2026-12-01; the digest now uses Kindra's todayLabel and dueLabel (2026-12-02). Recreate with `hermes -p kindra cron create` (see docs/hermes-setup.md, "Scheduled jobs").

## Kindra morning digest

```text
Morning digest for the adviser, sent to Telegram. Call list_due_items with bucket due (overdue plus due today), then once with bucket week (next 7 days). Write one short message, under 120 words: start with Good morning and today's date exactly as the todayLabel from the tool. Say how many follow-ups are overdue and how many are due today. List them oldest first, one line each: item ID, the dueLabel as given, status, the action in a few words. Then, in one sentence, say which one or two to do first and why (for example the most overdue one, or one that the others in the same case depend on). Add one line on what is due later this week, or say nothing else is due this week. If both lists are empty, say there is nothing to chase today. Use only what the tools return: item IDs, case, section and the action text as given; never add names, never invent items or dates. Do not change any status. End with: Reply here to mark one done, for example: Mark A-1013 done.
```

## Kindra bot health check

```text
You watch whether the Kindra Telegram bot can reach Kindra. The monitor block shows the status line from a check script and how it changed. If the current status is ok and this is the first check, or it was already ok, reply exactly [SILENT] and nothing else. If the status is a problem, write a short Telegram message, under 70 words: what is wrong in plain words; what it means for the adviser (the bot cannot list or update follow-ups until it is fixed); and the most likely fix for that status. key rejected (401): the key in Vercel no longer matches KINDRA_AGENT_TOKEN_LIVE in the Hermes kindra profile, so set them to the same value and redeploy. agent API off (503): KINDRA_AGENT_TOKEN or KINDRA_AGENT_USER is missing on Vercel. unreachable: the live site or the internet is down, so check https://kindra-app-rho.vercel.app. missing key: KINDRA_AGENT_TOKEN_LIVE is missing from the Hermes kindra profile .env. Anything else: check the Vercel deployment logs. If the status went from a problem back to ok, say in one line that the bot is working again. Do not call any tools and do not change anything.
```
