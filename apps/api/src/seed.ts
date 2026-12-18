import { normalizeEmail, type Role } from "./domain.js";
import type { Store } from "./ports.js";

/**
 * Synthetic sample data so a local run has something to show: one pronunciation
 * target and one open request for it. Never used outside local runs.
 */
export async function seedSample(store: Store, now: Date): Promise<void> {
  const at = now.toISOString();
  if (!(await store.getTarget("sample-target")))
    await store.putTarget({
      id: "sample-target",
      spokenLanguage: "pi",
      writtenForms: [
        { text: "Namo tassa bhagavato", language: "pi", script: "Latn" },
      ],
      context: "Opening line of the recitation (synthetic sample)",
      createdBy: "seed",
      createdAt: at,
    });
  if (!(await store.getRequest("sample-request")))
    await store.putRequest({
      id: "sample-request",
      targetId: "sample-target",
      instructions: [
        { version: 1, text: "Say it once, calmly.", createdAt: at },
      ],
      desiredSpeakers: 3,
      open: true,
      assignees: [],
      claims: [],
      createdBy: "seed",
      createdAt: at,
    });
}

/**
 * Invites the first person of a role for a local run (24 hours), so a developer
 * has an admin and a curator to sign in as. The admin and the curator are
 * separate roles: an admin alone has no editorial or audio access.
 */
export async function inviteFirst(
  store: Store,
  email: string,
  role: Role,
  now: Date,
): Promise<void> {
  const address = normalizeEmail(email);
  const at = now.toISOString();
  const existing = (await store.listInvitations()).find(
    (invitation) =>
      invitation.email === address && invitation.createdBy === "bootstrap",
  );
  if (
    existing &&
    (existing.usedAt || existing.cancelledAt || existing.expiresAt > at)
  )
    return;
  await store.putInvitation({
    id: existing?.id ?? crypto.randomUUID(),
    email: address,
    role,
    createdBy: "bootstrap",
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  });
}
