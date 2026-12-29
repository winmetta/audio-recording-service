import type {
  Agreement,
  AgreementAcceptance,
  Invitation,
  Principal,
  Profile,
  RecordingRequest,
  Role,
  StoredReport,
  Take,
  TakeDecision,
  TakeStatus,
  Target,
} from "./domain.js";
import type { DevInbox } from "./mailer.js";

/** Resolves the caller from the request (Better Auth in production, headers in tests and dev). */
export interface AuthPort {
  authenticate(headers: Headers): Promise<Principal | null>;
}

/** Private storage for original recordings. Nothing here is ever public. */
export interface BlobStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Removes a blob that never got a database record. */
  remove(key: string): Promise<void>;
  /** The stored bytes, or null when there is no such blob. */
  get(key: string): Promise<Uint8Array | null>;
}

export type ClaimResult =
  "claimed" | "not-found" | "closed" | "full" | "already-claimed";
export type DecideResult = "decided" | "not-found" | "already-decided";
export type ReleaseResult = "released" | "not-found" | "not-claimed";

/**
 * Application data. Each method is one atomic step so a real database can
 * implement it with a conditional write: no caller reads then writes.
 */
export interface Store {
  /**
   * The person's profile, made with a unique neutral user name the first time
   * it is needed, in one atomic step.
   */
  ensureProfile(userId: string): Promise<Profile>;
  /** Whether no one else holds this user name, ignoring case. */
  isUserNameFree(userName: string, userId: string): Promise<boolean>;
  /**
   * Saves the profile and takes the user name in one atomic step (a database
   * implements it with a conditional write on the name). The old name is freed.
   */
  saveProfile(profile: Profile): Promise<"saved" | "taken">;

  putTarget(target: Target): Promise<void>;
  getTarget(id: string): Promise<Target | null>;
  listTargets(): Promise<Target[]>;

  putRequest(request: RecordingRequest): Promise<void>;
  getRequest(id: string): Promise<RecordingRequest | null>;
  listRequests(): Promise<RecordingRequest[]>;
  claimRequest(id: string, userId: string): Promise<ClaimResult>;
  releaseClaim(id: string, userId: string): Promise<ReleaseResult>;
  assignRequest(id: string, userId: string): Promise<RecordingRequest | null>;
  addInstructionVersion(
    id: string,
    text: string,
    at: string,
  ): Promise<RecordingRequest | null>;

  getCurrentAgreement(): Promise<Agreement | null>;
  /** Publishes a new version. Returns false if the immutable version exists. */
  putAgreement(agreement: Agreement): Promise<boolean>;
  putAcceptance(acceptance: AgreementAcceptance): Promise<void>;
  getAcceptance(
    userId: string,
    version: string,
  ): Promise<AgreementAcceptance | null>;

  /** Returns the existing take when the same user repeats an idempotency key. */
  createTake(take: Take): Promise<{ take: Take; created: boolean }>;
  listTakesByUser(userId: string): Promise<Take[]>;
  getTake(id: string): Promise<Take | null>;
  listTakes(filter: { status?: TakeStatus }): Promise<Take[]>;
  /**
   * Records a curator's decision on a take that is still "submitted", in one
   * atomic step (a database implements it as a conditional write on the status).
   */
  decideTake(
    id: string,
    status: "approved" | "needs-retake",
    decision: TakeDecision,
  ): Promise<DecideResult>;

  /** Revokes unused local grants that no longer match bootstrap configuration. */
  reconcileBootstrapInvitations(
    roles: ReadonlyMap<string, Role>,
    at: string,
  ): Promise<void>;
  /**
   * Seeds or renews a bootstrap invite atomically, respecting cancellation. A
   * used one is reopened only if it was used before `reopenUsedBefore`; pass
   * that only for an address known to have no account.
   */
  renewBootstrapInvitation(
    invitation: Invitation,
    reopenUsedBefore?: string,
  ): Promise<void>;
  putInvitation(invitation: Invitation): Promise<void>;
  listInvitations(): Promise<Invitation[]>;
  /** Returns false when it was already used or does not exist. */
  cancelInvitation(id: string, at: string): Promise<boolean>;
  /** Whether a valid invitation exists, so no sign-in link is sent to strangers. */
  hasValidInvitation(email: string, at: string): Promise<boolean>;
  /**
   * Uses one valid (unused, uncancelled, unexpired) invitation for the email, in
   * one atomic step, and returns it; null when there is none. Two sign-ins racing
   * on one invitation get one winner. A database implements this as a
   * conditional write on `usedAt` not existing.
   */
  consumeInvitation(email: string, at: string): Promise<Invitation | null>;

  putReport(report: StoredReport): Promise<void>;
  listReports(filter: { handled?: boolean }): Promise<StoredReport[]>;
  markReportHandled(
    id: string,
    adminId: string,
    at: string,
  ): Promise<StoredReport | null>;
}

export interface Deps {
  auth: AuthPort;
  store: Store;
  blobs: BlobStore;
  now?: () => Date;
  newId?: () => string;
  /**
   * Origins allowed to send state-changing requests. When set, a POST, PUT or
   * DELETE whose Origin header is another site gets 403 (cross-site request
   * forgery protection for cookie sessions).
   */
  trustedOrigins?: string[];
  /** Local development only: mounts /dev/inbox. Never set in a real deployment. */
  devInbox?: DevInbox;
  /** Better Auth's request handler, mounted at /api/auth/*. */
  authHandler?: (request: Request) => Promise<Response>;
}
