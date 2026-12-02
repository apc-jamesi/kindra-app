/**
 * Fictional homeroom meeting notes for demos and tests (ADR 0008). The students named are the fictional seed roster
 * of 11-STEM A, so the review step shows how mentions become notices on their profiles.
 */
export interface MeetingSample {
  id: string;
  title: string;
  format: string;
  text: string;
}

export const MEETING_SAMPLES: MeetingSample[] = [
  {
    id: "homeroom-finals",
    title: "11-STEM A homeroom: finals and pending requirements",
    format: "Taglish transcript, adviser and students, no speaker labels",
    text: [
      "Good morning, class. Before anything else, I hope everyone had enough rest over the weekend. Alam kong medyo mabigat ang mga nakaraang linggo dahil sa requirements.",
      "First announcement: the tentative schedule of the final examinations is December 14 to 17. Please check the posted schedule on our group chat this Friday.",
      "Second, the deadline for all pending requirements is December 10. Based on my monitoring, around eight of you still have incomplete submissions in at least two subjects.",
      "Ma'am, pwede po bang mag-request ng extension sa research paper? Marami po kaming sabay-sabay na deadline.",
      "I understand. I will talk to your research teacher this week and ask if the deadline can be moved. Pero hindi ko maipapangako, so please continue working on it.",
      "Also, I noticed that Jana has been absent three times this month. Jana, please see me after class so we can talk about it.",
      "Ma'am, si Migs po, siya po yung nag-volunteer na mag-collect ng mga pending na forms para sa field trip.",
      "Thank you, Migs. Please submit the forms to me by Wednesday.",
      "Some of you mentioned feeling stressed and not getting enough sleep because of the workload. If you need someone to talk to, our guidance office is open, and you can also approach me anytime.",
      "Andi shared earlier that she is having a hard time balancing her part-time work and school. Andi, let's set a time to talk privately this week.",
      "Class officers, please make a list of everyone with incomplete requirements and give it to me by Thursday.",
      "That's all for today. Napagkasunduan natin: I will talk to the research teacher, the class officers will submit the list by Thursday, and Migs will collect the field trip forms by Wednesday.",
    ].join("\n"),
  },
];
