import "server-only";
import { canAccess } from "./session";
import type { Store } from "./store/types";
import type { ItemStatus, MeetingAction, MeetingMention, Student, User } from "./types";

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
