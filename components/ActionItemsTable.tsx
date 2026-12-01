"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
  status: ItemStatus;
  overdueDays: number | null;
  updatedLabel: string;
  /** Shown on cross-student lists such as Reminders. */
  studentId?: string;
  studentName?: string;
}

export default function ActionItemsTable({ items, showCase = true }: { items: ItemRow[]; showCase?: boolean }) {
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
    const res = await fetch(`/api/action-items/${id}`, {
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

  if (!items.length) return <EmptyState title="No action items." hint="Nothing waiting here." />;

  return (
    <div className="overflow-x-auto">
      {error && <p className="mb-2 text-sm text-late-text">{error}</p>}
      <table className="w-full text-sm">
        <thead className="bg-canvas text-left text-xs text-charcoal">
          <tr>
            <th className="px-3 py-2 font-semibold">Action</th>
            {showCase && <th className="px-3 py-2 font-semibold">Case</th>}
            <th className="px-3 py-2 font-semibold">Owner</th>
            <th className="px-3 py-2 font-semibold">Due</th>
            <th className="px-3 py-2 font-semibold">Status</th>
            <th className="px-3 py-2 font-semibold">Flag</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr
              key={it.id}
              className={`border-t border-line/70 align-top transition-colors duration-200 hover:bg-canvas/60 ${flashId === it.id ? "animate-flash" : ""}`}
            >
              <td className="px-3 py-2.5">
                {it.studentName && (
                  <Link href={`/students/${it.studentId}`} className="block text-xs font-semibold text-brand hover:underline">
                    {it.studentName}
                  </Link>
                )}
                {it.action}
                <span className="block text-xs text-charcoal">Updated {it.updatedLabel}</span>
              </td>
              {showCase && (
                <td className="whitespace-nowrap px-3 py-2.5">
                  <Link href={`/cases/${it.caseId}`} className="text-brand underline-offset-2 hover:underline">
                    {it.caseId}
                  </Link>
                </td>
              )}
              <td className="px-3 py-2.5">{it.owner || <Badge variant="late">Unassigned</Badge>}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{it.dueLabel}</td>
              <td className="px-3 py-2.5">
                {/* shadcn/ui Select (Radix): keyboard, type-ahead, Escape; APC colours via the tokens in globals.css. */}
                <Select
                  value={it.status}
                  disabled={busy === it.id}
                  onValueChange={(v) => setStatus(it.id, v as ItemStatus)}
                >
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
              </td>
              <td className="px-3 py-2.5">
                {!it.owner ? (
                  <Badge variant="late">No owner</Badge>
                ) : it.overdueDays ? (
                  <Badge variant="late">Overdue {it.overdueDays} d</Badge>
                ) : it.status === "Done" ? (
                  <Badge variant="ok">Complete</Badge>
                ) : it.status === "Blocked" ? (
                  <Badge variant="late">Blocked</Badge>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
