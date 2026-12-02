"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import EmptyState from "@/components/EmptyState";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ITEM_STATUSES, type ItemStatus } from "@/lib/types";

export interface ItemRow {
  id: string;
  caseId: string;
  action: string;
  owner: string;
  dueLabel: string;
  /** The due date itself (YYYY-MM-DD), or null when none was set ("this week", "not stated"). */
  dueDate: string | null;
  status: ItemStatus;
  overdueDays: number | null;
  updatedLabel: string;
  /** Shown on cross-student lists such as Reminders. */
  studentId?: string;
  studentName?: string;
  /** Where the case column links (default: the case report). Meeting follow-ups link to their meeting. */
  caseHref?: string;
}

/** "Dec 8, 2026" for a calendar date. */
const dayLabel = (d: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

/**
 * The due date with a small editor: items agreed as "this week" or with no deadline get a real date, so they show as
 * due and overdue. Enter saves, Escape cancels.
 */
function DueCell({ it, disabled, onSave }: { it: ItemRow; disabled: boolean; onSave: (dueDate: string | null) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(it.dueDate ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const close = () => {
    setEditing(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  };
  const save = async (next: string | null) => {
    if (next === it.dueDate) return close();
    if (await onSave(next)) setEditing(false);
  };

  if (!editing) {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-x-2">
        <span className={it.dueDate ? "tabular-nums" : "text-charcoal"}>{it.dueLabel}</span>
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          className={`text-xs font-semibold underline-offset-4 hover:underline disabled:opacity-50 ${it.dueDate ? "text-brand" : "text-warn-text"}`}
          aria-label={`${it.dueDate ? "Change" : "Set"} the due date of: ${it.action}`}
          onClick={() => {
            setValue(it.dueDate ?? "");
            setEditing(true);
          }}
        >
          {it.dueDate ? "Change" : "Set date"}
        </button>
      </span>
    );
  }

  return (
    <span
      className="animate-unfold inline-flex flex-wrap items-center gap-2"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
        if (e.key === "Enter" && value) {
          e.preventDefault();
          void save(value);
        }
      }}
    >
      <input
        ref={inputRef}
        type="date"
        className="field w-auto py-1"
        value={value}
        aria-label={`Due date of: ${it.action}`}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="button" className="btn-primary px-3 py-1 text-xs" disabled={!value || disabled} aria-busy={disabled} onClick={() => void save(value)}>
        Save
      </button>
      {it.dueDate && (
        <button type="button" className="text-xs font-semibold text-late-text hover:underline" disabled={disabled} onClick={() => void save(null)}>
          Clear
        </button>
      )}
      <button type="button" className="text-xs font-semibold text-charcoal hover:underline" onClick={close}>
        Cancel
      </button>
    </span>
  );
}

export default function ActionItemsTable({
  items,
  showCase = true,
  endpoint = "/api/action-items",
  caseHeading = "Case",
}: {
  items: ItemRow[];
  showCase?: boolean;
  /** Status API: student action items, or meeting follow-ups (/api/meeting-actions). */
  endpoint?: string;
  caseHeading?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Row that just changed: it glows gold for a moment so the eye finds it after the table refreshes. */
  const [flashId, setFlashId] = useState<string | null>(null);
  const flash = (id: string) => {
    setFlashId(null);
    requestAnimationFrame(() => setFlashId(id));
    window.setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1700);
  };

  /** Short label for toasts: the table shows actions, not item IDs. */
  const shortAction = (text: string) => (text.length > 70 ? `${text.slice(0, 67).trimEnd()}…` : text);

  async function setStatus(id: string, status: ItemStatus, undoOf?: ItemStatus) {
    const item = items.find((i) => i.id === id);
    const previous = item?.status;
    setBusy(id);
    setError(null);
    const res = await fetch(`${endpoint}/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(null);
    if (res.ok) flash(id);
    if (!res.ok) {
      const message = data.error ?? "Could not update the status.";
      // Inline message stays as the durable record; the toast makes sure it is noticed even if the table top is off-screen.
      setError(message);
      toast.error("Status not changed", { id: `status-${id}`, description: message });
    } else if (undoOf) {
      // Own id: Sonner closes the toast whose Undo was clicked, and a toast reusing that id would be dropped with it.
      toast.success(`Back to ${status}`, { id: `undo-${id}`, description: item ? shortAction(item.action) : undefined });
    } else {
      // One toast per item (same id): a second quick change replaces it instead of stacking.
      toast.success(`Marked ${status}`, {
        id: `status-${id}`,
        description: item ? shortAction(item.action) : undefined,
        duration: 8000,
        action:
          previous && previous !== status
            ? { label: "Undo", onClick: () => void setStatus(id, previous, status) }
            : undefined,
      });
    }
    router.refresh();
  }

  /** Sets or clears a due date. Returns true when saved. A toast offers Undo, like status changes. */
  async function setDue(id: string, dueDate: string | null, undoOf?: string | null): Promise<boolean> {
    const item = items.find((i) => i.id === id);
    const previous = item?.dueDate ?? null;
    setBusy(id);
    setError(null);
    try {
      const res = await fetch(`${endpoint}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dueDate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data.error ?? "Could not change the due date.";
        setError(message);
        toast.error("Due date not changed", { id: `due-${id}`, description: message });
        return false;
      }
      flash(id);
      const title = dueDate ? `Due ${dayLabel(dueDate)}` : "Due date cleared";
      if (undoOf !== undefined) {
        toast.success(title, { id: `due-undo-${id}`, description: item ? shortAction(item.action) : undefined });
      } else {
        toast.success(title, {
          id: `due-${id}`,
          description: item ? shortAction(item.action) : undefined,
          duration: 8000,
          action: { label: "Undo", onClick: () => void setDue(id, previous, dueDate) },
        });
      }
      router.refresh();
      return true;
    } catch {
      setError("The connection dropped. The due date was not changed.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (!items.length) return <EmptyState title="No action items." hint="Nothing waiting here." />;

  const statusSelect = (it: ItemRow) => (
    /* shadcn/ui Select (Radix): keyboard, type-ahead, Escape; APC colours via the tokens in globals.css. */
    <Select value={it.status} disabled={busy === it.id} onValueChange={(v) => setStatus(it.id, v as ItemStatus)}>
      <SelectTrigger aria-label={`Status of: ${it.action}`} className="min-w-28 bg-white text-ink">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ITEM_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const flag = (it: ItemRow) =>
    !it.owner ? (
      <Badge variant="late">No owner</Badge>
    ) : it.overdueDays ? (
      <Badge variant="late">Overdue {it.overdueDays} d</Badge>
    ) : it.status === "Done" ? (
      <Badge variant="ok">Complete</Badge>
    ) : it.status === "Blocked" ? (
      <Badge variant="late">Blocked</Badge>
    ) : null;

  const studentLink = (it: ItemRow) =>
    it.studentName && (
      <Link href={`/students/${it.studentId}`} className="block text-xs font-semibold text-brand hover:underline">
        {it.studentName}
      </Link>
    );

  const rowState = (it: ItemRow) => (flashId === it.id ? "animate-flash" : "");

  return (
    <div>
      {error && <p className="mb-2 text-sm text-late-text">{error}</p>}

      {/* Phones: one block per item, so the action text gets the full width instead of a squeezed column. */}
      <ul className="divide-y divide-line/70 border-y border-line/70 text-sm sm:hidden">
        {items.map((it) => (
          <li key={it.id} className={`space-y-2 px-1 py-3 ${rowState(it)}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {studentLink(it)}
                <p className="text-ink">{it.action}</p>
              </div>
              <span className="shrink-0 pt-0.5">{flag(it)}</span>
            </div>
            <p className="text-xs text-charcoal">
              {showCase && (
                <>
                  <Link href={it.caseHref ?? `/cases/${it.caseId}`} className="text-brand underline-offset-2 hover:underline">
                    {it.caseId}
                  </Link>
                  {" · "}
                </>
              )}
              {it.owner ? <span className="text-ink">{it.owner}</span> : <Badge variant="late">Unassigned</Badge>}
            </p>
            <p className="text-xs text-charcoal">
              Due <span className="text-ink"><DueCell it={it} disabled={busy === it.id} onSave={(d) => setDue(it.id, d)} /></span>
            </p>
            <div className="flex items-center justify-between gap-3">
              {statusSelect(it)}
              <span className="text-right text-xs text-charcoal">Updated {it.updatedLabel}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-charcoal">
            <tr>
              <th className="px-3 py-2 font-semibold">Action</th>
              {showCase && <th className="px-3 py-2 font-semibold">{caseHeading}</th>}
              <th className="px-3 py-2 font-semibold">Owner</th>
              <th className="px-3 py-2 font-semibold">Due</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 font-semibold">Flag</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className={`border-t border-line/70 align-top transition-colors duration-200 hover:bg-canvas/60 ${rowState(it)}`}>
                <td className="px-3 py-2.5">
                  {studentLink(it)}
                  {it.action}
                  <span className="block text-xs text-charcoal">Updated {it.updatedLabel}</span>
                </td>
                {showCase && (
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <Link href={it.caseHref ?? `/cases/${it.caseId}`} className="text-brand underline-offset-2 hover:underline">
                      {it.caseId}
                    </Link>
                  </td>
                )}
                <td className="px-3 py-2.5">{it.owner || <Badge variant="late">Unassigned</Badge>}</td>
                <td className="px-3 py-2.5">
                  <DueCell it={it} disabled={busy === it.id} onSave={(d) => setDue(it.id, d)} />
                </td>
                <td className="px-3 py-2.5">{statusSelect(it)}</td>
                <td className="px-3 py-2.5">{flag(it)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
