import { NextResponse } from "next/server";
import { z } from "zod";
import { setItemDueDate, setItemStatus } from "@/lib/actionItems";
import { DueDate, errorMessage, fail, parseBody } from "@/lib/http";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";
import { ITEM_STATUSES } from "@/lib/types";

const Body = z
  .object({ status: z.enum(ITEM_STATUSES).optional(), dueDate: DueDate.nullable().optional() })
  .refine((b) => b.status !== undefined || b.dueDate !== undefined, "Send a status or a due date.");

/** Track an action item's status (Open, In progress, Done, Blocked) or set its due date (null clears it). Audited. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const user = await currentUser();
  const store = getStore();
  try {
    if (data.status !== undefined) {
      const result = await setItemStatus(store, user, id, data.status, user.name);
      if (!result.ok) return fail(result.error, result.status);
    }
    if (data.dueDate !== undefined) {
      const result = await setItemDueDate(store, user, id, data.dueDate, user.name);
      if (!result.ok) return fail(result.error, result.status);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
