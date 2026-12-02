// Instant follow-up lists for the Kindra Telegram bot (Hermes quick commands, type: exec). No model call.
//   node kindra_list.mjs due | overdue | week | open
// Copy into %LOCALAPPDATA%\hermes\profiles\kindra\scripts\. Reads KINDRA_AGENT_TOKEN_LIVE from that profile's .env
// (the folder above scripts\), because quick commands run with API keys stripped from the environment.
// Read-only: lists references only (item ID, case, due label, status, action as Kindra returns it, names removed).
// Setup: kindra-app docs/hermes-setup.md, "Buttons and quick commands".
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://kindra-app-rho.vercel.app";
const ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", ".env");
const VIEWS = {
  due: { bucket: "due", title: "📋 Due now", empty: "Nothing is overdue or due today. 🎉" },
  overdue: { bucket: "overdue", title: "⏰ Overdue", empty: "Nothing is overdue. 🎉" },
  week: { bucket: "week", title: "📅 Due in the next 7 days", empty: "Nothing else is due in the next 7 days." },
  open: { bucket: "all_open", title: "📂 All open follow-ups", empty: "No open follow-ups." },
};
const MAX_ITEMS = 15;
const ICON = { overdue: "⏰", today: "📌", week: "📅", later: "🗓", no_date: "❔" };

function token() {
  try {
    const line = readFileSync(ENV_FILE, "utf8").split(/\r?\n/).find((l) => l.trim().startsWith("KINDRA_AGENT_TOKEN_LIVE="));
    return line ? line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "") : "";
  } catch {
    return "";
  }
}

const short = (s, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

async function main() {
  const view = VIEWS[process.argv[2]] ?? VIEWS.due;
  const key = token();
  if (!key) return "⚠️ The bot's Kindra key is missing (KINDRA_AGENT_TOKEN_LIVE in the kindra profile's .env).";
  let res;
  try {
    res = await fetch(`${BASE}/api/agent/v1/followups?bucket=${view.bucket}`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return "⚠️ Kindra can't be reached right now. Try again in a minute, or open https://kindra-app-rho.vercel.app/reminders";
  }
  if (res.status === 401) return "⚠️ Kindra rejected the bot's key (401). The key on Vercel and in the kindra profile must match.";
  if (!res.ok) return `⚠️ Kindra answered ${res.status}. Open https://kindra-app-rho.vercel.app/reminders instead.`;
  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];
  const lines = [`${view.title} · ${data.todayLabel ?? ""}`.trim()];
  if (view.bucket === "due" || view.bucket === "all_open") {
    const count = (b) => items.filter((i) => i.bucket === b).length;
    const parts = [`${count("overdue")} overdue`, `${count("today")} due today`];
    if (view.bucket === "all_open") parts.push(`${items.length} open in all`);
    lines.push(parts.join(" · "));
  }
  lines.push("");
  if (!items.length) lines.push(view.empty);
  for (const i of items.slice(0, MAX_ITEMS)) {
    lines.push(`${ICON[i.bucket] ?? "•"} ${i.id} · ${i.status}`);
    lines.push(`    ${i.dueLabel}`);
    lines.push(`    ${short(i.action)}`);
  }
  if (items.length > MAX_ITEMS) lines.push(`…and ${items.length - MAX_ITEMS} more. See https://kindra-app-rho.vercel.app/reminders`);
  if (items.length) lines.push("", "Tap ✅ Mark one done to update one, or type: Mark <ID> done");
  return lines.join("\n");
}

main()
  .then((text) => console.log(text))
  .catch(() => console.log("⚠️ Something went wrong while listing follow-ups. Open https://kindra-app-rho.vercel.app/reminders"));
