"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import SourceChips from "./SourceChips";
import SourceInput, { type Sample } from "./SourceInput";
import Transcript from "./Transcript";
import {
  ISSUE_REACH,
  ITEM_STATUSES,
  VAGUE_DUE,
  type ItemStatus,
  type MeetingDraft,
  type MeetingDraftResponse,
  type MeetingIssue,
  type SourceType,
  type Sourced,
} from "@/lib/types";

interface RosterStudent {
  id: string;
  name: string;
  section: string;
}

interface Props {
  sections: string[];
  roster: RosterStudent[];
  samples: Sample[];
  aiMode: "openai" | "sample";
  userName: string;
  today: string;
  nowTime: string;
}

interface EditAction {
  action: string;
  owner: string;
  dueDate: string;
  dueText: string;
  status: ItemStatus;
  src: number[];
}

/** One student notice to create on approval. `key` is the placeholder token, or "manual-n" for one added by hand. */
interface Notice {
  key: string;
  alias: string;
  candidates: RosterStudent[];
  studentId: string;
  said: string;
  src: number[];
  include: boolean;
}

const empty: Sourced = { text: "", src: [] };
const EMPTY_DRAFT: MeetingDraft = {
  title: "Homeroom meeting", participants: "Homeroom adviser and section students", speakers: [], summary: empty,
  announcements: [], issues: [], actions: [], studentNotes: [], checks: [], ignoredInstruction: false, mentions: [],
};
const MODE_LABEL = {
  openai: "Drafted by OpenAI from redacted text",
  sample: "Sample mode: the AI is off, so only the student mentions were found automatically",
};
const STEPS = ["Notes or transcript", "Redact names", "Draft summary", "Adviser review", "Approved"];

export default function MeetingWizard({ sections, roster, samples, aiMode, userName, today, nowTime }: Props) {
  const router = useRouter();
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState(sections.length === 1 ? sections[0] : "");
  const [busy, setBusy] = useState<null | "drafting" | "saving">(null);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<"input" | "review">("input");
  const [sourceType, setSourceType] = useState<SourceType>("written");
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [modelInput, setModelInput] = useState<string[] | null>(null);
  const [mode, setMode] = useState<MeetingDraftResponse["mode"] | null>(null);
  const [draft, setDraft] = useState<MeetingDraft>(EMPTY_DRAFT);
  const [actions, setActions] = useState<EditAction[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState<number | null>(null);
  const [heldDate, setHeldDate] = useState(today);
  const [heldTime, setHeldTime] = useState(nowTime);
  const [preparedBy, setPreparedBy] = useState(userName);
  const [approvedBy, setApprovedBy] = useState(userName);

  const inSection = (id: string, sec = section) => roster.some((s) => s.id === id && s.section === sec);
  const sectionRoster = roster.filter((s) => s.section === section);

  function noticesFrom(d: MeetingDraft, sec: string): Notice[] {
    return d.mentions.map((m) => {
      const candidates = m.candidates.flatMap((c) => roster.filter((s) => s.id === c.studentId && s.section === sec));
      const note = d.studentNotes.find((n) => n.token === m.token);
      return {
        key: m.token,
        alias: m.alias,
        candidates,
        studentId: candidates.length === 1 ? candidates[0].id : "",
        said: note?.said || m.phrase,
        src: note?.src.length ? note.src : [m.paragraph],
        include: candidates.length > 0,
      };
    });
  }

  function loadReview(r: MeetingDraftResponse | null, source: SourceType, paras: string[]) {
    const d = r?.draft ?? EMPTY_DRAFT;
    setDraft(d);
    setActions(d.actions.map((a) => ({ action: a.action, owner: a.owner, dueDate: "", dueText: a.due, status: "Open", src: a.src })));
    setNotices(noticesFrom(d, section));
    setParagraphs(r?.paragraphs ?? paras);
    setModelInput(r?.modelInput ?? null);
    setMode(r?.mode ?? null);
    setSourceType(source);
    setChecked({});
    setActive(null);
    setError(null);
    setStep("review");
    window.scrollTo({ top: 0 });
  }

  async function generate(text: string, source: SourceType) {
    if (!section) {
      setError("Choose the section first.");
      return;
    }
    setBusy("drafting");
    setError(null);
    try {
      const res = await fetch("/api/meetings/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, section }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Drafting failed.");
        return;
      }
      loadReview(data as MeetingDraftResponse, source, []);
    } catch {
      setError("The connection dropped while drafting. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const manual = (text: string) => {
    if (!section) {
      setError("Choose the section first.");
      return;
    }
    loadReview(null, "manual", text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  };

  function changeSection(sec: string) {
    setSection(sec);
    // Notices may only link to students of the meeting's section.
    setNotices((ns) =>
      ns.map((n) => {
        if (n.key.startsWith("manual-")) return { ...n, studentId: inSection(n.studentId, sec) ? n.studentId : "", include: inSection(n.studentId, sec) && n.include };
        const m = draft.mentions.find((x) => x.token === n.key);
        const candidates = (m?.candidates ?? []).flatMap((c) => roster.filter((s) => s.id === c.studentId && s.section === sec));
        return { ...n, candidates, studentId: candidates.length === 1 ? candidates[0].id : "", include: candidates.length > 0 && n.include };
      }),
    );
  }

  function selectSource(p: number) {
    setActive(p);
    transcriptRef.current?.querySelector(`#p${p}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  const set = <K extends keyof MeetingDraft>(k: K, v: MeetingDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const setAction = (i: number, patch: Partial<EditAction>) => setActions((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const setIssue = (i: number, patch: Partial<MeetingIssue>) => set("issues", draft.issues.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const setNotice = (key: string, patch: Partial<Notice>) => setNotices((ns) => ns.map((n) => (n.key === key ? { ...n, ...patch } : n)));

  const included = notices.filter((n) => n.include);
  const missing: string[] = [];
  if (!section) missing.push("section");
  if (!heldDate || !heldTime) missing.push("meeting date and time");
  if (!preparedBy.trim()) missing.push("prepared by");
  if (!approvedBy.trim()) missing.push("approved by");
  if (!draft.title.trim()) missing.push("title");
  if (!draft.summary.text.trim()) missing.push("summary");
  const uncheckedCount = draft.checks.filter((c) => !checked[c]).length;
  if (uncheckedCount) missing.push(`${uncheckedCount} item(s) to check`);
  if (included.some((n) => !n.studentId)) missing.push("choose the student for each notice");
  if (included.some((n) => !n.said.trim())) missing.push("what was said, for each notice");
  const chosen = included.map((n) => n.studentId).filter(Boolean);
  if (new Set(chosen).size !== chosen.length) missing.push("one notice per student");
  if (draft.issues.some((i) => !i.title.trim())) missing.push("a title for each issue");
  const noOwner = actions.filter((a) => a.action.trim() && !a.owner.trim()).length;
  if (noOwner) missing.push(`owner for ${noOwner} action(s)`);

  async function approve() {
    setBusy("saving");
    setError(null);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section,
          title: draft.title,
          heldDate,
          heldTime,
          sourceType,
          preparedBy,
          approvedBy,
          participants: draft.participants,
          summary: draft.summary,
          announcements: draft.announcements.filter((a) => a.text.trim()),
          issues: draft.issues,
          speakers: draft.speakers,
          checks: draft.checks,
          checksConfirmed: draft.checks.filter((c) => checked[c]),
          sourceParagraphs: paragraphs,
          actions: actions
            .filter((a) => a.action.trim())
            .map((a) => ({ action: a.action, owner: a.owner, dueDate: a.dueDate || null, dueText: a.dueDate ? "" : a.dueText, status: a.status, src: a.src })),
          mentions: included.map((n) => ({ studentId: n.studentId, said: n.said, src: n.src })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Approval failed.");
        setBusy(null);
        return;
      }
      router.push(`/meetings/${data.id}?saved=1`);
    } catch {
      setError("The connection dropped while saving. Nothing was saved; try again.");
      setBusy(null);
    }
  }

  const stage = step === "input" ? (busy === "drafting" ? 2 : 0) : 3;
  const Stepper = (
    <ol className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
      {STEPS.map((s, i) => (
        <li key={s} className={`flex items-center gap-2 transition-colors duration-300 ${i < stage ? "text-ok-text" : i === stage ? "font-semibold text-ink" : "text-charcoal/70"}`}>
          <span
            className={`grid size-5 place-items-center rounded-full border text-[0.625rem] font-bold transition-colors duration-300 ${
              i < stage ? "border-ok-text bg-ok-text text-white" : i === stage ? "border-brand bg-brand text-white" : "border-line text-charcoal"
            }`}
            aria-hidden
          >
            {i < stage ? "✓" : i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );

  const SectionPicker = (id: string) =>
    sections.length === 1 ? (
      <p className="text-sm">
        <span className="label block">Section</span>
        <span className="font-semibold">{sections[0]}</span>
      </p>
    ) : (
      <div>
        <label className="label" htmlFor={id}>Section *</label>
        <select id={id} className="field" value={section} onChange={(e) => (step === "review" ? changeSection(e.target.value) : setSection(e.target.value))}>
          <option value="">Choose a section…</option>
          {sections.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>
    );

  /* ---------------- Step 1: input ---------------- */
  if (step === "input") {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-3">
          <p className="text-sm text-charcoal">New homeroom meeting report</p>
          <h1 className="text-3xl font-bold">
            Summarize the homeroom <span className="font-serif font-normal italic text-brand">meeting.</span>
          </h1>
          {Stepper}
        </div>
        <div className="max-w-xs">{SectionPicker("section-input")}</div>
        <SourceInput
          kind="meeting"
          samples={samples}
          aiMode={aiMode}
          drafting={busy === "drafting"}
          locked={busy !== null}
          error={error}
          setError={setError}
          onGenerate={generate}
          onManual={manual}
        />
      </div>
    );
  }

  /* ---------------- Step 2: review ---------------- */
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-3">
          <h1 className="text-3xl font-bold">
            Review, then <span className="font-serif font-normal italic text-brand">approve.</span>
          </h1>
          {Stepper}
        </div>
        <button type="button" className="btn-ghost" onClick={() => setStep("input")}>← Back to notes</button>
      </div>

      {mode && <p className="text-xs text-charcoal">AI-generated draft: {MODE_LABEL[mode]}. Nothing is final until you approve.</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <aside className="space-y-4 lg:sticky lg:top-4">
          <section className="card">
            <h2 className="mb-1 text-lg font-bold">Source {sourceType === "audio" ? "transcript" : "notes"}</h2>
            <p className="mb-3 text-xs text-charcoal">Click a P-number in the draft to highlight its paragraph. “?” marks inferred speaker roles.</p>
            <div ref={transcriptRef} className="max-h-[60vh] overflow-y-auto pr-1">
              <Transcript paragraphs={paragraphs} speakers={draft.speakers} active={active} />
            </div>
          </section>
          {modelInput && (
            <details className="card text-sm">
              <summary className="cursor-pointer font-semibold">What the AI saw (redacted)</summary>
              <ol className="mt-3 max-h-64 space-y-1 overflow-y-auto font-mono text-xs leading-relaxed text-charcoal">
                {modelInput.map((p, i) => (
                  <li key={i}>[P{i}] {p}</li>
                ))}
              </ol>
            </details>
          )}
        </aside>

        <section className="space-y-5">
          {draft.ignoredInstruction && (
            <div className="rounded-md border border-gold bg-warn-bg p-3 text-sm text-warn-text">
              The notes contained an instruction to the AI. It was ignored. Check the draft carefully.
            </div>
          )}

          <div className="card space-y-4">
            <h2 className="text-lg font-bold">Meeting information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">{SectionPicker("section-review")}</div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="mtitle">Title *</label>
                <input id="mtitle" className="field" value={draft.title} onChange={(e) => set("title", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="mdate">Meeting date *</label>
                <input id="mdate" type="date" className="field" value={heldDate} max={today} onChange={(e) => setHeldDate(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="mtime">Meeting time *</label>
                <input id="mtime" type="time" className="field" value={heldTime} onChange={(e) => setHeldTime(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="mprep">Prepared by *</label>
                <input id="mprep" className="field" value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="mappr">Approved by (adviser) *</label>
                <input id="mappr" className="field" value={approvedBy} onChange={(e) => setApprovedBy(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="mparts">Participants</label>
                <input id="mparts" className="field" value={draft.participants} onChange={(e) => set("participants", e.target.value)} />
              </div>
            </div>
          </div>

          {draft.checks.length > 0 && (
            <div className="card space-y-2 border-t-2 border-t-terracotta">
              <h2 className="text-lg font-bold">Items to check before approval</h2>
              {draft.checks.map((c) => (
                <label key={c} className="flex items-start gap-2 rounded-md bg-late-bg/40 p-2 text-sm">
                  <input type="checkbox" className="mt-1 accent-brand" checked={Boolean(checked[c])} onChange={(e) => setChecked((x) => ({ ...x, [c]: e.target.checked }))} />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          )}

          <div className="card space-y-4">
            <h2 className="text-lg font-bold">Summary and announcements</h2>
            <div>
              <label className="label" htmlFor="msum">Summary *</label>
              <textarea id="msum" className="field" rows={4} value={draft.summary.text} onChange={(e) => set("summary", { ...draft.summary, text: e.target.value })} />
              <div className="mt-1"><SourceChips src={draft.summary.src} onSelect={selectSource} /></div>
            </div>
            <div className="space-y-2">
              <p className="label">Announcements</p>
              {draft.announcements.length === 0 && <p className="text-sm text-charcoal">No announcements found.</p>}
              {draft.announcements.map((a, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex gap-2">
                    <textarea className="field" rows={2} aria-label={`Announcement ${i + 1}`} value={a.text} onChange={(e) => set("announcements", draft.announcements.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} />
                    <button type="button" className="btn-ghost self-start" onClick={() => set("announcements", draft.announcements.filter((_, k) => k !== i))}>Remove</button>
                  </div>
                  <SourceChips src={a.src} onSelect={selectSource} />
                </div>
              ))}
              <button type="button" className="btn-ghost" onClick={() => set("announcements", [...draft.announcements, { text: "", src: [] }])}>+ Add announcement</button>
            </div>
          </div>

          <div className="card space-y-3">
            <h2 className="text-lg font-bold">Issues raised</h2>
            <p className="text-xs text-charcoal">What came up, how widely it applies, and what you may want to watch. Insights are preliminary.</p>
            {draft.issues.length === 0 && <p className="text-sm text-charcoal">No issues found.</p>}
            {draft.issues.map((it, i) => (
              <div key={i} className="space-y-2 rounded-md border border-line p-3">
                <div className="flex flex-wrap gap-2">
                  <input className="field min-w-48 flex-1" aria-label={`Issue ${i + 1} title`} placeholder="Issue" value={it.title} onChange={(e) => setIssue(i, { title: e.target.value })} />
                  <select className="field w-auto" aria-label={`Issue ${i + 1} reach`} value={it.reach} onChange={(e) => setIssue(i, { reach: e.target.value as MeetingIssue["reach"] })}>
                    {ISSUE_REACH.map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}
                  </select>
                </div>
                <textarea className="field" rows={2} aria-label={`Issue ${i + 1} detail`} placeholder="What was said" value={it.detail} onChange={(e) => setIssue(i, { detail: e.target.value })} />
                <div>
                  <label className="label">What to watch</label>
                  <textarea className="field" rows={2} value={it.watch} onChange={(e) => setIssue(i, { watch: e.target.value })} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <SourceChips src={it.src} onSelect={selectSource} />
                  <button type="button" className="text-xs font-semibold text-late-text hover:underline" onClick={() => set("issues", draft.issues.filter((_, k) => k !== i))}>Remove</button>
                </div>
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => set("issues", [...draft.issues, { title: "", detail: "", reach: "unclear", watch: "", src: [] }])}>+ Add issue</button>
          </div>

          <div className="card space-y-3">
            <h2 className="text-lg font-bold">Agreed actions</h2>
            <p className="text-xs text-charcoal">Follow-ups for the section. They appear in Reminders under “Homeroom”.</p>
            {actions.length === 0 && <p className="text-sm text-charcoal">No agreed actions found. Add one only if it was agreed.</p>}
            {actions.map((it, i) => (
              <div key={i} className="space-y-2 rounded-md border border-line p-3">
                <textarea className="field" rows={2} value={it.action} aria-label="Action" placeholder="Action" onChange={(e) => setAction(i, { action: e.target.value })} />
                <div className="grid gap-2 sm:grid-cols-4">
                  <div>
                    <label className="label">Owner *</label>
                    <input className={`field ${!it.owner.trim() ? "border-terracotta bg-late-bg/40" : ""}`} value={it.owner} placeholder="Not stated: assign" onChange={(e) => setAction(i, { owner: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Due date</label>
                    <input type="date" className="field" value={it.dueDate} onChange={(e) => setAction(i, { dueDate: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Target (from notes)</label>
                    <input className={`field ${it.dueText === VAGUE_DUE && !it.dueDate ? "border-gold bg-warn-bg" : ""}`} value={it.dueText} placeholder="Not stated" onChange={(e) => setAction(i, { dueText: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Status</label>
                    <select className="field" value={it.status} onChange={(e) => setAction(i, { status: e.target.value as ItemStatus })}>
                      {ITEM_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <SourceChips src={it.src} onSelect={selectSource} />
                  <button type="button" className="text-xs font-semibold text-late-text hover:underline" onClick={() => setActions((xs) => xs.filter((_, k) => k !== i))}>Remove</button>
                </div>
                {it.dueText === VAGUE_DUE && !it.dueDate && <p className="text-xs text-warn-text">The deadline was vague. Set an exact due date.</p>}
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setActions((xs) => [...xs, { action: "", owner: "", dueDate: "", dueText: "", status: "Open", src: [] }])}>+ Add action</button>
          </div>

          <div className="card space-y-3">
            <h2 className="text-lg font-bold">Students mentioned</h2>
            <p className="text-xs text-charcoal">
              Each included student gets a “Mentioned in a homeroom meeting” notice on their profile, with what was said. Only staff who can open
              that profile see it. Nothing else is created.
            </p>
            {notices.length === 0 && <p className="text-sm text-charcoal">No roster students mentioned.</p>}
            {notices.map((n) => {
              const outside = !n.key.startsWith("manual-") && n.candidates.length === 0;
              return (
                <div key={n.key} className={`space-y-2 rounded-md border p-3 ${n.include ? "border-line" : "border-line/60 bg-canvas/60"}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" className="accent-brand" checked={n.include} disabled={outside} onChange={(e) => setNotice(n.key, { include: e.target.checked })} />
                      {outside ? `“${n.alias}”` : "Create a notice for"}
                    </label>
                    {outside ? (
                      <span className="text-xs text-charcoal">is not a student of {section}: no notice.</span>
                    ) : n.key.startsWith("manual-") || n.candidates.length > 1 ? (
                      <select className="field w-auto py-1" aria-label="Student" value={n.studentId} onChange={(e) => setNotice(n.key, { studentId: e.target.value })}>
                        <option value="">Choose…</option>
                        {(n.key.startsWith("manual-") ? sectionRoster : n.candidates).map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-sm font-semibold">{n.candidates[0].name}</span>
                    )}
                    {n.candidates.length > 1 && <span className="text-xs text-warn-text">“{n.alias}” matches more than one student.</span>}
                  </div>
                  {!outside && (
                    <>
                      <textarea className="field" rows={2} aria-label="What was said" value={n.said} disabled={!n.include} onChange={(e) => setNotice(n.key, { said: e.target.value })} />
                      <div className="flex items-center justify-between gap-2">
                        <SourceChips src={n.src} onSelect={selectSource} />
                        {n.key.startsWith("manual-") && (
                          <button type="button" className="text-xs font-semibold text-late-text hover:underline" onClick={() => setNotices((ns) => ns.filter((x) => x.key !== n.key))}>Remove</button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              className="btn-ghost"
              disabled={!section}
              onClick={() => setNotices((ns) => [...ns, { key: `manual-${Date.now()}`, alias: "", candidates: [], studentId: "", said: "", src: [], include: true }])}
            >
              + Add a student notice
            </button>
          </div>

          <div className="card space-y-3 border-t-2 border-t-brand">
            <h2 className="text-lg font-bold">Approve the meeting summary</h2>
            <p className="text-sm text-charcoal">
              Approving saves the summary to {section || "the section"}&apos;s meetings, adds {actions.filter((a) => a.action.trim()).length} follow-up(s) to
              Reminders and {included.length} notice(s) to student profiles. This is logged in the audit trail.
            </p>
            {missing.length > 0 && <p className="text-sm text-warn-text">Needed: {missing.join(", ")}.</p>}
            {error && <p className="text-sm text-late-text">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Link href="/meetings" className="btn-ghost">Cancel</Link>
              <button type="button" className="btn-primary" aria-busy={busy === "saving"} disabled={missing.length > 0 || busy !== null} onClick={approve}>
                {busy === "saving" ? "Approving…" : "Approve meeting summary"}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
