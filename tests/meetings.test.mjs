// API tests for homeroom meetings (ADR 0008): drafting, approval rules, section access, follow-ups and notices.
// Needs: the app started with `npm run dev:test` (Sheets and Gmail off), local PostgreSQL with the fictional seed
// (DATABASE_URL, `npm run db:setup` for the meeting tables), AUTH_SECRET, and KINDRA_USER_EMAILS entries for
// adviser-a, adviser-b and counselor. Run: npm run test:meetings
// The drafting test sends the fictional sample meeting to OpenAI once (about 1-2 cents). Meetings created here are
// deleted afterwards; their audit entries are kept, as a real audit trail would keep them.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import pg from "pg";
import { encode } from "next-auth/jwt";
import { MEETING_SAMPLES } from "../lib/samples/meetings.ts";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const BASE = (process.env.KINDRA_TEST_URL || "http://localhost:3000").replace(/\/+$/, "");
assert.ok(process.env.AUTH_SECRET, "AUTH_SECRET must be set in .env");
assert.ok(process.env.DATABASE_URL, "DATABASE_URL must point at the local PostgreSQL database");

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const q = async (sql, values) => (await db.query(sql, values)).rows;
const emails = new Map((process.env.KINDRA_USER_EMAILS || "").split(",").map((p) => p.split("=").map((s) => s.trim())));

const cookies = {};
async function cookieFor(id) {
  if (cookies[id]) return cookies[id];
  const email = emails.get(id);
  assert.ok(email, `KINDRA_USER_EMAILS has no email for ${id}`);
  const token = await encode({ token: { name: `Meeting test (${id})`, email, sub: `meeting-test-${id}` }, secret: process.env.AUTH_SECRET, salt: "authjs.session-token", maxAge: 900 });
  return (cookies[id] = `authjs.session-token=${token}`);
}

async function call(path, { as = "adviser-a", method = "GET", body } = {}) {
  return fetch(`${BASE}${path}`, {
    method,
    redirect: "manual",
    headers: { cookie: await cookieFor(as), ...(body && { "content-type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
}

/** Page text with React's text-boundary markers (<!-- -->) removed, so phrases can be matched. */
const pageText = async (res) => (await res.text()).replaceAll("<!-- -->", "");
const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const created = [];

/** A valid approval body for 11-STEM A; tests change one thing at a time. */
const approval = (patch = {}) => ({
  section: "11-STEM A",
  title: "Meeting test: finals and pending requirements",
  heldDate: manilaToday(),
  heldTime: "08:00",
  sourceType: "written",
  preparedBy: "Meeting test",
  approvedBy: "Meeting test",
  participants: "Homeroom adviser and section students",
  summary: { text: "The adviser announced the finals schedule and the deadline for pending requirements.", src: [1, 2] },
  announcements: [{ text: "Final examinations: December 14 to 17.", src: [1] }],
  issues: [{ title: "Incomplete requirements", detail: "Around eight students have incomplete submissions.", reach: "many students", watch: "Check the list on Thursday.", src: [2] }],
  speakers: [],
  checks: ["Speaker roles are inferred."],
  checksConfirmed: ["Speaker roles are inferred."],
  sourceParagraphs: MEETING_SAMPLES[0].text.split("\n"),
  actions: [
    { action: "Submit the list of students with incomplete requirements", owner: "Class officers", dueDate: null, dueText: "Thursday", status: "Open", src: [10] },
    { action: "Talk to the research teacher about the deadline", owner: "Adviser", dueDate: "2026-01-05", dueText: "", status: "Open", src: [4] },
  ],
  mentions: [
    { studentId: "S-001", said: "Absent three times this month; asked to see the adviser after class.", src: [5] },
    { studentId: "S-004", said: "Finding it hard to balance part-time work and school; the adviser will talk with her privately.", src: [9] },
  ],
  ...patch,
});

before(async () => {
  const health = await fetch(`${BASE}/signin`).catch(() => null);
  assert.ok(health?.ok, `Kindra is not reachable at ${BASE}; start it with npm run dev:test`);
  const [t] = await q("select to_regclass('meeting_mentions') is not null as ok");
  assert.ok(t.ok, "meeting tables are missing; run npm run db:setup");
});

after(async () => {
  for (const id of created) {
    await q("delete from meeting_mentions where meeting_id = $1", [id]);
    await q("delete from meeting_actions where meeting_id = $1", [id]);
    await q("delete from meetings where id = $1", [id]);
  }
  await db.end();
});

describe("drafting a meeting summary", () => {
  test("adviser A drafts the sample for 11-STEM A: the AI sees no names, and the mentioned students are found", async () => {
    const res = await call("/api/meetings/draft", { method: "POST", body: { section: "11-STEM A", text: MEETING_SAMPLES[0].text } });
    assert.equal(res.status, 200, await res.clone().text());
    const body = await res.json();
    const roster = await q("select id, name, aliases from students");
    const names = roster.flatMap((s) => [s.name, ...s.aliases, s.name.split(" ").at(-1)]).filter((n) => n.length > 2);
    const pattern = new RegExp(`\\b(${names.map(escapeRegex).join("|")})\\b`, "i");
    for (const p of body.modelInput) assert.doesNotMatch(p, pattern, `a name reached the AI: ${p}`);
    const found = new Set(body.draft.mentions.flatMap((m) => m.candidates.map((c) => c.studentId)));
    for (const id of ["S-001", "S-002", "S-004"]) assert.ok(found.has(id), `${id} not found among mentions`);
    assert.ok(body.draft.title.trim() && body.draft.summary.text.trim(), "title and summary drafted");
    assert.ok(body.draft.studentNotes.length > 0, "notes about mentioned students drafted");
  });

  test("adviser B can't draft for adviser A's section → 403", async () => {
    const res = await call("/api/meetings/draft", { as: "adviser-b", method: "POST", body: { section: "11-STEM A", text: "Announcements." } });
    assert.equal(res.status, 403);
  });

  test("empty notes → 400", async () => {
    const res = await call("/api/meetings/draft", { method: "POST", body: { section: "11-STEM A", text: "  " } });
    assert.equal(res.status, 400);
  });
});

describe("approving", () => {
  test("an unconfirmed check → 400, nothing saved", async () => {
    const res = await call("/api/meetings", { method: "POST", body: approval({ checksConfirmed: [] }) });
    assert.equal(res.status, 400);
  });

  test("a notice for a student of another section (S-005, 12-ABM) → 400", async () => {
    const res = await call("/api/meetings", { method: "POST", body: approval({ mentions: [{ studentId: "S-005", said: "Mentioned.", src: [] }] }) });
    assert.equal(res.status, 400);
  });

  test("two notices for the same student → 400", async () => {
    const twice = [{ studentId: "S-001", said: "One.", src: [] }, { studentId: "S-001", said: "Two.", src: [] }];
    const res = await call("/api/meetings", { method: "POST", body: approval({ mentions: twice }) });
    assert.equal(res.status, 400);
  });

  test("a meeting in the future → 400", async () => {
    const res = await call("/api/meetings", { method: "POST", body: approval({ heldDate: "2099-01-01" }) });
    assert.equal(res.status, 400);
  });

  test("adviser B can't approve for 11-STEM A → 403", async () => {
    const res = await call("/api/meetings", { as: "adviser-b", method: "POST", body: approval() });
    assert.equal(res.status, 403);
  });

  test("adviser A approves: meeting, 2 follow-ups and 2 notices saved together, and audited", async () => {
    const before = (await q("select count(*)::int as n from meetings"))[0].n;
    const res = await call("/api/meetings", { method: "POST", body: approval() });
    assert.equal(res.status, 200, await res.clone().text());
    const { id } = await res.json();
    created.push(id);
    assert.match(id, /^M-[0-9A-F]{6}$/);
    assert.equal((await q("select count(*)::int as n from meetings"))[0].n, before + 1);
    const actions = await q("select section, status from meeting_actions where meeting_id = $1", [id]);
    assert.equal(actions.length, 2);
    assert.ok(actions.every((a) => a.section === "11-STEM A" && a.status === "Open"));
    const notices = await q("select student_id, seen_at from meeting_mentions where meeting_id = $1 order by student_id", [id]);
    assert.deepEqual(notices.map((n) => n.student_id), ["S-001", "S-004"]);
    assert.ok(notices.every((n) => n.seen_at === null));
    const audit = await q("select action, student_id from audit_log where entity_id = $1 or detail like $2", [id, `%${id}%`]);
    assert.ok(audit.some((a) => a.action === "meeting approved"));
    assert.equal(audit.filter((a) => a.action === "mentioned in meeting").length, 2);
  });
});

describe("section access", () => {
  test("adviser A and the counselor can open the meeting; adviser B gets the no-access page", async () => {
    const id = created[0];
    for (const as of ["adviser-a", "counselor"]) {
      const html = await (await call(`/meetings/${id}`, { as })).text();
      assert.ok(html.includes("Meeting test: finals and pending requirements"), `${as} should see the meeting`);
    }
    const blocked = await pageText(await call(`/meetings/${id}`, { as: "adviser-b" }));
    assert.ok(blocked.includes("have access to this section"), "adviser B should be refused");
    assert.ok(!blocked.includes("Absent three times"), "no notice text for adviser B");
  });

  test("the Meetings list shows it to adviser A, not to adviser B", async () => {
    assert.ok((await (await call("/meetings")).text()).includes("Meeting test: finals"));
    assert.ok(!(await (await call("/meetings", { as: "adviser-b" })).text()).includes("Meeting test: finals"));
  });
});

describe("editing a meeting's title and description", () => {
  test("adviser B can't edit adviser A's meeting → 403, unchanged", async () => {
    const res = await call(`/api/meetings/${created[0]}`, { as: "adviser-b", method: "PATCH", body: { title: "Taken over" } });
    assert.equal(res.status, 403);
    assert.equal((await q("select title from meetings where id = $1", [created[0]]))[0].title, "Meeting test: finals and pending requirements");
  });

  test("an empty title or nothing to change → 400", async () => {
    assert.equal((await call(`/api/meetings/${created[0]}`, { method: "PATCH", body: { title: "  " } })).status, 400);
    assert.equal((await call(`/api/meetings/${created[0]}`, { method: "PATCH", body: {} })).status, 400);
  });

  test("adviser A renames it and rewrites the description; citations are kept, and it is audited", async () => {
    const res = await call(`/api/meetings/${created[0]}`, {
      method: "PATCH",
      body: { title: "Meeting test: Dec 2 finals briefing", summary: "Finals briefing and the requirements deadline." },
    });
    assert.equal(res.status, 200, await res.clone().text());
    const [row] = await q("select title, report from meetings where id = $1", [created[0]]);
    assert.equal(row.title, "Meeting test: Dec 2 finals briefing");
    assert.equal(row.report.summary.text, "Finals briefing and the requirements deadline.");
    assert.deepEqual(row.report.summary.src, [1, 2], "summary citations kept");
    assert.equal(row.report.issues.length, 1, "the rest of the report is untouched");
    const audit = await q("select detail from audit_log where entity_id = $1 and action = 'meeting edited'", [created[0]]);
    assert.ok(audit.some((x) => x.detail.includes('"Meeting test: Dec 2 finals briefing"') && x.detail.includes("summary rewritten")));
    assert.ok((await (await call("/meetings")).text()).includes("Meeting test: Dec 2 finals briefing"), "the list shows the new title");
  });

  test("the counselor may edit meetings of any section", async () => {
    const res = await call(`/api/meetings/${created[0]}`, { as: "counselor", method: "PATCH", body: { title: "Meeting test: finals and pending requirements" } });
    assert.equal(res.status, 200);
  });
});

describe("section follow-ups", () => {
  test("adviser B can't change one → 403, unchanged", async () => {
    const [a] = await q("select id from meeting_actions where meeting_id = $1 order by id limit 1", [created[0]]);
    const res = await call(`/api/meeting-actions/${a.id}`, { as: "adviser-b", method: "PATCH", body: { status: "Done" } });
    assert.equal(res.status, 403);
    assert.equal((await q("select status from meeting_actions where id = $1", [a.id]))[0].status, "Open");
  });

  test("a meeting follow-up's due date can be set by adviser A, not by adviser B", async () => {
    const [a] = await q("select id from meeting_actions where meeting_id = $1 and due_date is null order by id limit 1", [created[0]]);
    assert.equal((await call(`/api/meeting-actions/${a.id}`, { as: "adviser-b", method: "PATCH", body: { dueDate: "2026-12-11" } })).status, 403);
    assert.equal((await call(`/api/meeting-actions/${a.id}`, { method: "PATCH", body: { dueDate: "2026-12-11" } })).status, 200);
    const [r] = await q("select to_char(due_date, 'YYYY-MM-DD') as due from meeting_actions where id = $1", [a.id]);
    assert.equal(r.due, "2026-12-11");
    const audit = await q("select detail from audit_log where entity_id = $1 and action = 'due date changed'", [a.id]);
    assert.ok(audit.some((x) => x.detail.startsWith("No date → Dec 11, 2026")));
    assert.equal((await call(`/api/meeting-actions/${a.id}`, { method: "PATCH", body: { dueDate: "2026-02-30" } })).status, 400);
  });

  test("adviser A marks one Done; it is audited and listed under Homeroom in Reminders until then", async () => {
    const [a] = await q("select id, action from meeting_actions where meeting_id = $1 order by id limit 1", [created[0]]);
    assert.ok((await (await call("/reminders")).text()).includes(a.action), "listed in Reminders while open");
    const res = await call(`/api/meeting-actions/${a.id}`, { method: "PATCH", body: { status: "Done" } });
    assert.equal(res.status, 200);
    assert.equal((await q("select status from meeting_actions where id = $1", [a.id]))[0].status, "Done");
    const audit = await q("select detail from audit_log where entity_id = $1 and action = 'status changed'", [a.id]);
    assert.ok(audit.some((x) => x.detail.startsWith("Open → Done")));
  });
});

describe("notices on student profiles", () => {
  test("S-001's profile shows the notice to adviser A, with a way to start a case report from it", async () => {
    const html = await (await call("/students/S-001")).text();
    assert.ok(html.includes("Mentioned in homeroom meetings"));
    assert.ok(html.includes("Absent three times this month"));
    const [n] = await q("select id from meeting_mentions where meeting_id = $1 and student_id = 'S-001'", [created[0]]);
    assert.ok(html.includes(`/students/S-001/report/new?mention=${n.id}`));
  });

  test("starting a case report from the notice prefills the meeting paragraphs", async () => {
    const [n] = await q("select id from meeting_mentions where meeting_id = $1 and student_id = 'S-001'", [created[0]]);
    const html = await (await call(`/students/S-001/report/new?mention=${n.id}`)).text();
    assert.ok(html.includes("From the homeroom meeting"), "notes prefilled");
    assert.ok(html.includes("absent three times this month"), "cited paragraph included");
  });

  test("adviser B can't mark it seen → 403", async () => {
    const [n] = await q("select id from meeting_mentions where meeting_id = $1 and student_id = 'S-001'", [created[0]]);
    const res = await call(`/api/meeting-mentions/${n.id}`, { as: "adviser-b", method: "PATCH", body: { seen: true } });
    assert.equal(res.status, 403);
    assert.equal((await q("select seen_at from meeting_mentions where id = $1", [n.id]))[0].seen_at, null);
  });

  test("adviser A marks it seen; a repeat keeps the first reviewer and time", async () => {
    const [n] = await q("select id from meeting_mentions where meeting_id = $1 and student_id = 'S-001'", [created[0]]);
    const res = await call(`/api/meeting-mentions/${n.id}`, { method: "PATCH", body: { seen: true } });
    assert.equal(res.status, 200);
    const [first] = await q("select seen_at, seen_by from meeting_mentions where id = $1", [n.id]);
    assert.ok(first.seen_at && first.seen_by === "Meeting test (adviser-a)");
    await call(`/api/meeting-mentions/${n.id}`, { as: "counselor", method: "PATCH", body: { seen: true } });
    const [again] = await q("select seen_at, seen_by from meeting_mentions where id = $1", [n.id]);
    assert.equal(String(again.seen_at), String(first.seen_at));
    assert.equal(again.seen_by, first.seen_by);
  });
});

describe("case reports from the profile", () => {
  test("old /cases/new links redirect to the student's report page", async () => {
    const res = await call("/cases/new?student=S-001&case=C-101");
    // Pages stream (app/loading.tsx), so Next.js sends the redirect as a refresh tag instead of a 307 header.
    const target = res.headers.get("location") ?? (await res.text()).match(/http-equiv="refresh" content="\d+;url=([^"]+)"/)?.[1] ?? "";
    assert.match(target, /\/students\/S-001\/report\/new\?case=C-101$/);
  });

  test("an adviser can't open another adviser's student report page", async () => {
    const html = await pageText(await call("/students/S-001/report/new", { as: "adviser-b" }));
    assert.ok(html.includes("have access to this student"));
  });
});
