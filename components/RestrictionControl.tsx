"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { RESTRICT_REASONS, UNRESTRICT_REASONS } from "@/lib/restriction";
import type { Sensitivity } from "@/lib/types";

/** "Mark as restricted" / "Remove restriction" for guidance staff, with a reason from a fixed list (audited). */
export default function RestrictionControl({ studentId, sensitivity }: { studentId: string; sensitivity: Sensitivity }) {
  const router = useRouter();
  const restricted = sensitivity === "Restricted";
  const reasons: readonly string[] = restricted ? UNRESTRICT_REASONS : RESTRICT_REASONS;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button type="button" className="btn-ghost" onClick={() => setOpen(true)}>
        {restricted ? "Remove restriction" : "Mark as restricted"}
      </button>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/students/${studentId}/sensitivity`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sensitivity: restricted ? "Standard" : "Restricted", reason }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "The change could not be saved.");
      return;
    }
    setOpen(false);
    setReason("");
    toast.success(restricted ? "Restriction removed. It's in the audit log." : "Record marked restricted. It's in the audit log.");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md border border-line bg-canvas p-4">
      <div>
        <label className="label" htmlFor="restrict-reason">
          {restricted ? "Why remove the restriction?" : "Why restrict this record?"}
        </label>
        <select id="restrict-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} required>
          <option value="" disabled>
            Choose a reason
          </option>
          {reasons.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-charcoal">Only the reason is logged, never case details.</p>
      </div>
      {error && <p className="text-sm text-late-text">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" aria-busy={busy} disabled={busy || !reason}>
          {busy ? "Saving…" : restricted ? "Remove restriction" : "Mark as restricted"}
        </button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={() => { setOpen(false); setError(null); setReason(""); }}>
          Cancel
        </button>
      </div>
    </form>
  );
}
