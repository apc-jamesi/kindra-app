import { NextResponse } from "next/server";
import { z } from "zod";
import { DueDate, errorMessage, fail, parseBody } from "@/lib/http";
import { setMeetingActionDueDate, setMeetingActionStatus } from "@/lib/meetings";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { ITEM_STATUSES } from "@/lib/types";

const Body = z
  .object({ status: z.enum(ITEM_STATUSES).optional(), dueDate: DueDate.nullable().optional() })
  .refine((b) => b.status !== undefined || b.dueDate !== undefined, "Send a status or a due date.");

/** Track a meeting follow-up's status or set its due date (section items, ADR 0008). Audited. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const user = await currentUser();
  const store = getStore();
  try {
    if (data.status !== undefined) {
      const result = await setMeetingActionStatus(store, user, id, data.status);
      if (!result.ok) return fail(result.error, result.status);
    }
    if (data.dueDate !== undefined) {
      const result = await setMeetingActionDueDate(store, user, id, data.dueDate);
      if (!result.ok) return fail(result.error, result.status);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
