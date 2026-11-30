/**
 * Text of the Telegram notification for a saved report. Like the alert emails, it carries only the section, the case
 * reference and a link: never the student's name, case details, transcripts or contact information.
 * Kept free of imports so it can be checked on its own.
 */
export function reportNotificationText({ caseId, section, appUrl }: { caseId: string; section: string; appUrl: string }): string {
  return [
    "Kindra: a new advisory report was saved.",
    "",
    `Section: ${section}`,
    `Ref: ${caseId}`,
    "",
    "Review the report and its action items:",
    `${appUrl}/cases/${encodeURIComponent(caseId)}`,
    "",
    "For privacy, this message never includes the student's name or case details. Sign in to Kindra to see them.",
  ].join("\n");
}
