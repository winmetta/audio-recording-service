import { describe, expect, it } from "vitest";
import { createAuth } from "../src/auth.js";
import { openLocalStorage } from "../src/local-storage.js";
import { createDevInbox } from "../src/mailer.js";
import { inviteFirst } from "../src/seed.js";
import { WEBM } from "./helpers.js";

const dynamoEndpoint = process.env.DYNAMODB_ENDPOINT;
const s3Endpoint = process.env.S3_ENDPOINT;

describe.skipIf(!dynamoEndpoint || !s3Endpoint)("aws-local storage", () => {
  const open = (namespace: string) =>
    openLocalStorage({
      kind: "aws-local",
      namespace,
      dataDir: "unused",
      dynamoEndpoint: dynamoEndpoint!,
      s3Endpoint: s3Endpoint!,
    });

  it("signs in and keeps data when opened again, as after a restart", async () => {
    const namespace = `test/${crypto.randomUUID()}`;
    const storage = await open(namespace);
    const inbox = createDevInbox();
    const auth = createAuth({
      store: storage.store,
      database: storage.authDatabase,
      expiresByTtl: true,
      secret: "test-secret-test-secret-test-secret-123",
      baseURL: "http://127.0.0.1:8787",
      trustedOrigins: [],
      mailer: inbox.mailer,
    });
    const email = "sample@example.test";
    await inviteFirst(storage.store, email, "curator", new Date());
    const headers = new Headers();
    await auth.api.signInMagicLink({ body: { email }, headers });
    const token = new URL(inbox.list()[0]!.links[0]!).searchParams.get(
      "token",
    )!;
    await auth.api.magicLinkVerify({ query: { token }, headers });
    await storage.blobs.put("takes/one", WEBM, "audio/webm");

    const again = await open(namespace);
    expect(await again.blobs.exists("takes/one")).toBe(true);
    expect((await again.store.listInvitations())[0]?.usedAt).toBeDefined();
  });
});
