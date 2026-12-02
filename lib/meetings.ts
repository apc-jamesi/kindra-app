import "server-only";
import { shortDue } from "./actionItems";
import { canAccess } from "./session";
import type { Store } from "./store/types";
import type { ItemStatus, MeetingAction, MeetingMention, MeetingRecord, Student, User } from "./types";

/**
 * Homeroom meeting rules (ADR 0008), shared by the pages and API routes.
 *  - A meeting belongs to one section. Advisers may use the sections their advisees are in (an adviser can have more
 *    than one); the guidance counselor and guidance head may use every section.
 *  - Meeting actions belong to the section, so anyone who may use the section may update them.
 *  - A mention notice is shown on the student's profile, so only people who may open that profile can mark it seen.
 *  - Every change is written to the audit log.
 */

/** Sections the user may hold meetings for and read meetings of, sorted. */
export async function mySections(store: Store, user: User): Promise<string[]> {
  const students = await store.listStudents();
  return [...new Set(students.filter((s) => canAccess(user, s)).map((s) => s.section))].sort();
}

export const canUseSection = async (store: Store, user: User, section: string) => (await mySections(store, user)).includes(section);

/** Students of one section, as the roster a meeting's mentions may link to. */
export async function sectionRoster(store: Store, section: string): Promise<Student[]> {
  return (await store.listStudents()).filter((s) => s.section === section);
}

type Result<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

export async function setMeetingActionStatus(store: Store, user: User, id: string, status: ItemStatus): Promise<Result<MeetingAction>> {
  const action = await store.getMeetingAction(id);
  if (!action) return { ok: false, status: 404, error: "That meeting action does not exist." };
  if (!(await canUseSection(store, user, action.section))) {
    return { ok: false, status: 403, error: "You can only update follow-ups of your own sections." };
  }
  if (action.status === status) return { ok: true, value: action };
  const updated = await store.updateMeetingAction(id, { status, updatedAt: new Date().toISOString(), updatedBy: user.name });
  await store.addAudit({
    actor: user.name, action: "status changed", entityType: "meeting_action", entityId: id, studentId: null,
    detail: `${action.status} → ${status} (meeting ${action.meetingId}, ${action.section})`,
  });
  return { ok: true, value: updated };
}

/** Sets or clears a meeting follow-up's due date (for deadlines agreed as "this week" or not stated). Audited. */
export async function setMeetingActionDueDate(store: Store, user: User, id: string, dueDate: string | null): Promise<Result<MeetingAction>> {
  const action = await store.getMeetingAction(id);
  if (!action) return { ok: false, status: 404, error: "That meeting action does not exist." };
  if (!(await canUseSection(store, user, action.section))) {
    return { ok: false, status: 403, error: "You can only update follow-ups of your own sections." };
  }
  if (action.dueDate === dueDate) return { ok: true, value: action };
  const updated = await store.updateMeetingAction(id, { dueDate, updatedAt: new Date().toISOString(), updatedBy: user.name });
  await store.addAudit({
    actor: user.name, action: "due date changed", entityType: "meeting_action", entityId: id, studentId: null,
    detail: `${shortDue(action.dueDate)} → ${shortDue(dueDate)} (meeting ${action.meetingId}, ${action.section})`,
  });
  return { ok: true, value: updated };
}

export async function markMentionSeen(store: Store, user: User, id: string): Promise<Result<MeetingMention>> {
  const mention = await store.getMention(id);
  if (!mention) return { ok: false, status: 404, error: "That notice does not exist." };
  const student = await store.getStudent(mention.studentId);
  if (!student || !canAccess(user, student)) return { ok: false, status: 403, error: "You can only review notices for your own advisees." };
  if (mention.seenAt) return { ok: true, value: mention };
  const updated = await store.markMentionSeen(id, new Date().toISOString(), user.name);
  await store.addAudit({
    actor: user.name, action: "mention reviewed", entityType: "mention", entityId: id, studentId: mention.studentId,
    detail: `Marked seen (meeting ${mention.meetingId})`,
  });
  return { ok: true, value: updated };
}

/** Renames a meeting or rewrites its summary (what the Meetings list shows). Anyone who may use the section may edit. */
export async function editMeeting(
  store: Store,
  user: User,
  id: string,
  patch: { title?: string; summary?: string },
): Promise<Result<MeetingRecord>> {
  const meeting = await store.getMeeting(id);
  if (!meeting) return { ok: false, status: 404, error: "That meeting does not exist." };
  if (!(await canUseSection(store, user, meeting.section))) return { ok: false, status: 403, error: "You can only edit meetings of your own sections." };
  const title = patch.title !== undefined && patch.title !== meeting.title ? patch.title : undefined;
  const summary = patch.summary !== undefined && patch.summary !== meeting.report.summary.text ? patch.summary : undefined;
  if (title === undefined && summary === undefined) return { ok: true, value: meeting };
  const updated = await store.updateMeeting(id, { title, summary });
  const changes = [title !== undefined && `title "${meeting.title}" → "${title}"`, summary !== undefined && "summary rewritten"].filter(Boolean).join("; ");
  await store.addAudit({ actor: user.name, action: "meeting edited", entityType: "meeting", entityId: id, studentId: null, detail: `${meeting.section}: ${changes}` });
  return { ok: true, value: updated };
}
