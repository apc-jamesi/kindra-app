import Link from "next/link";
import { notFound } from "next/navigation";
import ActionItemsTable from "@/components/ActionItemsTable";
import { Chip } from "@/components/Chips";
import EmptyState from "@/components/EmptyState";
import MeetingDetailsEditor from "@/components/MeetingDetailsEditor";
import NoAccess from "@/components/NoAccess";
import SourceChips from "@/components/SourceChips";
import Transcript from "@/components/Transcript";
import { formatDateTime } from "@/lib/format";
import { canUseSection } from "@/lib/meetings";
import { canAccess, currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import type { IssueReach } from "@/lib/types";
import { toMeetingActionRows } from "@/lib/views";

export const dynamic = "force-dynamic";

const SOURCE_LABEL = { written: "Written notes", audio: "Recording transcript", manual: "Written manually" };
const REACH_TONE: Record<IssueReach, "late" | "due" | "neutral"> = {
  "whole class": "late",
  "many students": "late",
  "a few students": "due",
  "one student": "neutral",
  unclear: "neutral",
};

/** An approved homeroom meeting report (ADR 0008). Visible to anyone who may use its section. */
export default async function MeetingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const { saved } = await searchParams;
  const user = await currentUser();
  const store = getStore();
  const meeting = await store.getMeeting(id);
  if (!meeting) notFound();
  if (!(await canUseSection(store, user, meeting.section))) return <NoAccess what="this section's meetings" />;

  await store.addAudit({ actor: user.name, action: "viewed", entityType: "meeting", entityId: id, studentId: null, detail: `Opened meeting report (${meeting.section})` });
  const [actions, mentions, students, audit] = await Promise.all([
    store.listMeetingActions({ meetingId: id }),
    store.listMentions({ meetingId: id }),
    store.listStudents(),
    store.listAudit({ entityId: id, limit: 20 }),
  ]);
  const byId = new Map(students.map((s) => [s.id, s]));
  const r = meeting.report;

  return (
    <div className="space-y-6">
      {saved && (
        <div className="animate-unfold rounded-lg border border-ok-text/30 bg-ok-bg p-4 text-sm text-ok-text" role="status">
          Meeting summary approved. {actions.length} follow-up{actions.length === 1 ? "" : "s"} added to Reminders and {mentions.length} notice
          {mentions.length === 1 ? "" : "s"} added to student profiles.
        </div>
      )}

      <div>
        <Link href="/meetings" className="text-sm text-charcoal hover:text-brand">
          ← Meetings
        </Link>
        <div className="mt-1">
          <MeetingDetailsEditor id={meeting.id} title={meeting.title} summary={r.summary.text}>
            <h1 className="text-3xl font-bold">
              {meeting.title} <span className="text-charcoal">· {meeting.id}</span>
            </h1>
            <p className="mt-1 text-sm text-charcoal">
              {meeting.section} · {formatDateTime(meeting.heldAt)} · {SOURCE_LABEL[meeting.sourceType]} · Prepared by {meeting.preparedBy} · Approved by{" "}
              {meeting.approvedBy}, {formatDateTime(meeting.approvedAt)}
            </p>
            {r.participants && <p className="mt-1 text-sm text-charcoal">Participants: {r.participants}</p>}
          </MeetingDetailsEditor>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <article className="space-y-6">
          <section className="card">
            <h2 className="text-lg font-bold">Summary</h2>
            <p className="mt-2 leading-relaxed">{r.summary.text}</p>
            <div className="mt-1"><SourceChips src={r.summary.src} /></div>
          </section>

          {r.announcements.length > 0 && (
            <section className="card">
              <h2 className="text-lg font-bold">Announcements</h2>
              <ul className="mt-2 space-y-2">
                {r.announcements.map((a, i) => (
                  <li key={i} className="flex flex-wrap items-start justify-between gap-2 border-b border-line/60 pb-2 last:border-0">
                    <span>{a.text}</span>
                    <SourceChips src={a.src} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h2 className="text-lg font-bold">Issues raised</h2>
            {r.issues.length === 0 ? (
              <p className="mt-2 text-sm text-charcoal">No issues were raised.</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {r.issues.map((it, i) => (
                  <li key={i} className="space-y-1 border-l-2 border-l-gold pl-3">
                    <p className="flex flex-wrap items-center gap-x-3 font-semibold text-ink">
                      {it.title} <Chip tone={REACH_TONE[it.reach]}>{it.reach[0].toUpperCase() + it.reach.slice(1)}</Chip>
                    </p>
                    {it.detail && <p className="text-sm">{it.detail}</p>}
                    {it.watch && (
                      <p className="text-sm text-charcoal">
                        <span className="font-semibold text-ink">Watch: </span>
                        {it.watch}
                      </p>
                    )}
                    <SourceChips src={it.src} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="text-lg font-bold">Students mentioned</h2>
            {mentions.length === 0 ? (
              <p className="mt-2 text-sm text-charcoal">No students were given a notice.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {mentions.map((m) => {
                  const s = byId.get(m.studentId);
                  return (
                    <li key={m.id} className="space-y-1 border-b border-line/60 pb-3 last:border-0">
                      <p className="flex flex-wrap items-center gap-x-3">
                        {s && canAccess(user, s) ? (
                          <Link href={`/students/${s.id}`} className="font-semibold text-brand hover:underline">{s.name}</Link>
                        ) : (
                          <span className="font-semibold">{s?.name ?? m.studentId}</span>
                        )}
                        {m.seenAt ? <Chip tone="ok">Seen by {m.seenBy}</Chip> : <Chip tone="due" attention>Not yet reviewed</Chip>}
                      </p>
                      <p className="text-sm">{m.said}</p>
                      <SourceChips src={m.src} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {r.checksConfirmed.length > 0 && (
            <section>
              <p className="label">Checked before approval</p>
              <ul className="mt-1 space-y-1 text-sm text-charcoal">
                {r.checksConfirmed.map((c, k) => (
                  <li key={k}>✓ {c}</li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <aside className="lg:sticky lg:top-4">
          <section className="card">
            <h2 className="mb-2 text-lg font-bold">Source {meeting.sourceType === "audio" ? "transcript" : "notes"}</h2>
            <p className="mb-3 text-xs text-charcoal">Click a P-number to highlight its paragraph. “?” marks inferred speakers.</p>
            <div className="max-h-[70vh] overflow-y-auto pr-1">
              <Transcript paragraphs={meeting.sourceParagraphs} speakers={r.speakers} />
            </div>
          </section>
        </aside>
      </div>

      <section className="card">
        <h2 className="mb-3 text-lg font-bold">Agreed follow-ups</h2>
        {actions.length === 0 ? (
          <EmptyState title="No follow-ups were agreed." />
        ) : (
          <ActionItemsTable items={toMeetingActionRows(actions)} showCase={false} endpoint="/api/meeting-actions" />
        )}
      </section>

      <section className="card">
        <h2 className="mb-2 text-lg font-bold">Audit trail</h2>
        <ul className="space-y-1 text-sm">
          {audit.map((a) => (
            <li key={a.id} className="text-charcoal">
              <span className="font-semibold text-ink">{a.action}</span> · {a.actor} · {formatDateTime(a.at)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
