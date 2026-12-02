import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import MeetingDetailsEditor from "@/components/MeetingDetailsEditor";
import { formatDateTime } from "@/lib/format";
import { mySections } from "@/lib/meetings";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Homeroom meeting reports of the sections the user may see (ADR 0008). */
export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const { section: wanted } = await searchParams;
  const user = await currentUser();
  const store = getStore();
  const sections = await mySections(store, user);
  const section = wanted && sections.includes(wanted) ? wanted : null;
  const shown = section ? [section] : sections;
  const [meetings, actions, mentions] = await Promise.all([
    store.listMeetings({ sections: shown }),
    store.listMeetingActions({ sections: shown }),
    store.listMentions(),
  ]);
  const ids = new Set(meetings.map((m) => m.id));
  const openActions = (id: string) => actions.filter((a) => a.meetingId === id && a.status !== "Done").length;
  const noticeCount = (id: string) => mentions.filter((m) => m.meetingId === id && ids.has(id)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-charcoal">{user.label}</p>
          <h1 className="text-3xl font-bold">
            Meetings <span className="font-serif font-normal italic text-brand">What the class raised.</span>
          </h1>
          <p className="mt-1 text-sm text-charcoal">Homeroom meeting summaries: announcements, issues, agreed follow-ups and students mentioned.</p>
        </div>
        <Link href="/meetings/new" className="btn-primary">
          + New meeting report
        </Link>
      </div>

      {sections.length > 1 && (
        <nav aria-label="Sections" className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line text-sm">
          {[null, ...sections].map((s) => (
            <Link
              key={s ?? "all"}
              href={s ? `/meetings?section=${encodeURIComponent(s)}` : "/meetings"}
              aria-current={section === s ? "page" : undefined}
              className={`-mb-px border-b-2 pb-2 font-semibold ${section === s ? "border-brand text-ink" : "border-transparent text-charcoal hover:text-ink"}`}
            >
              {s ?? "All sections"}
            </Link>
          ))}
        </nav>
      )}

      {meetings.length === 0 ? (
        <EmptyState icon="inbox" title="No meeting reports yet." hint="Start one from a recording, a video or your notes." />
      ) : (
        <ol className="divide-y divide-line border-y border-line">
          {meetings.map((m) => (
            <li key={m.id} className="relative py-4 transition-colors hover:bg-gold-light/15">
              <MeetingDetailsEditor id={m.id} title={m.title} summary={m.report.summary.text}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className="font-display text-lg font-bold">
                    {/* The title link covers the whole row (after:inset-0); the Edit button sits above it. */}
                    <Link href={`/meetings/${m.id}`} className="text-ink after:absolute after:inset-0 hover:text-brand">
                      {m.title}
                    </Link>
                  </h2>
                  <span className="text-sm text-charcoal">
                    {m.section} · {formatDateTime(m.heldAt)}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-charcoal">{m.report.summary.text}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-charcoal">
                  <span>{m.report.issues.length} issue{m.report.issues.length === 1 ? "" : "s"}</span>
                  <span>{openActions(m.id)} open follow-up{openActions(m.id) === 1 ? "" : "s"}</span>
                  <span>{noticeCount(m.id)} student{noticeCount(m.id) === 1 ? "" : "s"} mentioned</span>
                </p>
              </MeetingDetailsEditor>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
