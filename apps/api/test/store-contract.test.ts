import { describe, expect, it } from "vitest";
import type { Invitation, Take } from "../src/domain.js";
import { inviteFirst } from "../src/seed.js";
import { createTestStore } from "./stores.js";

/** What every `Store` must do. `npm run test:aws` runs it on DynamoDB Local. */
const AT = "2026-12-04T12:00:00.000Z";
const LATER = "2026-12-05T12:00:00.000Z";

const times = <T>(n: number, run: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: n }, (_, i) => run(i)));

const take = (id: string): Take => ({
  id,
  requestId: "request",
  requestVersion: 1,
  userId: "alice",
  source: "recorder",
  mimeType: "audio/webm",
  sizeBytes: 12,
  clientDurationMs: 1000,
  blobKey: `takes/${id}`,
  agreementVersion: "v1",
  consent: {
    agreementVersion: "v1",
    acceptedAt: AT,
    credit: "anonymous",
    displayName: undefined,
    optional: {
      modelTraining: false,
      voiceSynthesis: false,
      datasetRelease: false,
      publicRelease: false,
    },
  },
  idempotencyKey: "key",
  status: "submitted",
  createdAt: AT,
});

const invitation = (id: string, createdBy: string): Invitation => ({
  id,
  email: "a@example.test",
  role: "contributor",
  createdBy,
  createdAt: AT,
  expiresAt: LATER,
});

describe("profiles", () => {
  it("makes one profile under concurrent first reads", async () => {
    const store = await createTestStore();
    const profiles = await times(5, () => store.ensureProfile("alice"));
    expect(new Set(profiles.map((p) => p.userName)).size).toBe(1);
  });

  it("gives a user name to one person, ignoring case, and frees old names", async () => {
    const store = await createTestStore();
    const save = (userId: string, userName: string) =>
      store.saveProfile({ userId, userName, fullName: "" });
    const results = await times(4, (i) => save(`user-${i}`, "Shared"));
    expect(results.filter((r) => r === "saved")).toHaveLength(1);
    const winner = `user-${results.indexOf("saved")}`;
    expect(await store.isUserNameFree("shared", "other")).toBe(false);
    expect(await save(winner, "SHARED")).toBe("saved");
    expect(await save(winner, "renamed")).toBe("saved");
    expect(await store.isUserNameFree("shared", "other")).toBe(true);
    expect((await store.ensureProfile(winner)).userName).toBe("renamed");
  });
});

describe("takes and agreements", () => {
  it("creates one take for a repeated idempotency key", async () => {
    const store = await createTestStore();
    const results = await times(5, (i) => store.createTake(take(`t${i}`)));
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(new Set(results.map((r) => r.take.id)).size).toBe(1);
    expect(await store.listTakes({})).toHaveLength(1);
  });

  it("decides a take once", async () => {
    const store = await createTestStore();
    await store.createTake(take("t1"));
    const results = await times(4, (i) =>
      store.decideTake("t1", "approved", { by: `c${i}`, at: AT }),
    );
    expect(results.filter((r) => r === "decided")).toHaveLength(1);
    expect(await store.listTakes({ status: "approved" })).toHaveLength(1);
  });

  it("publishes an agreement version once", async () => {
    const store = await createTestStore();
    const agreement = {
      version: "v1",
      texts: { en: "English", my: "မြန်မာ" },
      publishedAt: AT,
    };
    const results = await times(4, () => store.putAgreement(agreement));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await store.getCurrentAgreement()).toEqual(agreement);
    await store.putAgreement({ ...agreement, version: "v2" });
    expect((await store.getCurrentAgreement())?.version).toBe("v2");
  });
});

describe("take lists", () => {
  const ids = async (list: Promise<Take[]>) => (await list).map((t) => t.id);

  it("follow a take through a decision, keeping creation order", async () => {
    const store = await createTestStore();
    for (const [id, userId] of [
      ["z", "alice"],
      ["a", "bob"],
      ["m", "alice"],
    ] as const)
      await store.createTake({ ...take(id), userId, idempotencyKey: id });
    const decision = { by: "carol", at: AT };
    await store.decideTake("m", "approved", decision);
    await store.decideTake("z", "approved", decision);

    expect(await ids(store.listTakes({ status: "submitted" }))).toEqual(["a"]);
    expect(await ids(store.listTakes({ status: "approved" }))).toEqual([
      "z",
      "m",
    ]);
    expect(await ids(store.listTakes({ status: "needs-retake" }))).toEqual([]);
    expect(await ids(store.listTakes({}))).toEqual(["z", "a", "m"]);
    expect(await store.listTakesByUser("alice")).toMatchObject([
      { id: "z", status: "approved", decision },
      { id: "m", status: "approved", decision },
    ]);
    expect(await ids(store.listTakesByUser("bob"))).toEqual(["a"]);
  });
});

describe("invitations", () => {
  it("keeps one bootstrap invite under concurrent renewals", async () => {
    const store = await createTestStore();
    await times(5, () =>
      inviteFirst(store, "a@example.test", "admin", new Date(AT)),
    );
    expect(await store.listInvitations()).toHaveLength(1);
  });

  it("uses an admin's invite before the bootstrap one, each once", async () => {
    const store = await createTestStore();
    await store.putInvitation(invitation("boot", "bootstrap"));
    await store.putInvitation(invitation("manual", "root"));
    const first = await store.consumeInvitation("a@example.test", AT);
    expect(first?.id).toBe("manual");
    const rest = await times(4, () =>
      store.consumeInvitation("a@example.test", AT),
    );
    expect(rest.filter(Boolean).map((i) => i!.id)).toEqual(["boot"]);
    expect(await store.cancelInvitation("boot", AT)).toBe(false);
  });

  it("revokes a bootstrap invite no longer configured", async () => {
    const store = await createTestStore();
    await store.putInvitation(invitation("boot", "bootstrap"));
    await store.reconcileBootstrapInvitations(new Map(), AT);
    expect(await store.listInvitations()).toMatchObject([
      { cancelledAt: AT, revokedByConfig: true },
    ]);
  });
});

it("finds nothing under an id too long to be a key", async () => {
  const store = await createTestStore();
  expect(await store.getTake("x".repeat(2000))).toBeNull();
});

it("lists records in the order first written, even after an update", async () => {
  const store = await createTestStore();
  for (const id of ["z", "a", "m"])
    await store.putInvitation(invitation(id, "root"));
  await store.cancelInvitation("z", AT);
  const ids = (await store.listInvitations()).map((i) => i.id);
  expect(ids).toEqual(["z", "a", "m"]);
});
