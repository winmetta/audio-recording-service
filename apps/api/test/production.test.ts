import { SendEmailCommand, type SESv2Client } from "@aws-sdk/client-sesv2";
import { describe, expect, it } from "vitest";
import { createMemoryBlobStore } from "../src/fs-blob-store.js";
import { createDevInbox } from "../src/mailer.js";
import {
  createProductionApp,
  fromCloudFront,
  type ProductionConfig,
} from "../src/production.js";
import { createSesMailer } from "../src/ses-mailer.js";
import { createTestAuthDatabase, createTestStore } from "./stores.js";

const origin = "https://record.example.test";
const config: ProductionConfig = {
  publicOrigin: origin,
  secret: "test-secret-test-secret-test-secret-123",
  bootstrapAdminEmail: "First.Admin@example.test",
};

// Better Auth counts sign-in requests per client address across the process.
let clients = 0;

async function start(over: Partial<ProductionConfig> = {}) {
  const inbox = createDevInbox();
  const store = await createTestStore();
  const { database, expiresByTtl } = await createTestAuthDatabase();
  const services = {
    store,
    blobs: createMemoryBlobStore(),
    authDatabase: database,
    expiresByTtl,
    mailer: inbox.mailer,
  };
  const fetch = await createProductionApp({ ...config, ...over }, services);
  const get = (path: string, headers: Record<string, string> = {}) =>
    fetch(new Request(`https://function.example.test${path}`, { headers }));
  const address = `198.51.100.${++clients}:5000`;
  const askForLink = (email: string) =>
    fetch(
      new Request("https://function.example.test/api/auth/sign-in/magic-link", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin,
          "cloudfront-viewer-address": address,
        },
        body: JSON.stringify({ email, callbackURL: origin }),
      }),
    );
  return { inbox, services, get, askForLink };
}

describe("the production app", () => {
  it("lets the configured first admin sign in through CloudFront", async () => {
    const { inbox, get, askForLink } = await start();
    expect((await askForLink("first.admin@example.test")).status).toBe(200);
    const link = new URL(inbox.list()[0]!.links[0]!);
    expect(link.origin).toBe(origin);
    const verified = await get(link.pathname + link.search);
    const cookie = verified.headers.get("set-cookie")!;
    expect(cookie).toContain("Secure");
    const session = { cookie: cookie.split(";")[0]! };
    expect((await get("/api/invitations", session)).status).toBe(200);
  });

  it("has no local shortcuts", async () => {
    const { inbox, services, get, askForLink } = await start();
    expect((await askForLink("stranger@example.test")).status).toBe(200);
    expect(inbox.list()).toEqual([]);
    const headers = { "x-dev-user": "me", "x-dev-roles": "admin" };
    expect((await get("/api/invitations", headers)).status).toBe(401);
    expect((await get("/api/dev/inbox")).status).toBe(401);
    expect(await services.store.listTargets()).toEqual([]);
    expect(await services.store.getCurrentAgreement()).toBeNull();
    expect((await get("/api/health")).status).toBe(200);
  });

  it("lets the first admin try again after a sign-in that failed part way", async () => {
    const email = "first.admin@example.test";
    const ago = (minutes: number) =>
      new Date(Date.now() - minutes * 60_000).toISOString();
    /** Asks, uses the invitation without making an account, and asks again. */
    async function failThenAsk(minutesAgo: number) {
      const app = await start();
      await app.askForLink(email);
      await app.services.store.consumeInvitation(email, ago(minutesAgo));
      await app.askForLink(email);
      return app;
    }
    // Perhaps still being signed in: nothing new is sent.
    expect((await failThenAsk(1)).inbox.list()).toHaveLength(1);

    const { inbox, services, get } = await failThenAsk(6);
    expect(inbox.list()).toHaveLength(2);
    const link = new URL(inbox.list()[0]!.links[0]!);
    const verified = await get(link.pathname + link.search);
    const cookie = verified.headers.get("set-cookie")!.split(";")[0]!;
    expect((await get("/api/invitations", { cookie })).status).toBe(200);
    expect(await services.store.listInvitations()).toHaveLength(1);
  });

  it("withdraws the invitation of an admin no longer configured", async () => {
    const { services, askForLink } = await start();
    await askForLink("first.admin@example.test");
    await createProductionApp(
      { ...config, bootstrapAdminEmail: undefined },
      services,
    );
    expect(
      await services.store.hasValidInvitation(
        "first.admin@example.test",
        new Date().toISOString(),
      ),
    ).toBe(false);
  });

  it("refuses to start with settings that are not safe", async () => {
    await expect(start({ publicOrigin: "http://x.test" })).rejects.toThrow(
      "https",
    );
    await expect(start({ publicOrigin: `${origin}/` })).rejects.toThrow(
      "https",
    );
    await expect(start({ secret: "short" })).rejects.toThrow("32");
  });
});

describe("a request from CloudFront", () => {
  const forwarded = (path: string, headers: Record<string, string> = {}) =>
    fromCloudFront(
      new Request(`https://function.example.test${path}`, { headers }),
    );

  it("keeps /api only for sign-in, with the query string", () => {
    expect(new URL(forwarded("/api/takes?status=approved").url).pathname).toBe(
      "/takes",
    );
    expect(new URL(forwarded("/api/takes?status=approved").url).search).toBe(
      "?status=approved",
    );
    expect(new URL(forwarded("/api/auth/get-session").url).pathname).toBe(
      "/api/auth/get-session",
    );
  });

  it.each([
    ["198.51.100.10:46532", "198.51.100.10"],
    ["2001:db8::1:46532", "2001:db8::1"],
    ["nonsense", null],
    ["198.51.100.45", null],
  ])("takes the client address from %s", (viewer, expected) => {
    const request = forwarded("/api/health", {
      "cloudfront-viewer-address": viewer,
      "x-forwarded-for": "203.0.113.9",
    });
    expect(request.headers.get("x-forwarded-for")).toBe(expected);
  });

  it("drops a client's own X-Forwarded-For", () => {
    const request = forwarded("/health", { "x-forwarded-for": "203.0.113.9" });
    expect(request.headers.get("x-forwarded-for")).toBeNull();
  });
});

describe("the SES mailer", () => {
  it("sends the email as plain text", async () => {
    const sent: SendEmailCommand[] = [];
    const client = {
      send: async (command: SendEmailCommand) => void sent.push(command),
    } as unknown as SESv2Client;
    await createSesMailer(client, {
      from: "no-reply@example.test",
      replyTo: "help@example.test",
    }).send({ to: "a@example.test", subject: "Hi", text: "မြန်မာ" });
    expect(sent[0]!.input).toMatchObject({
      FromEmailAddress: "no-reply@example.test",
      ReplyToAddresses: ["help@example.test"],
      Destination: { ToAddresses: ["a@example.test"] },
      Content: { Simple: { Body: { Text: { Data: "မြန်မာ" } } } },
    });
  });
});
