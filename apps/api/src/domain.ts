export const roles = ["contributor", "curator", "admin"] as const;
export type Role = (typeof roles)[number];

/** Who is calling, as decided by the injected auth (never by the request body). */
export interface Principal {
  userId: string;
  roles: Role[];
}

/** Curator includes contributor permissions (proposal §2). */
export function hasRole(principal: Principal, role: Role): boolean {
  if (principal.roles.includes(role)) return true;
  return role === "contributor" && principal.roles.includes("curator");
}

/**
 * Full name is private to the person and admins. Curators see the user name
 * with the user id, never the full name or email.
 */
export interface Profile {
  userId: string;
  /** Empty until the person saves it. */
  fullName: string;
  userName: string;
}

export interface Target {
  id: string;
  spokenLanguage: string;
  /** One or more written forms, each tagged with language and script. */
  writtenForms: { text: string; language: string; script: string }[];
  /** Intended pronunciation and context; changing it means a new target. */
  context: string;
  tradition?: string;
  createdBy: string;
  createdAt: string;
}

export interface RequestInstruction {
  version: number;
  text: string;
  createdAt: string;
}

export interface RecordingRequest {
  id: string;
  targetId: string;
  /** Instructions are versioned; older versions stay for history. */
  instructions: RequestInstruction[];
  desiredSpeakers: number;
  /** Open to claim by any contributor. */
  open: boolean;
  /** Contributors a curator assigned directly. */
  assignees: string[];
  /** Contributors who claimed it (at most `desiredSpeakers`). */
  claims: string[];
  createdBy: string;
  createdAt: string;
}

export type TakeSource = "recorder" | "file";

export interface Take {
  id: string;
  requestId: string;
  requestVersion: number;
  userId: string;
  source: TakeSource;
  mimeType: string;
  sizeBytes: number;
  /** As measured by the recorder; the processing stage measures the file itself. */
  clientDurationMs: number;
  blobKey: string;
  agreementVersion: string;
  /**
   * The volunteer's choices as they stood when this take was sent, copied from
   * their acceptance. Later changes to their choices apply to later takes only.
   * Private: never in an API view.
   */
  consent: ConsentSnapshot;
  idempotencyKey: string;
  status: TakeStatus;
  /** Set once a curator has decided. */
  decision?: TakeDecision;
  createdAt: string;
}

/**
 * Pilot review (proposal §5): one curator's decision settles a take, and a
 * curator may decide on their own take. "approved" is not publication: there
 * is no catalog yet.
 */
export type TakeStatus = "submitted" | "approved" | "needs-retake";

export interface TakeDecision {
  by: string;
  at: string;
  /** Required with "needs-retake": the contributor is told why. */
  note?: string;
}

export interface Agreement {
  /** Version identifier recorded with every take. */
  version: string;
  /**
   * The agreement wording in both languages, kept with the version so what a
   * volunteer accepted can always be read back. Markdown; the wording itself
   * is pending counsel and native-reader review. Burmese is Unicode, not Zawgyi.
   */
  texts: AgreementTexts;
  publishedAt: string;
}

export interface AgreementTexts {
  en: string;
  /** Myanmar (Burmese) text. */
  my: string;
}

export type CreditPreference = "name" | "display-name" | "anonymous";

export interface AgreementAcceptance {
  userId: string;
  agreementVersion: string;
  acceptedAt: string;
  ageConfirmed: true;
  credit: CreditPreference;
  displayName?: string;
  /** Separate, unticked choices (proposal §7). Absent means "no". */
  optional: {
    modelTraining: boolean;
    voiceSynthesis: boolean;
    datasetRelease: boolean;
    /** Public release under CC BY-NC 4.0; without it the audio is not public. */
    publicRelease: boolean;
  };
  /** Set when the volunteer later changes their choices; absent until then. */
  choicesChangedAt?: string;
}

/** The parts of an acceptance a take keeps (proposal §7). */
export interface ConsentSnapshot {
  agreementVersion: string;
  acceptedAt: string;
  credit: CreditPreference;
  displayName?: string;
  optional: AgreementAcceptance["optional"];
}

export type ReportKind = "problem" | "suggestion";

export interface StoredReport {
  id: string;
  userId: string;
  kind: ReportKind;
  message: string;
  errorCode?: string;
  requestId?: string;
  appVersion: string;
  browser: string;
  sentAt: string;
  handled: boolean;
  handledBy?: string;
  handledAt?: string;
}

/** An admin's invitation. Single use, expires, one row per issue (a resend adds a row). */
export interface Invitation {
  id: string;
  /** Lower-cased and trimmed: see `normalizeEmail`. */
  email: string;
  role: Role;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  cancelledAt?: string;
  revokedByConfig?: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
