"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Chip } from "./Chips";

export interface NoticeRow {
  id: string;
  meetingId: string;
  meetingTitle: string;
  heldLabel: string;
  section: string;
  said: string;
  /** "Seen by … · date", or null while it still needs review. */
  seenLabel: string | null;
}

/**
 * "Mentioned in a homeroom meeting" notices on a student's profile (ADR 0008). Staff mark each one seen; a case
 * report can start from it, prefilled with the meeting paragraphs. Nothing is created automatically.
 */
export default function MentionNotices({ studentId, notices }: { studentId: string; notices: NoticeRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function markSeen(id: string) {
    setBusy(id);
    setError(null);
    try {
      const res = await fetch(`/api/meeting-mentions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seen: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data.error ?? "Could not mark it as seen.";
        setError(message);
        toast.error("Not marked as seen", { description: message });
        return;
      }
      setSeen((s) => ({ ...s, [id]: `Seen by ${data.seenBy}` }));
      toast.success("Marked as seen");
      router.refresh(); // updates the badge in the menu
    } catch {
      setError("The connection dropped. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const fresh = notices.filter((n) => !n.seenLabel && !seen[n.id]).length;

  return (
    <section className={`card ${fresh ? "border-t-2 border-t-gold" : ""}`}>
      <h2 className="text-lg font-bold">
        Mentioned in homeroom meetings{" "}
        {fresh > 0 && <span className="text-sm font-normal text-charcoal">· {fresh} to review</span>}
      </h2>
      {error && <p className="mt-2 text-sm text-late-text" role="alert">{error}</p>}
      <ul className="mt-3 space-y-4">
        {notices.map((n) => {
          const seenLabel = seen[n.id] ?? n.seenLabel;
          return (
            <li key={n.id} className={`space-y-2 border-l-2 pl-3 ${seenLabel ? "border-l-line" : "border-l-gold"}`}>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Link href={`/meetings/${n.meetingId}`} className="font-semibold text-brand hover:underline">
                  {n.meetingTitle}
                </Link>
                <span className="text-charcoal">{n.section} · {n.heldLabel}</span>
                {seenLabel ? <Chip tone="ok">{seenLabel}</Chip> : <Chip tone="due" attention>New</Chip>}
              </p>
              <p className="text-sm">{n.said}</p>
              <div className="flex flex-wrap gap-2">
                {!seenLabel && (
                  <button type="button" className="btn-ghost py-1" aria-busy={busy === n.id} disabled={busy !== null} onClick={() => markSeen(n.id)}>
                    Mark as seen
                  </button>
                )}
                <Link href={`/students/${studentId}/report/new?mention=${n.id}`} className="btn-ghost py-1">
                  Start a case report from this
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
