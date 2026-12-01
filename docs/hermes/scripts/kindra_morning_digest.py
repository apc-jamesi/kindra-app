"""Kindra morning digest (Hermes cron job, --no-agent): prints the adviser's overdue and due-today follow-ups.

Its stdout is delivered to Telegram as is. No model is called. Kindra's agent API already removes student names,
so the message carries references only (item ID, case, section). Reads KINDRA_AGENT_TOKEN_LIVE from this profile's
.env (the folder above scripts/). Setup: kindra-app docs/hermes-setup.md, "Scheduled jobs".
"""
import json
import sys
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

BASE = "https://kindra-app-rho.vercel.app"
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def token() -> str:
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("KINDRA_AGENT_TOKEN_LIVE="):
                return line.split("=", 1)[1].strip().strip("\"'")
    return ""


def day(ymd: str) -> str:
    d = date.fromisoformat(ymd)
    return f"{d.day} {d.strftime('%b')}"


def main() -> None:
    key = token()
    if not key:
        print("Kindra morning digest: the bot's key (KINDRA_AGENT_TOKEN_LIVE) is missing from the Hermes profile's .env.")
        return
    req = urllib.request.Request(f"{BASE}/api/agent/v1/followups?bucket=due", headers={"Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        print(f"Kindra morning digest: Kindra answered HTTP {e.code}, so today's list could not be read. Check the app or the bot's key.")
        return
    except (urllib.error.URLError, TimeoutError) as e:
        print(f"Kindra morning digest: Kindra could not be reached ({getattr(e, 'reason', e)}). Try the bot again later.")
        return

    items = data.get("items", [])
    if not items:
        print("Good morning. Nothing is overdue or due today in Kindra.")
        return
    overdue = [i for i in items if i["bucket"] == "overdue"]
    today = [i for i in items if i["bucket"] == "today"]
    lines = [f"Good morning. Kindra follow-ups: {len(overdue)} overdue, {len(today)} due today."]
    for title, group in (("Overdue", overdue), ("Due today", today)):
        if not group:
            continue
        lines += ["", f"{title}:"]
        for i in group:
            action = i["action"] if len(i["action"]) <= 80 else i["action"][:77].rstrip() + "..."
            lines.append(f"- {i['id']} | {i['caseId']} {i['section']} | due {day(i['dueDate'])} | {i['status']} | {action}")
    links = sorted({i["link"] for i in items})
    lines += ["", "Open in Kindra: " + "  ".join(links), "Reply here to mark one done, for example: Mark A-1013 done"]
    print("\n".join(lines))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
