/** The parts of the API's responses the screens use. */
export interface WrittenForm {
  text: string;
  language: string;
  script: string;
}

export interface TargetView {
  id: string;
  spokenLanguage: string;
  writtenForms: WrittenForm[];
  context: string;
}

export interface RequestView {
  id: string;
  target: TargetView | null;
  instructions: { version: number; text: string };
  desiredSpeakers: number;
  claimCount: number;
  mine: boolean;
  open: boolean;
}

export interface SessionUser {
  id: string;
  email: string;
  role?: string;
}

/** The person's own names. The email comes from the session and is read-only. */
export interface Profile {
  fullName: string;
  userName: string;
}

export interface UserNameCheck {
  available: boolean;
  reason?: "invalid" | "reserved" | "taken";
  suggestions?: string[];
}

export interface AgreementState {
  agreement: { version: string; texts: AgreementTexts };
  accepted: boolean;
  /** The person's current choices; present once they have accepted. */
  choices?: {
    credit: "anonymous" | "name" | "display-name";
    displayName?: string;
    optional: {
      modelTraining: boolean;
      voiceSynthesis: boolean;
      datasetRelease: boolean;
      publicRelease: boolean;
    };
  };
}

/** How many approved recordings each optional use may include (admin, counts only). */
export interface UseCounts {
  approved: number;
  uses: Record<
    "modelTraining" | "voiceSynthesis" | "datasetRelease" | "publicRelease",
    number
  >;
}

/** What a curator sees of a request: who claimed it and the instruction history. */
export interface ManagedRequestView extends RequestView {
  instructionHistory: { version: number; text: string; createdAt: string }[];
  assignees: string[];
  claims: string[];
  /** User name by user id, for everyone in `claims` and `assignees`. */
  userNames?: Record<string, string>;
}

export interface TargetOption extends TargetView {
  tradition?: string;
}

/** The roles on a signed-in user; the API stores them as one comma-separated string. */
export function rolesOf(user: SessionUser): string[] {
  return (user.role ?? "")
    .split(",")
    .map((r) => r.trim())
    .filter(Boolean);
}

/** Curators manage targets and requests. An admin alone does not (proposal §2). */
export function isCurator(user: SessionUser): boolean {
  return rolesOf(user).includes("curator");
}

export function isAdmin(user: SessionUser): boolean {
  return rolesOf(user).includes("admin");
}

/** The pages a signed-in user may open: everyone records, curators and admins have more. */
export type Area = "record" | "manage" | "review" | "admin";

export function areasOf(user: SessionUser): Area[] {
  return [
    "record",
    ...(isCurator(user) ? (["manage", "review"] as const) : []),
    ...(isAdmin(user) ? (["admin"] as const) : []),
  ];
}

export interface InvitationView {
  id: string;
  email: string;
  role: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  cancelledAt?: string;
}

export interface ReportItem {
  id: string;
  userId: string;
  kind: "problem" | "suggestion";
  message: string;
  errorCode?: string;
  requestId?: string;
  appVersion: string;
  browser: string;
  sentAt: string;
  handled: boolean;
}

export interface ReportGroup {
  by: "user" | "request";
  id: string;
  errorCode: string;
  count: number;
}

/** The agreement wording in both languages (plain text). */
export interface AgreementTexts {
  en: string;
  my: string;
}

export interface AgreementInfo {
  version: string;
  texts: AgreementTexts;
  publishedAt?: string;
}

/** A submitted take as a curator sees it. The audio itself is a separate, curator-only request. */
export interface TakeView {
  id: string;
  requestId: string;
  requestVersion: number;
  userId: string;
  userName?: string;
  source: "recorder" | "file";
  sizeBytes: number;
  clientDurationMs: number;
  status: "submitted" | "approved" | "needs-retake";
  createdAt: string;
}

/** A contributor's own take, with the curator's decision once there is one (never who decided). */
export interface MyTake {
  id: string;
  requestId: string;
  status: "submitted" | "approved" | "needs-retake";
  createdAt: string;
  decision?: { at: string; note?: string };
}
