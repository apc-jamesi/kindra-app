import { notFound } from "next/navigation";
import CaseWizard from "@/components/CaseWizard";
import NoAccess from "@/components/NoAccess";
import { config } from "@/lib/config";
import { nowManila } from "@/lib/format";
import { SAMPLE_INPUTS } from "@/lib/samples";
import { accessibleStudent } from "@/lib/session";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * A student's case report, started from their profile (ADR 0008). `?case=` completes a pending conference;
 * `?mention=` starts from a "mentioned in a homeroom meeting" notice, with the meeting paragraphs as notes.
 */
export default async function NewStudentReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ case?: string; mention?: string }>;
}) {
  const { id } = await params;
  const { case: caseId, mention: mentionId } = await searchParams;
  const { user, student, exists } = await accessibleStudent(id);
  if (!exists) notFound();
  if (!student) return <NoAccess what="this student's record" />;
  const store = getStore();

  // Completing a pending conference (logged but not yet documented).
  let pending = null;
  if (caseId) {
    const c = await store.getCase(caseId);
    if (c && c.studentId === student.id && !c.documentedAt) pending = { id: c.id, caseType: c.caseType, conferenceAt: c.conferenceAt };
  }

  // Starting from a meeting notice: the cited meeting paragraphs become the starting notes, for the adviser to edit.
  let initialNotes = "";
  if (mentionId) {
    const m = await store.getMention(mentionId);
    const meeting = m && m.studentId === student.id ? await store.getMeeting(m.meetingId) : null;
    if (m && meeting) {
      const cited = m.src.filter((i) => i >= 0 && i < meeting.sourceParagraphs.length).map((i) => meeting.sourceParagraphs[i]);
      initialNotes = [`From the homeroom meeting "${meeting.title}" (${meeting.id}):`, ...cited, `Noted: ${m.said}`].join("\n");
    }
  }

  const now = nowManila();
  return (
    <CaseWizard
      students={[{ id: student.id, name: student.name, section: student.section }]}
      preselectedStudentId={student.id}
      pending={pending}
      samples={SAMPLE_INPUTS.map(({ id: sid, title, format, paragraphs }) => ({ id: sid, title, format, text: paragraphs.join("\n") }))}
      aiMode={config.aiMode}
      userName={user.name}
      today={now.date}
      nowTime={now.time}
      initialNotes={initialNotes}
    />
  );
}
