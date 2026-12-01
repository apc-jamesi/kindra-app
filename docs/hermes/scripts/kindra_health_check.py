"""Kindra bot health check (Hermes cron job, --no-agent): silent while the bot can reach Kindra.

Prints (and so sends to Telegram) only when the state changes: one message when Kindra's agent API stops answering
correctly, one when it recovers. The last state is kept in .kindra_health_state next to this script. No model is
called. Reads KINDRA_AGENT_TOKEN_LIVE from this profile's .env. Setup: kindra-app docs/hermes-setup.md.
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://kindra-app-rho.vercel.app"
HERE = Path(__file__).resolve().parent
ENV_FILE = HERE.parent / ".env"
STATE_FILE = HERE / ".kindra_health_state"
REASONS = {401: "Kindra rejected the bot's key (401)", 503: "the agent API is switched off on Vercel (503)"}


def token() -> str:
    if not ENV_FILE.is_file():
        return ""
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        if line.strip().startswith("KINDRA_AGENT_TOKEN_LIVE="):
            return line.split("=", 1)[1].strip().strip("\"'")
    return ""


def check() -> str:
    """'ok', or a short reason."""
    key = token()
    if not key:
        return "the bot's key (KINDRA_AGENT_TOKEN_LIVE) is missing from the Hermes profile"
    req = urllib.request.Request(f"{BASE}/api/agent/v1/followups?bucket=due", headers={"Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return "ok" if isinstance(json.load(r).get("items"), list) else "Kindra answered without a follow-up list"
    except urllib.error.HTTPError as e:
        return REASONS.get(e.code, f"Kindra answered HTTP {e.code}")
    except (urllib.error.URLError, TimeoutError) as e:
        return f"Kindra could not be reached ({getattr(e, 'reason', e)})"
    except ValueError:
        return "Kindra's answer was not valid JSON"


def main() -> None:
    now = check()
    before = STATE_FILE.read_text(encoding="utf-8").strip() if STATE_FILE.exists() else "ok"
    STATE_FILE.write_text(now, encoding="utf-8")
    if now == before:
        return
    if now == "ok":
        print("Kindra bot is working again: the agent API answers normally.")
    else:
        print(f"Kindra bot problem: {now}. The Telegram bot cannot list or update follow-ups until this is fixed. "
              "Setup notes: docs/hermes-setup.md in the kindra-app repository.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
