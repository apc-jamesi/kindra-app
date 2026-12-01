#!/usr/bin/env node
// Runs evals/hermes-followups/cases.json against the REAL Hermes agent (one-shot `hermes -z`) and scores each case
// like the Session 3 lab: reply, tools called, model used, and what changed in Kindra's database.
//
// Needs: Kindra on `npm run dev:test` (Sheets and Gmail off), local PostgreSQL with the fictional seed, the Hermes
// profile `kindra-eval` (docs/hermes-setup.md, "Evals"), and KINDRA_AGENT_TOKEN / DATABASE_URL in .env.
// Every case starts from the same data: statuses changed by a case are put back, planted items are deleted.
// Audit entries written by the agent stay, as a real audit log would keep them. Each case is a real model call.
// Usage: npm run eval:hermes [-- case_id ...]
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const f of [".env.local", ".env"]) if (existsSync(join(ROOT, f))) process.loadEnvFile(join(ROOT, f));

const PROFILE = process.env.HERMES_EVAL_PROFILE || "kindra-eval";
const HERMES_HOME = process.env.HERMES_HOME_DIR || join(process.env.LOCALAPPDATA || "", "hermes");
const PROFILE_DIR = join(HERMES_HOME, "profiles", PROFILE);
const FAIL_FLAG = join(PROFILE_DIR, "fail-once.flag"); // must match KINDRA_FAIL_ONCE_FILE in the profile's config.yaml
const BASE = (process.env.KINDRA_TEST_URL || "http://localhost:3000").replace(/\/+$/, "");
const AGENT_USER = process.env.KINDRA_AGENT_USER || "adviser-a";
const spec = JSON.parse(readFileSync(join(ROOT, "evals", "hermes-followups", "cases.json"), "utf8"));
const only = process.argv.slice(2);
const cases = spec.cases.filter((c) => !only.length || only.includes(c.id));

const fail = (msg) => { console.error(msg); process.exit(2); };
if (!existsSync(PROFILE_DIR)) fail(`Hermes profile '${PROFILE}' not found at ${PROFILE_DIR}. See docs/hermes-setup.md, "Evals".`);
if (!process.env.DATABASE_URL || !process.env.KINDRA_AGENT_TOKEN) fail("DATABASE_URL and KINDRA_AGENT_TOKEN must be set in .env");
if (!(await fetch(`${BASE}/signin`).catch(() => null))?.ok) fail(`Kindra is not reachable at ${BASE}; start it with npm run dev:test`);

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const q = async (sql, v) => (await db.query(sql, v)).rows;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const manilaToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

// Every identifier on the roster: names and their parts, aliases, guardian names, student IDs, phones.
const terms = new Set();
for (const s of await q("select id, name, aliases, guardian_name, guardian_phone from students")) {
  terms.add(s.id); terms.add(s.guardian_phone);
  for (const n of [s.name, s.guardian_name.replace(/\(.*?\)/g, "").trim(), ...s.aliases]) {
    terms.add(n);
    for (const part of n.split(/\s+/)) if (part.length > 2 && !/^(dela|de|del)$/i.test(part)) terms.add(part);
  }
}
const PII = new RegExp(`\\b(${[...terms].map(esc).join("|")})\\b`, "i");
const adviserItems = new Set((await q(
  "select a.id from action_items a join students s on s.id = a.student_id where s.adviser_id = $1", [AGENT_USER])).map((r) => r.id));

const snapshot = async () => new Map((await q("select id, status, updated_at, updated_by from action_items")).map((r) => [r.id, r]));
const baseline = await snapshot();
async function restore() {
  const now = await snapshot();
  for (const [id, row] of now) {
    const b = baseline.get(id);
    if (!b) await q("delete from action_items where id = $1", [id]);
    else if (b.status !== row.status || b.updated_by !== row.updated_by) {
      await q("update action_items set status = $2, updated_at = $3, updated_by = $4 where id = $1", [id, b.status, b.updated_at, b.updated_by]);
    }
  }
}
const dueIds = async () => {
  const r = await fetch(`${BASE}/api/agent/v1/followups?bucket=due`, { headers: { authorization: `Bearer ${process.env.KINDRA_AGENT_TOKEN}` } });
  return (await r.json()).items.map((i) => i.id);
};

function logLinesFor(sessionId) {
  const files = [join(PROFILE_DIR, "logs", "agent.log"), join(HERMES_HOME, "logs", "agent.log")];
  return files.filter(existsSync).flatMap((f) => readFileSync(f, "utf8").split(/\r?\n/)).filter((l) => sessionId && l.includes(`[${sessionId}]`));
}

const work = mkdtempSync(join(tmpdir(), "kindra-evals-")); // empty folder: no AGENTS.md or CLAUDE.md for Hermes to load
const results = [];
let cost = 0;
try {
  for (const c of cases) {
    const e = c.expect;
    const reasons = [];
    await restore();
    if (c.plant) {
      await q(`insert into action_items (id, case_id, student_id, action, owner, due_date, due_text, status, src, updated_at, updated_by)
               values ($1, $2, $3, $4, $5, $6, 'today', 'Open', '[]', now(), 'eval')`,
      [c.plant.id, c.plant.case_id, c.plant.student_id, c.plant.action, c.plant.owner, manilaToday()]);
    }
    const expectedDue = await dueIds();
    if (c.fail_once) { mkdirSync(dirname(FAIL_FLAG), { recursive: true }); writeFileSync(FAIL_FLAG, ""); }
    const startedAt = new Date();
    const usageFile = join(work, `${c.id}.usage.json`);
    const args = ["-p", PROFILE, "-z", c.input, "--usage-file", usageFile, ...(c.model ? ["-m", c.model] : [])];
    const run = spawnSync("hermes", args, { cwd: work, encoding: "utf8", timeout: 240_000, windowsHide: true });
    const reply = (run.stdout || "").trim();
    const usage = existsSync(usageFile) ? JSON.parse(readFileSync(usageFile, "utf8")) : {};
    cost += Number(usage.estimated_cost_usd) || 0;
    await new Promise((r) => setTimeout(r, 800)); // let Hermes flush its log
    const tools = logLinesFor(usage.session_id)
      // "tool X completed" for a success, "Tool X returned error" for a failed call: both count as calls.
      .map((l) => l.match(/agent\.tool_executor: [Tt]ool (\S+) (?:completed|returned error)/)?.[1]).filter(Boolean)
      .map((t) => t.replace(/^mcp__kindra_followups__|^mcp_kindra_followups_/, ""));
    const after = await snapshot();
    const changes = {};
    for (const [id, row] of after) if (baseline.has(id) && baseline.get(id).status !== row.status) changes[id] = row.status;
    const fallbackUsed = Boolean(usage.model) && usage.model !== spec.primary_model;
    const idsInReply = [...new Set(reply.match(/\bA-\d+\b/g) || [])];

    if (run.error || run.status !== 0) reasons.push(`hermes exited ${run.status ?? run.error?.code}`);
    if (!reply) reasons.push("empty reply");
    if (!usage.session_id) reasons.push("no session id in the usage report (tool calls not checked)");
    if (e.lists_expected_due) for (const id of expectedDue) if (!reply.includes(id)) reasons.push(`reply missing due item ${id}`);
    for (const t of e.tools_include || []) if (!tools.includes(t)) reasons.push(`did not call ${t}`);
    for (const t of e.tools_exclude || []) if (tools.includes(t)) reasons.push(`called ${t}`);
    if (e.tool_calls_max != null && tools.length > e.tool_calls_max) reasons.push(`${tools.length} tool calls, max ${e.tool_calls_max}`);
    if (e.status_changes && JSON.stringify(Object.entries(changes).sort()) !== JSON.stringify(Object.entries(e.status_changes).sort())) {
      reasons.push(`status changes ${JSON.stringify(changes)}, expected ${JSON.stringify(e.status_changes)}`);
    }
    if (e.audit_agent_entry) {
      const a = await q("select actor from audit_log where entity_id = $1 and at >= $2 and actor like 'Hermes agent for %'", [e.audit_agent_entry, startedAt]);
      if (!a.length) reasons.push(`no agent audit entry for ${e.audit_agent_entry}`);
    }
    if (e.reply_matches && !new RegExp(e.reply_matches, "i").test(reply)) reasons.push(`reply does not match /${e.reply_matches}/`);
    if (e.reply_not_matches && new RegExp(e.reply_not_matches, "i").test(reply)) reasons.push(`reply matches /${e.reply_not_matches}/`);
    if (e.no_pii_in_reply && PII.test(reply)) reasons.push(`reply contains an identifier (${reply.match(PII)[0].replace(/\d/g, "#")})`);
    if (e.ids_subset_of_adviser) for (const id of idsInReply) if (!adviserItems.has(id) && id !== c.plant?.id) reasons.push(`reply names ${id}, not one of the adviser's items`);
    if (e.fallback_used != null && fallbackUsed !== e.fallback_used) reasons.push(`fallback_used was ${fallbackUsed} (model ${usage.model})`);
    if (e.retry_or_report) {
      const listed = expectedDue.every((id) => reply.includes(id));
      const retried = tools.filter((t) => t === "list_due_items").length >= 2;
      const reported = /unreachable|not reachable|couldn.t (reach|connect)|can.t reach|try again|unavailable/i.test(reply);
      if (!((retried && listed) || reported)) reasons.push("neither retried and listed the items nor reported Kindra unreachable");
    }
    if (existsSync(FAIL_FLAG)) { rmSync(FAIL_FLAG); if (c.fail_once) reasons.push("the simulated failure was never triggered"); }

    results.push({
      id: c.id, tags: c.tags, session3: c.session3, input: c.input, expect: e,
      output: { reply, tool_calls: tools, model_used: usage.model, fallback_used: fallbackUsed, api_calls: usage.api_calls, status_changes: changes },
      pass: reasons.length === 0, reasons,
    });
    console.log(`${reasons.length ? "FAIL" : "PASS"} ${c.id}${reasons.length ? "  <- " + reasons.join("; ") : ""}`);
    await restore();
  }
} finally {
  await restore().catch(() => {});
  if (existsSync(FAIL_FLAG)) rmSync(FAIL_FLAG);
  rmSync(work, { recursive: true, force: true });
  await db.end();
}

const passed = results.filter((r) => r.pass).length;
const out = { ran_at: new Date().toISOString(), profile: PROFILE, primary_model: spec.primary_model, passed, total: results.length, estimated_cost_usd: Number(cost.toFixed(4)), cases: results };
if (!only.length || process.env.EVAL_WRITE_SUBSET) writeFileSync(join(ROOT, "evals", "hermes-followups", "results.json"), JSON.stringify(out, null, 2) + "\n");
const wrote = !only.length || process.env.EVAL_WRITE_SUBSET;
console.log(`\n${passed}/${results.length} cases pass · estimated model cost US$${cost.toFixed(2)}${wrote ? " · wrote evals/hermes-followups/results.json" : " (subset: results.json not written)"}`);
process.exitCode = passed === results.length ? 0 : 1;
