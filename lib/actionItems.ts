import "server-only";
import { nowManila } from "./format";
import { appUrl } from "./gmail";
import { isOverdue } from "./metrics";
import { redact } from "./redact";
import { canAccess } from "./session";
import { syncSectionInBackground } from "./sheets";
import type { Store } from "./store/types";
import type { ActionItem, ItemStatus, Student, User } from "./types";

/**
 * Action-item rules shared by the browser routes and the agent API (business logic lives here, on the server).
 *  - A user may change an item only if they can access its student (advisers: their own advisees).
 *  - Every change is written to the audit log, and the section's Google Sheet is refreshed in the background.
 *  - The agent view never contains student names, aliases, surnames, student IDs, guardian names or phone numbers.
 */

/** The only statuses the agent may set (PLAN.md decision D5). */
export const AGENT_STATUSES = ["Done", "In progress"] as const satisfies readonly ItemStatus[];

export type FollowUpBucket = "overdue" | "today" | "week" | "later" | "no_date";
export const BUCKET_QUERIES = ["due", "overdue", "today", "week", "all_open"] as const;
export type BucketQuery = (typeof BUCKET_QUERIES)[number];

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Same grouping as the Reminders page, in Manila time. */
export function bucketOf(item: ActionItem, now = new Date()): FollowUpBucket {
  const today = nowManila().date;
  if (!item.dueDate) return "no_date";
  if (isOverdue(item, now)) return "overdue";
  if (item.dueDate === today) return "today";
  return item.dueDate <= addDays(today, 7) ? "week" : "later";
}

const QUERY_BUCKETS: Record<BucketQuery, FollowUpBucket[]> = {
  due: ["overdue", "today"],
  overdue: ["overdue"],
  today: ["today"],
  week: ["week"],
  all_open: ["overdue", "today", "week", "later", "no_date"],
};

/** What the agent sees: references and redacted text only. */
export interface AgentFollowUp {
  id: string;
  caseId: string;
  section: string;
  action: string;
  owner: string;
  dueDate: string | null;
  status: ItemStatus;
  bucket: FollowUpBucket;
  link: string;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Removes every roster identifier (via lib/redact) plus guardian names, which redact() does not cover.
 * Uses the whole roster, not just the adviser's students, so a mention of another student is removed too.
 */
export function redactForAgent(text: string, roster: Student[]): string {
  // Guardian names first: they often share the student's surname, which redact() would otherwise take on its own.
  const guardianTerms = new Set<string>();
  for (const s of roster) {
    const full = s.guardianName.replace(/\(.*?\)/g, "").trim();
    if (full.length > 1) guardianTerms.add(full);
    const first = full.split(/\s+/)[0];
    if (first && first.length > 1) guardianTerms.add(first);
  }
  const terms = [...guardianTerms].sort((a, b) => b.length - a.length).map(escapeRegex);
  const withoutGuardians = terms.length ? text.replace(new RegExp(`\\b(${terms.join("|")})\\b`, "gi"), "[guardian]") : text;
  return (redact([withoutGuardians], roster).paragraphs[0] ?? "")
    .replace(/\[STUDENT_\d+\]/g, "[student]")
    .replace(/\[ID\]/g, "[student ID]")
    .replace(/\[PHONE\]/g, "[phone]");
}

function toAgentFollowUp(item: ActionItem, student: Student, roster: Student[], now: Date): AgentFollowUp {
  return {
    id: item.id,
    caseId: item.caseId,
    section: student.section,
    action: redactForAgent(item.action, roster),
    owner: redactForAgent(item.owner, roster),
    dueDate: item.dueDate,
    status: item.status,
    bucket: bucketOf(item, now),
    link: `${appUrl()}/cases/${encodeURIComponent(item.caseId)}`,
  };
}

/** Open (not Done) follow-ups for the user's students in the requested buckets, oldest due date first. */
export async function listFollowUpsForAgent(store: Store, user: User, query: BucketQuery = "due"): Promise<AgentFollowUp[]> {
  const roster = await store.listStudents();
  const mine = new Map(roster.filter((s) => canAccess(user, s)).map((s) => [s.id, s]));
  const wanted = new Set(QUERY_BUCKETS[query]);
  const now = new Date();
  return (await store.listActionItems())
    .filter((i) => i.status !== "Done" && mine.has(i.studentId))
    .map((i) => toAgentFollowUp(i, mine.get(i.studentId)!, roster, now))
    .filter((f) => wanted.has(f.bucket))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id.localeCompare(b.id));
}

export type SetStatusResult =
  | { ok: true; changed: boolean; item: ActionItem; student: Student }
  | { ok: false; status: 403 | 404; error: string };

/**
 * Changes one item's status if `user` may access its student. `actor` is the name written to the item and the
 * audit log (the signed-in user's name, or "Hermes agent for <name>" for the agent API).
 */
export async function setItemStatus(store: Store, user: User, id: string, status: ItemStatus, actor: string): Promise<SetStatusResult> {
  const item = (await store.listActionItems()).find((a) => a.id === id);
  if (!item) return { ok: false, status: 404, error: "Action item not found." };
  const student = await store.getStudent(item.studentId);
  if (!student || !canAccess(user, student)) {
    return { ok: false, status: 403, error: "You can only update your own advisees' action items." };
  }
  if (item.status === status) return { ok: true, changed: false, item, student };
  const updated = await store.updateActionItem(id, { status, updatedAt: new Date().toISOString(), updatedBy: actor });
  await store.addAudit({
    actor, action: "status changed", entityType: "action_item", entityId: id, studentId: student.id,
    detail: `${item.status} → ${status} (case ${item.caseId})`,
  });
  syncSectionInBackground(store, student.section);
  return { ok: true, changed: true, item: updated, student };
}
