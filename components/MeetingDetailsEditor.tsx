"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Shows a meeting's title and description (its summary) with an Edit button, and swaps in a small form to rename the
 * meeting or rewrite the description, so past meetings are easier to find. Saved through PATCH /api/meetings/[id].
 */
export default function MeetingDetailsEditor({
  id,
  title,
  summary,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  /** The normal, read-only display. */
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [t, setT] = useState(title);
  const [s, setS] = useState(summary);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing]);

  function open() {
    setT(title);
    setS(summary);
    setError(null);
    setEditing(true);
  }

  function close() {
    setEditing(false);
    requestAnimationFrame(() => editRef.current?.focus());
  }

  async function save() {
    const body: { title?: string; summary?: string } = {};
    if (t.trim() !== title) body.title = t.trim();
    if (s.trim() !== summary) body.summary = s.trim();
    if (!body.title && !body.summary) return close();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/meetings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not save the changes.");
        return;
      }
      toast.success("Meeting updated", { description: data.title });
      setEditing(false);
      router.refresh();
    } catch {
      setError("The connection dropped. Nothing was saved; try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">{children}</div>
        <button
          ref={editRef}
          type="button"
          className="relative z-10 shrink-0 rounded px-1 text-xs font-semibold text-brand underline-offset-4 hover:underline"
          onClick={open}
          aria-label={`Edit the title and description of "${title}"`}
        >
          Edit
        </button>
      </div>
    );
  }

  return (
    <form
      className="animate-unfold space-y-3 border-l-2 border-l-gold pl-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) close();
      }}
    >
      <div>
        <label className="label" htmlFor={`title-${id}`}>Title</label>
        <input id={`title-${id}`} ref={titleRef} className="field" value={t} maxLength={200} onChange={(e) => setT(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor={`summary-${id}`}>Description (the meeting summary)</label>
        <textarea id={`summary-${id}`} className="field" rows={4} value={s} maxLength={4000} onChange={(e) => setS(e.target.value)} />
      </div>
      {error && <p className="text-sm text-late-text" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" aria-busy={busy} disabled={busy || !t.trim() || !s.trim()}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-ghost" onClick={close} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
