import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { canUseSection, sectionRoster } from "@/lib/meetings";
import { MAX_PARAGRAPHS, maskPhones } from "@/lib/redact";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { ISSUE_REACH, ITEM_STATUSES, SPEAKERS, type MeetingAction, type MeetingMention, type MeetingRecord } from "@/lib/types";

const Src = z.array(z.number().int().min(0)).max(50);
const SourcedSchema = z.object({ text: z.string().max(4000), src: Src });

const Body = z.object({
  section: z.string().trim().min(1, "Choose the section."),
  title: z.string().trim().min(1, "Enter a title.").max(200),
  heldDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the meeting date."),
  heldTime: z.string().regex(/^\d{2}:\d{2}$/, "Enter the meeting time."),
  sourceType: z.enum(["written", "audio", "manual"]),
  preparedBy: z.string().trim().min(1, "Enter who prepared the summary.").max(120),
  approvedBy: z.string().trim().min(1, "Enter the approving adviser.").max(120),
  participants: z.string().max(300),
  summary: z.object({ text: z.string().trim().min(1, "Add the summary.").max(4000), src: Src }),
  announcements: z.array(SourcedSchema).max(40),
  issues: z
    .array(z.object({ title: z.string().trim().min(1, "Every issue needs a title.").max(200), detail: z.string().max(4000), reach: z.enum(ISSUE_REACH), watch: z.string().max(2000), src: Src }))
    .max(30),
  speakers: z.array(z.object({ p: z.number().int(), speaker: z.enum(SPEAKERS), inferred: z.boolean() })).max(MAX_PARAGRAPHS),
  checks: z.array(z.string()).max(30),
  checksConfirmed: z.array(z.string()).max(30),
  sourceParagraphs: z.array(z.string().max(4000)).max(MAX_PARAGRAPHS),
  actions: z
    .array(
      z.object({
        action: z.string().trim().min(1, "Every action needs a description.").max(500),
        owner: z.string().trim().min(1, "Every action needs a named owner.").max(100),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
        dueText: z.string().max(100),
        status: z.enum(ITEM_STATUSES),
        src: Src,
      }),
    )
    .max(30),
  mentions: z.array(z.object({ studentId: z.string(), said: z.string().trim().min(1, "Every notice needs what was said.").max(2000), src: Src })).max(60),
});

const shortId = (prefix: string) => `${prefix}-${randomUUID().slice(0, 6).toUpperCase()}`;

/**
 * Approves a homeroom meeting summary (ADR 0008): the meeting, its section follow-ups, and one notice per mentioned
 * student, saved together. Mentions may link only to students of that section.
 */
export async function POST(req: Request) {
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const user = await currentUser();
  const store = getStore();
  if (!(await canUseSection(store, user, data.section))) return fail("You can only write meeting reports for your own sections.", 403);
  const unconfirmed = data.checks.filter((c) => !data.checksConfirmed.includes(c));
  if (unconfirmed.length) return fail("Confirm every item to check before approving.", 400);

  const roster = new Map((await sectionRoster(store, data.section)).map((s) => [s.id, s]));
  const outside = data.mentions.filter((m) => !roster.has(m.studentId));
  if (outside.length) return fail("A mentioned student is not in this section. Remove that notice or pick a student of the section.", 400);
  if (new Set(data.mentions.map((m) => m.studentId)).size !== data.mentions.length) return fail("Each student can have only one notice per meeting.", 400);

  const now = new Date().toISOString();
  const heldAt = new Date(`${data.heldDate}T${data.heldTime}:00+08:00`);
  if (Number.isNaN(heldAt.getTime())) return fail("Enter a valid meeting date and time.", 400);
  if (heldAt.getTime() > Date.now() + 5 * 60_000) return fail("The meeting date and time can't be in the future.", 400);

  const id = shortId("M");
  const meeting: MeetingRecord = {
    id,
    section: data.section,
    title: data.title,
    heldAt: heldAt.toISOString(),
    sourceType: data.sourceType,
    preparedBy: data.preparedBy,
    approvedBy: data.approvedBy,
    approvedAt: now,
    report: {
      participants: data.participants,
      summary: data.summary,
      announcements: data.announcements.filter((a) => a.text.trim()),
      issues: data.issues,
      speakers: data.speakers,
      checksConfirmed: data.checksConfirmed,
    },
    sourceParagraphs: data.sourceParagraphs.map(maskPhones),
    createdBy: user.id,
  };
  const actions: MeetingAction[] = data.actions.map((a) => ({
    id: shortId("MA"), meetingId: id, section: data.section, action: a.action, owner: a.owner, dueDate: a.dueDate,
    dueText: a.dueText, status: a.status, src: a.src, updatedAt: now, updatedBy: user.name,
  }));
  const mentions: MeetingMention[] = data.mentions.map((m) => ({
    id: shortId("MN"), meetingId: id, studentId: m.studentId, said: maskPhones(m.said), src: m.src, seenAt: null, seenBy: null,
  }));

  try {
    await store.addMeeting(meeting, actions, mentions);
    await store.addAudit({
      actor: user.name, action: "meeting approved", entityType: "meeting", entityId: id, studentId: null,
      detail: `${data.section}: ${data.issues.length} issue(s), ${actions.length} follow-up(s), ${mentions.length} student notice(s)`,
    });
    for (const m of mentions) {
      await store.addAudit({
        actor: user.name, action: "mentioned in meeting", entityType: "mention", entityId: m.id, studentId: m.studentId,
        detail: `Notice from meeting ${id} (${data.section})`,
      });
    }
  } catch (err) {
    return fail(`Saving failed: ${errorMessage(err)}`, 500);
  }
  return NextResponse.json({ id });
}
