import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "@/lib/config";
import { draftMeetingWithOpenAI } from "@/lib/ai/openai";
import { draftMeetingWithRules } from "@/lib/ai/sample";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { canUseSection } from "@/lib/meetings";
import { containsIdentifiers, redact, restore, toParagraphs } from "@/lib/redact";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import type { MeetingDraftResponse, MeetingModelDraft, Sourced } from "@/lib/types";

const Body = z.object({
  section: z.string().trim().min(1, "Choose the section."),
  text: z
    .string()
    .trim()
    .min(1, "Enter notes or a transcript first.")
    .max(150_000, "The transcript is longer than 150,000 characters. Shorten it or split the meeting into two reports."),
});

/** A long meeting can take a minute or two to summarize. */
export const maxDuration = 300;

/**
 * Drafts a homeroom meeting summary (ADR 0008). Same privacy pipeline as case drafts: every roster name, nickname,
 * student ID and phone number is replaced with a placeholder before the AI sees the text, and names are restored
 * only in the response to the adviser.
 */
export async function POST(req: Request) {
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const user = await currentUser();
  const store = getStore();
  if (!(await canUseSection(store, user, data.section))) return fail("You can only write meeting reports for your own sections.", 403);

  const paragraphs = toParagraphs(data.text);
  const students = await store.listStudents();
  const { paragraphs: redacted, mentions } = redact(paragraphs, students);
  // Guardrail: never call the model if anything identifying survived redaction.
  if (redacted.some((p) => containsIdentifiers(p, students))) {
    return fail("Redaction check failed; nothing was sent to the AI.", 500);
  }

  let model: MeetingModelDraft;
  let mode: MeetingDraftResponse["mode"];
  try {
    if (config.aiMode === "openai") {
      model = await draftMeetingWithOpenAI(redacted, mentions);
      mode = "openai";
    } else {
      model = draftMeetingWithRules(redacted, mentions);
      mode = "sample";
    }
  } catch (err) {
    return fail(`Drafting failed: ${errorMessage(err)}`, 502);
  }

  await store.addAudit({
    actor: user.name, action: "draft generated", entityType: "draft", entityId: "-", studentId: null,
    detail: `${mode} meeting summary for ${data.section} from ${paragraphs.length} paragraphs; ${mentions.length} placeholder(s); content not logged`,
  });

  const r = (t: string) => restore(t, mentions);
  const inRange = (src: number[]) => src.filter((i) => i >= 0 && i < paragraphs.length);
  const rs = (s: Sourced): Sourced => ({ text: r(s.text), src: inRange(s.src) });
  const tokens = new Set(mentions.map((m) => m.token));
  const body: MeetingDraftResponse = {
    mode,
    paragraphs: paragraphs.map((p) => restore(p, [])),
    modelInput: redacted,
    draft: {
      title: r(model.title),
      participants: r(model.participants),
      speakers: model.speakers.filter((s) => s.p >= 0 && s.p < paragraphs.length),
      summary: rs(model.summary),
      announcements: model.announcements.map(rs),
      issues: model.issues.map((i) => ({ title: r(i.title), detail: r(i.detail), reach: i.reach, watch: r(i.watch), src: inRange(i.src) })),
      actions: model.actions.map((a) => ({ action: r(a.action), owner: r(a.owner), due: r(a.due), src: inRange(a.src) })),
      // Keep the placeholder token so the review step can pair each note with its mention.
      studentNotes: model.studentNotes.filter((n) => tokens.has(n.token)).map((n) => ({ token: n.token, said: r(n.said), src: inRange(n.src) })),
      checks: model.checks.map(r),
      ignoredInstruction: model.ignoredInstruction,
      mentions,
    },
  };
  return NextResponse.json(body);
}
