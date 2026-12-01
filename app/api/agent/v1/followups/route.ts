import { NextResponse } from "next/server";
import { z } from "zod";
import { BUCKET_QUERIES, listFollowUpsForAgent } from "@/lib/actionItems";
import { agentAccess } from "@/lib/agentAuth";
import { errorMessage, fail } from "@/lib/http";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * GET /api/agent/v1/followups?bucket=due|overdue|today|week|all_open (default due = overdue + today).
 * Read-only. Lists the agent adviser's open follow-ups as references with names removed (docs/openapi/agent-v1.yaml).
 */
export async function GET(req: Request) {
  const access = agentAccess(req);
  if (!access.ok) return fail(access.error, access.status);
  const parsed = z.enum(BUCKET_QUERIES).default("due").safeParse(new URL(req.url).searchParams.get("bucket") ?? undefined);
  if (!parsed.success) return fail(`bucket must be one of: ${BUCKET_QUERIES.join(", ")}`, 400);
  try {
    const items = await listFollowUpsForAgent(getStore(), access.user, parsed.data);
    return NextResponse.json({ bucket: parsed.data, count: items.length, items });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
