import type { Invitation, Role } from "./domain.js";

/** Invitation rules shared by every `Store`, so local and AWS storage agree. */
export const isValidInvitation = (i: Invitation, email: string, at: string) =>
  i.email === email && !i.usedAt && !i.cancelledAt && i.expiresAt > at;

/** Which valid invitation a sign-in uses: an admin's own before a configured one. */
export function preferredInvitation<T>(
  valid: T[],
  invitationOf: (item: T) => Invitation,
): T | undefined {
  const createdBy = (item: T) => invitationOf(item).createdBy;
  return (
    valid.find(
      (i) =>
        createdBy(i) !== "bootstrap" && createdBy(i) !== "dev-open-sign-in",
    ) ??
    valid.find((i) => createdBy(i) === "bootstrap") ??
    valid[0]
  );
}

/** The invitation as bootstrap configuration now requires it, or null to keep it. */
export function reconciledInvitation(
  invite: Invitation,
  roles: ReadonlyMap<string, Role>,
  at: string,
): Invitation | null {
  if (invite.usedAt || invite.cancelledAt) return null;
  const role = roles.get(invite.email);
  if (
    (invite.createdBy === "bootstrap" && !role) ||
    (invite.createdBy === "dev-open-sign-in" && role)
  )
    return {
      ...invite,
      cancelledAt: at,
      revokedByConfig: invite.createdBy === "bootstrap",
    };
  if (invite.createdBy === "bootstrap" && role && invite.role !== role)
    return { ...invite, role };
  return null;
}

export const usedBefore = (usedAt: string, limit: string | undefined) =>
  limit !== undefined && usedAt < limit;

/**
 * The record to save when renewing a bootstrap invite, or null to leave the
 * existing one alone. `recoverUsed` reopens one whose sign-in was interrupted.
 */
export function renewedBootstrapInvitation(
  existing: Invitation | undefined,
  next: Invitation,
  recoverUsed: boolean,
): Invitation | null {
  if (existing?.cancelledAt && !existing.revokedByConfig) return null;
  if (existing?.usedAt) {
    if (!recoverUsed) return null;
  } else if (
    !existing?.revokedByConfig &&
    existing?.role === next.role &&
    existing.expiresAt > next.createdAt
  ) {
    return null;
  }
  return { ...next, id: existing?.id ?? next.id };
}
