// Installs the Kindra bot's Telegram controls for chosen chats (run once; again after changing them):
//   1. a chat-only command menu (the "Menu" button): /due /week /overdue /open /new
//      Hermes sets its own menu for all chats at every start; a menu for one chat takes precedence there.
//   2. a persistent button keyboard under the message box.
// Usage (from any folder):
//   node telegram_buttons.mjs            -> the first ID in TELEGRAM_ALLOWED_USERS (the owner)
//   node telegram_buttons.mjs --all      -> every ID in TELEGRAM_ALLOWED_USERS (sends each of them one message)
//   node telegram_buttons.mjs --remove   -> remove the keyboard and the chat menu again (owner, or --all)
// Reads TELEGRAM_BOT_TOKEN and TELEGRAM_ALLOWED_USERS from %LOCALAPPDATA%\hermes\profiles\kindra\.env and never
// prints them. Sending with the Bot API does not interfere with the Hermes gateway's polling.
// Setup: kindra-app docs/hermes-setup.md, "Buttons and quick commands".
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ENV_FILE = join(process.env.LOCALAPPDATA ?? "", "hermes", "profiles", "kindra", ".env");
const env = Object.fromEntries(
  readFileSync(ENV_FILE, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
);
const TOKEN = env.TELEGRAM_BOT_TOKEN;
const ids = (env.TELEGRAM_ALLOWED_USERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!TOKEN || !ids.length) {
  console.error("TELEGRAM_BOT_TOKEN or TELEGRAM_ALLOWED_USERS is missing in the kindra profile's .env.");
  process.exit(1);
}
const all = process.argv.includes("--all");
const remove = process.argv.includes("--remove");
const chats = all ? ids : ids.slice(0, 1);

/** Button text is what gets sent. Instant lists start with their command; the rest goes to the agent. */
const KEYBOARD = [
  [{ text: "/due 📋 Due now" }, { text: "/week 📅 This week" }],
  [{ text: "✅ Mark one done" }, { text: "/open 📂 All open" }],
  [{ text: "/new 🔄 Start over" }],
];
const COMMANDS = [
  { command: "due", description: "📋 Overdue and due today (instant)" },
  { command: "week", description: "📅 Due in the next 7 days (instant)" },
  { command: "overdue", description: "⏰ Overdue only (instant)" },
  { command: "open", description: "📂 All open follow-ups (instant)" },
  { command: "new", description: "🔄 Start a fresh conversation" },
];

async function api(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method}: ${data.description ?? res.status}`);
  return data.result;
}

for (const [n, chatId] of chats.entries()) {
  const label = `chat ${n + 1} of ${chats.length}`;
  try {
    const scope = { type: "chat", chat_id: Number(chatId) };
    if (remove) {
      await api("deleteMyCommands", { scope });
      await api("sendMessage", { chat_id: chatId, text: "Kindra buttons removed.", reply_markup: { remove_keyboard: true } });
    } else {
      await api("setMyCommands", { commands: COMMANDS, scope });
      await api("sendMessage", {
        chat_id: chatId,
        text:
          "Kindra buttons are ready 👇\n\n" +
          "📋 Due now, 📅 This week, 📂 All open: instant lists from Kindra.\n" +
          "✅ Mark one done: pick an item from buttons, then approve with Once.\n" +
          "🔄 Start over: a fresh conversation (use it if the bot seems confused).\n\n" +
          "You can still type anything, like \"Mark A-1013 in progress\".",
        reply_markup: { keyboard: KEYBOARD, resize_keyboard: true, is_persistent: true, input_field_placeholder: "Tap a button or type…" },
      });
    }
    console.log(`${label}: ${remove ? "removed" : "menu and keyboard set"}`);
  } catch (err) {
    console.log(`${label}: failed (${err.message})`);
  }
}
