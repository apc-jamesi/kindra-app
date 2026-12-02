import { formatDateTime, formatDay } from "./format";
import type { ActionItem, CaseRecord, Student } from "./types";

/**
 * Plain-text guardian email for an approved case. Deliberately short: no concern categories, no
 * narrative, no sensitive detail. The full report stays in Kindra and in the Drive folder.
 * While testing, `testRecipient` is shown in the body, and the email is sent there instead of the guardian.
 */
export function guardianEmail(c: CaseRecord, s: Student, items: ActionItem[], testRecipient?: string) {
  const plan = items.length
    ? items
        .map((i) => `  - ${i.action} (owner: ${i.owner || "not set"}; due: ${i.dueDate ? formatDay(i.dueDate) : i.dueText || "not set"}; status: ${i.status})`)
        .join("\n")
    : "  - No action items were recorded.";

  const testNote = testRecipient
    ? `TEST MODE: this email was meant for ${s.guardianName || "the guardian"} and was sent to ${testRecipient} instead.\n\n`
    : "";

  const text = `${testNote}Dear ${s.guardianName || "Parent/Guardian"},

A case conference for ${s.name} (${s.grade} · ${s.section}) on ${formatDateTime(c.conferenceAt)} has been documented and approved by the school.

Case reference: ${c.id}
Case type: ${c.caseType}
Next review: ${c.nextReview ? formatDay(c.nextReview) : "to be confirmed"}

Action plan:
${plan}

If you have questions, please contact the adviser.

Regards,
APC Senior High School Advisory`;

  const subject = `${testRecipient ? "[TEST] " : ""}Case conference summary: ${s.name} (${c.id})`;
  return { subject, text };
}
