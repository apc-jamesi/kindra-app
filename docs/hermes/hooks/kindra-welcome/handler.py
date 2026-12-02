"""Welcome for the Kindra Telegram bot (Hermes gateway hook on command:start).

Hermes treats Telegram's /start as a platform ping and sends nothing, so a new person sees no reply. This hook runs
first. For an allowed Telegram user it asks Kindra (as that user, by their Telegram ID) what they can see, then sends:
  * linked in Kindra: a welcome naming their sections and open follow-ups, the button keyboard, and the Kindra menu;
  * not linked: a short note to ask the Kindra owner to add them (no buttons).
It returns {"decision": "handled"} so Hermes doesn't also reply.

Install: copy this folder to %LOCALAPPDATA%\\hermes\\profiles\\kindra\\hooks\\kindra-welcome\\ and restart the gateway.
Reads KINDRA_AGENT_TOKEN_LIVE and TELEGRAM_BOT_TOKEN from the kindra profile's .env; never logs them.
Setup: kindra-app docs/hermes-setup.md, "Per-person bot".
"""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://kindra-app-rho.vercel.app"
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"  # profiles\kindra\.env

# Same controls as docs/hermes/scripts/telegram_buttons.mjs.
KEYBOARD = [
    [{"text": "/due 📋 Due now"}, {"text": "/week 📅 This week"}],
    [{"text": "✅ Mark one done"}, {"text": "/open 📂 All open"}],
    [{"text": "/new 🔄 Start over"}],
]
COMMANDS = [
    {"command": "due", "description": "📋 Overdue and due today (instant)"},
    {"command": "week", "description": "📅 Due in the next 7 days (instant)"},
    {"command": "overdue", "description": "⏰ Overdue only (instant)"},
    {"command": "open", "description": "📂 All open follow-ups (instant)"},
    {"command": "new", "description": "🔄 Start a fresh conversation"},
]


def _env() -> dict:
    values = {}
    try:
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip().strip("\"'")
    except OSError:
        pass
    return values


def _http(url: str, data: dict | None = None, headers: dict | None = None, timeout: int = 20):
    body = None if data is None else json.dumps(data).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST" if body else "GET", headers={**(headers or {}), **({"Content-Type": "application/json"} if body else {})})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.load(res)


def _welcome(user_id: str) -> None:
    env = _env()
    key, bot = env.get("KINDRA_AGENT_TOKEN_LIVE", ""), env.get("TELEGRAM_BOT_TOKEN", "")
    if not bot:
        return
    tg = f"https://api.telegram.org/bot{bot}"
    linked, text = False, "Hi! I'm the Kindra follow-ups bot."
    try:
        data = _http(f"{BASE}/api/agent/v1/followups?bucket=all_open", headers={"Authorization": f"Bearer {key}", "X-Kindra-Telegram-User": user_id})
        items = data.get("items") or []
        sections = sorted({i.get("section", "") for i in items if i.get("section")})
        overdue = sum(1 for i in items if i.get("bucket") == "overdue")
        where = ", ".join(sections) if sections else "your advisees (nothing open right now)"
        linked = True
        text = (
            "👋 Hi! You're linked to Kindra.\n\n"
            f"You can see follow-ups for: {where}\n"
            f"{len(items)} open · {overdue} overdue\n\n"
            "Use the buttons below:\n"
            "📋 Due now · 📅 This week · 📂 All open: instant lists\n"
            "✅ Mark one done: pick an item, then approve with Once\n"
            "🔄 Start over: a fresh conversation\n\n"
            "You'll also get a short summary at 7:00 on weekdays."
        )
    except urllib.error.HTTPError as err:
        if err.code == 403:
            text = "👋 Hi! This Telegram account isn't linked to a Kindra user yet. Ask the Kindra owner to add you."
        else:
            text = "👋 Hi! Kindra can't be reached right now. Try /due again in a minute."
    except (urllib.error.URLError, TimeoutError, ValueError):
        text = "👋 Hi! Kindra can't be reached right now. Try /due again in a minute."

    message = {"chat_id": user_id, "text": text}
    if linked:
        message["reply_markup"] = {"keyboard": KEYBOARD, "resize_keyboard": True, "is_persistent": True, "input_field_placeholder": "Tap a button or type…"}
        try:
            _http(f"{tg}/setMyCommands", {"commands": COMMANDS, "scope": {"type": "chat", "chat_id": int(user_id)}})
        except Exception:
            pass
    try:
        _http(f"{tg}/sendMessage", message)
    except Exception:
        pass


async def handle(event_type: str, context: dict):
    if event_type != "command:start" or str(context.get("platform", "")).lower() != "telegram":
        return None
    user_id = str(context.get("user_id") or "").strip()
    if not user_id.isdigit():
        return None
    await asyncio.to_thread(_welcome, user_id)
    return {"decision": "handled"}
