import type {
  ActionItem,
  AlertMessage,
  AuditEntry,
  CaseRecord,
  ContactChange,
  MeetingAction,
  MeetingMention,
  MeetingRecord,
  Sensitivity,
  Student,
  UrgentAlert,
} from "../types";

export type NewAudit = Omit<AuditEntry, "id" | "at">;

/** A change to a follow-up (student action item or meeting follow-up). */
export type ItemPatch = Partial<Pick<ActionItem, "status" | "dueDate">> & Pick<ActionItem, "updatedAt" | "updatedBy">;

export interface Store {
  listStudents(): Promise<Student[]>;
  getStudent(id: string): Promise<Student | null>;
  /** Marks a record Restricted or Standard (guidance staff only; the caller writes the audit row). */
  setSensitivity(studentId: string, sensitivity: Sensitivity): Promise<void>;

  listCases(filter?: { studentId?: string }): Promise<CaseRecord[]>;
  getCase(id: string): Promise<CaseRecord | null>;
  /** Inserts a new case, or replaces a pending one with the same id. */
  saveCase(record: CaseRecord): Promise<CaseRecord>;
  updateCase(id: string, patch: Partial<Pick<CaseRecord, "status" | "nextReview" | "statusNote">>): Promise<CaseRecord>;

  listActionItems(filter?: { studentId?: string; caseId?: string }): Promise<ActionItem[]>;
  addActionItems(items: ActionItem[]): Promise<void>;
  /** Changes the status and/or due date (null clears it); always stamps who changed it and when. */
  updateActionItem(id: string, patch: ItemPatch): Promise<ActionItem>;

  listContactChanges(studentId: string): Promise<ContactChange[]>;
  /** Updates the guardian phone and writes a contact_changes row. Only after adviser verification. */
  updateGuardianPhone(studentId: string, newPhone: string, changedBy: string): Promise<ContactChange>;

  listAlerts(filter?: { studentId?: string; open?: boolean }): Promise<UrgentAlert[]>;
  getAlert(id: string): Promise<UrgentAlert | null>;
  addAlert(alert: UrgentAlert): Promise<UrgentAlert>;
  updateAlert(
    id: string,
    patch: Partial<Omit<UrgentAlert, "id" | "studentId" | "caseId" | "concern" | "note" | "raisedBy" | "raisedAt" | "respondBy">>,
  ): Promise<UrgentAlert>;
  /** Atomically marks an unacknowledged alert as escalated. Returns false if it was already escalated or acknowledged. */
  claimEscalation(id: string, at: string): Promise<boolean>;
  listMessages(filter?: { alertId?: string; limit?: number }): Promise<AlertMessage[]>;
  addMessages(messages: AlertMessage[]): Promise<void>;

  /** Homeroom meetings (ADR 0008). `sections` limits results to those sections; omit it for all. */
  listMeetings(filter?: { sections?: string[] }): Promise<MeetingRecord[]>;
  getMeeting(id: string): Promise<MeetingRecord | null>;
  /** Saves an approved meeting with its section actions and student mentions, all or nothing. */
  addMeeting(meeting: MeetingRecord, actions: MeetingAction[], mentions: MeetingMention[]): Promise<void>;
  /** Renames a meeting and/or rewrites its summary text (citations are kept). */
  updateMeeting(id: string, patch: { title?: string; summary?: string }): Promise<MeetingRecord>;
  listMeetingActions(filter?: { meetingId?: string; sections?: string[] }): Promise<MeetingAction[]>;
  getMeetingAction(id: string): Promise<MeetingAction | null>;
  updateMeetingAction(id: string, patch: ItemPatch): Promise<MeetingAction>;
  listMentions(filter?: { studentId?: string; meetingId?: string; studentIds?: string[] }): Promise<MeetingMention[]>;
  getMention(id: string): Promise<MeetingMention | null>;
  /** Marks a notice seen. Returns it unchanged if it was already seen. */
  markMentionSeen(id: string, at: string, by: string): Promise<MeetingMention>;

  addAudit(entry: NewAudit): Promise<void>;
  listAudit(filter?: { studentId?: string; entityId?: string; limit?: number }): Promise<AuditEntry[]>;
}
