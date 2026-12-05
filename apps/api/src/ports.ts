import type {
  Agreement,
  AgreementAcceptance,
  Principal,
  RecordingRequest,
  StoredReport,
  Take,
  Target,
} from "./domain.js";

/** Resolves the caller from the request. Production wires Better Auth here. */
export interface AuthPort {
  authenticate(headers: Headers): Promise<Principal | null>;
}

/** Private storage for original recordings. Nothing here is ever public. */
export interface BlobStore {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Removes a blob that never got a database record. */
  remove(key: string): Promise<void>;
}

export type ClaimResult =
  "claimed" | "not-found" | "closed" | "full" | "already-claimed";
export type ReleaseResult = "released" | "not-found" | "not-claimed";

/**
 * Application data. Each method is one atomic step so a real database can
 * implement it with a conditional write: no caller reads then writes.
 */
export interface Store {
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
  putAgreement(agreement: Agreement): Promise<void>;
  putAcceptance(acceptance: AgreementAcceptance): Promise<void>;
  getAcceptance(
    userId: string,
    version: string,
  ): Promise<AgreementAcceptance | null>;

  /** Returns the existing take when the same user repeats an idempotency key. */
  createTake(take: Take): Promise<{ take: Take; created: boolean }>;
  listTakesByUser(userId: string): Promise<Take[]>;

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
}
