import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaff } from "@/lib/alerts";
import { errorMessage, fail, parseBody } from "@/lib/http";
import { RESTRICT_REASONS, UNRESTRICT_REASONS } from "@/lib/restriction";
import { accessibleStudent } from "@/lib/session";
import { syncSectionInBackground } from "@/lib/sheets";
import { getStore } from "@/lib/store";

const Body = z.discriminatedUnion("sensitivity", [
  z.object({ sensitivity: z.literal("Restricted"), reason: z.enum(RESTRICT_REASONS, { errorMap: () => ({ message: "Choose a reason." }) }) }),
  z.object({ sensitivity: z.literal("Standard"), reason: z.enum(UNRESTRICT_REASONS, { errorMap: () => ({ message: "Choose a reason." }) }) }),
]);

/**
 * Marks a student record Restricted or removes it. Only the guidance counselor and guidance head (advisers see the label
 * but can't change it). The reason comes from a fixed list, so the audit log holds no case details. The section's
 * Google Sheet is refreshed so the student's items leave it or return (not for guests, lib/guest.ts).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await parseBody(req, Body);
  if (error) return error;
  const { user, student, exists } = await accessibleStudent(id);
  if (!exists) return fail("Student not found.", 404);
  if (!student || !isStaff(user)) return fail("Only the guidance counselor or guidance head can change whether a record is restricted.", 403);
  if (student.sensitivity === data.sensitivity) {
    return fail(data.sensitivity === "Restricted" ? "This record is already restricted." : "This record isn't restricted.", 400);
  }
  try {
    const store = getStore();
    await store.setSensitivity(id, data.sensitivity);
    await store.addAudit({
      actor: user.name, action: data.sensitivity === "Restricted" ? "marked restricted" : "restriction removed",
      entityType: "student", entityId: id, studentId: id, detail: `Reason: ${data.reason}`,
    });
    if (!user.guest) syncSectionInBackground(store, student.section);
    return NextResponse.json({ sensitivity: data.sensitivity });
  } catch (err) {
    return fail(`Could not change the record: ${errorMessage(err)}`, 500);
  }
}
