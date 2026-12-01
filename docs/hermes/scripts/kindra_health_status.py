"""Monitor source for the Kindra bot health check (Hermes cron --monitor-script).

Prints ONE stable status line (no timestamps), so Hermes wakes the agent only when the status changes:
  status: ok | missing key | key rejected (401) | agent API off (503) | HTTP <code> | unreachable | bad response
Reads KINDRA_AGENT_TOKEN_LIVE from this profile's .env (the folder above scripts/). No model call here.
Setup: kindra-app docs/hermes-setup.md, "Scheduled jobs".
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://kindra-app-rho.vercel.app"
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"


def token() -> str:
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("KINDRA_AGENT_TOKEN_LIVE="):
                return line.split("=", 1)[1].strip().strip("\"'")
    return ""


def status() -> str:
    key = token()
    if not key:
        return "missing key"
    req = urllib.request.Request(f"{BASE}/api/agent/v1/followups?bucket=due", headers={"Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return "ok" if isinstance(json.load(r).get("items"), list) else "bad response"
    except urllib.error.HTTPError as e:
        return {401: "key rejected (401)", 503: "agent API off (503)"}.get(e.code, f"HTTP {e.code}")
    except (urllib.error.URLError, TimeoutError):
        return "unreachable"
    except ValueError:
        return "bad response"


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"Kindra agent API status: {status()}")
