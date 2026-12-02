import "server-only";
import type { ItemRow } from "@/components/ActionItemsTable";
import { formatDateTime, formatDay } from "./format";
import { daysOverdue, isOverdue } from "./metrics";
import type { ActionItem, MeetingAction } from "./types";

const dueLabel = (it: Pick<ActionItem, "dueDate" | "dueText">) =>
  it.dueDate ? formatDay(it.dueDate) + (it.dueText ? ` (${it.dueText})` : "") : it.dueText || "No date";

export const toItemRows = (items: ActionItem[]): ItemRow[] =>
  items.map((it) => ({
    id: it.id,
    caseId: it.caseId,
    action: it.action,
    owner: it.owner,
    dueLabel: dueLabel(it),
    dueDate: it.dueDate,
    status: it.status,
    overdueDays: isOverdue(it) ? daysOverdue(it) : null,
    updatedLabel: `${formatDateTime(it.updatedAt)} by ${it.updatedBy}`,
  }));

/** Meeting follow-ups in the same table; the "case" column links to the meeting instead. */
export const toMeetingActionRows = (items: MeetingAction[]): ItemRow[] =>
  items.map((it) => ({
    id: it.id,
    caseId: it.meetingId,
    caseHref: `/meetings/${it.meetingId}`,
    action: it.action,
    owner: it.owner,
    dueLabel: dueLabel(it),
    dueDate: it.dueDate,
    status: it.status,
    overdueDays: isOverdue(it) ? daysOverdue(it) : null,
    updatedLabel: `${formatDateTime(it.updatedAt)} by ${it.updatedBy}`,
  }));
