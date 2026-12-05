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
