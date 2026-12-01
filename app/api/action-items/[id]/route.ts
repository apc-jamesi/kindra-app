import { NextResponse } from "next/server";
import { z } from "zod";
import { setItemStatus } from "@/lib/actionItems";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { ITEM_STATUSES } from "@/lib/types";

/** Track an action item's status (Open, In progress, Done, Blocked). Logged in the audit trail. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, z.object({ status: z.enum(ITEM_STATUSES) }));
  if (error) return error;
  const user = await currentUser();
  try {
    const result = await setItemStatus(getStore(), user, id, data.status, user.name);
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
