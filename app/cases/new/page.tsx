import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Case reports now start from the student's profile, and "New report" in the menu became homeroom meetings
 * (ADR 0008). Old links keep working: with a student they open that student's report, otherwise the student list.
 */
export default async function OldNewCasePage({ searchParams }: { searchParams: Promise<{ student?: string; case?: string }> }) {
  const { student, case: caseId } = await searchParams;
  if (student && /^[\w-]+$/.test(student)) {
    redirect(`/students/${student}/report/new${caseId && /^[\w-]+$/.test(caseId) ? `?case=${caseId}` : ""}`);
  }
  redirect("/");
}
