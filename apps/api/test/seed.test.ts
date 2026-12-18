import { describe, expect, it } from "vitest";
import { inviteFirst, seedSample } from "../src/seed.js";
import { setup } from "./helpers.js";

describe("local sample data", () => {
  it("gives a new contributor one open request to claim", async () => {
    const s = await setup();
    await seedSample(s.store, new Date("2026-12-04T12:00:00Z"));
    const list = await s.call(s.alice, "GET", "/requests?view=available");
    expect(list.json).toHaveLength(1);
    expect(list.json[0].target.writtenForms[0].text).toBe(
      "Namo tassa bhagavato",
    );
    expect(
      (await s.call(s.alice, "POST", "/requests/sample-request/claim")).status,
    ).toBe(201);
  });
});

describe("first invitations for a local run", () => {
  it("invites a curator and an admin as separate roles, with normalized emails", async () => {
    const s = await setup();
    const now = new Date("2026-12-04T12:00:00Z");
    await inviteFirst(s.store, " Curator@Example.test ", "curator", now);
    await inviteFirst(s.store, "admin@example.test", "admin", now);
    const invitations = await s.store.listInvitations();
    expect(
      invitations.map((i) => [i.email, i.role, i.createdBy]).sort(),
    ).toEqual([
      ["admin@example.test", "admin", "bootstrap"],
      ["curator@example.test", "curator", "bootstrap"],
    ]);
    expect(invitations[0]!.expiresAt).toBe("2026-12-05T12:00:00.000Z");
  });
});

it("renews an expired bootstrap invite without reopening a cancelled one", async () => {
  const { store } = await setup();
  const email = "sample-admin@example.test";
  await inviteFirst(store, email, "admin", new Date("2026-12-04T00:00:00Z"));
  const later = "2026-12-06T00:00:00Z";
  await inviteFirst(store, email, "admin", new Date(later));
  const invitations = await store.listInvitations();
  expect(invitations).toHaveLength(1);
  expect(await store.hasValidInvitation(email, later)).toBe(true);
  await store.cancelInvitation(invitations[0]!.id, later);
  await inviteFirst(store, email, "admin", new Date(later));
  expect(await store.hasValidInvitation(email, later)).toBe(false);
});

it("revokes removed bootstrap grants and orders explicit, bootstrap and open invites", async () => {
  const { store } = await setup();
  const at = "2026-12-04T00:00:00Z";
  const now = new Date(at);
  const current = "new-admin@example.test";
  const former = "old-admin@example.test";
  await inviteFirst(store, former, "admin", now);
  const invite = {
    id: "open",
    email: current,
    role: "contributor" as const,
    createdBy: "dev-open-sign-in",
    createdAt: at,
    expiresAt: "2026-12-05T00:00:00Z",
  };
  await store.putInvitation(invite);
  await store.reconcileBootstrapInvitations(new Map([[current, "admin"]]), at);
  expect(await store.consumeInvitation(former, at)).toBeNull();
  expect(await store.hasValidInvitation(current, at)).toBe(false);
  await inviteFirst(store, current, "admin", now);
  // Simulate an open invitation that existed alongside a configured invite.
  await store.putInvitation({ ...invite, id: "another-open" });
  await store.putInvitation({
    ...invite,
    id: "manual",
    createdBy: "admin-user",
  });
  expect((await store.consumeInvitation(current, at))?.id).toBe("manual");
  expect((await store.consumeInvitation(current, at))?.role).toBe("admin");
  await store.reconcileBootstrapInvitations(new Map([[former, "admin"]]), at);
  await inviteFirst(store, former, "admin", now);
  expect((await store.consumeInvitation(former, at))?.role).toBe("admin");
});
