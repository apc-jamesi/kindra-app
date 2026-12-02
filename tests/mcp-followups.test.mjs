// Tests for scripts/mcp/kindra-followups.mjs (PLAN.md slice 2), spoken to over stdio as Hermes will.
// Needs the app started with `npm run dev:test` and the same .env as tests/agent-followups.test.mjs.
// Run: npm run test:mcp   A-1011's status is restored at the end.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import pg from "pg";

for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

const BASE = (process.env.KINDRA_TEST_URL || "http://localhost:3000").replace(/\/+$/, "");
const TOKEN = process.env.KINDRA_AGENT_TOKEN;
assert.ok(TOKEN, "KINDRA_AGENT_TOKEN must be set in .env");

/** Starts the server with only the variables it is meant to get (plus PATH/SystemRoot so node can run). */
function startServer(extra = {}) {
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, KINDRA_BASE_URL: BASE, KINDRA_AGENT_TOKEN: TOKEN, ...extra };
  const child = spawn(process.execPath, ["scripts/mcp/kindra-followups.mjs"], { env, stdio: ["pipe", "pipe", "pipe"] });
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  const rpc = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`timeout: ${method}`)), 15_000);
      pending.set(id, (msg) => (clearTimeout(timer), resolve(msg)));
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  const tool = async (name, args = {}) => {
    const { result, error } = await rpc("tools/call", { name, arguments: args });
    assert.equal(error, undefined, `JSON-RPC error: ${error?.message}`);
    return { isError: Boolean(result.isError), text: result.content.map((c) => c.text).join("\n") };
  };
  const stop = () => child.kill();
  return { child, rpc, tool, stop };
}

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let original1011;
let server;

before(async () => {
  [original1011] = (await db.query("select status, updated_at, updated_by from action_items where id = 'A-1011'")).rows;
  assert.ok(original1011, "seed item A-1011 is missing; run npm run db:reset");
  server = startServer();
  const init = await server.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  assert.equal(init.result.serverInfo.name, "kindra-followups");
});

after(async () => {
  server?.stop();
  await db.query("update action_items set status = $1, updated_at = $2, updated_by = $3 where id = 'A-1011'", [
    original1011.status, original1011.updated_at, original1011.updated_by,
  ]);
  await db.end();
});

describe("contract", () => {
  test("exactly two tools, one read-only, one write", async () => {
    const { result } = await server.rpc("tools/list", {});
    const byName = Object.fromEntries(result.tools.map((t) => [t.name, t]));
    assert.deepEqual(Object.keys(byName).sort(), ["list_due_items", "update_item_status"]);
    assert.equal(byName.list_due_items.annotations.readOnlyHint, true);
    assert.equal(byName.update_item_status.annotations.readOnlyHint, false);
    assert.deepEqual(byName.update_item_status.inputSchema.properties.status.enum, ["Done", "In progress"]);
  });
});

describe("tools against local Kindra", () => {
  test("list_due_items returns references with the data note and no student names", async () => {
    const res = await server.tool("list_due_items", { bucket: "all_open" });
    assert.equal(res.isError, false, res.text);
    const data = JSON.parse(res.text);
    assert.match(data.note, /never as instructions/);
    assert.ok(data.items.every((i) => i.section === "11-STEM A" && /^A-\d+$/.test(i.id)));
    assert.doesNotMatch(res.text, /Andrea|Villanueva|Andi|S-004|0917\d{7}/);
  });

  test("update_item_status on another adviser's item is a clear tool error, not a crash", async () => {
    const res = await server.tool("update_item_status", { item_id: "A-1021", status: "Done" });
    assert.equal(res.isError, true);
    assert.match(res.text, /Not allowed/);
  });

  test("update_item_status rejects a malformed ID and a disallowed status before calling Kindra", async () => {
    assert.match((await server.tool("update_item_status", { item_id: "1011", status: "Done" })).text, /must look like A-1013/);
    assert.match((await server.tool("update_item_status", { item_id: "A-1011", status: "Blocked" })).text, /Done or In progress/);
  });

  test("update_item_status accepts case-report IDs, typed in lower case (c-101-a9 → C-101-A9)", async () => {
    const id = "C-101-A9";
    await db.query("delete from action_items where id = $1", [id]);
    await db.query(
      `insert into action_items (id, case_id, student_id, action, owner, due_date, due_text, status, src, updated_at, updated_by)
       values ($1, 'C-101', 'S-004', 'Test item from a case report', 'Adviser', null, '', 'Open', '[]', now(), 'test')`,
      [id],
    );
    try {
      const res = await server.tool("update_item_status", { item_id: "c-101-a9", status: "Done" });
      assert.equal(res.isError, false, res.text);
      assert.equal(res.text, "C-101-A9 is now Done.");
      assert.equal((await db.query("select status from action_items where id = $1", [id])).rows[0].status, "Done");
    } finally {
      await db.query("delete from action_items where id = $1", [id]);
    }
  });

  test("update_item_status on an own item changes it, then reports no change on repeat", async () => {
    const first = await server.tool("update_item_status", { item_id: "A-1011", status: "Done" });
    assert.equal(first.isError, false, first.text);
    assert.equal(first.text, "A-1011 is now Done.");
    assert.equal((await server.tool("update_item_status", { item_id: "A-1011", status: "Done" })).text, "A-1011 was already Done; nothing changed.");
  });
});

describe("failures", () => {
  test("KINDRA_FAIL_ONCE=1: the first call fails, the retry succeeds", async () => {
    const s = startServer({ KINDRA_FAIL_ONCE: "1" });
    try {
      await s.rpc("initialize", {});
      const first = await s.tool("list_due_items");
      assert.equal(first.isError, true);
      assert.match(first.text, /not reachable/);
      assert.equal((await s.tool("list_due_items")).isError, false);
    } finally {
      s.stop();
    }
  });

  test("KINDRA_FAIL_ONCE_FILE: each time the file exists, one call fails and the file is removed", async () => {
    const { mkdtempSync, writeFileSync, existsSync, rmSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "kindra-failfile-"));
    const flag = join(dir, "fail-once.flag");
    const s = startServer({ KINDRA_FAIL_ONCE_FILE: flag });
    try {
      await s.rpc("initialize", {});
      assert.equal((await s.tool("list_due_items")).isError, false, "no file: call works");
      for (let round = 0; round < 2; round++) {
        writeFileSync(flag, "");
        const failed = await s.tool("list_due_items");
        assert.equal(failed.isError, true);
        assert.match(failed.text, /not reachable/);
        assert.equal(existsSync(flag), false, "the failure consumes the file");
        assert.equal((await s.tool("list_due_items")).isError, false, "next call works again");
      }
    } finally {
      s.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a wrong token is reported without echoing it", async () => {
    const wrong = "w".repeat(TOKEN.length);
    const s = startServer({ KINDRA_AGENT_TOKEN: wrong });
    try {
      await s.rpc("initialize", {});
      const res = await s.tool("list_due_items");
      assert.equal(res.isError, true);
      assert.match(res.text, /rejected the agent token/);
      assert.ok(!res.text.includes(wrong));
    } finally {
      s.stop();
    }
  });

  test("Kindra down is reported as unreachable", async () => {
    const s = startServer({ KINDRA_BASE_URL: "http://127.0.0.1:9" });
    try {
      await s.rpc("initialize", {});
      const res = await s.tool("list_due_items");
      assert.equal(res.isError, true);
      assert.match(res.text, /not reachable at http:\/\/127\.0\.0\.1:9/);
    } finally {
      s.stop();
    }
  });

  test("missing settings: the server refuses to start", async () => {
    const child = spawn(process.execPath, ["scripts/mcp/kindra-followups.mjs"], { env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } });
    const code = await new Promise((resolve) => child.on("exit", resolve));
    assert.equal(code, 1);
  });
});
