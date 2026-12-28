import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  createDynamoRecords,
  retry,
  type DynamoRecords,
} from "./dynamo-records.js";
import type {
  Agreement,
  AgreementAcceptance,
  Invitation,
  Profile,
  RecordingRequest,
  StoredReport,
  Take,
  Target,
} from "./domain.js";
import {
  isValidInvitation,
  preferredInvitation,
  reconciledInvitation,
  renewedBootstrapInvitation,
} from "./invitation-rules.js";
import type { Store } from "./ports.js";
import { neutralUserName, userNameKey } from "./user-names.js";

/**
 * `Store` on one DynamoDB table (string keys `pk` and `sk`). The client must
 * marshal with `removeUndefinedValues`: use `createDocumentClient`.
 */
export function createDynamoStore(
  client: DynamoDBDocumentClient,
  table: string,
  canRecoverBootstrap?: (email: string) => boolean | Promise<boolean>,
): Store {
  const records = createDynamoRecords(client, table);
  return {
    ...targetAndReportOperations(records),
    ...profileOperations(records),
    ...requestOperations(records),
    ...claimOperations(records),
    ...agreementOperations(records),
    ...takeOperations(records),
    ...invitationOperations(records),
    ...bootstrapInvitationOperations(records, canRecoverBootstrap),
  };
}

const values = async <T>(records: DynamoRecords, collection: string) =>
  (await records.list<T>(collection)).map((r) => r.data);

const value = async <T>(
  records: DynamoRecords,
  collection: string,
  key: string,
) => (await records.read<T>(collection, key))?.data ?? null;

function targetAndReportOperations(
  records: DynamoRecords,
): Pick<
  Store,
  | "putTarget"
  | "getTarget"
  | "listTargets"
  | "putReport"
  | "listReports"
  | "markReportHandled"
> {
  return {
    putTarget: (target) => records.set("targets", target.id, target),
    getTarget: (id) => value<Target>(records, "targets", id),
    listTargets: () => values<Target>(records, "targets"),
    putReport: (report) => records.set("reports", report.id, report),
    async listReports({ handled }) {
      const all = await values<StoredReport>(records, "reports");
      return all.filter((r) => handled === undefined || r.handled === handled);
    },
    markReportHandled(id, adminId, at) {
      return records.update<StoredReport, StoredReport | null>(
        "reports",
        id,
        (report) => {
          if (!report) return { result: null };
          const next = {
            ...report,
            handled: true,
            handledBy: adminId,
            handledAt: at,
          };
          return { result: next, next };
        },
      );
    },
  };
}

function profileOperations(
  records: DynamoRecords,
): Pick<Store, "ensureProfile" | "isUserNameFree" | "saveProfile"> {
  /** The record holding a lower-cased user name; its data is the user id. */
  const owner = (userName: string) =>
    records.read<string>("userNames", userNameKey(userName));
  return {
    ensureProfile(userId) {
      return records.attempt<Profile>(async () => {
        const found = await records.read<Profile>("profiles", userId);
        if (found) return found.data;
        const profile = { userId, fullName: "", userName: neutralUserName() };
        const created = await records.commit([
          records.insert("userNames", userNameKey(profile.userName), userId),
          records.insert("profiles", userId, profile),
        ]);
        return created ? profile : retry;
      });
    },
    async isUserNameFree(userName, userId) {
      return ((await owner(userName))?.data ?? userId) === userId;
    },
    saveProfile(profile) {
      return records.attempt<"saved" | "taken">(async () => {
        const { userId, userName } = profile;
        const name = await owner(userName);
        if (name && name.data !== userId) return "taken";
        const old = await records.read<Profile>("profiles", userId);
        const writes = [
          name
            ? records.replace(name, userId)
            : records.insert("userNames", userNameKey(userName), userId),
          old
            ? records.replace(old, profile)
            : records.insert("profiles", userId, profile),
        ];
        if (old && userNameKey(old.data.userName) !== userNameKey(userName)) {
          const freed = await owner(old.data.userName);
          if (freed?.data === userId) writes.push(records.remove(freed));
        }
        return (await records.commit(writes)) ? "saved" : retry;
      });
    },
  };
}

function requestOperations(
  records: DynamoRecords,
): Pick<
  Store,
  | "putRequest"
  | "getRequest"
  | "listRequests"
  | "assignRequest"
  | "addInstructionVersion"
> {
  const change = (id: string, edit: (request: RecordingRequest) => void) =>
    records.update<RecordingRequest, RecordingRequest | null>(
      "requests",
      id,
      (request) => {
        if (!request) return { result: null };
        edit(request);
        return { result: request, next: request };
      },
    );
  return {
    putRequest: (request) => records.set("requests", request.id, request),
    getRequest: (id) => value<RecordingRequest>(records, "requests", id),
    listRequests: () => values<RecordingRequest>(records, "requests"),
    assignRequest: (id, userId) =>
      change(id, (request) => {
        if (!request.assignees.includes(userId)) request.assignees.push(userId);
      }),
    addInstructionVersion: (id, text, at) =>
      change(id, (request) => {
        const version = (request.instructions.at(-1)?.version ?? 0) + 1;
        request.instructions.push({ version, text, createdAt: at });
      }),
  };
}

function claimOperations(
  records: DynamoRecords,
): Pick<Store, "claimRequest" | "releaseClaim"> {
  return {
    claimRequest(id, userId) {
      return records.update("requests", id, (request?: RecordingRequest) => {
        if (!request) return { result: "not-found" as const };
        if (!request.open) return { result: "closed" as const };
        if (request.claims.includes(userId))
          return { result: "already-claimed" as const };
        if (request.claims.length >= request.desiredSpeakers)
          return { result: "full" as const };
        const next = { ...request, claims: [...request.claims, userId] };
        return { result: "claimed" as const, next };
      });
    },
    releaseClaim(id, userId) {
      return records.update("requests", id, (request?: RecordingRequest) => {
        if (!request) return { result: "not-found" as const };
        if (!request.claims.includes(userId))
          return { result: "not-claimed" as const };
        const claims = request.claims.filter((c) => c !== userId);
        return { result: "released" as const, next: { ...request, claims } };
      });
    },
  };
}

function agreementOperations(
  records: DynamoRecords,
): Pick<
  Store,
  "getCurrentAgreement" | "putAgreement" | "putAcceptance" | "getAcceptance"
> {
  const acceptanceKey = (userId: string, version: string) =>
    JSON.stringify([userId, version]);
  return {
    async getCurrentAgreement() {
      const version = await value<string>(
        records,
        "metadata",
        "currentAgreement",
      );
      return version === null
        ? null
        : value<Agreement>(records, "agreements", version);
    },
    putAgreement(next) {
      return records.attempt<boolean>(async () => {
        if (await records.read("agreements", next.version)) return false;
        const current = await records.read<string>(
          "metadata",
          "currentAgreement",
        );
        const published = await records.commit([
          records.insert("agreements", next.version, next),
          current
            ? records.replace(current, next.version)
            : records.insert("metadata", "currentAgreement", next.version),
        ]);
        return published ? true : retry;
      });
    },
    putAcceptance: (acceptance) =>
      records.set(
        "acceptances",
        acceptanceKey(acceptance.userId, acceptance.agreementVersion),
        acceptance,
      ),
    getAcceptance: (userId, version) =>
      value<AgreementAcceptance>(
        records,
        "acceptances",
        acceptanceKey(userId, version),
      ),
  };
}

function takeOperations(
  records: DynamoRecords,
): Pick<
  Store,
  "createTake" | "listTakesByUser" | "getTake" | "listTakes" | "decideTake"
> {
  return {
    createTake(take) {
      const key = JSON.stringify([take.userId, take.idempotencyKey]);
      return records.attempt<{ take: Take; created: boolean }>(async () => {
        const existing = await records.read<string>("takeByKey", key);
        if (existing) {
          const found = await records.read<Take>("takes", existing.data);
          return { take: found!.data, created: false };
        }
        const created = await records.commit([
          records.insert("takes", take.id, take),
          records.insert("takeByKey", key, take.id),
        ]);
        return created ? { take, created: true } : retry;
      });
    },
    async listTakesByUser(userId) {
      const all = await values<Take>(records, "takes");
      return all.filter((t) => t.userId === userId);
    },
    getTake: (id) => value<Take>(records, "takes", id),
    async listTakes({ status }) {
      const all = await values<Take>(records, "takes");
      return all.filter((t) => status === undefined || t.status === status);
    },
    decideTake(id, status, decision) {
      return records.update("takes", id, (take?: Take) => {
        if (!take) return { result: "not-found" as const };
        if (take.status !== "submitted")
          return { result: "already-decided" as const };
        return {
          result: "decided" as const,
          next: { ...take, status, decision },
        };
      });
    },
  };
}

function invitationOperations(
  records: DynamoRecords,
): Pick<
  Store,
  | "putInvitation"
  | "listInvitations"
  | "cancelInvitation"
  | "hasValidInvitation"
  | "consumeInvitation"
> {
  return {
    putInvitation: (invitation) =>
      records.set("invitations", invitation.id, invitation),
    listInvitations: () => values<Invitation>(records, "invitations"),
    cancelInvitation(id, at) {
      return records.update("invitations", id, (found?: Invitation) => {
        if (!found || found.usedAt || found.cancelledAt)
          return { result: false };
        return { result: true, next: { ...found, cancelledAt: at } };
      });
    },
    async hasValidInvitation(email, at) {
      const all = await values<Invitation>(records, "invitations");
      return all.some((i) => isValidInvitation(i, email, at));
    },
    consumeInvitation(email, at) {
      return records.attempt<Invitation | null>(async () => {
        const all = await records.list<Invitation>("invitations");
        const found = preferredInvitation(
          all.filter((r) => isValidInvitation(r.data, email, at)),
          (r) => r.data,
        );
        if (!found) return null;
        const used = { ...found.data, usedAt: at };
        const saved = await records.commit([records.replace(found, used)]);
        return saved ? used : retry;
      });
    },
  };
}

function bootstrapInvitationOperations(
  records: DynamoRecords,
  canRecoverBootstrap?: (email: string) => boolean | Promise<boolean>,
): Pick<Store, "renewBootstrapInvitation" | "reconcileBootstrapInvitations"> {
  return {
    async reconcileBootstrapInvitations(roles, at) {
      for (const { key } of await records.list<Invitation>("invitations"))
        await records.update("invitations", key, (invite?: Invitation) => ({
          result: undefined,
          next:
            (invite && reconciledInvitation(invite, roles, at)) ?? undefined,
        }));
    },
    renewBootstrapInvitation(invitation) {
      return records.attempt<void>(async () => {
        const existing = (await records.list<Invitation>("invitations")).find(
          (r) =>
            r.data.email === invitation.email &&
            r.data.createdBy === "bootstrap",
        );
        const next = renewedBootstrapInvitation(
          existing?.data,
          invitation,
          !!existing?.data.usedAt &&
            !!(await canRecoverBootstrap?.(existing.data.email)),
        );
        if (!next) return;
        // The guard record stops two first-time renewals making two invites.
        const saved = await records.commit(
          existing
            ? [records.replace(existing, next)]
            : [
                records.insert("invitations", next.id, next),
                records.insert("bootstrapEmails", next.email, next.id),
              ],
        );
        return saved ? undefined : retry;
      });
    },
  };
}
