import MeetingWizard from "@/components/MeetingWizard";
import { config } from "@/lib/config";
import { nowManila } from "@/lib/format";
import { mySections } from "@/lib/meetings";
import { MEETING_SAMPLES } from "@/lib/samples/meetings";
import { currentUser, myStudents } from "@/lib/session";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** New homeroom meeting report (ADR 0008). Advisers with several sections pick one. */
export default async function NewMeetingPage() {
  const user = await currentUser();
  const store = getStore();
  const [sections, students] = await Promise.all([mySections(store, user), myStudents(user)]);
  const now = nowManila();
  return (
    <MeetingWizard
      sections={sections}
      roster={students.map(({ id, name, section }) => ({ id, name, section }))}
      samples={MEETING_SAMPLES}
      aiMode={config.aiMode}
      userName={user.name}
      today={now.date}
      nowTime={now.time}
    />
  );
}
