/**
 * Marking a student record Restricted, or removing it (guidance staff only). A reason is picked from a fixed list so the
 * audit log never holds case details. Kept free of server-only imports so the form can use the same lists.
 */
export const RESTRICT_REASONS = [
  "Family or home situation",
  "Mental health or wellbeing",
  "Safety or protection concern",
  "Disciplinary or legal matter",
  "Requested by the student or family",
  "Other (see the case report)",
] as const;

export const UNRESTRICT_REASONS = [
  "The concern is resolved",
  "Marked restricted by mistake",
  "Other (see the case report)",
] as const;

/** What Restricted changes today, in plain words for the page. */
export const RESTRICTED_EFFECTS =
  "Restricted records carry a 🔒 label and banner, their Drive reports are marked RESTRICTED RECORD, and they are left out of the section's Google Sheet.";
