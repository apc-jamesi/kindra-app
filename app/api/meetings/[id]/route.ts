import { NextResponse } from "next/server";
import { z } from "zod";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { editMeeting } from "@/lib/meetings";
import { currentUser } from "@/lib/session";
import { getStore } from "@/lib/store";

const Body = z
  .object({
    title: z.string().trim().min(1, "The title can't be empty.").max(200, "Keep the title under 200 characters.").optional(),
    summary: z.string().trim().min(1, "The description can't be empty.").max(4000, "Keep the description under 4,000 characters.").optional(),
  })
  .refine((b) => b.title !== undefined || b.summary !== undefined, "Nothing to change.");

/** Renames a meeting or rewrites its summary (ADR 0008). Logged in the audit trail. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const user = await currentUser();
  try {
    const result = await editMeeting(getStore(), user, id, data);
    if (!result.ok) return fail(result.error, result.status);
    return NextResponse.json({ ok: true, title: result.value.title, summary: result.value.report.summary.text });
  } catch (err) {
    return fail(errorMessage(err), 500);
  }
}
