import { NextResponse } from "next/server";
import { z } from "zod";
import { AGENT_STATUSES, ITEM_ID_PATTERN, setItemStatus } from "@/lib/actionItems";
import { agentAccess } from "@/lib/agentAuth";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { getStore } from "@/lib/store";

/**
 * PATCH /api/agent/v1/followups/{id}  body { "status": "Done" | "In progress" }
 * Same rule as the browser route (own advisees only, 403 otherwise), audited as "Hermes agent for <adviser>".
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = agentAccess(req);
  if (!access.ok) return fail(access.error, access.status);
  const { id } = await params;
  if (!ITEM_ID_PATTERN.test(id)) return fail("id must look like A-1011 or C-4F980B-A1.", 400);
  const { data, error } = await parseBody(
    req,
    z.object({ status: z.enum(AGENT_STATUSES, { message: `status must be one of: ${AGENT_STATUSES.join(", ")}` }) }),
  );
  if (error) return error;
  try {
    const result = await setItemStatus(getStore(), access.user, id, data.status, access.actor);
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json({ ok: true, id, status: data.status, changed: result.changed });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
