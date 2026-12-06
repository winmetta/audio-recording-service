import type {
  Agreement,
  AgreementAcceptance,
  Invitation,
  RecordingRequest,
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

/** In-memory Store for tests and local development; resets when the process ends. */
export function createMemoryStore(): Store {
  const targets = new Map<string, Target>();
  const requests = new Map<string, RecordingRequest>();
  const acceptances = new Map<string, AgreementAcceptance>();
  const takes = new Map<string, Take>();
  const takeByKey = new Map<string, string>();
  const reports = new Map<string, StoredReport>();
  const invitations = new Map<string, Invitation>();
  let agreement: Agreement | null = null;

  const copy = <T>(value: T): T => structuredClone(value);
  const isValid = (i: Invitation, email: string, at: string) =>
    i.email === email && !i.usedAt && !i.cancelledAt && i.expiresAt > at;

  return {
    async putTarget(target) {
      targets.set(target.id, copy(target));
    },
    async getTarget(id) {
      const found = targets.get(id);
      return found ? copy(found) : null;
    },
    async listTargets() {
      return [...targets.values()].map(copy);
    },

    async putRequest(request) {
      requests.set(request.id, copy(request));
    },
    async getRequest(id) {
      const found = requests.get(id);
      return found ? copy(found) : null;
    },
    async listRequests() {
      return [...requests.values()].map(copy);
    },
    async claimRequest(id, userId): Promise<ClaimResult> {
      const request = requests.get(id);
      if (!request) return "not-found";
      if (!request.open) return "closed";
      if (request.claims.includes(userId)) return "already-claimed";
      if (request.claims.length >= request.desiredSpeakers) return "full";
      request.claims.push(userId);
      return "claimed";
    },
    async releaseClaim(id, userId): Promise<ReleaseResult> {
      const request = requests.get(id);
      if (!request) return "not-found";
      if (!request.claims.includes(userId)) return "not-claimed";
      request.claims = request.claims.filter((c) => c !== userId);
      return "released";
    },
    async assignRequest(id, userId) {
      const request = requests.get(id);
      if (!request) return null;
      if (!request.assignees.includes(userId)) request.assignees.push(userId);
      return copy(request);
    },
    async addInstructionVersion(id, text, at) {
      const request = requests.get(id);
      if (!request) return null;
      const version = (request.instructions.at(-1)?.version ?? 0) + 1;
      request.instructions.push({ version, text, createdAt: at });
      return copy(request);
    },

    async getCurrentAgreement() {
      return agreement ? copy(agreement) : null;
    },
    async putAgreement(next) {
      agreement = copy(next);
    },
    async putAcceptance(acceptance) {
      acceptances.set(
        `${acceptance.userId}#${acceptance.agreementVersion}`,
        copy(acceptance),
      );
    },
    async getAcceptance(userId, version) {
      const found = acceptances.get(`${userId}#${version}`);
      return found ? copy(found) : null;
    },

    async createTake(take) {
      const key = `${take.userId}#${take.idempotencyKey}`;
      const existingId = takeByKey.get(key);
      if (existingId)
        return { take: copy(takes.get(existingId)!), created: false };
      takes.set(take.id, copy(take));
      takeByKey.set(key, take.id);
      return { take: copy(take), created: true };
    },
    async listTakesByUser(userId) {
      return [...takes.values()].filter((t) => t.userId === userId).map(copy);
    },
    async getTake(id) {
      const found = takes.get(id);
      return found ? copy(found) : null;
    },
    async listTakes({ status }) {
      return [...takes.values()]
        .filter((t) => status === undefined || t.status === status)
        .map(copy);
    },
    async decideTake(id, status, decision): Promise<DecideResult> {
      const take = takes.get(id);
      if (!take) return "not-found";
      if (take.status !== "submitted") return "already-decided";
      take.status = status;
      take.decision = copy(decision);
      return "decided";
    },

    async putInvitation(invitation) {
      invitations.set(invitation.id, copy(invitation));
    },
    async listInvitations() {
      return [...invitations.values()].map(copy);
    },
    async cancelInvitation(id, at) {
      const found = invitations.get(id);
      if (!found || found.usedAt || found.cancelledAt) return false;
      found.cancelledAt = at;
      return true;
    },
    async hasValidInvitation(email, at) {
      return [...invitations.values()].some((i) => isValid(i, email, at));
    },
    async consumeInvitation(email, at) {
      // Synchronous between the check and the write, so it is atomic here.
      const found = [...invitations.values()].find((i) =>
        isValid(i, email, at),
      );
      if (!found) return null;
      found.usedAt = at;
      return copy(found);
    },

    async putReport(report) {
      reports.set(report.id, copy(report));
    },
    async listReports({ handled }) {
      return [...reports.values()]
        .filter((r) => handled === undefined || r.handled === handled)
        .map(copy);
    },
    async markReportHandled(id, adminId, at) {
      const report = reports.get(id);
      if (!report) return null;
      report.handled = true;
      report.handledBy = adminId;
      report.handledAt = at;
      return copy(report);
    },
  };
}
