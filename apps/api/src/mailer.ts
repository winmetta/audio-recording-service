/** An email, as plain text: the only kind this service sends. */
export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** Sends email. Real delivery (a provider) is a later slice; local runs use the dev inbox. */
export interface Mailer {
  send(email: Email): Promise<void>;
}

/**
 * The sign-in email. English only for now: the proposal wants the language the
 * admin picks for the invitee (Burmese and English by default), which needs
 * reviewed Burmese wording first.
 */
export function buildSignInEmail(to: string, url: string): Email {
  return {
    to,
    subject: "Your Win Metta sign-in link",
    text: [
      "Hello,",
      "",
      "Use this link to sign in to Win Metta recording. It works once and",
      "expires in 5 minutes.",
      "",
      url,
      "",
      "If you did not ask for this email, you can ignore it.",
      "",
    ].join("\n"),
  };
}

export interface StoredEmail extends Email {
  id: string;
  sentAt: string;
  /** Web addresses found in the text, so a developer can click them. */
  links: string[];
}

/** Local development only: keeps sent email in memory so it can be read in the dev inbox. */
export interface DevInbox {
  mailer: Mailer;
  /** Newest first. */
  list(): StoredEmail[];
  clear(): void;
}

export function createDevInbox(
  now: () => Date = () => new Date(),
  newId: () => string = () => crypto.randomUUID(),
): DevInbox {
  const emails: StoredEmail[] = [];
  return {
    mailer: {
      async send(email) {
        emails.unshift({
          ...email,
          id: newId(),
          sentAt: now().toISOString(),
          links: email.text.match(/https?:\/\/[^\s]+/g) ?? [],
        });
      },
    },
    list: () => structuredClone(emails),
    clear: () => void (emails.length = 0),
  };
}
