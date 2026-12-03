import { NextResponse } from "next/server";
import { z } from "zod";
import { config } from "@/lib/config";
import { appUrl } from "@/lib/gmail";
import { GUEST_NO_SEND } from "@/lib/guest";
import { fail, parseBody } from "@/lib/http";
import { accessibleStudent } from "@/lib/session";
import { getStore } from "@/lib/store";
import { reportNotificationText } from "@/lib/telegram";

/** Section, case reference and link only: no student names, case details, transcripts or contact info go to Telegram. */
export async function POST(req: Request) {
  const { data, error } = await parseBody(req, z.object({ caseId: z.string().min(1) }));
  if (error) return error;
  const store = getStore();

  // Only notify for a report that was actually saved, by its own adviser.
  const record = await store.getCase(data.caseId);
  if (!record || !record.documentedAt) return fail("Report not found, so no notification was sent.", 404);
  const { user, student } = await accessibleStudent(record.studentId);
  if (!student) return fail("You can only notify for your own advisees' reports.", 403);
  if (user.guest) return fail(GUEST_NO_SEND, 403);
  if (!config.telegramConfigured) {
    return fail("Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in .env.local.", 503);
  }

  const log = (detail: string) =>
    store.addAudit({ actor: user.name, action: "notification", entityType: "notification", entityId: record.id, studentId: student.id, detail });
  try {
    const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: process.env.TELEGRAM_CHAT_ID,
        text: reportNotificationText({ caseId: record.id, section: student.section, appUrl: appUrl() }),
        // No preview card: the link only leads to the sign-in page for anyone not signed in.
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    if (!res.ok || !body.ok) {
      await log(`Telegram delivery failed: ${body.description ?? res.statusText}`);
      return fail(`Telegram delivery failed: ${body.description ?? res.statusText}. The report is still saved.`, 502);
    }
    await log("Telegram notification sent (section, reference and link only)");
    return NextResponse.json({ sent: true });
  } catch {
    await log("Telegram unreachable");
    return fail("Could not reach Telegram. The report is still saved in the case history.", 502);
  }
}
