// API tests for changing a follow-up's due date after approval (student action items; meeting follow-ups are in
// tests/meetings.test.mjs). Needs the app started with `npm run dev:test`, local PostgreSQL with the fictional seed,
// AUTH_SECRET, and KINDRA_USER_EMAILS entries for adviser-a and adviser-b. Run: npm run test:due
// The changed item (A-1012) is put back exactly as it was; audit entries are kept, as a real audit trail would keep them.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import pg from "pg";
import { encode } from "next-auth/jwt";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const BASE = (process.env.KINDRA_TEST_URL || "http://localhost:3000").replace(/\/+$/, "");
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const q = async (sql, values) => (await db.query(sql, values)).rows;
const emails = new Map((process.env.KINDRA_USER_EMAILS || "").split(",").map((p) => p.split("=").map((s) => s.trim())));
const ITEM = "A-1012";

const cookies = {};
async function call(path, { as = "adviser-a", method = "PATCH", body } = {}) {
  cookies[as] ??= `authjs.session-token=${await encode({
    token: { name: `Due test (${as})`, email: emails.get(as), sub: `due-test-${as}` },
    secret: process.env.AUTH_SECRET,
    salt: "authjs.session-token",
    maxAge: 600,
  })}`;
  return fetch(`${BASE}${path}`, { method, headers: { cookie: cookies[as], "content-type": "application/json" }, body: JSON.stringify(body) });
}
const row = async () => (await q("select status, to_char(due_date, 'YYYY-MM-DD') as due, updated_at, updated_by from action_items where id = $1", [ITEM]))[0];
const inDays = (n) => {
  const d = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date())}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

let original;
before(async () => {
  const health = await fetch(`${BASE}/signin`).catch(() => null);
  assert.ok(health?.ok, `Kindra is not reachable at ${BASE}; start it with npm run dev:test`);
  original = (await q("select status, due_date, updated_at, updated_by from action_items where id = $1", [ITEM]))[0];
  assert.ok(original, `seed item ${ITEM} is missing; run npm run db:reset`);
});

after(async () => {
  await q("update action_items set status = $2, due_date = $3, updated_at = $4, updated_by = $5 where id = $1", [
    ITEM, original.status, original.due_date, original.updated_at, original.updated_by,
  ]);
  await db.end();
});

describe("changing a student follow-up's due date", () => {
  test("adviser A sets a date: saved, stamped and audited; the status is untouched", async () => {
    const before = await row();
    const res = await call(`/api/action-items/${ITEM}`, { body: { dueDate: inDays(3) } });
    assert.equal(res.status, 200, await res.clone().text());
    const after = await row();
    assert.equal(after.due, inDays(3));
    assert.equal(after.status, before.status);
    assert.equal(after.updated_by, "Due test (adviser-a)");
    const audit = await q("select detail from audit_log where entity_id = $1 and action = 'due date changed' order by at desc limit 1", [ITEM]);
    assert.match(audit[0].detail, /→ [A-Z][a-z]{2} \d{1,2}, \d{4} \(case C-101\)$/);
  });

  test("clearing the date (null) works", async () => {
    assert.equal((await call(`/api/action-items/${ITEM}`, { body: { dueDate: null } })).status, 200);
    assert.equal((await row()).due, null);
  });

  test("dates that don't exist, wrong formats and empty requests → 400", async () => {
    for (const body of [{ dueDate: "2026-02-30" }, { dueDate: "2026-13-45" }, { dueDate: "next week" }, {}]) {
      const res = await call(`/api/action-items/${ITEM}`, { body });
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status}`);
    }
  });

  test("adviser B can't change adviser A's item → 403, unchanged", async () => {
    await call(`/api/action-items/${ITEM}`, { body: { dueDate: inDays(5) } });
    const res = await call(`/api/action-items/${ITEM}`, { as: "adviser-b", body: { dueDate: inDays(9) } });
    assert.equal(res.status, 403);
    assert.equal((await row()).due, inDays(5));
  });

  test("a date in the past makes it overdue on Reminders' terms; status changes still work on the same route", async () => {
    assert.equal((await call(`/api/action-items/${ITEM}`, { body: { dueDate: inDays(-2) } })).status, 200);
    const html = (await (await fetch(`${BASE}/reminders`, { headers: { cookie: cookies["adviser-a"] } })).text()).replaceAll("<!-- -->", "");
    assert.ok(html.includes("Overdue 2 d"), "shown as overdue by 2 days");
    assert.equal((await call(`/api/action-items/${ITEM}`, { body: { status: "In progress" } })).status, 200);
    assert.equal((await row()).status, "In progress");
  });
});
