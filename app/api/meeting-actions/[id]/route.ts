import { NextResponse } from "next/server";
import { z } from "zod";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { setMeetingActionStatus } from "@/lib/meetings";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { ITEM_STATUSES } from "@/lib/types";

/** Track a meeting follow-up's status (section items, ADR 0008). Logged in the audit trail. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, z.object({ status: z.enum(ITEM_STATUSES) }));
  if (error) return error;
  const user = await currentUser();
  try {
    const result = await setMeetingActionStatus(getStore(), user, id, data.status);
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
