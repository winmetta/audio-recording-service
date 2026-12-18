import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createFsBlobStore } from "../src/fs-blob-store.js";
import { WEBM } from "./helpers.js";
import { setupAuth } from "./auth-helpers.js";
import { inviteFirst, seedSample } from "../src/seed.js";
import { createSqliteStore } from "../src/sqlite-store.js";

const makeApp = (
  database: DatabaseSync,
  blobs: ReturnType<typeof createFsBlobStore>,
) =>
  createApp({
    auth: {
      async authenticate() {
        return { userId: "sample-user", roles: ["curator"] };
      },
    },
    store: createSqliteStore(database),
    blobs,
  });
const submit = (app: ReturnType<typeof makeApp>) =>
  app.request("/requests/sample-request/takes", {
    method: "POST",
    headers: {
      "content-type": "audio/webm",
      "x-duration-ms": "1000",
      "idempotency-key": "sample-key",
    },
    body: new Uint8Array(WEBM),
  });

async function persistTake(
  path: string,
  blobs: ReturnType<typeof createFsBlobStore>,
  now: Date,
): Promise<string> {
  using db = new DatabaseSync(path);
  const store = createSqliteStore(db);
  await seedSample(store, now);
  expect(await store.claimRequest("sample-request", "sample-user")).toBe(
    "claimed",
  );
  const app = makeApp(db, blobs);
  await store.putAgreement({
    version: "v1",
    texts: { en: "Synthetic fixture", my: "Synthetic fixture" },
    publishedAt: now.toISOString(),
  });
  const accepted = await app.request("/agreement/accept", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      agreementVersion: "v1",
      ageConfirmed: true,
      credit: "anonymous",
    }),
  });
  expect(accepted.status).toBe(201);
  const uploaded = await submit(app);
  expect(uploaded.status).toBe(201);
  return (await uploaded.json()).id;
}

it("keeps claims and private recording bytes across restarts", async () => {
  const root = await mkdtemp(join(tmpdir(), "recording-storage-"));
  try {
    const path = join(root, "local.sqlite");
    const now = new Date("2026-12-06T00:00:00Z");
    const blobs = createFsBlobStore(join(root, "blobs"));
    const takeId = await persistTake(path, blobs, now);
    {
      using db = new DatabaseSync(path);
      const store = createSqliteStore(db);
      await seedSample(store, new Date("2026-12-07T00:00:00Z"));
      const request = await store.getRequest("sample-request");
      expect(request?.claims).toEqual(["sample-user"]);
      expect(request?.createdAt).toBe(now.toISOString());
      const app = makeApp(db, blobs);
      const queue = await app.request("/takes");
      expect(await queue.json()).toEqual([
        expect.objectContaining({ id: takeId }),
      ]);
      const audio = await app.request(`/takes/${takeId}/audio`);
      expect(audio.status).toBe(200);
      expect(new Uint8Array(await audio.arrayBuffer())).toEqual(WEBM);
      const retry = await submit(app);
      expect(retry.status).toBe(200);
      expect(await retry.json()).toMatchObject({ id: takeId });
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
