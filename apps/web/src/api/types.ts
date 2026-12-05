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

export interface AgreementState {
  agreement: { version: string; textKey: string };
  accepted: boolean;
}

/** What a curator sees of a request: who claimed it and the instruction history. */
export interface ManagedRequestView extends RequestView {
  instructionHistory: { version: number; text: string; createdAt: string }[];
  assignees: string[];
  claims: string[];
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
