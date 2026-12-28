import type { DatabaseSync } from "node:sqlite";
import { createSqliteStore } from "../src/sqlite-store.js";
import { betterAuthPort, createAuth } from "../src/auth.js";
import { createApp } from "../src/app.js";
import { createDevInbox } from "../src/mailer.js";
import { createMemoryBlobStore } from "../src/fs-blob-store.js";
import { createTestAuthDatabase, createTestStore } from "./stores.js";
import type { Invitation, Role } from "../src/domain.js";

// Better Auth keeps its rate-limit counters in module memory shared by every
// instance, so each test request needs an address no earlier test used.
let ip = 0;

export const WEB = "http://localhost:5173";
const NOW = new Date("2026-12-04T12:00:00Z");

/** The real Better Auth (memory database) behind the real API, with captured email. */
export async function setupAuth(
  options: {
    devInbox?: boolean;
    openSignIn?: boolean;
    database?: DatabaseSync;
    refreshBootstrapInvite?: Parameters<
      typeof createAuth
    >[0]["refreshBootstrapInvite"];
  } = {},
) {
  const store = options.database
    ? createSqliteStore(options.database)
    : await createTestStore();
  let clock = NOW;
  const inbox = createDevInbox(() => clock);
  // Each email sent, with the sign-in link taken from its text.
  const sent = {
    get length() {
      return inbox.list().length;
    },
    at: (index: number) => {
      const email = [...inbox.list()].reverse()[index];
      return email && { email: email.to, url: email.links[0]! };
    },
  };
  const authDatabase = options.database
    ? { database: options.database, expiresByTtl: false }
    : await createTestAuthDatabase();
  const auth = createAuth({
    store,
    ...authDatabase,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: "http://127.0.0.1:8787",
    trustedOrigins: [WEB],
    mailer: inbox.mailer,
    openSignIn: options.openSignIn,
    refreshBootstrapInvite: options.refreshBootstrapInvite,
    now: () => clock,
  });
  if (options.database) await (await auth.$context).runMigrations();
  let n = 0;
  const app = createApp({
    auth: betterAuthPort(auth),
    authHandler: auth.handler,
    ...(options.devInbox === false ? {} : { devInbox: inbox }),
    trustedOrigins: [WEB],
    store,
    blobs: createMemoryBlobStore(),
    now: () => clock,
    newId: () => `id-${++n}`,
  });

  async function invite(
    email: string,
    role: Role,
    over: Partial<Invitation> = {},
  ) {
    await store.putInvitation({
      id: `inv-${++n}`,
      email,
      role,
      createdBy: "bootstrap",
      createdAt: clock.toISOString(),
      expiresAt: new Date(clock.getTime() + 86_400_000).toISOString(),
      ...over,
    });
  }

  return {
    app,
    auth,
    store,
    sent,
    inbox,
    invite,
    ...authRequests(app, sent),
    advance: (ms: number) => void (clock = new Date(clock.getTime() + ms)),
  };
}

function authRequests(
  app: ReturnType<typeof createApp>,
  sent: { length: number; at(index: number): { url: string } | undefined },
) {
  const request = (path: string, init: RequestInit & { ip?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has("origin")) headers.set("origin", WEB);
    headers.set("x-forwarded-for", init.ip ?? `10.0.0.${++ip}`);
    return app.request(path, { ...init, headers });
  };

  const requestLink = (email: string, ipAddress?: string) =>
    request("/api/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
      ip: ipAddress,
    });

  /** Signs in through the emailed link; returns a Cookie header, or null when it failed. */
  async function signIn(email: string): Promise<string | null> {
    const before = sent.length;
    await requestLink(email);
    const link = sent.at(before);
    if (!link) return null;
    const url = new URL(link.url);
    const res = await request(url.pathname + url.search);
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    return cookie.includes("session_token") ? cookie : null;
  }

  const as = (cookie: string | null, path: string, init: RequestInit = {}) =>
    request(path, {
      ...init,
      headers: { ...(cookie ? { cookie } : {}), ...(init.headers as object) },
    });

  return { request, requestLink, signIn, as };
}
