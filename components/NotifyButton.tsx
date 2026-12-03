"use client";

import { useState } from "react";
import { GUEST_NO_SEND } from "@/lib/guest";

export default function NotifyButton({ caseId, guest = false }: { caseId: string; guest?: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function send() {
    setState("sending");
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caseId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setState("sent");
    else {
      setError(data.error ?? "Delivery failed. The report is still saved.");
      setState("error");
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" className="btn-gold" aria-busy={state === "sending"} onClick={send} disabled={guest || state === "sending" || state === "sent"}>
        {state === "sending" ? "Sending…" : state === "sent" ? "Telegram notification sent ✓" : "Send Telegram notification"}
      </button>
      <p className="text-xs text-charcoal">
        Sends only the section, the reference {caseId} and a link to this case. No student names or case details.
      </p>
      {guest && <p className="text-xs font-semibold text-charcoal">{GUEST_NO_SEND}</p>}
      {state === "error" && <p className="text-sm text-late-text">{error}</p>}
    </div>
  );
}
