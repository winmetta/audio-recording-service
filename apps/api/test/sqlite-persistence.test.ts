import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { createFsBlobStore } from "../src/fs-blob-store.js";
import { setupAuth } from "./auth-helpers.js";
import { inviteFirst, seedSample } from "../src/seed.js";
import { createSqliteStore } from "../src/sqlite-store.js";

it("keeps claims and private recording bytes across restarts", async () => {
  const root = await mkdtemp(join(tmpdir(), "recording-storage-"));
  try {
    const path = join(root, "local.sqlite");
    const now = new Date("2026-12-06T00:00:00Z");
    const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
    const key = "takes/sample.webm";
    {
      using db = new DatabaseSync(path);
      const store = createSqliteStore(db);
      await seedSample(store, now);
      expect(await store.claimRequest("sample-request", "sample-user")).toBe(
        "claimed",
      );
      await createFsBlobStore(join(root, "blobs")).put(
        key,
        bytes,
        "audio/webm",
      );
    }
    {
      using db = new DatabaseSync(path);
      const store = createSqliteStore(db);
      await seedSample(store, new Date("2026-12-07T00:00:00Z"));
      const request = await store.getRequest("sample-request");
      expect(request?.claims).toEqual(["sample-user"]);
      expect(request?.createdAt).toBe(now.toISOString());
      expect(await createFsBlobStore(join(root, "blobs")).get(key)).toEqual(
        bytes,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("keeps the invited account and session across SQLite connections", async () => {
  const root = await mkdtemp(join(tmpdir(), "recording-auth-"));
  try {
    const path = join(root, "local.sqlite");
    let cookie: string | null;
    {
      using database = new DatabaseSync(path);
      const app = await setupAuth({ database });
      await app.invite("sample@example.test", "curator");
      cookie = await app.signIn("sample@example.test");
      expect(cookie).toBeTruthy();
    }
    {
      using database = new DatabaseSync(path);
      const app = await setupAuth({ database });
      expect((await app.as(cookie, "/requests?view=all")).status).toBe(200);
      expect(await app.signIn("sample@example.test")).toBeTruthy();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("keeps published agreement versions immutable", async () => {
  using database = new DatabaseSync(":memory:");
  const store = createSqliteStore(database);
  const original = {
    version: "draft-0",
    texts: { en: "Original draft", my: "Synthetic fixture" },
    publishedAt: "2026-12-06T00:00:00Z",
  };
  expect(await store.putAgreement(original)).toBe(true);
  expect(
    await store.putAgreement({
      ...original,
      texts: { ...original.texts, en: "Changed draft" },
    }),
  ).toBe(false);
  expect(await store.getCurrentAgreement()).toEqual(original);
});

it("recovers an interrupted bootstrap admin sign-in only when no account exists", async () => {
  using database = new DatabaseSync(":memory:");
  const app = await setupAuth({ database });
  const email = "sample-admin@example.test";
  const at = "2026-12-04T12:00:00Z";
  await inviteFirst(app.store, email, "admin", new Date(at));
  await app.store.consumeInvitation(email, at);
  await inviteFirst(app.store, email, "admin", new Date(at));
  expect(await app.store.hasValidInvitation(email, at)).toBe(false);

  const recoveryStore = createSqliteStore(
    database,
    (address) =>
      !database.prepare('SELECT 1 FROM "user" WHERE email = ?').get(address),
  );
  await inviteFirst(recoveryStore, email, "admin", new Date(at));
  expect(await recoveryStore.hasValidInvitation(email, at)).toBe(true);
  const cookie = await app.signIn(email);
  expect((await app.as(cookie, "/invitations")).status).toBe(200);

  await inviteFirst(recoveryStore, email, "admin", new Date(at));
  expect(await recoveryStore.hasValidInvitation(email, at)).toBe(false);
});
