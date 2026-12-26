import type { DatabaseSync } from "node:sqlite";
import type {
  Agreement,
  AgreementAcceptance,
  Invitation,
  Profile,
  RecordingRequest,
  Role,
  StoredReport,
  Take,
  Target,
} from "./domain.js";
import type {
  ClaimResult,
  DecideResult,
  ReleaseResult,
  Store,
} from "./ports.js";
import { neutralUserName, userNameKey } from "./user-names.js";

type Records<T> = {
  get(key: string): T | undefined;
  values(): T[];
  set(key: string, value: T): void;
  delete(key: string): void;
};
type OpenCollection = <T>(name: string) => Records<T>;
type Transaction = <T>(change: () => T) => T;

/** Application persistence. Each compound write runs in one SQLite transaction. */
function initializeRecords(db: DatabaseSync) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS app_records (
      collection TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL CHECK (json_valid(value)),
      UNIQUE (collection, key)
    ) STRICT;
  `);
  const read = db.prepare(
    "SELECT value FROM app_records WHERE collection = ? AND key = ?",
  );
  const list = db.prepare(
    "SELECT value FROM app_records WHERE collection = ? ORDER BY rowid",
  );
  const upsert = db.prepare(`
    INSERT INTO app_records (collection, key, value) VALUES (?, ?, ?)
    ON CONFLICT (collection, key) DO UPDATE SET value = excluded.value
  `);

  const remove = db.prepare(
    "DELETE FROM app_records WHERE collection = ? AND key = ?",
  );

  function collection<T>(name: string) {
    return {
      get(key: string): T | undefined {
        const row = read.get(name, key);
        return row ? (JSON.parse(row.value as string) as T) : undefined;
      },
      values(): T[] {
        return list
          .all(name)
          .map((row) => JSON.parse(row.value as string) as T);
      },
      set(key: string, value: T) {
        upsert.run(name, key, JSON.stringify(value));
      },
      delete(key: string) {
        remove.run(name, key);
      },
    };
  }

  function write<T>(change: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = change();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return { collection, write };
}

export function createSqliteStore(
  db: DatabaseSync,
  canRecoverBootstrap?: (email: string) => boolean,
): Store {
  const { collection, write } = initializeRecords(db);
  const targets = collection<Target>("targets");
  const reports = collection<StoredReport>("reports");

  return {
    async putTarget(target) {
      targets.set(target.id, target);
    },
    async getTarget(id) {
      const found = targets.get(id);
      return found ?? null;
    },
    async listTargets() {
      return targets.values();
    },

    ...profileOperations(collection, write),

    ...requestOperations(collection, write),

    ...agreementOperations(collection, write),

    ...takeOperations(collection, write),

    ...invitationOperations(collection, write, canRecoverBootstrap),

    async putReport(report) {
      reports.set(report.id, report);
    },
    async listReports({ handled }) {
      return reports
        .values()
        .filter((r) => handled === undefined || r.handled === handled);
    },
    async markReportHandled(id, adminId, at) {
      return write(() => {
        const report = reports.get(id);
        if (!report) return null;
        report.handled = true;
        report.handledBy = adminId;
        report.handledAt = at;
        reports.set(id, report);
        return report;
      });
    },
  };
}

function profileOperations(
  collection: OpenCollection,
  write: Transaction,
): Pick<Store, "ensureProfile" | "isUserNameFree" | "saveProfile"> {
  const profiles = collection<Profile>("profiles");
  /** Lower-cased user name to the user id holding it. */
  const owners = collection<string>("userNames");
  const isFree = (userName: string, userId: string) =>
    (owners.get(userNameKey(userName)) ?? userId) === userId;
  return {
    async ensureProfile(userId) {
      return write(() => {
        const found = profiles.get(userId);
        if (found) return found;
        let userName = neutralUserName();
        while (!isFree(userName, userId)) userName = neutralUserName();
        const profile = { userId, fullName: "", userName };
        profiles.set(userId, profile);
        owners.set(userNameKey(userName), userId);
        return profile;
      });
    },
    async isUserNameFree(userName, userId) {
      return isFree(userName, userId);
    },
    async saveProfile(profile) {
      return write(() => {
        if (!isFree(profile.userName, profile.userId)) return "taken";
        const old = profiles.get(profile.userId);
        if (old) owners.delete(userNameKey(old.userName));
        owners.set(userNameKey(profile.userName), profile.userId);
        profiles.set(profile.userId, profile);
        return "saved";
      });
    },
  };
}

function agreementOperations(
  collection: OpenCollection,
  write: Transaction,
): Pick<
  Store,
  "getCurrentAgreement" | "putAgreement" | "putAcceptance" | "getAcceptance"
> {
  const acceptances = collection<AgreementAcceptance>("acceptances");
  const agreements = collection<Agreement>("agreements");
  const metadata = collection<string>("metadata");
  return {
    async getCurrentAgreement() {
      const version = metadata.get("currentAgreement");
      return version === undefined ? null : (agreements.get(version) ?? null);
    },
    async putAgreement(next) {
      return write(() => {
        if (agreements.get(next.version)) return false;
        agreements.set(next.version, next);
        metadata.set("currentAgreement", next.version);
        return true;
      });
    },
    async putAcceptance(acceptance) {
      acceptances.set(
        JSON.stringify([acceptance.userId, acceptance.agreementVersion]),
        acceptance,
      );
    },
    async getAcceptance(userId, version) {
      const found = acceptances.get(JSON.stringify([userId, version]));
      return found ?? null;
    },
  };
}

function requestOperations(
  collection: OpenCollection,
  write: Transaction,
): Pick<
  Store,
  | "putRequest"
  | "getRequest"
  | "listRequests"
  | "claimRequest"
  | "releaseClaim"
  | "assignRequest"
  | "addInstructionVersion"
> {
  const requests = collection<RecordingRequest>("requests");
  return {
    async putRequest(request) {
      requests.set(request.id, request);
    },
    async getRequest(id) {
      const found = requests.get(id);
      return found ?? null;
    },
    async listRequests() {
      return requests.values();
    },
    ...claimOperations(requests, write),
    async assignRequest(id, userId) {
      return write(() => {
        const request = requests.get(id);
        if (!request) return null;
        if (!request.assignees.includes(userId)) request.assignees.push(userId);
        requests.set(id, request);
        return request;
      });
    },
    async addInstructionVersion(id, text, at) {
      return write(() => {
        const request = requests.get(id);
        if (!request) return null;
        const version = (request.instructions.at(-1)?.version ?? 0) + 1;
        request.instructions.push({ version, text, createdAt: at });
        requests.set(id, request);
        return request;
      });
    },
  };
}

function claimOperations(
  requests: Records<RecordingRequest>,
  write: Transaction,
): Pick<Store, "claimRequest" | "releaseClaim"> {
  return {
    async claimRequest(id, userId): Promise<ClaimResult> {
      return write(() => {
        const request = requests.get(id);
        if (!request) return "not-found";
        if (!request.open) return "closed";
        if (request.claims.includes(userId)) return "already-claimed";
        if (request.claims.length >= request.desiredSpeakers) return "full";
        request.claims.push(userId);
        requests.set(id, request);
        return "claimed";
      });
    },
    async releaseClaim(id, userId): Promise<ReleaseResult> {
      return write(() => {
        const request = requests.get(id);
        if (!request) return "not-found";
        if (!request.claims.includes(userId)) return "not-claimed";
        request.claims = request.claims.filter((c) => c !== userId);
        requests.set(id, request);
        return "released";
      });
    },
  };
}

function takeOperations(
  collection: OpenCollection,
  write: Transaction,
): Pick<
  Store,
  "createTake" | "listTakesByUser" | "getTake" | "listTakes" | "decideTake"
> {
  const takes = collection<Take>("takes");
  const takeByKey = collection<string>("takeByKey");
  return {
    async createTake(take) {
      return write(() => {
        const key = JSON.stringify([take.userId, take.idempotencyKey]);
        const existingId = takeByKey.get(key);
        if (existingId) return { take: takes.get(existingId)!, created: false };
        takes.set(take.id, take);
        takeByKey.set(key, take.id);
        return { take: take, created: true };
      });
    },
    async listTakesByUser(userId) {
      return takes.values().filter((t) => t.userId === userId);
    },
    async getTake(id) {
      const found = takes.get(id);
      return found ?? null;
    },
    async listTakes({ status }) {
      return takes
        .values()
        .filter((t) => status === undefined || t.status === status);
    },
    async decideTake(id, status, decision): Promise<DecideResult> {
      return write(() => {
        const take = takes.get(id);
        if (!take) return "not-found";
        if (take.status !== "submitted") return "already-decided";
        take.status = status;
        take.decision = decision;
        takes.set(id, take);
        return "decided";
      });
    },
  };
}

function invitationOperations(
  collection: OpenCollection,
  write: Transaction,
  canRecoverBootstrap?: (email: string) => boolean,
): Pick<
  Store,
  | "putInvitation"
  | "renewBootstrapInvitation"
  | "reconcileBootstrapInvitations"
  | "listInvitations"
  | "cancelInvitation"
  | "hasValidInvitation"
  | "consumeInvitation"
> {
  const invitations = collection<Invitation>("invitations");
  const isValid = (i: Invitation, email: string, at: string) =>
    i.email === email && !i.usedAt && !i.cancelledAt && i.expiresAt > at;
  return {
    ...bootstrapInvitationOperations(invitations, write, canRecoverBootstrap),
    async putInvitation(invitation) {
      invitations.set(invitation.id, invitation);
    },
    async listInvitations() {
      return invitations.values();
    },
    async cancelInvitation(id, at) {
      return write(() => {
        const found = invitations.get(id);
        if (!found || found.usedAt || found.cancelledAt) return false;
        found.cancelledAt = at;
        invitations.set(id, found);
        return true;
      });
    },
    async hasValidInvitation(email, at) {
      return invitations.values().some((i) => isValid(i, email, at));
    },
    async consumeInvitation(email, at) {
      return write(() => {
        const valid = invitations.values().filter((i) => isValid(i, email, at));
        const found =
          valid.find(
            (i) =>
              i.createdBy !== "bootstrap" && i.createdBy !== "dev-open-sign-in",
          ) ??
          valid.find((i) => i.createdBy === "bootstrap") ??
          valid[0];
        if (!found) return null;
        found.usedAt = at;
        invitations.set(found.id, found);
        return found;
      });
    },
  };
}

function bootstrapInvitationOperations(
  invitations: Records<Invitation>,
  write: Transaction,
  canRecoverBootstrap?: (email: string) => boolean,
): Pick<Store, "renewBootstrapInvitation" | "reconcileBootstrapInvitations"> {
  return {
    async reconcileBootstrapInvitations(roles, at) {
      write(() => reconcileBootstrap(invitations, roles, at));
    },
    async renewBootstrapInvitation(invitation) {
      write(() => renewBootstrap(invitations, invitation, canRecoverBootstrap));
    },
  };
}

function reconcileBootstrap(
  invitations: Records<Invitation>,
  roles: ReadonlyMap<string, Role>,
  at: string,
) {
  for (const invite of invitations.values()) {
    if (invite.usedAt || invite.cancelledAt) continue;
    const role = roles.get(invite.email);
    if (
      (invite.createdBy === "bootstrap" && !role) ||
      (invite.createdBy === "dev-open-sign-in" && role)
    ) {
      invitations.set(invite.id, {
        ...invite,
        cancelledAt: at,
        revokedByConfig: invite.createdBy === "bootstrap",
      });
    } else if (
      invite.createdBy === "bootstrap" &&
      role &&
      invite.role !== role
    ) {
      invitations.set(invite.id, { ...invite, role });
    }
  }
}

function renewBootstrap(
  invitations: Records<Invitation>,
  invitation: Invitation,
  canRecoverBootstrap?: (email: string) => boolean,
) {
  const existing = invitations
    .values()
    .find(
      (item) =>
        item.email === invitation.email && item.createdBy === "bootstrap",
    );
  if (existing?.cancelledAt && !existing.revokedByConfig) return;
  if (existing?.usedAt) {
    if (!canRecoverBootstrap?.(existing.email)) return;
  } else if (
    !existing?.revokedByConfig &&
    existing?.role === invitation.role &&
    existing.expiresAt > invitation.createdAt
  ) {
    return;
  }
  const id = existing?.id ?? invitation.id;
  invitations.set(id, {
    ...invitation,
    id,
  });
}
