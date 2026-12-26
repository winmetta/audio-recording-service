/**
 * User names (UI plan §0b): what staff see next to the user id, so a contributor
 * can be told apart without showing their full name or email.
 */
export const USER_NAME_PATTERN = /^[A-Za-z0-9._-]{3,30}$/;

/** Nobody may pose as staff. Compared without separators and trailing digits. */
const RESERVED = new Set([
  "admin",
  "administrator",
  "contact",
  "curator",
  "help",
  "moderator",
  "official",
  "root",
  "staff",
  "support",
  "system",
  "winmetta",
]);

export type UserNameProblem = "invalid" | "reserved";

export function userNameProblem(name: string): UserNameProblem | null {
  if (!USER_NAME_PATTERN.test(name)) return "invalid";
  const bare = name.toLowerCase().replace(/[._-]/g, "").replace(/\d+$/, "");
  return RESERVED.has(bare) ? "reserved" : null;
}

/** Uniqueness ignores case; the name is shown as it was typed. */
export const userNameKey = (name: string) => name.toLowerCase();

// No 0/o or 1/l/i, so a name read aloud or copied by hand is not mistaken.
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

function randomChars(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** A neutral name, unrelated to the person's full name, email or id. */
export const neutralUserName = () => `volunteer-${randomChars(5)}`;

/** Names close to a taken one; the caller keeps those that are free. */
export function userNameCandidates(taken: string): string[] {
  const stem = taken.slice(0, 25);
  return Array.from({ length: 6 }, () => `${stem}-${randomChars(3)}`);
}
