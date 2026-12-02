import { NextResponse } from "next/server";
import { z } from "zod";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { markMentionSeen } from "@/lib/meetings";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";

/** Marks a "mentioned in a homeroom meeting" notice as seen (ADR 0008). Logged in the student's audit trail. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { error } = await parseBody(req, z.object({ seen: z.literal(true) }));
  if (error) return error;
  const user = await currentUser();
  try {
    const result = await markMentionSeen(getStore(), user, id);
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json({ ok: true, seenAt: result.value.seenAt, seenBy: result.value.seenBy });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
